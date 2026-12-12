#!/usr/bin/env node
/* ==========================================================================
   RideMate — production server (zero dependencies, Node 22+)
   Run:  node server.js            (or: npm start)
   Data: ./data/campuslift.db (SQLite) and ./data/uploads
   Everything is configured with environment variables — see README.md.
   ========================================================================== */
'use strict';
/* Ride times are India times. Hosts like Vercel run in UTC and fix TZ themselves, so set it here unconditionally
   and also do the key date maths with an explicit +05:30 offset (APP_TZ / APP_TZ_OFFSET can change both). */
process.env.TZ = process.env.APP_TZ || 'Asia/Kolkata';
const TZ_OFFSET = process.env.APP_TZ_OFFSET || '+05:30';
const TZ_OFFSET_MS = (TZ_OFFSET[0] === '-' ? -1 : 1) * ((+TZ_OFFSET.slice(1, 3)) * 60 + (+TZ_OFFSET.slice(4, 6) || 0)) * 60000;
const localMs = (date, time) => Date.parse(date + 'T' + (time || '00:00') + ':00' + TZ_OFFSET);
const todayLocal = () => new Date(Date.now() + TZ_OFFSET_MS).toISOString().slice(0, 10);
const addDays = (date, n) => { const d = new Date(date + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
process.removeAllListeners('warning');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const net = require('node:net');
const tls = require('node:tls');
const DB = require('./db.js');

/* ---------------- config ---------------- */
const ROOT = __dirname;
const PORT = +(process.env.PORT || 3000);
const HOST = process.env.HOST || '0.0.0.0';
const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(ROOT, 'data'));
const WEB_DIR = path.join(ROOT, 'web');
const UP_DIR = path.join(DATA_DIR, 'uploads');
const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
const PUBLIC_URL = (process.env.PUBLIC_URL || '').replace(/\/$/, '');
const SECURE_COOKIE = /^https:/.test(PUBLIC_URL) || process.env.COOKIE_SECURE === '1' || !!process.env.VERCEL;
const clientIp = (req) => (process.env.VERCEL || process.env.TRUST_PROXY === '1') ? String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.socket.remoteAddress : req.socket.remoteAddress;
const SMTP = process.env.SMTP_HOST ? {
  host: process.env.SMTP_HOST, port: +(process.env.SMTP_PORT || 587),
  user: process.env.SMTP_USER || '', pass: process.env.SMTP_PASS || '',
  from: process.env.SMTP_FROM || process.env.SMTP_USER || 'no-reply@ridemate.local'
} : null;
const IS_VERCEL = !!process.env.VERCEL;
/* Neon on Vercel sets several URLs; the direct (unpooled) one is preferred, the pooled one works too */
/* also accepts the names Vercel makes when the database was connected with a custom prefix, e.g. DATABASE_POSTGRES_URL */
const envEnding = (suffix) => { const k = Object.keys(process.env).find(k => k === suffix || k.endsWith('_' + suffix)); return k ? process.env[k] : ''; };
const DB_URL = process.env.DATABASE_URL_UNPOOLED || process.env.POSTGRES_URL_NON_POOLING || process.env.DATABASE_URL || process.env.POSTGRES_URL || process.env.NEON_DATABASE_URL
  || envEnding('DATABASE_URL_UNPOOLED') || envEnding('POSTGRES_URL_NON_POOLING') || envEnding('POSTGRES_URL') || envEnding('DATABASE_URL') || '';
if (IS_VERCEL && !DB_URL) {
  /* Vercel's disk is wiped between requests, so a real database is required there. */
  const msg = 'RideMate needs a database on Vercel. Open your Vercel project → Storage → Create → Neon (Postgres), connect it to this project, then redeploy.';
  console.error(msg);
  module.exports = (req, res) => { res.writeHead(503, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ error: msg })); };
  module.exports.handler = module.exports;
  return;
}
if (!DB_URL) fs.mkdirSync(UP_DIR, { recursive: true });
const LIVE_POLL = IS_VERCEL || process.env.LIVE_POLL === '1';
const MAX_DOC_MB = +(process.env.MAX_DOC_MB || (IS_VERCEL ? 3 : 6));

/* ---------------- database ---------------- */
const db = DB.open({ url: DB_URL, sqliteFile: path.join(DATA_DIR, 'campuslift.db') });
db.lock(); // one instance runs migrations at a time (Postgres)
db.exec(`CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, email TEXT UNIQUE NOT NULL, pass TEXT NOT NULL, name TEXT NOT NULL,
  phone TEXT DEFAULT '', college TEXT DEFAULT '', course TEXT DEFAULT '', bio TEXT DEFAULT '', dob TEXT DEFAULT '',
  email_verified INTEGER DEFAULT 0, role TEXT DEFAULT 'student', staff_role TEXT DEFAULT '', suspended INTEGER DEFAULT 0, suspend_reason TEXT DEFAULT '',
  driver_status TEXT DEFAULT 'none', driver_note TEXT DEFAULT '', vehicle TEXT DEFAULT '{}', contacts TEXT DEFAULT '[]', prefs TEXT DEFAULT '{}',
  commute TEXT DEFAULT '{}', rating_sum INTEGER DEFAULT 0, rating_count INTEGER DEFAULT 0, created INTEGER NOT NULL, last_seen INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, created INTEGER NOT NULL, ua TEXT DEFAULT '');
CREATE TABLE IF NOT EXISTS codes(email TEXT NOT NULL, purpose TEXT NOT NULL, code TEXT NOT NULL, expires INTEGER NOT NULL, attempts INTEGER DEFAULT 0, PRIMARY KEY(email,purpose));
CREATE TABLE IF NOT EXISTS zones(id INTEGER PRIMARY KEY, name TEXT NOT NULL, area TEXT DEFAULT '', lat REAL, lng REAL, status TEXT DEFAULT 'approved', note TEXT DEFAULT '', created INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS trips(id INTEGER PRIMARY KEY, driver_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, from_text TEXT NOT NULL, to_text TEXT NOT NULL,
  date TEXT NOT NULL, depart TEXT NOT NULL, fare INTEGER NOT NULL, seats INTEGER DEFAULT 1, pins TEXT DEFAULT '[]', notes TEXT DEFAULT '', status TEXT DEFAULT 'open', created INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS bookings(id INTEGER PRIMARY KEY, trip_id INTEGER NOT NULL REFERENCES trips(id) ON DELETE CASCADE, passenger_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  zone_id INTEGER, note TEXT DEFAULT '', status TEXT DEFAULT 'requested', otp TEXT NOT NULL, helmet INTEGER DEFAULT 0, cancel_reason TEXT DEFAULT '', cancelled_by INTEGER,
  paid TEXT DEFAULT 'unpaid', pay_method TEXT DEFAULT '', share_token TEXT, d_loc TEXT, p_loc TEXT, events TEXT DEFAULT '[]', created INTEGER NOT NULL, updated INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS messages(id INTEGER PRIMARY KEY, booking_id INTEGER NOT NULL REFERENCES bookings(id) ON DELETE CASCADE, sender_id INTEGER NOT NULL, body TEXT NOT NULL, created INTEGER NOT NULL, read_by TEXT DEFAULT '[]');
CREATE TABLE IF NOT EXISTS notifications(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, kind TEXT, title TEXT, body TEXT, link TEXT, read INTEGER DEFAULT 0, created INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS ratings(id INTEGER PRIMARY KEY, booking_id INTEGER NOT NULL, from_id INTEGER NOT NULL, to_id INTEGER NOT NULL, stars INTEGER NOT NULL, tags TEXT DEFAULT '[]', comment TEXT DEFAULT '', created INTEGER NOT NULL, UNIQUE(booking_id, from_id));
CREATE TABLE IF NOT EXISTS reports(id INTEGER PRIMARY KEY, reporter_id INTEGER NOT NULL, subject_id INTEGER, booking_id INTEGER, kind TEXT DEFAULT 'report', category TEXT, details TEXT, loc TEXT, status TEXT DEFAULT 'open', staff_note TEXT DEFAULT '', created INTEGER NOT NULL, updated INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS tickets(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, category TEXT, subject TEXT, status TEXT DEFAULT 'open', created INTEGER NOT NULL, updated INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS ticket_msgs(id INTEGER PRIMARY KEY, ticket_id INTEGER NOT NULL REFERENCES tickets(id) ON DELETE CASCADE, author_id INTEGER NOT NULL, staff INTEGER DEFAULT 0, body TEXT NOT NULL, created INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS docs(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, kind TEXT, filename TEXT, mime TEXT, file TEXT, size INTEGER, expiry TEXT DEFAULT '', status TEXT DEFAULT 'submitted', created INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS blocks(user_id INTEGER NOT NULL, blocked_id INTEGER NOT NULL, created INTEGER NOT NULL, PRIMARY KEY(user_id, blocked_id));
CREATE TABLE IF NOT EXISTS audit(id INTEGER PRIMARY KEY, actor_id INTEGER, action TEXT, target TEXT, reason TEXT DEFAULT '', created INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY, value TEXT);
CREATE INDEX IF NOT EXISTS ix_trips_date ON trips(date, status);
CREATE INDEX IF NOT EXISTS ix_book_trip ON bookings(trip_id);
CREATE INDEX IF NOT EXISTS ix_book_pass ON bookings(passenger_id);
CREATE INDEX IF NOT EXISTS ix_msg_book ON messages(booking_id);
CREATE INDEX IF NOT EXISTS ix_notif_user ON notifications(user_id, read);`);

let SET_CACHE = null, SET_AT = 0;
const one = db.one, all = db.all;
const run = (sql, ...a) => { const r = db.run(sql, ...a); if (/\bsettings\b/.test(sql)) SET_CACHE = null; return r; };
const now = () => Date.now();
const J = (s, d) => { try { return s ? JSON.parse(s) : d; } catch { return d; } };

const DEFAULTS = {
  rides_enabled: '1', auto_approve_drivers: '0', fare_cap: '80', rate_per_km: '3', road_factor: '1.3', allowed_domains: '', campus_name: 'VIT-AP University',
  destination: 'VIT-AP University, Amaravati', city: 'Amaravati · Vijayawada', walk_radius: '500', pickup_window: '10', max_pins: '8', emergency_number: '112',
  campus_security: '', women_helpline: '181', require_helmet: '1', map_key: 'lEGXWg5esygkgS2L6Ras'
};
for (const [k, v] of Object.entries(DEFAULTS)) run('INSERT OR IGNORE INTO settings(key,value) VALUES(?,?)', k, v);
/* settings are read on almost every request: keep a 2-second cache (shared by all requests on this instance) */
function S(k) { if (!SET_CACHE || now() - SET_AT > 2000) { SET_CACHE = Object.fromEntries(all('SELECT key, value FROM settings').map(r => [r.key, r.value])); SET_AT = now(); } return k in SET_CACHE ? SET_CACHE[k] : DEFAULTS[k]; }
function settingsChanged() { SET_CACHE = null; }
for (const [t, c] of [['zones', "region TEXT DEFAULT 'Vijayawada'"], ['zones', "kind TEXT DEFAULT 'pickup'"], ['trips', 'route_id INTEGER'], ['trips', 'to_lat REAL'], ['trips', 'to_lng REAL'], ['trips', 'km_manual REAL'],
  ['bookings', 'fare INTEGER'], ['bookings', 'code_tries INTEGER DEFAULT 0'], ['bookings', 'km REAL'], ['docs', 'data TEXT']]) db.addColumn(t, c);
db.exec("CREATE TABLE IF NOT EXISTS rate_hits(key TEXT NOT NULL, at INTEGER NOT NULL)");
db.exec("CREATE INDEX IF NOT EXISTS ix_rate_hits ON rate_hits(key, at)");
db.exec("CREATE TABLE IF NOT EXISTS events(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, data TEXT NOT NULL, created INTEGER NOT NULL)");
db.exec("CREATE INDEX IF NOT EXISTS ix_events_user ON events(user_id, id)");
db.exec("CREATE TABLE IF NOT EXISTS routes(id INTEGER PRIMARY KEY, name TEXT NOT NULL, via TEXT DEFAULT '', stops TEXT DEFAULT '[]', active INTEGER DEFAULT 1, created INTEGER NOT NULL)");
/* Coordinates are approximate starting points — admins can drag-correct them in Staff console → Pickup zones. */
const SEED_ZONES = [
  // [name, area, region, lat, lng, kind]
  ['VIT-AP University — Main Gate', 'Inavolu', 'Amaravati', 16.4965, 80.5000, 'destination'],
  ['Benz Circle bus stop', 'Benz Circle', 'Vijayawada', 16.4999, 80.6560], ['Labbipet library gate', 'Labbipet', 'Vijayawada', 16.5034, 80.6413],
  ['Patamata bus stop', 'Patamata', 'Vijayawada', 16.4936, 80.6636], ['Moghalrajpuram temple parking', 'Moghalrajpuram', 'Vijayawada', 16.5126, 80.6343],
  ['Bus stand (PNBS) — Platform 1 side', 'Krishnalanka', 'Vijayawada', 16.5097, 80.6181], ['Vijayawada Railway Station — east entrance', 'One Town', 'Vijayawada', 16.5179, 80.6196],
  ['Governorpet — Eluru Road junction', 'Governorpet', 'Vijayawada', 16.5150, 80.6290], ['Kanaka Durga temple arch', 'Indrakeeladri', 'Vijayawada', 16.5165, 80.6075],
  ['Prakasam Barrage — Vijayawada end', 'Krishnalanka', 'Vijayawada', 16.5072, 80.6066], ['Machavaram — Siddhartha Nagar', 'Machavaram', 'Vijayawada', 16.5160, 80.6440],
  ['Gunadala — church junction', 'Gunadala', 'Vijayawada', 16.5233, 80.6585], ['Ramavarappadu Ring', 'Ramavarappadu', 'Vijayawada', 16.5310, 80.6720],
  ['Auto Nagar gate', 'Auto Nagar', 'Vijayawada', 16.4990, 80.6790], ['Kanuru — VR Siddhartha college gate', 'Kanuru', 'Vijayawada', 16.4858, 80.6912],
  ['Poranki centre', 'Poranki', 'Vijayawada', 16.4740, 80.7110], ['Bhavanipuram — Swathi theatre', 'Bhavanipuram', 'Vijayawada', 16.5300, 80.5990],
  ['Gollapudi — One Centre', 'Gollapudi', 'Vijayawada', 16.5370, 80.5820],
  ['Tadepalli — barrage south end', 'Tadepalli', 'Amaravati', 16.4990, 80.6040], ['Tadepalli bus stop', 'Tadepalli', 'Amaravati', 16.4810, 80.6020],
  ['Undavalli centre', 'Undavalli', 'Amaravati', 16.4955, 80.5810], ['Penumaka centre', 'Penumaka', 'Amaravati', 16.4870, 80.5650],
  ['Krishnayapalem junction', 'Krishnayapalem', 'Amaravati', 16.4880, 80.5250], ['Mandadam centre', 'Mandadam', 'Amaravati', 16.5100, 80.5070],
  ['Velagapudi — AP Secretariat', 'Velagapudi', 'Amaravati', 16.5180, 80.5100], ['Rayapudi centre', 'Rayapudi', 'Amaravati', 16.5440, 80.5010],
  ['Thullur centre', 'Thullur', 'Amaravati', 16.5290, 80.4560], ['Neerukonda — SRM AP junction', 'Neerukonda', 'Amaravati', 16.4630, 80.5060],
  ['Nidamarru centre', 'Nidamarru', 'Amaravati', 16.4590, 80.5150], ['Kuragallu — Amrita University gate', 'Kuragallu', 'Amaravati', 16.4560, 80.5382],
  ['AIIMS Mangalagiri gate', 'Mangalagiri', 'Mangalagiri', 16.4410, 80.5450], ['Mangalagiri bus stand', 'Mangalagiri', 'Mangalagiri', 16.4310, 80.5660],
  ['Kaza toll plaza', 'Kaza', 'Guntur', 16.3830, 80.5390], ['Pedakakani centre', 'Pedakakani', 'Guntur', 16.3430, 80.4910],
  ['Guntur NTR bus stand', 'Guntur', 'Guntur', 16.2990, 80.4560], ['Tadikonda centre', 'Tadikonda', 'Guntur', 16.4167, 80.4500]
];
const SEED_ROUTES = [
  ['Vijayawada city via Prakasam Barrage', 'Patamata · Benz Circle · PNBS · Barrage · Undavalli', ['Patamata bus stop','Benz Circle bus stop','Bus stand (PNBS) — Platform 1 side','Prakasam Barrage — Vijayawada end','Tadepalli — barrage south end','Undavalli centre','Krishnayapalem junction']],
  ['Railway station & One Town', 'Ramavarappadu · Gunadala · Governorpet · Station · Durga temple', ['Ramavarappadu Ring','Gunadala — church junction','Machavaram — Siddhartha Nagar','Governorpet — Eluru Road junction','Vijayawada Railway Station — east entrance','Kanaka Durga temple arch','Undavalli centre']],
  ['Gollapudi & Bhavanipuram', 'Gollapudi · Bhavanipuram · Durga temple · Barrage · Undavalli', ['Gollapudi — One Centre','Bhavanipuram — Swathi theatre','Kanaka Durga temple arch','Prakasam Barrage — Vijayawada end','Tadepalli — barrage south end','Undavalli centre']],
  ['East Vijayawada (Poranki, Kanuru)', 'Poranki · Kanuru · Auto Nagar · Benz Circle · Labbipet', ['Poranki centre','Kanuru — VR Siddhartha college gate','Auto Nagar gate','Benz Circle bus stop','Labbipet library gate','Prakasam Barrage — Vijayawada end','Undavalli centre']],
  ['Tadepalli & Penumaka', 'Tadepalli · Penumaka · Undavalli · Krishnayapalem', ['Tadepalli bus stop','Tadepalli — barrage south end','Undavalli centre','Penumaka centre','Krishnayapalem junction']],
  ['Mangalagiri & AIIMS', 'Mangalagiri · AIIMS · Kuragallu · Nidamarru · Neerukonda', ['Mangalagiri bus stand','AIIMS Mangalagiri gate','Kuragallu — Amrita University gate','Nidamarru centre','Neerukonda — SRM AP junction']],
  ['Guntur via Kaza', 'Guntur · Pedakakani · Kaza · Mangalagiri · Neerukonda', ['Guntur NTR bus stand','Pedakakani centre','Kaza toll plaza','Mangalagiri bus stand','Kuragallu — Amrita University gate','Neerukonda — SRM AP junction']],
  ['Guntur via Tadikonda', 'Guntur · Tadikonda · Neerukonda', ['Guntur NTR bus stand','Tadikonda centre','Neerukonda — SRM AP junction']],
  ['Capital villages', 'Thullur · Rayapudi · Velagapudi · Mandadam', ['Thullur centre','Rayapudi centre','Velagapudi — AP Secretariat','Mandadam centre']]
];
(function migrate() {
  const ver = +(one("SELECT value FROM settings WHERE key='seed_version'") || { value: 0 }).value;
  if (ver >= 2) { if (ver < 3) { if (!S('map_key')) run("INSERT OR REPLACE INTO settings(key,value) VALUES('map_key',?)", DEFAULTS.map_key); run("INSERT OR REPLACE INTO settings(key,value) VALUES('seed_version','3')"); } return; }
  if (ver < 2) {
    for (const [k, v] of [['campus_name', 'VIT-AP University'], ['destination', 'VIT-AP University, Amaravati'], ['city', 'Amaravati · Vijayawada'], ['max_pins', '8']]) run('INSERT OR REPLACE INTO settings(key,value) VALUES(?,?)', k, v);
    const used = new Set(all('SELECT pins FROM trips').flatMap(t => J(t.pins, [])));
    for (const z of all("SELECT id,name FROM zones WHERE name LIKE 'Andhra Loyola%' OR name LIKE 'KBN College%'")) {
      if (used.has(z.id)) run("UPDATE zones SET status='blocked', note='Not on VIT-AP routes' WHERE id=?", z.id); else run('DELETE FROM zones WHERE id=?', z.id);
    }
    for (const [name, area, region, lat, lng, kind] of SEED_ZONES) {
      const ex = one('SELECT id FROM zones WHERE name=?', name);
      if (ex) run('UPDATE zones SET region=?, kind=?, lat=COALESCE(lat,?), lng=COALESCE(lng,?) WHERE id=?', region, kind || 'pickup', lat, lng, ex.id);
      else run('INSERT INTO zones(name,area,region,lat,lng,status,kind,created) VALUES(?,?,?,?,?,?,?,?)', name, area, region, lat, lng, 'approved', kind || 'pickup', now());
    }
    if (one("SELECT id FROM zones WHERE name='Gunadamba Centre'")) run("UPDATE zones SET region='Vijayawada' WHERE name='Gunadamba Centre'");
    if (!one('SELECT id FROM routes LIMIT 1')) for (const [name, via, stops] of SEED_ROUTES) {
      const ids = stops.map(n => (one('SELECT id FROM zones WHERE name=?', n) || {}).id).filter(Boolean);
      run('INSERT INTO routes(name,via,stops,created) VALUES(?,?,?,?)', name, via, JSON.stringify(ids), now());
    }
  }
  if (!S('map_key')) run("INSERT OR REPLACE INTO settings(key,value) VALUES('map_key',?)", DEFAULTS.map_key);
  run("INSERT OR REPLACE INTO settings(key,value) VALUES('seed_version','3')");
})();
/* ---------------- ownership: exactly one owner, staff only by the owner ---------------- */
function ownerId() { const r = one("SELECT value FROM settings WHERE key='owner_id'"); return r ? +r.value : 0; }
function setOwner(id) { run("INSERT OR REPLACE INTO settings(key,value) VALUES('owner_id',?)", String(id)); run("UPDATE users SET role='admin', staff_role='owner', suspended=0 WHERE id=?", id); }
(function ownerMigrate() {
  // ADMIN_EMAIL (set on the server only) always wins: it moves ownership to that account if it exists.
  const pinned = ADMIN_EMAIL && one('SELECT id FROM users WHERE email=?', ADMIN_EMAIL);
  if (pinned && pinned.id !== ownerId()) { const prev = ownerId(); if (prev) run("UPDATE users SET role='student', staff_role='' WHERE id=?", prev); setOwner(pinned.id); run("UPDATE users SET staff_role='staff' WHERE role='admin' AND id<>?", pinned.id); return; }
  if (ownerId() && one('SELECT id FROM users WHERE id=?', ownerId())) { run("UPDATE users SET staff_role='staff' WHERE role='admin' AND id<>?", ownerId()); return; }
  const o = (ADMIN_EMAIL && one('SELECT id FROM users WHERE email=?', ADMIN_EMAIL)) || one("SELECT id FROM users WHERE role='admin' ORDER BY id LIMIT 1");
  if (o) { setOwner(o.id); run("UPDATE users SET staff_role='staff' WHERE role='admin' AND id<>?", o.id); }
})();
db.unlock(); settingsChanged();
const isOwner = (u) => !!u && u.id === ownerId();
function destZone() { return one("SELECT * FROM zones WHERE kind='destination' ORDER BY id LIMIT 1"); }
/* ---------------- fares: ₹ per km, cash only ---------------- */
const KNOWN_PLACES = [ // [display name, lat, lng, match keywords]
  ['VIT-AP University, Amaravati', 16.4965, 80.5000, ['vit']], ['SRM University AP, Neerukonda', 16.4636, 80.5068, ['srm']],
  ['Amrita University, Kuragallu', 16.4560, 80.5382, ['amrita']], ['KL University, Vaddeswaram', 16.4414, 80.6216, ['kl univ', 'klu', 'vaddeswaram', 'k l univ']],
  ['AIIMS Mangalagiri', 16.4410, 80.5450, ['aiims']], ['AP Secretariat, Velagapudi', 16.5180, 80.5100, ['secretariat', 'velagapudi']],
  ['Vijayawada Railway Station', 16.5179, 80.6196, ['railway station', 'vijayawada station', 'vja station']], ['PNBS Bus Stand, Vijayawada', 16.5097, 80.6181, ['pnbs', 'bus stand vijayawada', 'vijayawada bus stand']],
  ['Benz Circle, Vijayawada', 16.4999, 80.6560, ['benz']], ['Guntur Bus Stand', 16.2990, 80.4560, ['guntur']], ['Mangalagiri', 16.4310, 80.5660, ['mangalagiri']]
];
function placeCoords(text) {
  const q = String(text || '').toLowerCase().trim(); if (!q) return null;
  const zs = all("SELECT name, lat, lng FROM zones WHERE status='approved' AND lat IS NOT NULL");
  let z = zs.find(z => z.name.toLowerCase() === q); if (z) return { lat: z.lat, lng: z.lng };
  for (const [, lat, lng, keys] of KNOWN_PLACES) if (keys.some(k => q.includes(k))) return { lat, lng };
  z = zs.find(z => q.includes(z.name.toLowerCase()) || z.name.toLowerCase().includes(q)); if (z && q.length > 4) return { lat: z.lat, lng: z.lng };
  return null;
}
function km(a, b) { const R = 6371, r = Math.PI / 180; const dLa = (b.lat - a.lat) * r, dLo = (b.lng - a.lng) * r; const h = Math.sin(dLa / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLo / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); }
/* paise-safe: work in tenths of a km so 21.6 × 3 never becomes 64.8000001 */
function fareOf(kmv) { const rate = Math.max(0, +S('rate_per_km') || 3); const tenths = Math.round(kmv * 10); return Math.ceil((tenths * Math.round(rate * 100)) / 1000); }
function pinFare(t, z) {
  let d = null;
  if (t.to_lat != null && z && z.lat != null) d = km(z, { lat: t.to_lat, lng: t.to_lng }) * (+S('road_factor') || 1.3);
  else if (t.km_manual) d = t.km_manual;
  if (d == null) return { km: null, fare: t.fare };
  d = Math.max(1, Math.round(d * 10) / 10);
  return { km: d, fare: fareOf(d) };
}
function routesOut() { const zm = zoneMap(); return all('SELECT * FROM routes WHERE active=1 ORDER BY id').map(r => ({ id: r.id, name: r.name, via: r.via, stops: J(r.stops, []).filter(id => zm[id] && zm[id].status === 'approved') })); }

/* ---------------- helpers ---------------- */
function hashPass(pw, salt) { salt = salt || crypto.randomBytes(16).toString('hex'); return salt + ':' + crypto.scryptSync(pw, salt, 64).toString('hex'); }
function checkPass(pw, stored) { const [salt, h] = String(stored).split(':'); if (!salt || !h) return false; const a = Buffer.from(h, 'hex'), b = crypto.scryptSync(pw, salt, 64); return a.length === b.length && crypto.timingSafeEqual(a, b); }
const code6 = () => String(crypto.randomInt(0, 1000000)).padStart(6, '0');
const code4 = () => String(crypto.randomInt(0, 10000)).padStart(4, '0');
const tok = (n = 32) => crypto.randomBytes(n).toString('base64url');
const initials = (n) => String(n || '?').trim().split(/\s+/).map(x => x[0]).slice(0, 2).join('').toUpperCase();
const firstName = (n) => String(n || '').trim().split(/\s+/)[0] || 'Student';
const shortName = (n) => { const p = String(n || '').trim().split(/\s+/); return p.length > 1 ? p[0] + ' ' + p[p.length - 1][0] + '.' : (p[0] || 'Student'); };
const clean = (s, max = 500) => String(s == null ? '' : s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, max);
const emailOk = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
function domainAllowed(email) {
  const list = S('allowed_domains').split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
  if (!list.length) return true; const d = email.split('@')[1] || '';
  return list.some(x => d === x || d.endsWith('.' + x));
}
function tripTime(t) { return localMs(t.date, t.depart); }
function audit(actor, action, target, reason) { run('INSERT INTO audit(actor_id,action,target,reason,created) VALUES(?,?,?,?,?)', actor || null, action, String(target || ''), reason || '', now()); }
class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
const fail = (s, m) => { throw new HttpError(s, m); };

/* ---------------- live events (SSE) ---------------- */
const streams = new Map(); // userId -> Set(res)
let evPrune = 0;
function push(userId, data) {
  if (LIVE_POLL) { run('INSERT INTO events(user_id,data,created) VALUES(?,?,?)', userId, JSON.stringify(data), now()); if (now() - evPrune > 60000) { evPrune = now(); run('DELETE FROM events WHERE created<?', now() - 15 * 60000); } return; }
  const set = streams.get(userId); if (!set) return; const line = 'data: ' + JSON.stringify(data) + '\n\n'; for (const r of set) { try { r.write(line); } catch {} } }
function pushAdmins(data) { for (const a of all("SELECT id FROM users WHERE role='admin'")) push(a.id, Object.assign({ admin: true }, data)); }
function notify(userId, kind, title, body, link) {
  run('INSERT INTO notifications(user_id,kind,title,body,link,created) VALUES(?,?,?,?,?,?)', userId, kind, title, body || '', link || '', now());
  push(userId, { type: 'refresh', toast: title });
}
setInterval(() => { for (const set of streams.values()) for (const r of set) { try { r.write(': ping\n\n'); } catch {} } }, 25000).unref();

/* ---------------- mail (minimal SMTP client) ---------------- */
function sendMail(to, subject, text) {
  if (!SMTP) { console.log(`\n[mail disabled] To: ${to}\nSubject: ${subject}\n${text}\n`); return Promise.resolve(false); }
  return new Promise((resolve) => {
    let sock, buf = '', step = 0, done = false;
    const finish = (ok, err) => { if (done) return; done = true; try { sock.end(); } catch {} if (!ok) console.error('[mail] failed:', err); resolve(ok); };
    const lines = [];
    const send = (s) => sock.write(s + '\r\n');
    const body = [`From: RideMate <${SMTP.from}>`, `To: <${to}>`, `Subject: ${subject}`, 'MIME-Version: 1.0', 'Content-Type: text/plain; charset=utf-8', `Date: ${new Date().toUTCString()}`, `Message-ID: <${tok(12)}@campuslift>`, '', text.replace(/^\./gm, '..'), '.'].join('\r\n');
    const seq = [];
    const onLine = (code, last) => {
      if (!last) return;
      if (code >= 400) return finish(false, 'SMTP ' + code + ' ' + lines.join(' | '));
      const nextCmd = seq.shift(); lines.length = 0;
      if (nextCmd === undefined) return finish(true);
      if (typeof nextCmd === 'function') nextCmd(); else send(nextCmd);
    };
    const attach = (s) => {
      s.setEncoding('utf8'); s.setTimeout(20000, () => finish(false, 'timeout'));
      s.on('error', (e) => finish(false, e.message));
      s.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\r\n')) >= 0) { const l = buf.slice(0, i); buf = buf.slice(i + 2); lines.push(l); onLine(+l.slice(0, 3), l[3] !== '-'); } });
    };
    const authSeq = SMTP.user ? ['AUTH LOGIN', Buffer.from(SMTP.user).toString('base64'), Buffer.from(SMTP.pass).toString('base64')] : [];
    const mailSeq = [`MAIL FROM:<${SMTP.from}>`, `RCPT TO:<${to}>`, 'DATA', body, 'QUIT'];
    if (SMTP.port === 465) {
      sock = tls.connect({ host: SMTP.host, port: 465, servername: SMTP.host }); attach(sock);
      seq.push('EHLO campuslift', ...authSeq, ...mailSeq);
    } else {
      sock = net.connect({ host: SMTP.host, port: SMTP.port }); attach(sock);
      seq.push('EHLO campuslift', 'STARTTLS', () => {
        sock.removeAllListeners('data'); const plain = sock;
        sock = tls.connect({ socket: plain, servername: SMTP.host }, () => send('EHLO campuslift')); attach(sock);
      }, ...authSeq, ...mailSeq);
    }
  });
}

/* ---------------- request plumbing ---------------- */
function readBody(req, limit = 9e6) {
  return new Promise((resolve, reject) => {
    if (req.readableEnded) { const b = req.body; return resolve(b && typeof b === 'object' && !Buffer.isBuffer(b) ? b : (() => { try { return JSON.parse(String(b || '{}')); } catch { return {}; } })()); }
    let size = 0; const chunks = [];
    req.on('data', (c) => { size += c.length; if (size > limit) { reject(new HttpError(413, 'That upload is too large (max 8 MB).')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => { const s = Buffer.concat(chunks).toString('utf8'); if (!s) return resolve({}); try { resolve(JSON.parse(s)); } catch { reject(new HttpError(400, 'Invalid JSON')); } });
    req.on('error', reject);
  });
}
function cookies(req) { const o = {}; (req.headers.cookie || '').split(';').forEach(p => { const i = p.indexOf('='); if (i > 0) o[p.slice(0, i).trim()] = decodeURIComponent(p.slice(i + 1).trim()); }); return o; }
function sendJSON(res, status, obj, headers) { const s = JSON.stringify(obj); res.writeHead(status, Object.assign({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }, headers || {})); res.end(s); }
function setSession(res, token) { res.setHeader('Set-Cookie', `cl_sid=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${60 * 60 * 24 * 60}${SECURE_COOKIE ? '; Secure' : ''}`); }
function clearSession(res) { res.setHeader('Set-Cookie', `cl_sid=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${SECURE_COOKIE ? '; Secure' : ''}`); }
function userFrom(req) {
  const t = cookies(req).cl_sid; if (!t) return null;
  const s = one('SELECT user_id FROM sessions WHERE token=?', t); if (!s) return null;
  const u = one('SELECT * FROM users WHERE id=?', s.user_id); if (!u) return null;
  if (now() - (u.last_seen || 0) > 60000) run('UPDATE users SET last_seen=? WHERE id=?', now(), u.id);
  u._token = t; return u;
}
function startSession(res, userId, req) { const t = tok(); run('INSERT INTO sessions(token,user_id,created,ua) VALUES(?,?,?,?)', t, userId, now(), clean(req.headers['user-agent'], 200)); setSession(res, t); }
/* attempt limits live in the database, so every server copy (Vercel runs several) shares the same count */
let ratePrune = 0;
function limit(key, n, ms) {
  const t = now(); key = String(key).slice(0, 160);
  if (one('SELECT COUNT(*) c FROM rate_hits WHERE key=? AND at>?', key, t - ms).c >= n) fail(429, 'Too many attempts. Please wait a few minutes and try again.');
  run('INSERT INTO rate_hits(key,at) VALUES(?,?)', key, t);
  if (t - ratePrune > 600000) { ratePrune = t; run('DELETE FROM rate_hits WHERE at<?', t - 86400000); }
}

/* ---------------- public projections ---------------- */
function publicUser(u) {
  if (!u) return null;
  const v = J(u.vehicle, {});
  return { id: u.id, name: shortName(u.name), first: firstName(u.name), initials: initials(u.name), college: u.college, verified: !!u.email_verified,
    driver: u.driver_status === 'approved', rating: u.rating_count ? Math.round(u.rating_sum / u.rating_count * 10) / 10 : null, ratings: u.rating_count,
    rides: one("SELECT COUNT(*) c FROM bookings b JOIN trips t ON t.id=b.trip_id WHERE b.status='completed' AND (b.passenger_id=? OR t.driver_id=?)", u.id, u.id).c,
    vehicle: v.model ? { model: v.model, color: v.color, type: v.type, plateLast: String(v.plate || '').replace(/\s/g, '').slice(-4) } : null,
    memberSince: u.created };
}
function zoneMap() { const m = {}; for (const z of all('SELECT * FROM zones')) m[z.id] = z; return m; }
function selfUser(u) {
  return { id: u.id, email: u.email, name: u.name, first: firstName(u.name), initials: initials(u.name), phone: u.phone, college: u.college, course: u.course, bio: u.bio, dob: u.dob,
    emailVerified: !!u.email_verified, role: u.role, staffRole: u.role === 'admin' ? (u.id === ownerId() ? 'owner' : 'staff') : '', isOwner: u.id === ownerId(), driverStatus: u.driver_status, driverNote: u.driver_note,
    vehicle: J(u.vehicle, {}), contacts: J(u.contacts, []), prefs: J(u.prefs, {}), commute: J(u.commute, {}),
    rating: u.rating_count ? Math.round(u.rating_sum / u.rating_count * 10) / 10 : null, ratings: u.rating_count, created: u.created, suspended: !!u.suspended };
}
function bookingView(b, viewer, zm) {
  const t = one('SELECT * FROM trips WHERE id=?', b.trip_id);
  const isDriver = t.driver_id === viewer.id;
  const otherId = isDriver ? b.passenger_id : t.driver_id;
  const other = publicUser(one('SELECT * FROM users WHERE id=?', otherId));
  const z = zm[b.zone_id] || null;
  const start = tripTime(t), win = +S('pickup_window') * 60000;
  const live = ['arrived', 'riding'].includes(b.status) || (b.status === 'accepted' && now() >= start - win && now() < start + 3 * 3600000);
  const myRating = one('SELECT stars FROM ratings WHERE booking_id=? AND from_id=?', b.id, viewer.id);
  const unread = all('SELECT read_by,sender_id FROM messages WHERE booking_id=?', b.id).filter(m => m.sender_id !== viewer.id && !J(m.read_by, []).includes(viewer.id)).length;
  const last = one('SELECT body,created,sender_id FROM messages WHERE booking_id=? ORDER BY id DESC LIMIT 1', b.id);
  const drow = one('SELECT vehicle, prefs FROM users WHERE id=?', t.driver_id) || {};
  const ownV = J(drow.vehicle, {});
  return {
    id: b.id, tripId: t.id, role: isDriver ? 'driver' : 'passenger', status: b.status, created: b.created, updated: b.updated,
    from: t.from_text, to: t.to_text, date: t.date, depart: t.depart, start, fare: b.fare != null ? b.fare : t.fare, km: b.km, notes: t.notes, tripStatus: t.status,
    pickup: z ? { id: z.id, name: z.name, area: z.area, lat: z.lat, lng: z.lng } : null, note: b.note,
    other, otherId,
    plate: (b.status !== 'requested' && !isDriver) ? (ownV.plate || '') : '',
    vehicle: ownV.model ? (ownV.model + (ownV.color ? ' · ' + ownV.color : '')) : '',
    otp: (!isDriver && ['requested', 'accepted', 'arrived'].includes(b.status)) ? b.otp : null, codeOk: ['accepted', 'arrived', 'riding', 'completed'].includes(b.status),
    helmet: !!b.helmet, paid: b.paid, payMethod: b.pay_method, cancelReason: b.cancel_reason, cancelledBy: b.cancelled_by,
    live, otherLoc: live ? J(isDriver ? b.p_loc : b.d_loc, null) : null, myLoc: live ? J(isDriver ? b.d_loc : b.p_loc, null) : null,
    shareToken: (!isDriver && b.share_token && ['accepted', 'arrived', 'riding'].includes(b.status)) ? b.share_token : null,
    rated: !!myRating, events: J(b.events, []), unread, lastMsg: last ? { body: last.body, created: last.created, mine: last.sender_id === viewer.id } : null,
    chatOpen: ['requested', 'accepted', 'arrived', 'riding'].includes(b.status) || (b.status === 'completed' && now() - b.updated < 24 * 3600000)
  };
}
function stateFor(u) {
  const zm = zoneMap();
  const asPassenger = all('SELECT * FROM bookings WHERE passenger_id=? ORDER BY id DESC LIMIT 200', u.id);
  const asDriver = all('SELECT b.* FROM bookings b JOIN trips t ON t.id=b.trip_id WHERE t.driver_id=? ORDER BY b.id DESC LIMIT 300', u.id);
  const bookings = asPassenger.concat(asDriver).map(b => bookingView(b, u, zm));
  const trips = all('SELECT * FROM trips WHERE driver_id=? ORDER BY date DESC, depart DESC LIMIT 100', u.id).map(t => tripOut(t, zm, u));
  const notifs = all('SELECT * FROM notifications WHERE user_id=? ORDER BY id DESC LIMIT 60', u.id).map(n => ({ id: n.id, kind: n.kind, title: n.title, body: n.body, link: n.link, read: !!n.read, created: n.created }));
  const reports = all('SELECT * FROM reports WHERE reporter_id=? ORDER BY id DESC LIMIT 50', u.id).map(r => ({ id: r.id, kind: r.kind, category: r.category, details: r.details, status: r.status, staffNote: r.staff_note, created: r.created, updated: r.updated, bookingId: r.booking_id }));
  const tickets = all('SELECT * FROM tickets WHERE user_id=? ORDER BY updated DESC LIMIT 50', u.id).map(t => ({ id: t.id, category: t.category, subject: t.subject, status: t.status, created: t.created, updated: t.updated,
    msgs: all('SELECT * FROM ticket_msgs WHERE ticket_id=? ORDER BY id', t.id).map(m => ({ body: m.body, staff: !!m.staff, created: m.created })) }));
  const docs = all('SELECT id,kind,filename,size,expiry,status,created FROM docs WHERE user_id=? ORDER BY id DESC', u.id);
  const blocked = all('SELECT b.blocked_id id, u.name FROM blocks b JOIN users u ON u.id=b.blocked_id WHERE b.user_id=?', u.id).map(x => ({ id: x.id, name: shortName(x.name) }));
  return {
    me: selfUser(u), settings: publicSettings(), zones: Object.values(zm).filter(z => z.status === 'approved').map(z => ({ id: z.id, name: z.name, area: z.area, region: z.region || 'Vijayawada', lat: z.lat, lng: z.lng })),
    destination: (()=>{ const d = destZone(); return d ? { id: d.id, name: S('destination'), lat: d.lat, lng: d.lng } : { name: S('destination') }; })(), routes: routesOut(),
    blockedZones: Object.values(zm).filter(z => z.status === 'blocked').map(z => ({ id: z.id, name: z.name, note: z.note })),
    bookings, trips, notifications: notifs, reports, tickets, docs, blocked, serverTime: now()
  };
}
function tripOut(t, zm, viewer) {
  const pins = J(t.pins, []).map(id => zm[id]).filter(Boolean).map(z => Object.assign({ id: z.id, name: z.name, area: z.area, lat: z.lat, lng: z.lng }, pinFare(t, z)));
  const pf = pins.map(p => p.fare).filter(x => x != null);
  const bk = all('SELECT status FROM bookings WHERE trip_id=?', t.id);
  const taken = bk.filter(b => ['accepted', 'arrived', 'riding', 'completed'].includes(b.status)).length;
  const d = one('SELECT * FROM users WHERE id=?', t.driver_id);
  const o = { id: t.id, from: t.from_text, to: t.to_text, date: t.date, depart: t.depart, start: tripTime(t), fare: pf.length ? Math.min(...pf) : t.fare, fareMax: pf.length ? Math.max(...pf) : t.fare, seats: t.seats, seatsLeft: Math.max(0, t.seats - taken),
    pins, notes: t.notes, status: t.status, route: t.route_id ? ((one('SELECT name FROM routes WHERE id=?', t.route_id) || {}).name || '') : '', pending: bk.filter(b => b.status === 'requested').length, created: t.created, driver: publicUser(d) };
  if (viewer) { const mine = one("SELECT id,status FROM bookings WHERE trip_id=? AND passenger_id=? AND status NOT IN ('declined','cancelled') ORDER BY id DESC", t.id, viewer.id); o.myBooking = mine || null; }
  return o;
}
function publicSettings() {
  return { ridesEnabled: S('rides_enabled') === '1', farecap: +S('fare_cap'), campus: S('campus_name'), city: S('city'), walkRadius: +S('walk_radius'),
    pickupWindow: +S('pickup_window'), maxPins: +S('max_pins'), emergency: S('emergency_number'), campusSecurity: S('campus_security'), womenHelpline: S('women_helpline'),
    requireHelmet: S('require_helmet') === '1', livePoll: LIVE_POLL, maxDocMB: MAX_DOC_MB, destination: S('destination'), ratePerKm: +S('rate_per_km') || 3, roadFactor: +S('road_factor') || 1.3, places: KNOWN_PLACES.map(p => ({ name: p[0], lat: p[1], lng: p[2], keys: p[3] })), mapKey: process.env.MAPTILER_KEY || S('map_key'), allowedDomains: S('allowed_domains'), smtp: !!SMTP, autoApprove: S('auto_approve_drivers') === '1' };
}

/* ---------------- booking helpers ---------------- */
function getBooking(id, u, need) {
  const b = one('SELECT * FROM bookings WHERE id=?', +id); if (!b) fail(404, 'Ride not found');
  const t = one('SELECT * FROM trips WHERE id=?', b.trip_id);
  const role = t.driver_id === u.id ? 'driver' : b.passenger_id === u.id ? 'passenger' : null;
  if (!role && u.role !== 'admin') fail(403, 'Not your ride');
  if (need && role !== need) fail(403, 'Only the ' + need + ' can do that');
  return { b, t, role, otherId: role === 'driver' ? b.passenger_id : t.driver_id };
}
function bookEvent(b, label) { const ev = J(b.events, []); ev.push({ label, at: now() }); run('UPDATE bookings SET events=?, updated=? WHERE id=?', JSON.stringify(ev), now(), b.id); }
function setStatus(b, status, label) { run('UPDATE bookings SET status=?, updated=? WHERE id=?', status, now(), b.id); bookEvent(b, label); }
function refreshPair(b, t) { push(b.passenger_id, { type: 'refresh', booking: b.id }); push(t.driver_id, { type: 'refresh', booking: b.id }); }
function needRides() { if (S('rides_enabled') !== '1') fail(423, 'Ride operations are paused by campus admins right now. Please try again later.'); }
function blockedBetween(a, b) { return !!one('SELECT 1 FROM blocks WHERE (user_id=? AND blocked_id=?) OR (user_id=? AND blocked_id=?)', a, b, b, a); }

function matchCommuters(t) {
  const day = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][new Date(t.date + 'T12:00:00Z').getUTCDay()];
  const users = all("SELECT id, commute FROM users WHERE id<>? AND suspended=0", t.driver_id);
  const norm = (s) => String(s || '').toLowerCase();
  for (const u of users) {
    const c = J(u.commute, {}); if (!c.active || c.notify === false) continue;
    if (!(c.days || []).includes(day)) continue;
    const words = (x) => norm(x).split(/[^a-z0-9]+/).filter(w => w.length > 3);
    const hit = (a, b) => { const wa = words(a); return wa.length && wa.some(w => norm(b).includes(w)); };
    const pinNames = J(t.pins, []).map(id => (one('SELECT name FROM zones WHERE id=?', id) || {}).name).join(' ');
    if (!(hit(c.from, t.from_text + ' ' + pinNames) || hit(c.to, t.to_text))) continue;
    if (c.start && t.depart < c.start) continue; if (c.end && t.depart > c.end) continue;
    if (blockedBetween(u.id, t.driver_id)) continue;
    notify(u.id, 'commute', 'A ride matches your commute', `${t.depart} on ${t.date}: ${t.from_text} → ${t.to_text} · ₹${S('rate_per_km')}/km, cash`, '/find?trip=' + t.id);
  }
}

/* ---------------- routes ---------------- */
const routes = [];
const R = (method, pattern, fn, opts) => routes.push({ method, re: new RegExp('^' + pattern.replace(/:(\w+)/g, '(?<$1>[^/]+)') + '$'), fn, opts: opts || {} });

/* auth */
R('GET', '/api/me', ({ u }) => ({ user: u ? selfUser(u) : null, settings: publicSettings() }), { public: true });
R('POST', '/api/auth/signup', async ({ body, req, res }) => {
  limit('signup:' + clientIp(req), 8, 3600e3);
  const email = clean(body.email, 120).toLowerCase(), name = clean(body.name, 80), pw = String(body.password || '');
  if (!name || name.length < 2) fail(400, 'Please enter your full name.');
  if (!emailOk(email)) fail(400, 'Please enter a valid email address.');
  if (!domainAllowed(email)) fail(400, 'Please use your college email address (' + S('allowed_domains') + ').');
  if (pw.length < 8) fail(400, 'Use a password with at least 8 characters.');
  if (!body.adult) fail(400, 'RideMate is only for students aged 18 or over.');
  if (!body.agree) fail(400, 'Please accept the Terms and Community Guidelines.');
  if (one('SELECT id FROM users WHERE email=?', email)) fail(409, 'An account with this email already exists. Try signing in.');
  const first = !one('SELECT id FROM users LIMIT 1');
  const claimOwner = !ownerId() && (ADMIN_EMAIL ? email === ADMIN_EMAIL : first);
  const role = 'student';
  const r = run('INSERT INTO users(email,pass,name,phone,college,course,dob,role,email_verified,created) VALUES(?,?,?,?,?,?,?,?,?,?)',
    email, hashPass(pw), name, clean(body.phone, 30), clean(body.college, 120) || S('campus_name'), clean(body.course, 120), clean(body.dob, 20), role, SMTP ? 0 : 0, now());
  if (claimOwner) setOwner(r.lastInsertRowid);
  audit(r.lastInsertRowid, 'signup', email, claimOwner ? 'owner account (full control)' : '');
  pushAdmins({ type: 'refresh' });
  if (SMTP) { const c = code6(); run('INSERT OR REPLACE INTO codes(email,purpose,code,expires) VALUES(?,?,?,?)', email, 'verify', c, now() + 15 * 60e3); await sendMail(email, 'Your RideMate code: ' + c, `Hi ${firstName(name)},\n\nYour RideMate verification code is ${c}. It expires in 15 minutes.\n\nIf you did not sign up, ignore this email.`); return { needVerify: true, email }; }
  startSession(res, r.lastInsertRowid, req);
  return { ok: true };
}, { public: true });
R('POST', '/api/auth/verify', ({ body, req, res, u }) => {
  const email = clean(body.email, 120).toLowerCase() || (u && u.email); limit('verify:' + email, 8, 900e3);
  const c = one("SELECT * FROM codes WHERE email=? AND purpose='verify'", email);
  if (!c || c.expires < now()) fail(400, 'That code has expired. Request a new one.');
  if (c.code !== String(body.code || '').trim()) { run("UPDATE codes SET attempts=attempts+1 WHERE email=? AND purpose='verify'", email); fail(400, 'That code is not right. Check the latest email and try again.'); }
  run("DELETE FROM codes WHERE email=? AND purpose='verify'", email);
  const user = one('SELECT id FROM users WHERE email=?', email); if (!user) fail(404, 'Account not found');
  run('UPDATE users SET email_verified=1 WHERE id=?', user.id);
  if (!u) startSession(res, user.id, req);
  return { ok: true };
}, { public: true });
R('POST', '/api/auth/resend', async ({ body, u }) => {
  const email = clean(body.email, 120).toLowerCase() || (u && u.email); if (!SMTP) fail(400, 'Email sending is not configured on this server.');
  limit('resend:' + email, 4, 900e3); const user = one('SELECT name FROM users WHERE email=?', email); if (!user) return { ok: true };
  const c = code6(); run('INSERT OR REPLACE INTO codes(email,purpose,code,expires) VALUES(?,?,?,?)', email, 'verify', c, now() + 15 * 60e3);
  await sendMail(email, 'Your RideMate code: ' + c, `Your RideMate verification code is ${c}. It expires in 15 minutes.`); return { ok: true };
}, { public: true });
R('POST', '/api/auth/login', ({ body, req, res }) => {
  const email = clean(body.email, 120).toLowerCase(); limit('login:' + email, 10, 900e3); limit('loginip:' + clientIp(req), 40, 900e3);
  const u = one('SELECT * FROM users WHERE email=?', email);
  if (!u || !checkPass(String(body.password || ''), u.pass)) fail(401, 'Email or password is incorrect.');
  if (u.suspended) fail(403, 'This account is suspended' + (u.suspend_reason ? ': ' + u.suspend_reason : '.') + ' Contact campus support.');
  if (SMTP && !u.email_verified && u.id !== ownerId()) { // the owner can never be locked out by email settings
    const c = code6(); run('INSERT OR REPLACE INTO codes(email,purpose,code,expires) VALUES(?,?,?,?)', email, 'verify', c, now() + 15 * 60e3);
    sendMail(email, 'Your RideMate code: ' + c, `Your RideMate verification code is ${c}.`); return { needVerify: true, email };
  }
  startSession(res, u.id, req); return { ok: true };
}, { public: true });
R('POST', '/api/auth/logout', ({ u, res }) => { if (u) run('DELETE FROM sessions WHERE token=?', u._token); clearSession(res); return { ok: true }; }, { public: true });
R('POST', '/api/auth/forgot', async ({ body }) => {
  const email = clean(body.email, 120).toLowerCase(); limit('forgot:' + email, 4, 3600e3);
  if (!SMTP) fail(400, 'Password reset by email is not set up on this server. Ask a campus admin to reset your password from the admin console.');
  const u = one('SELECT id FROM users WHERE email=?', email);
  if (u) { const c = code6(); run('INSERT OR REPLACE INTO codes(email,purpose,code,expires) VALUES(?,?,?,?)', email, 'reset', c, now() + 15 * 60e3); await sendMail(email, 'Reset your RideMate password', `Your password reset code is ${c}. It expires in 15 minutes.`); }
  return { ok: true };
}, { public: true });
R('POST', '/api/auth/reset', ({ body, req, res }) => {
  const email = clean(body.email, 120).toLowerCase(); limit('reset:' + email, 8, 900e3);
  const c = one("SELECT * FROM codes WHERE email=? AND purpose='reset'", email);
  if (!c || c.expires < now() || c.code !== String(body.code || '').trim()) fail(400, 'That code is not valid or has expired.');
  if (String(body.password || '').length < 8) fail(400, 'Use at least 8 characters.');
  const u = one('SELECT id FROM users WHERE email=?', email); run('UPDATE users SET pass=?, email_verified=1 WHERE id=?', hashPass(body.password), u.id);
  run('DELETE FROM sessions WHERE user_id=?', u.id); run("DELETE FROM codes WHERE email=? AND purpose='reset'", email); startSession(res, u.id, req); return { ok: true };
}, { public: true });

/* state + profile */
R('GET', '/api/state', ({ u }) => stateFor(u));
R('POST', '/api/profile', ({ u, body }) => {
  const name = clean(body.name, 80); if (name.length < 2) fail(400, 'Please enter your name.');
  run('UPDATE users SET name=?, phone=?, college=?, course=?, bio=?, dob=? WHERE id=?', name, clean(body.phone, 30), clean(body.college, 120), clean(body.course, 120), clean(body.bio, 300), clean(body.dob, 20), u.id);
  return { ok: true };
});
R('POST', '/api/password', ({ u, body }) => {
  if (!checkPass(String(body.old || ''), u.pass)) fail(400, 'Your current password is not right.');
  if (String(body.password || '').length < 8) fail(400, 'Use at least 8 characters.');
  run('UPDATE users SET pass=? WHERE id=?', hashPass(body.password), u.id); run('DELETE FROM sessions WHERE user_id=? AND token<>?', u.id, u._token); return { ok: true };
});
R('POST', '/api/contacts', ({ u, body }) => {
  const list = (Array.isArray(body.contacts) ? body.contacts : []).slice(0, 5).map((c, i) => ({ id: clean(c.id, 20) || tok(4), name: clean(c.name, 60), relation: clean(c.relation, 40), phone: clean(c.phone, 30), primary: i === 0 ? true : !!c.primary }))
    .filter(c => c.name && c.phone);
  run('UPDATE users SET contacts=? WHERE id=?', JSON.stringify(list), u.id); return { ok: true };
});
R('POST', '/api/prefs', ({ u, body }) => { const p = Object.assign(J(u.prefs, {}), body.prefs || {}); run('UPDATE users SET prefs=? WHERE id=?', JSON.stringify(p).slice(0, 4000), u.id); return { ok: true }; });
R('POST', '/api/commute', ({ u, body }) => {
  const c = body.commute || {}; const days = (c.days || []).filter(d => ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].includes(d));
  const v = { active: !!c.active, from: clean(c.from, 120), to: clean(c.to, 120), days, start: clean(c.start, 5), end: clean(c.end, 5), notify: c.notify !== false, skip: (c.skip || []).slice(0, 30).map(x => clean(x, 10)) };
  run('UPDATE users SET commute=? WHERE id=?', JSON.stringify(v), u.id); return { ok: true };
});
R('POST', '/api/vehicle', ({ u, body }) => {
  const v = { type: clean(body.type, 20) || 'bike', model: clean(body.model, 60), color: clean(body.color, 30), plate: clean(body.plate, 20).toUpperCase(), helmets: Math.min(2, Math.max(0, +body.helmets || 0)) };
  if (!v.model || !v.plate) fail(400, 'Enter the vehicle model and number plate.');
  run('UPDATE users SET vehicle=? WHERE id=?', JSON.stringify(v), u.id); return { ok: true };
});
R('POST', '/api/docs', ({ u, body }) => {
  const kinds = ['licence', 'rc', 'insurance', 'puc', 'college_id'];
  if (!kinds.includes(body.kind)) fail(400, 'Unknown document type');
  const m = /^data:([\w/+.-]+);base64,(.+)$/.exec(String(body.data || '')); if (!m) fail(400, 'Choose a file to upload.');
  if (!/^(image\/(png|jpeg|webp)|application\/pdf)$/.test(m[1])) fail(400, 'Upload a PDF, JPG, PNG or WebP file.');
  const buf = Buffer.from(m[2], 'base64'); if (buf.length > MAX_DOC_MB * 1e6) fail(413, 'Files must be under ' + MAX_DOC_MB + ' MB.');
  const file = u.id + '-' + tok(8) + ({ 'application/pdf': '.pdf', 'image/png': '.png', 'image/jpeg': '.jpg', 'image/webp': '.webp' })[m[1]];
  for (const old of all("SELECT id,file FROM docs WHERE user_id=? AND kind=?", u.id, body.kind)) { if (!DB_URL) { try { fs.unlinkSync(path.join(UP_DIR, old.file)); } catch {} } run('DELETE FROM docs WHERE id=?', old.id); }
  /* the file itself is kept in the database (works on Vercel, where there is no lasting disk) */
  run('INSERT INTO docs(user_id,kind,filename,mime,file,size,expiry,created,data) VALUES(?,?,?,?,?,?,?,?,?)', u.id, body.kind, clean(body.filename, 120), m[1], file, buf.length, clean(body.expiry, 12), now(), buf.toString('base64'));
  if (u.driver_status === 'approved' && body.kind !== 'college_id') { run("UPDATE users SET driver_status='pending', driver_note='Document updated — re-review' WHERE id=?", u.id); pushAdmins({ type: 'refresh' }); }
  return { ok: true };
});
R('GET', '/api/docs/:id', ({ u, params, res }) => {
  const d = one('SELECT * FROM docs WHERE id=?', +params.id); if (!d) fail(404, 'Not found');
  if (d.user_id !== u.id && u.role !== 'admin') fail(403, 'Not allowed');
  if (u.role === 'admin' && d.user_id !== u.id) audit(u.id, 'doc.view', 'doc ' + d.id + ' of user ' + d.user_id);
  res.writeHead(200, { 'Content-Type': d.mime, 'Content-Disposition': 'inline; filename="' + d.filename.replace(/[^\w.\- ]/g, '') + '"', 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' });
  if (d.data) { res.end(Buffer.from(d.data, 'base64')); return null; }
  try { fs.createReadStream(path.join(UP_DIR, d.file)).on('error', () => res.end()).pipe(res); } catch { res.end(); } return null;
});
R('POST', '/api/driver/submit', ({ u }) => {
  const v = J(u.vehicle, {}); if (!v.model || !v.plate) fail(400, 'Add your vehicle details first.');
  const have = all('SELECT kind FROM docs WHERE user_id=?', u.id).map(d => d.kind);
  const miss = ['licence', 'rc', 'insurance'].filter(k => !have.includes(k)); if (miss.length) fail(400, 'Upload your ' + miss.join(', ') + ' first.');
  if (S('auto_approve_drivers') === '1') { run("UPDATE users SET driver_status='approved', driver_note='' WHERE id=?", u.id); notify(u.id, 'driver', 'You can offer rides now', 'Your driver profile was approved automatically.', '/offer'); }
  else { run("UPDATE users SET driver_status='pending', driver_note='' WHERE id=?", u.id); pushAdmins({ type: 'refresh', toast: 'New driver submission' }); }
  audit(u.id, 'driver.submit', 'user ' + u.id); return { ok: true };
});
R('POST', '/api/account/delete', ({ u, body, res }) => {
  if (!checkPass(String(body.password || ''), u.pass)) fail(400, 'Password is not right.');
  const active = one("SELECT COUNT(*) c FROM bookings b JOIN trips t ON t.id=b.trip_id WHERE (b.passenger_id=? OR t.driver_id=?) AND b.status IN ('accepted','arrived','riding')", u.id, u.id).c;
  if (active) fail(409, 'Finish or cancel your active rides before deleting your account.');
  if (isOwner(u)) fail(409, 'The owner account cannot be deleted from the website.');
  if (!DB_URL) for (const d of all('SELECT file FROM docs WHERE user_id=?', u.id)) { try { fs.unlinkSync(path.join(UP_DIR, d.file)); } catch {} }
  audit(null, 'account.delete', 'user ' + u.id); run('DELETE FROM users WHERE id=?', u.id); clearSession(res); return { ok: true };
});
R('GET', '/api/export', ({ u, res }) => {
  const data = stateFor(u); data.messages = all('SELECT m.* FROM messages m WHERE m.sender_id=?', u.id);
  res.writeHead(200, { 'Content-Type': 'application/json', 'Content-Disposition': 'attachment; filename="ridemate-my-data.json"' }); res.end(JSON.stringify(data, null, 2)); return null;
});

/* trips */
R('GET', '/api/trips/search', ({ u, query }) => {
  const zm = zoneMap(); const date = clean(query.date, 10);
  let rows = all("SELECT * FROM trips WHERE status='open' AND driver_id<>? " + (date ? 'AND date=? ' : 'AND date>=? ') + 'ORDER BY date, depart LIMIT 200', u.id, date || new Date().toLocaleDateString('en-CA'));
  rows = rows.filter(t => tripTime(t) > now() - 10 * 60e3 && !blockedBetween(u.id, t.driver_id));
  const words = (s) => String(s || '').toLowerCase().split(/[^a-z0-9]+/).filter(w => w.length > 2);
  const f = words(query.from), to = words(query.to);
  const scored = rows.map(t => {
    const pins = J(t.pins, []).map(id => zm[id]).filter(Boolean);
    const hay = (t.from_text + ' ' + pins.map(p => p.name + ' ' + p.area).join(' ')).toLowerCase(), hayTo = t.to_text.toLowerCase();
    let s = 0; f.forEach(w => { if (hay.includes(w)) s += 2; }); to.forEach(w => { if (hayTo.includes(w)) s += 2; });
    if (query.zone && pins.some(p => String(p.id) === String(query.zone))) s += 5;
    if (query.route) { const rs = J((one('SELECT stops FROM routes WHERE id=?', +query.route) || {}).stops, []); if (String(t.route_id) === String(query.route)) s += 6; else if (pins.some(p => rs.includes(p.id))) s += 3; }
    if (query.time) { const d = Math.abs(toMin(t.depart) - toMin(query.time)); if (d <= 30) s += 2; else if (d > 120) s -= 1; }
    return { t, s };
  }).filter(x => (!f.length && !to.length && !query.zone && !query.route) || x.s > 0).sort((a, b) => b.s - a.s || tripTime(a.t) - tripTime(b.t));
  return { trips: scored.map(x => tripOut(x.t, zm, u)).filter(t => t.seatsLeft > 0) };
});
function toMin(hm) { const [h, m] = String(hm || '0:0').split(':').map(Number); return h * 60 + (m || 0); }
R('GET', '/api/trips/:id', ({ u, params }) => { const t = one('SELECT * FROM trips WHERE id=?', +params.id); if (!t) fail(404, 'Trip not found'); return { trip: tripOut(t, zoneMap(), u) }; });
R('GET', '/api/public/stats', () => {
  const today = todayLocal();
  return { openTrips: one("SELECT COUNT(*) c FROM trips WHERE status='open' AND date>=?", today).c, students: one('SELECT COUNT(*) c FROM users').c,
    completed: one("SELECT COUNT(*) c FROM bookings WHERE status='completed'").c, zones: all("SELECT name, area FROM zones WHERE status='approved' ORDER BY name"), settings: publicSettings() };
}, { public: true });
R('POST', '/api/trips', ({ u, body }) => {
  needRides(); if (u.driver_status !== 'approved') fail(403, 'Your driver profile needs approval before you can offer rides.');
  const from = clean(body.from, 120), to = clean(body.to, 120) || S('destination'), date = clean(body.date, 10), depart = clean(body.depart, 5);
  if (!from || !to) fail(400, 'Add where you start and where you are going.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(depart)) fail(400, 'Choose a date and departure time.');
  const start = localMs(date, depart); if (start < now() - 5 * 60e3) fail(400, 'That departure time has already passed.');
  if (start > now() + 30 * 864e5) fail(400, 'You can post rides up to 30 days ahead.');
  const dc = placeCoords(to); const kmManual = +body.km || null;
  if (!dc && !(kmManual > 0 && kmManual <= 200)) fail(400, 'We could not find “' + to + '” on the map. Enter the distance in km so the ₹' + S('rate_per_km') + '/km fare can be worked out.');
  const v = J(u.vehicle, {}); const seats = v.type === 'car' ? Math.min(4, Math.max(1, +body.seats || 1)) : 1;
  const valid = new Set(all("SELECT id FROM zones WHERE status='approved'").map(z => z.id));
  const pins = [...new Set((body.pins || []).map(Number))].filter(id => valid.has(id)).slice(0, +S('max_pins'));
  if (!pins.length) fail(400, 'Choose at least one approved pickup point.');
  const zmF = zoneMap(); const fares = pins.map(id => pinFare({ to_lat: dc ? dc.lat : null, to_lng: dc ? dc.lng : null, km_manual: kmManual, fare: 0 }, zmF[id]).fare); const fare = Math.max(0, ...fares);
  const dates = [date]; const rep = Math.min(10, Math.max(0, +body.repeat || 0));
  for (let i = 1; i <= rep; i++) { dates.push(addDays(date, i * 7)); }
  const ids = [];
  for (const d of dates) {
    const r = run('INSERT INTO trips(driver_id,from_text,to_text,date,depart,fare,seats,pins,notes,route_id,to_lat,to_lng,km_manual,created) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)', u.id, from, to, d, depart, fare, seats, JSON.stringify(pins), clean(body.notes, 300), body.route_id ? +body.route_id : null, dc ? dc.lat : null, dc ? dc.lng : null, dc ? null : kmManual, now());
    ids.push(r.lastInsertRowid); matchCommuters(one('SELECT * FROM trips WHERE id=?', r.lastInsertRowid));
  }
  return { ok: true, ids };
});
R('POST', '/api/trips/:id/cancel', ({ u, params, body }) => {
  const t = one('SELECT * FROM trips WHERE id=? AND driver_id=?', +params.id, u.id); if (!t) fail(404, 'Trip not found');
  if (['cancelled', 'completed'].includes(t.status)) fail(400, 'This trip is already ' + t.status + '.');
  const inRide = one("SELECT id FROM bookings WHERE trip_id=? AND status='riding'", t.id); if (inRide) fail(409, 'Complete the ride in progress first.');
  run("UPDATE trips SET status='cancelled' WHERE id=?", t.id);
  for (const b of all("SELECT * FROM bookings WHERE trip_id=? AND status IN ('requested','accepted','arrived')", t.id)) {
    run("UPDATE bookings SET status='cancelled', cancel_reason=?, cancelled_by=?, updated=? WHERE id=?", clean(body.reason, 200) || 'Driver cancelled the trip', u.id, now(), b.id);
    bookEvent(b, 'Driver cancelled the trip'); notify(b.passenger_id, 'ride', 'Your ride was cancelled', `${firstName(u.name)} cancelled the ${t.depart} trip on ${t.date}.` + (body.reason ? ' Reason: ' + clean(body.reason, 200) : ''), '/rides');
  }
  return { ok: true };
});

/* bookings */
R('POST', '/api/bookings', ({ u, body }) => {
  needRides(); if (u.suspended) fail(403, 'Account suspended');
  const t = one('SELECT * FROM trips WHERE id=?', +body.trip_id); if (!t || t.status !== 'open') fail(404, 'This trip is no longer available.');
  if (t.driver_id === u.id) fail(400, 'You cannot book your own trip.');
  if (blockedBetween(u.id, t.driver_id)) fail(403, 'This trip is not available to you.');
  if (tripTime(t) < now() - 5 * 60e3) fail(400, 'This trip has already left.');
  if (!J(t.pins, []).includes(+body.zone_id)) fail(400, 'Choose one of the trip’s pickup points.');
  if (one("SELECT id FROM bookings WHERE trip_id=? AND passenger_id=? AND status NOT IN ('declined','cancelled')", t.id, u.id)) fail(409, 'You already have a request on this trip.');
  if ((J(u.contacts, [])).length === 0 && S('require_helmet') === '1') {} // contacts are recommended, not required
  const pfare = pinFare(t, one('SELECT * FROM zones WHERE id=?', +body.zone_id));
  const r = run('INSERT INTO bookings(trip_id,passenger_id,zone_id,note,otp,share_token,created,updated,events,fare,km) VALUES(?,?,?,?,?,?,?,?,?,?,?)', t.id, u.id, +body.zone_id, clean(body.note, 200), code4(), tok(18), now(), now(), JSON.stringify([{ label: 'Request sent', at: now() }]), pfare.fare, pfare.km);
  const z = one('SELECT name FROM zones WHERE id=?', +body.zone_id);
  notify(t.driver_id, 'request', 'New seat request', `${shortName(u.name)} wants your ${t.depart} ride on ${t.date} from ${z ? z.name : 'a pickup point'} · ₹${pfare.fare} cash. Ask them for their 4-digit ride code to accept.`, '/rides?id=' + r.lastInsertRowid);
  notify(u.id, 'ride', 'Your ride code', 'Request sent. Give your 4-digit ride code to the driver — they need it to accept. It is on your booking.', '/ride?id=' + r.lastInsertRowid);
  return { ok: true, id: r.lastInsertRowid };
});
const BK = (name, fn) => R('POST', '/api/bookings/:id/' + name, (ctx) => { const x = getBooking(ctx.params.id, ctx.u); const out = fn(Object.assign(ctx, x)); refreshPair(x.b, x.t); return out || { ok: true }; });
BK('accept', ({ b, t, role, u, body }) => {
  if (role !== 'driver') fail(403, 'Only the driver can accept'); if (b.status !== 'requested') fail(409, 'This request is no longer pending.'); needRides();
  const taken = one("SELECT COUNT(*) c FROM bookings WHERE trip_id=? AND status IN ('accepted','arrived','riding','completed')", t.id).c;
  if (taken >= t.seats) fail(409, 'Your seat is already taken on this trip.');
  if ((b.code_tries || 0) >= 5) fail(429, 'Too many wrong codes for this request. Ask the passenger to cancel and book again.');
  const code = String(body.code || body.otp || '').replace(/\D/g, '');
  if (code !== b.otp) { run('UPDATE bookings SET code_tries=COALESCE(code_tries,0)+1 WHERE id=?', b.id); fail(400, 'That ride code does not match. Ask the passenger for the 4-digit code shown on their booking.'); }
  /* one accept per trip at a time, re-checked inside the lock, so two quick accepts can never fill the same seat twice */
  db.tx(() => {
  db.lockKey(t.id);
  const fresh = one('SELECT status FROM bookings WHERE id=?', b.id); if (!fresh || fresh.status !== 'requested') fail(409, 'This request is no longer pending.');
  const taken = one("SELECT COUNT(*) c FROM bookings WHERE trip_id=? AND status IN ('accepted','arrived','riding','completed')", t.id).c;
  if (taken >= t.seats) fail(409, 'Your seat is already taken on this trip.');
  setStatus(b, 'accepted', 'Ride code verified · accepted by driver');
  notify(b.passenger_id, 'ride', 'Request accepted 🎉'.replace(' 🎉', ''), `${firstName(u.name)} accepted your ${t.depart} ride on ${t.date}. Chat is open.`, '/ride?id=' + b.id);
  if (taken + 1 >= t.seats) {
    run("UPDATE trips SET status='full' WHERE id=?", t.id);
    for (const o of all("SELECT * FROM bookings WHERE trip_id=? AND status='requested'", t.id)) { run("UPDATE bookings SET status='declined', cancel_reason='Seat filled', updated=? WHERE id=?", now(), o.id); notify(o.passenger_id, 'ride', 'Seat filled', `The ${t.depart} ride on ${t.date} was filled by another student. Try another trip.`, '/find'); push(o.passenger_id, { type: 'refresh' }); }
  }
  });
});
BK('decline', ({ b, t, role, body }) => {
  if (role !== 'driver') fail(403, 'Only the driver can decline'); if (b.status !== 'requested') fail(409, 'This request is no longer pending.');
  run('UPDATE bookings SET status=?, cancel_reason=?, updated=? WHERE id=?', 'declined', clean(body.reason, 200), now(), b.id); bookEvent(b, 'Declined by driver');
  notify(b.passenger_id, 'ride', 'Request declined', `Your request for the ${t.depart} ride on ${t.date} was declined.` + (body.reason ? ' ' + clean(body.reason, 200) : ''), '/find');
});
BK('cancel', ({ b, t, role, u, body }) => {
  if (!['requested', 'accepted', 'arrived'].includes(b.status)) fail(409, 'This ride can no longer be cancelled.');
  run('UPDATE bookings SET status=?, cancel_reason=?, cancelled_by=?, updated=? WHERE id=?', 'cancelled', clean(body.reason, 200), u.id, now(), b.id); bookEvent(b, 'Cancelled by ' + role);
  if (t.status === 'full') run("UPDATE trips SET status='open' WHERE id=?", t.id);
  const other = role === 'driver' ? b.passenger_id : t.driver_id;
  notify(other, 'ride', 'Ride cancelled', `${firstName(u.name)} cancelled the ${t.depart} ride on ${t.date}.` + (body.reason ? ' Reason: ' + clean(body.reason, 200) : ''), '/rides');
});
BK('arrived', ({ b, t, role, u }) => {
  if (role !== 'driver') fail(403, 'Only the driver can mark arrival'); if (b.status !== 'accepted') fail(409, 'Accept the request first.');
  if (now() < tripTime(t) - 45 * 60e3) fail(400, 'You can mark arrival close to departure time.');
  setStatus(b, 'arrived', 'Driver arrived at pickup');
  notify(b.passenger_id, 'ride', `${firstName(u.name)} has arrived`, 'Check the plate, the person and the helmet before you sit.', '/ride?id=' + b.id);
});
BK('start', ({ b, t, role, body }) => {
  if (role !== 'driver') fail(403, 'Only the driver starts the ride'); if (!['arrived', 'accepted'].includes(b.status)) fail(409, 'The ride cannot start from here.');
  if (S('require_helmet') === '1' && !body.helmet) fail(400, 'Confirm the passenger is wearing a helmet before starting.');
  run('UPDATE bookings SET helmet=1 WHERE id=?', b.id); setStatus(b, 'riding', 'Helmet checked · ride started');
  notify(b.passenger_id, 'ride', 'Ride started', 'Your location is shared with the driver until the ride ends. SOS is on the ride screen.', '/ride?id=' + b.id);
});
BK('complete', ({ b, t, role }) => {
  if (role !== 'driver') fail(403, 'Only the driver completes the ride'); if (b.status !== 'riding') fail(409, 'Start the ride first.');
  run('UPDATE bookings SET d_loc=NULL, p_loc=NULL WHERE id=?', b.id); setStatus(b, 'completed', 'Ride completed · location sharing ended');
  if (!one("SELECT id FROM bookings WHERE trip_id=? AND status IN ('requested','accepted','arrived','riding')", t.id)) run("UPDATE trips SET status='completed' WHERE id=?", t.id);
  notify(b.passenger_id, 'ride', 'You have arrived', 'Location sharing has ended. Please settle the fare and rate your ride.', '/ride?id=' + b.id);
});
BK('paid', ({ b, t, role, body }) => {
  if (role !== 'passenger') fail(403, 'Only the passenger marks payment'); if (b.status !== 'completed') fail(409, 'Pay after the ride is complete.');
  if (b.paid && b.paid !== 'unpaid') fail(409, 'This ride is already marked as paid.');
  const amt = b.fare != null ? b.fare : t.fare;
  run("UPDATE bookings SET paid='marked', pay_method='cash', updated=? WHERE id=?", now(), b.id); bookEvent(b, 'Passenger paid ₹' + amt + ' in cash');
  notify(t.driver_id, 'payment', 'Cash payment to confirm', `Confirm you received ₹${amt} in cash for the ${t.date} ride.`, '/ride?id=' + b.id);
});
BK('confirm-paid', ({ b, role, body }) => {
  if (role !== 'driver') fail(403, 'Only the driver confirms payment'); if (b.status !== 'completed') fail(409, 'Payment can be confirmed after the ride is complete.');
  if (['confirmed', 'disputed'].includes(b.paid)) fail(409, 'This payment is already ' + b.paid + '.');
  if (body.dispute) { run("UPDATE bookings SET paid='disputed', updated=? WHERE id=?", now(), b.id); bookEvent(b, 'Driver disputed payment'); run('INSERT INTO reports(reporter_id,subject_id,booking_id,kind,category,details,created,updated) VALUES(?,?,?,?,?,?,?,?)', getBooking(b.id, { id: b.passenger_id, role: '' }).t.driver_id, b.passenger_id, b.id, 'report', 'Payment dispute', clean(body.details, 500) || 'Payment not received', now(), now()); pushAdmins({ type: 'refresh' }); return; }
  run("UPDATE bookings SET paid='confirmed', updated=? WHERE id=?", now(), b.id); bookEvent(b, 'Driver confirmed payment');
  notify(b.passenger_id, 'payment', 'Payment confirmed', 'Your receipt is ready on the ride page.', '/ride?id=' + b.id);
});
BK('rate', ({ b, u, otherId, body }) => {
  if (b.status !== 'completed') fail(409, 'You can rate after the ride.');
  const stars = Math.round(+body.stars); if (!(stars >= 1 && stars <= 5)) fail(400, 'Choose 1 to 5 stars.');
  try { run('INSERT INTO ratings(booking_id,from_id,to_id,stars,tags,comment,created) VALUES(?,?,?,?,?,?,?)', b.id, u.id, otherId, stars, JSON.stringify((body.tags || []).slice(0, 6).map(t => clean(t, 30))), clean(body.comment, 300), now()); }
  catch { fail(409, 'You already rated this ride.'); }
  run('UPDATE users SET rating_sum=rating_sum+?, rating_count=rating_count+1 WHERE id=?', stars, otherId);
  if (stars <= 2) { run('INSERT INTO reports(reporter_id,subject_id,booking_id,kind,category,details,created,updated) VALUES(?,?,?,?,?,?,?,?)', u.id, otherId, b.id, 'rating', 'Low rating (' + stars + '★)', clean(body.comment, 300), now(), now()); pushAdmins({ type: 'refresh' }); }
});
BK('location', ({ b, t, role, body }) => {
  const v = bookingView(b, role === 'driver' ? { id: t.driver_id } : { id: b.passenger_id }, zoneMap()); if (!v.live) fail(409, 'Location sharing is only on inside the ride window.');
  const lat = +body.lat, lng = +body.lng; if (!isFinite(lat) || !isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) fail(400, 'Bad location');
  const loc = JSON.stringify({ lat, lng, acc: Math.round(+body.acc || 0), at: now() });
  run('UPDATE bookings SET ' + (role === 'driver' ? 'd_loc' : 'p_loc') + '=? WHERE id=?', loc, b.id);
});
R('GET', '/api/bookings/:id/messages', ({ u, params }) => {
  const { b } = getBooking(params.id, u);
  const list = all('SELECT * FROM messages WHERE booking_id=? ORDER BY id', b.id);
  for (const m of list) if (m.sender_id !== u.id) { const r = J(m.read_by, []); if (!r.includes(u.id)) { r.push(u.id); run('UPDATE messages SET read_by=? WHERE id=?', JSON.stringify(r), m.id); } }
  return { messages: list.map(m => ({ id: m.id, body: m.body, mine: m.sender_id === u.id, created: m.created })) };
});
R('POST', '/api/bookings/:id/messages', ({ u, params, body }) => {
  const x = getBooking(params.id, u); const v = bookingView(x.b, u, zoneMap()); if (!v.chatOpen) fail(409, 'Chat is closed for this ride.');
  const text = clean(body.body, 1000); if (!text) fail(400, 'Type a message');
  limit('msg:' + u.id, 30, 60e3);
  run('INSERT INTO messages(booking_id,sender_id,body,created,read_by) VALUES(?,?,?,?,?)', x.b.id, u.id, text, now(), JSON.stringify([u.id]));
  push(x.otherId, { type: 'message', booking: x.b.id, toast: firstName(u.name) + ': ' + text.slice(0, 60) }); push(u.id, { type: 'message', booking: x.b.id });
  return { ok: true };
});

/* trip share (public, no login) */
R('GET', '/api/share/:token', ({ params }) => {
  const b = one('SELECT * FROM bookings WHERE share_token=?', clean(params.token, 60)); if (!b) fail(404, 'This link has expired.');
  const t = one('SELECT * FROM trips WHERE id=?', b.trip_id);
  const d = one('SELECT name, vehicle FROM users WHERE id=?', t.driver_id), p = one('SELECT name FROM users WHERE id=?', b.passenger_id);
  const active = ['accepted', 'arrived', 'riding'].includes(b.status); const z = one('SELECT name,lat,lng FROM zones WHERE id=?', b.zone_id);
  const v = J(d.vehicle, {});
  return { active, status: b.status, passenger: firstName(p.name), driver: shortName(d.name), vehicle: v.model ? v.model + (v.color ? ' · ' + v.color : '') + (v.plate ? ' · ' + v.plate : '') : '',
    from: t.from_text, to: t.to_text, date: t.date, depart: t.depart, pickup: z, loc: active ? (J(b.p_loc, null) || J(b.d_loc, null)) : null, events: J(b.events, []), emergency: S('emergency_number') };
}, { public: true });

/* notifications, safety, support */
R('POST', '/api/notifications/read', ({ u, body }) => { if (body.all) run('UPDATE notifications SET read=1 WHERE user_id=?', u.id); else run('UPDATE notifications SET read=1 WHERE id=? AND user_id=?', +body.id, u.id); return { ok: true }; });
R('POST', '/api/notifications/clear', ({ u }) => { run('DELETE FROM notifications WHERE user_id=? AND read=1', u.id); return { ok: true }; });
R('POST', '/api/reports', ({ u, body }) => {
  limit('report:' + u.id, 10, 3600e3);
  const details = clean(body.details, 2000); if (details.length < 5) fail(400, 'Please describe what happened.');
  const r = run('INSERT INTO reports(reporter_id,subject_id,booking_id,kind,category,details,created,updated) VALUES(?,?,?,?,?,?,?,?)', u.id, body.subject_id ? +body.subject_id : null, body.booking_id ? +body.booking_id : null, 'report', clean(body.category, 60) || 'Other', details, now(), now());
  pushAdmins({ type: 'refresh', toast: 'New safety report #' + r.lastInsertRowid }); notifyAdmins('report', 'New report #' + r.lastInsertRowid, clean(body.category, 60) + ': ' + details.slice(0, 120), '/admin/safety');
  return { ok: true, id: r.lastInsertRowid };
});
function notifyAdmins(kind, title, body, link) { for (const a of all("SELECT id FROM users WHERE role='admin'")) notify(a.id, kind, title, body, link); }
R('POST', '/api/sos', ({ u, body }) => {
  const loc = (isFinite(+body.lat) && isFinite(+body.lng)) ? JSON.stringify({ lat: +body.lat, lng: +body.lng, acc: +body.acc || 0, at: now() }) : null;
  let other = null; if (body.booking_id) { try { const x = getBooking(body.booking_id, u); other = x.otherId; } catch {} }
  const r = run('INSERT INTO reports(reporter_id,subject_id,booking_id,kind,category,details,loc,created,updated) VALUES(?,?,?,?,?,?,?,?,?)', u.id, other, body.booking_id ? +body.booking_id : null, 'sos', 'SOS', clean(body.details, 500) || 'SOS pressed in app', loc, now(), now());
  notifyAdmins('sos', '🚨 SOS from ' + shortName(u.name), 'Case #' + r.lastInsertRowid + (loc ? ' · location attached' : '') + '. Open the safety queue now.', '/admin/safety');
  pushAdmins({ type: 'refresh', sos: true, toast: 'SOS case #' + r.lastInsertRowid });
  return { ok: true, id: r.lastInsertRowid };
});
R('POST', '/api/blocks', ({ u, body }) => {
  const id = +body.user_id; if (!id || id === u.id) fail(400, 'Bad user');
  if (body.on === false) run('DELETE FROM blocks WHERE user_id=? AND blocked_id=?', u.id, id); else run('INSERT OR IGNORE INTO blocks(user_id,blocked_id,created) VALUES(?,?,?)', u.id, id, now());
  return { ok: true };
});
R('POST', '/api/tickets', ({ u, body }) => {
  const subject = clean(body.subject, 120), text = clean(body.body, 3000); if (!subject || text.length < 5) fail(400, 'Add a subject and a short description.');
  limit('ticket:' + u.id, 10, 3600e3);
  const r = run('INSERT INTO tickets(user_id,category,subject,created,updated) VALUES(?,?,?,?,?)', u.id, clean(body.category, 40) || 'General', subject, now(), now());
  run('INSERT INTO ticket_msgs(ticket_id,author_id,body,created) VALUES(?,?,?,?)', r.lastInsertRowid, u.id, text, now());
  pushAdmins({ type: 'refresh', toast: 'New support case #' + r.lastInsertRowid }); return { ok: true, id: r.lastInsertRowid };
});
R('POST', '/api/tickets/:id/reply', ({ u, params, body }) => {
  const t = one('SELECT * FROM tickets WHERE id=? AND user_id=?', +params.id, u.id); if (!t) fail(404, 'Case not found');
  const text = clean(body.body, 3000); if (!text) fail(400, 'Type a reply');
  run('INSERT INTO ticket_msgs(ticket_id,author_id,body,created) VALUES(?,?,?,?)', t.id, u.id, text, now()); run("UPDATE tickets SET status='open', updated=? WHERE id=?", now(), t.id);
  pushAdmins({ type: 'refresh' }); return { ok: true };
});

/* admin */
const A = (method, p, fn) => R(method, '/api/admin' + p, (ctx) => { if (ctx.u.role !== 'admin') fail(403, 'Staff only'); return fn(ctx); });
const OWN = (method, p, fn) => A(method, p, (ctx) => { if (!isOwner(ctx.u)) fail(403, 'Only the owner can do this.'); return fn(ctx); });
A('GET', '/state', ({ u }) => {
  const own = isOwner(u);
  const zm = zoneMap(); const today = todayLocal();
  const users = all('SELECT * FROM users ORDER BY id DESC LIMIT 500').map(x => Object.assign(selfUser(x), { lastSeen: x.last_seen, suspendReason: x.suspend_reason, docs: all('SELECT id,kind,filename,size,expiry,status,created FROM docs WHERE user_id=?', x.id) }));
  const name = (id) => { const x = one('SELECT name FROM users WHERE id=?', id); return x ? x.name : 'Deleted user'; };
  return {
    stats: { users: one('SELECT COUNT(*) c FROM users').c, drivers: one("SELECT COUNT(*) c FROM users WHERE driver_status='approved'").c, pendingDrivers: one("SELECT COUNT(*) c FROM users WHERE driver_status='pending'").c,
      openTrips: one("SELECT COUNT(*) c FROM trips WHERE status IN ('open','full') AND date>=?", today).c, activeRides: one("SELECT COUNT(*) c FROM bookings WHERE status IN ('arrived','riding')").c,
      completed: one("SELECT COUNT(*) c FROM bookings WHERE status='completed'").c, openReports: one("SELECT COUNT(*) c FROM reports WHERE status<>'closed'").c,
      openSOS: one("SELECT COUNT(*) c FROM reports WHERE kind='sos' AND status<>'closed'").c, openTickets: one("SELECT COUNT(*) c FROM tickets WHERE status<>'closed'").c,
      requestsToday: one('SELECT COUNT(*) c FROM bookings WHERE created>?', localMs(today, '00:00')).c },
    users, zones: Object.values(zm), routes: all('SELECT * FROM routes WHERE active=1 ORDER BY id').map(r => Object.assign(r, { stops: J(r.stops, []) })),
    reports: all('SELECT * FROM reports ORDER BY (status=\'closed\'), id DESC LIMIT 300').map(r => Object.assign(r, { loc: J(r.loc, null), reporter: name(r.reporter_id), subject: r.subject_id ? name(r.subject_id) : '' })),
    tickets: all("SELECT * FROM tickets ORDER BY (status='closed'), updated DESC LIMIT 300").map(t => Object.assign(t, { user: name(t.user_id), email: (one('SELECT email FROM users WHERE id=?', t.user_id) || {}).email, msgs: all('SELECT * FROM ticket_msgs WHERE ticket_id=? ORDER BY id', t.id) })),
    rides: all('SELECT b.*, t.date, t.depart, t.from_text, t.to_text, COALESCE(b.fare, t.fare) AS fare, t.driver_id FROM bookings b JOIN trips t ON t.id=b.trip_id ORDER BY b.id DESC LIMIT 300').map(b => ({ id: b.id, status: b.status, date: b.date, depart: b.depart, route: b.from_text + ' → ' + b.to_text, fare: b.fare, paid: b.paid, driver: name(b.driver_id), passenger: name(b.passenger_id), pickup: (zm[b.zone_id] || {}).name || '', updated: b.updated })),
    trips: all('SELECT * FROM trips ORDER BY id DESC LIMIT 200').map(t => ({ id: t.id, driver: name(t.driver_id), from: t.from_text, to: t.to_text, date: t.date, depart: t.depart, fare: t.fare, status: t.status })),
    isOwner: own, ownerId: ownerId(),
    audit: !own ? [] : all('SELECT * FROM audit ORDER BY id DESC LIMIT 300').map(a => Object.assign(a, { actor: a.actor_id ? name(a.actor_id) : 'System' })),
    settings: Object.fromEntries(all('SELECT key,value FROM settings').map(r => [r.key, r.value])), smtp: !!SMTP
  };
});
A('POST', '/driver/:id', ({ u, params, body }) => {
  const x = one('SELECT * FROM users WHERE id=?', +params.id); if (!x) fail(404, 'User not found');
  const reason = clean(body.reason, 300);
  if (body.decision === 'approve') { run("UPDATE users SET driver_status='approved', driver_note='' WHERE id=?", x.id); run("UPDATE docs SET status='approved' WHERE user_id=?", x.id); notify(x.id, 'driver', 'Driver profile approved', 'You can now offer rides on RideMate.', '/offer'); }
  else if (body.decision === 'reject') { if (!reason) fail(400, 'Give the student a reason so they can fix it.'); run("UPDATE users SET driver_status='rejected', driver_note=? WHERE id=?", reason, x.id); notify(x.id, 'driver', 'Driver profile needs changes', reason, '/vehicle'); }
  else if (body.decision === 'revoke') { if (!reason) fail(400, 'Reason required'); run("UPDATE users SET driver_status='rejected', driver_note=? WHERE id=?", reason, x.id); run("UPDATE trips SET status='cancelled' WHERE driver_id=? AND status='open'", x.id); notify(x.id, 'driver', 'Driver access paused', reason, '/vehicle'); }
  else fail(400, 'Unknown decision');
  audit(u.id, 'driver.' + body.decision, 'user ' + x.id + ' (' + x.email + ')', reason); push(x.id, { type: 'refresh' }); return { ok: true };
});
A('POST', '/user/:id', ({ u, params, body }) => {
  const x = one('SELECT * FROM users WHERE id=?', +params.id); if (!x) fail(404, 'User not found'); const reason = clean(body.reason, 300); let out = { ok: true };
  const act = ({ 'make-admin': 'make-staff', 'remove-admin': 'remove-staff' })[body.action] || body.action;
  if (x.id === ownerId() && u.id !== x.id) fail(403, 'Nobody can change the owner account.');
  if (x.id === ownerId() && ['suspend', 'remove-staff'].includes(act)) fail(400, 'The owner account cannot be suspended or lose staff access.');
  if (x.role === 'admin' && x.id !== u.id && !isOwner(u)) fail(403, 'Only the owner can manage other staff accounts.');
  if (['make-staff', 'remove-staff'].includes(act) && !isOwner(u)) fail(403, 'Only the owner can give or remove staff access.');
  body.action = act;
  switch (body.action) {
    case 'suspend': if (!reason) fail(400, 'Reason required'); if (x.id === u.id) fail(400, 'You cannot suspend yourself.'); run('UPDATE users SET suspended=1, suspend_reason=? WHERE id=?', reason, x.id); run('DELETE FROM sessions WHERE user_id=?', x.id); run("UPDATE trips SET status='cancelled' WHERE driver_id=? AND status='open'", x.id); break;
    case 'unsuspend': run("UPDATE users SET suspended=0, suspend_reason='' WHERE id=?", x.id); break;
    case 'make-staff': if (x.suspended) fail(400, 'Unsuspend this account first.'); run("UPDATE users SET role='admin', staff_role='staff' WHERE id=?", x.id); notify(x.id, 'system', 'Staff access granted', 'You can now open the Staff console from the menu.', '/admin'); break;
    case 'remove-staff': run("UPDATE users SET role='student', staff_role='' WHERE id=?", x.id); run("DELETE FROM notifications WHERE user_id=? AND link LIKE '/admin%'", x.id); notify(x.id, 'system', 'Staff access removed', 'The owner removed your staff access.', '/app'); break;
    case 'verify-email': run('UPDATE users SET email_verified=1 WHERE id=?', x.id); break;
    case 'reset-password': { const temp = tok(6); run('UPDATE users SET pass=? WHERE id=?', hashPass(temp), x.id); run('DELETE FROM sessions WHERE user_id=?', x.id); out.tempPassword = temp; break; }
    default: fail(400, 'Unknown action');
  }
  audit(u.id, 'user.' + body.action, 'user ' + x.id + ' (' + x.email + ')', reason); push(x.id, { type: 'refresh' }); return out;
});
A('POST', '/zones', ({ u, body }) => {
  const name = clean(body.name, 120); if (!name) fail(400, 'Name required');
  const lat = body.lat === '' || body.lat == null ? null : +body.lat, lng = body.lng === '' || body.lng == null ? null : +body.lng;
  const status = body.status === 'blocked' ? 'blocked' : 'approved';
  const region = clean(body.region, 40) || 'Vijayawada';
  if (body.id) run('UPDATE zones SET name=?, area=?, region=?, lat=?, lng=?, status=?, note=? WHERE id=?', name, clean(body.area, 80), region, lat, lng, status, clean(body.note, 300), +body.id);
  else run('INSERT INTO zones(name,area,region,lat,lng,status,note,created) VALUES(?,?,?,?,?,?,?,?)', name, clean(body.area, 80), region, lat, lng, status, clean(body.note, 300), now());
  audit(u.id, body.id ? 'zone.edit' : 'zone.add', name, status); return { ok: true };
});
A('POST', '/routes', ({ u, body }) => {
  const name = clean(body.name, 120); if (!name) fail(400, 'Route name required');
  const zm = zoneMap(); const d = destZone();
  let stops = [...new Set((body.stops || []).map(Number))].filter(id => zm[id] && zm[id].kind !== 'destination');
  if (!stops.length) fail(400, 'Choose at least one stop');
  if (d && d.lat != null) stops.sort((a, b) => dist(zm[b], d) - dist(zm[a], d));
  if (body.id) run('UPDATE routes SET name=?, via=?, stops=?, active=? WHERE id=?', name, clean(body.via, 200), JSON.stringify(stops), body.active === false ? 0 : 1, +body.id);
  else run('INSERT INTO routes(name,via,stops,created) VALUES(?,?,?,?)', name, clean(body.via, 200), JSON.stringify(stops), now());
  audit(u.id, body.id ? 'route.edit' : 'route.add', name); return { ok: true };
});
A('POST', '/routes/:id/delete', ({ u, params }) => { run('UPDATE routes SET active=0 WHERE id=?', +params.id); audit(u.id, 'route.remove', params.id); return { ok: true }; });
function dist(a, b) { if (!a || !b || a.lat == null || b.lat == null) return 0; return Math.hypot(a.lat - b.lat, (a.lng - b.lng) * Math.cos(a.lat * Math.PI / 180)); }
A('POST', '/zones/:id/delete', ({ u, params }) => { const z = one('SELECT name FROM zones WHERE id=?', +params.id); run("UPDATE zones SET status='blocked', note='Removed by admin' WHERE id=?", +params.id); audit(u.id, 'zone.remove', z ? z.name : params.id); return { ok: true }; });
A('POST', '/report/:id', ({ u, params, body }) => {
  const r = one('SELECT * FROM reports WHERE id=?', +params.id); if (!r) fail(404, 'Not found');
  const status = ['open', 'investigating', 'closed'].includes(body.status) ? body.status : r.status;
  run('UPDATE reports SET status=?, staff_note=?, updated=? WHERE id=?', status, clean(body.note, 1000) || r.staff_note, now(), r.id);
  notify(r.reporter_id, 'safety', 'Update on case #' + r.id, 'Status: ' + status + (body.note ? ' — ' + clean(body.note, 200) : ''), '/safety');
  audit(u.id, 'report.' + status, 'case ' + r.id, clean(body.note, 200)); return { ok: true };
});
A('POST', '/ticket/:id', ({ u, params, body }) => {
  const t = one('SELECT * FROM tickets WHERE id=?', +params.id); if (!t) fail(404, 'Not found');
  if (clean(body.reply, 3000)) { run('INSERT INTO ticket_msgs(ticket_id,author_id,staff,body,created) VALUES(?,?,1,?,?)', t.id, u.id, clean(body.reply, 3000), now()); notify(t.user_id, 'support', 'Reply on case #' + t.id, clean(body.reply, 140), '/support'); }
  const status = ['open', 'waiting', 'closed'].includes(body.status) ? body.status : (body.reply ? 'waiting' : t.status);
  run('UPDATE tickets SET status=?, updated=? WHERE id=?', status, now(), t.id); audit(u.id, 'ticket.' + status, 'case ' + t.id); return { ok: true };
});
OWN('POST', '/settings', ({ u, body }) => {
  const keys = Object.keys(DEFAULTS); const changed = [];
  for (const k of keys) if (body[k] !== undefined) { const v = clean(body[k], 300); if (S(k) !== v) { run('INSERT OR REPLACE INTO settings(key,value) VALUES(?,?)', k, v); changed.push(k + '=' + v); } }
  if (body.rides_enabled !== undefined && !clean(body.reason, 300) && changed.some(c => c.startsWith('rides_enabled'))) fail(400, 'Give a reason for switching ride operations.');
  audit(u.id, 'settings', changed.join(', ') || 'no change', clean(body.reason, 300));
  for (const set of streams.keys()) push(set, { type: 'refresh' }); return { ok: true };
});
OWN('POST', '/staff', ({ u, body }) => {
  const email = String(body.email || '').trim().toLowerCase(); const x = one('SELECT * FROM users WHERE email=?', email);
  if (!x) fail(404, 'No account with that email. Ask them to sign up first.'); if (x.id === ownerId()) fail(400, 'That is the owner account.'); if (x.suspended) fail(400, 'Unsuspend this account first.');
  run("UPDATE users SET role='admin', staff_role='staff' WHERE id=?", x.id); notify(x.id, 'system', 'Staff access granted', 'You can now open the Staff console from the menu.', '/admin');
  audit(u.id, 'user.make-staff', 'user ' + x.id + ' (' + x.email + ')'); push(x.id, { type: 'refresh' }); return { ok: true, name: x.name };
});
OWN('POST', '/broadcast', ({ u, body }) => {
  const title = clean(body.title, 120), text = clean(body.body, 500); if (!title) fail(400, 'Title required');
  for (const x of all('SELECT id FROM users WHERE suspended=0')) notify(x.id, 'broadcast', title, text, body.link ? clean(body.link, 80) : '');
  audit(u.id, 'broadcast', title); return { ok: true };
});
A('GET', '/export', ({ res }) => {
  const rows = all('SELECT b.id, t.date, t.depart, t.from_text, t.to_text, COALESCE(b.fare, t.fare) AS fare, b.status, b.paid FROM bookings b JOIN trips t ON t.id=b.trip_id ORDER BY b.id');
  const csv = 'id,date,depart,from,to,fare,status,paid\n' + rows.map(r => [r.id, r.date, r.depart, r.from_text, r.to_text, r.fare, r.status, r.paid].map(v => '"' + String(v).replace(/"/g, '""') + '"').join(',')).join('\n');
  res.writeHead(200, { 'Content-Type': 'text/csv', 'Content-Disposition': 'attachment; filename="ridemate-rides.csv"' }); res.end(csv); return null;
});

/* ---------------- static + server ---------------- */
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.mp4': 'video/mp4', '.webm': 'video/webm', '.vtt': 'text/vtt', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json' };
function serveStatic(req, res, pathname) {
  if (pathname.startsWith('/share/')) pathname = '/share.html';
  let fp = path.normalize(path.join(WEB_DIR, decodeURIComponent(pathname)));
  if (!fp.startsWith(WEB_DIR)) { res.writeHead(403); return res.end(); }
  if (fs.existsSync(fp) && fs.statSync(fp).isDirectory()) fp = path.join(fp, 'index.html');
  if (!fs.existsSync(fp)) fp = path.join(WEB_DIR, 'index.html');
  const st = fs.statSync(fp); const ext = path.extname(fp); const type = MIME[ext] || 'application/octet-stream';
  const cache = ext === '.html' ? 'no-cache' : 'public, max-age=604800';
  const range = req.headers.range;
  if (range && /video/.test(type)) {
    const m = /bytes=(\d*)-(\d*)/.exec(range); const start = m[1] ? +m[1] : 0; const end = m[2] ? +m[2] : st.size - 1;
    res.writeHead(206, { 'Content-Type': type, 'Content-Range': `bytes ${start}-${end}/${st.size}`, 'Accept-Ranges': 'bytes', 'Content-Length': end - start + 1, 'Cache-Control': cache });
    return fs.createReadStream(fp, { start, end }).pipe(res);
  }
  res.writeHead(200, { 'Content-Type': type, 'Content-Length': st.size, 'Cache-Control': cache, 'Accept-Ranges': 'bytes' });
  if (req.method === 'HEAD') return res.end();
  fs.createReadStream(fp).pipe(res);
}
const SEC_HEADERS = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin', 'X-Frame-Options': 'SAMEORIGIN', 'Permissions-Policy': 'geolocation=(self), camera=(), microphone=()' };
async function handler(req, res) {
  for (const [k, v] of Object.entries(SEC_HEADERS)) res.setHeader(k, v);
  const url = new URL(req.url, 'http://x'); const pathname = url.pathname;
  try {
    if (!pathname.startsWith('/api/')) return serveStatic(req, res, pathname);
    if (req.method === 'POST' && req.headers.origin && PUBLIC_URL && req.headers.origin !== PUBLIC_URL) fail(403, 'Cross-site request blocked');
    const u = userFrom(req);
    if (pathname === '/api/events') {
      if (!u) fail(401, 'Sign in');
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
      res.write('retry: 4000\n\n'); if (!streams.has(u.id)) streams.set(u.id, new Set()); streams.get(u.id).add(res);
      req.on('close', () => { const s = streams.get(u.id); if (s) { s.delete(res); if (!s.size) streams.delete(u.id); } }); return;
    }
    if (pathname === '/api/poll') {
      if (!u) fail(401, 'Sign in');
      const has = url.searchParams.get('after') !== null && url.searchParams.get('after') !== '';
      const after = Math.max(0, +url.searchParams.get('after') || 0);
      const rows = has ? all('SELECT id, data FROM events WHERE user_id=? AND id>? ORDER BY id LIMIT 50', u.id, after) : [];
      const last = has ? (rows.length ? rows[rows.length - 1].id : after) : ((one('SELECT MAX(id) m FROM events') || {}).m || 0);
      return sendJSON(res, 200, { last, events: rows.map(r => J(r.data, {})) });
    }
    const route = routes.find(r => r.method === req.method && r.re.test(pathname));
    if (!route) fail(404, 'Not found');
    if (!route.opts.public && !u) fail(401, 'Please sign in.');
    if (u && u.suspended && !route.opts.public) fail(403, 'This account is suspended.');
    const body = req.method === 'POST' ? await readBody(req) : {};
    const ctx = { req, res, u, body, params: route.re.exec(pathname).groups || {}, query: Object.fromEntries(url.searchParams) };
    const out = await route.fn(ctx);
    if (out !== null && !res.headersSent) sendJSON(res, 200, out);
  } catch (e) {
    if (!(e instanceof HttpError)) console.error(e);
    if (!res.headersSent) sendJSON(res, e.status || 500, { error: e instanceof HttpError ? e.message : 'Something went wrong on the server.' });
  }
}
const server = http.createServer(handler);
if (require.main === module) {
  server.listen(PORT, HOST, () => {
    console.log(`\n  RideMate is running →  http://localhost:${PORT}`);
    console.log(`  Database:               ${DB_URL ? 'Postgres (' + new URL(DB_URL).hostname + ')' : 'SQLite in ' + DATA_DIR}`);
    console.log(`  Email (SMTP):           ${SMTP ? SMTP.host : 'not configured — sign-ups are active immediately'}`);
    if (!one('SELECT id FROM users LIMIT 1')) console.log(`  First account to sign up${ADMIN_EMAIL ? ' with ' + ADMIN_EMAIL : ''} becomes the admin.\n`);
  });
}
module.exports = handler;
module.exports.handler = handler; module.exports.server = server; module.exports.db = db;
