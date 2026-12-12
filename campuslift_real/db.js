/* ==========================================================================
   RideMate — database layer (zero dependencies)
   - No DATABASE_URL  → built-in SQLite file (local use: `node server.js`)
   - DATABASE_URL set → PostgreSQL (Neon on Vercel, or any Postgres)
   Both expose the same synchronous one/all/run/exec API, so the app code is
   identical. For Postgres, a small worker thread speaks the Postgres wire
   protocol (TLS + SCRAM-SHA-256) and the main thread waits for each reply.
   ========================================================================== */
'use strict';
const path = require('node:path');
const fs = require('node:fs');

/* tables whose rows have an `id` column — INSERTs into them return the new id */
const ID_TABLES = new Set(['users', 'zones', 'trips', 'bookings', 'messages', 'notifications', 'ratings', 'reports', 'tickets', 'ticket_msgs', 'docs', 'audit', 'routes', 'events']);
/* primary keys for INSERT OR REPLACE / IGNORE on tables without `id` */
const PKEYS = { settings: ['key'], codes: ['email', 'purpose'], blocks: ['user_id', 'blocked_id'], sessions: ['token'] };

function openSqlite(file) {
  const { DatabaseSync } = require('node:sqlite');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;');
  const cache = new Map();
  const q = (sql) => { let s = cache.get(sql); if (!s) { s = db.prepare(sql); cache.set(sql, s); } return s; };
  const fix = (a) => a.map(v => (typeof v === 'number' && !Number.isFinite(v)) ? null : typeof v === 'boolean' ? (v ? 1 : 0) : v === undefined ? null : v);
  return {
    kind: 'sqlite',
    exec: (sql) => db.exec(sql),
    one: (sql, ...a) => q(sql).get(...fix(a)),
    all: (sql, ...a) => q(sql).all(...fix(a)),
    run: (sql, ...a) => { const r = q(sql).run(...fix(a)); return { changes: Number(r.changes), lastInsertRowid: Number(r.lastInsertRowid) }; },
    addColumn: (table, col) => { try { db.exec(`ALTER TABLE ${table} ADD COLUMN ${col}`); } catch {} },
    lock() {}, unlock() {},
    tx(fn) { db.exec('BEGIN IMMEDIATE'); try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { try { db.exec('ROLLBACK'); } catch {} throw e; } },
    lockKey() {} // BEGIN IMMEDIATE already lets only one writer in
  };
}

/* ---------- SQL translation SQLite → Postgres ---------- */
function ddlToPg(sql) {
  return sql.replace(/PRAGMA[^;]*;/gi, '')
    .replace(/\bINTEGER PRIMARY KEY\b/g, 'BIGSERIAL PRIMARY KEY')
    .replace(/\bINTEGER\b/g, 'BIGINT')
    .replace(/\bREAL\b/g, 'DOUBLE PRECISION');
}
function toPg(sql) {
  let s = sql.trim();
  let m;
  if ((m = /^INSERT OR (IGNORE|REPLACE) INTO\s+(\w+)\s*\(([^)]*)\)/i.exec(s))) {
    const mode = m[1].toUpperCase(), table = m[2], cols = m[3].split(',').map(c => c.trim());
    s = s.replace(/^INSERT OR (IGNORE|REPLACE) INTO/i, 'INSERT INTO');
    const pk = PKEYS[table] || ['id'];
    if (mode === 'IGNORE') s += ' ON CONFLICT DO NOTHING';
    else { const upd = cols.filter(c => !pk.includes(c)); const sets = upd.map(c => `${c}=EXCLUDED.${c}`); if (table === 'codes' && !cols.includes('attempts')) sets.push('attempts=0'); /* REPLACE in SQLite resets other columns */
      s += ` ON CONFLICT (${pk.join(',')}) DO ` + (sets.length ? 'UPDATE SET ' + sets.join(', ') : 'NOTHING'); }
  }
  if ((m = /^INSERT INTO\s+(\w+)/i.exec(s)) && ID_TABLES.has(m[1]) && !/\bRETURNING\b/i.test(s)) s += ' RETURNING id';
  // ? → $n (outside quotes)
  let out = '', n = 0, inS = false;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === "'") inS = !inS;
    if (ch === '?' && !inS) { out += '$' + (++n); continue; }
    out += ch;
  }
  return out;
}

/* ---------- worker: Postgres wire protocol ---------- */
const WORKER = String.raw`
'use strict';
const { parentPort, workerData } = require('node:worker_threads');
const net = require('node:net'), tls = require('node:tls'), crypto = require('node:crypto');
const flag = new Int32Array(workerData.sab);
const port = workerData.port;
const U = new URL(workerData.url);
const CFG = { host: U.hostname, port: +(U.port || 5432), user: decodeURIComponent(U.username), password: decodeURIComponent(U.password), database: decodeURIComponent(U.pathname.slice(1) || 'postgres'),
  ssl: (U.searchParams.get('sslmode') || (/^(localhost|127\.|::1)/.test(U.hostname) ? 'disable' : 'require')) !== 'disable',
  options: U.searchParams.get('options') || '' };
let sock = null, buf = Buffer.alloc(0), waiters = [], params = {};
const NUM = new Set([20, 21, 23, 26, 700, 701, 1700]);

function msg(type, body) { const len = Buffer.alloc(4); len.writeInt32BE(body.length + 4); return Buffer.concat([type ? Buffer.from(type) : Buffer.alloc(0), len, body]); }
function cstr(s) { return Buffer.concat([Buffer.from(String(s), 'utf8'), Buffer.from([0])]); }
function onData(d) { buf = Buffer.concat([buf, d]); pump(); }
function pump() { while (buf.length >= 5) { const len = buf.readInt32BE(1); if (buf.length < len + 1) return; const m = { type: String.fromCharCode(buf[0]), body: buf.subarray(5, len + 1) }; buf = buf.subarray(len + 1); const w = waiters[0]; if (w) w(m); else queued.push(m); } }
let queued = [];
function next() { return new Promise((res, rej) => { if (queued.length) return res(queued.shift()); if (!sock || sock.destroyed) return rej(new Error('connection closed')); waiters.push((m) => { waiters.shift(); res(m); }); }); }
function pgError(body) { const f = {}; let i = 0; while (i < body.length && body[i] !== 0) { const code = String.fromCharCode(body[i]); const end = body.indexOf(0, i + 1); f[code] = body.subarray(i + 1, end).toString('utf8'); i = end + 1; } const e = new Error(f.M || 'database error'); e.code = f.C; e.detail = f.D; return e; }

function rawConnect() {
  return new Promise((resolve, reject) => {
    const s = net.connect(CFG.port, CFG.host);
    s.setNoDelay(true); s.once('error', reject);
    s.once('connect', () => {
      if (!CFG.ssl) { s.removeListener('error', reject); return resolve(s); }
      const req = Buffer.alloc(8); req.writeInt32BE(8); req.writeInt32BE(80877103, 4); s.write(req);
      s.once('data', (d) => {
        if (d[0] !== 0x53) return reject(new Error('Postgres server refused SSL'));
        const t = tls.connect({ socket: s, servername: net.isIP(CFG.host) ? undefined : CFG.host, rejectUnauthorized: (U.searchParams.get('sslmode') || '') !== 'no-verify' && process.env.PG_INSECURE_TLS !== '1' });
        t.once('secureConnect', () => { s.removeListener('error', reject); resolve(t); }); t.once('error', reject);
      });
    });
  });
}
function hmac(k, d) { return crypto.createHmac('sha256', k).update(d).digest(); }
function sha(d) { return crypto.createHash('sha256').update(d).digest(); }
function xor(a, b) { const o = Buffer.alloc(a.length); for (let i = 0; i < a.length; i++) o[i] = a[i] ^ b[i]; return o; }

async function connect() {
  if (sock && !sock.destroyed) return;
  buf = Buffer.alloc(0); queued = []; waiters = [];
  sock = await rawConnect();
  sock.on('data', onData);
  sock.on('error', () => {}); sock.on('close', () => { const ws = waiters; waiters = []; for (const w of ws) w({ type: '!', body: Buffer.alloc(0) }); });
  const p = [cstr('user'), cstr(CFG.user), cstr('database'), cstr(CFG.database), cstr('application_name'), cstr('campuslift'), cstr('client_encoding'), cstr('UTF8')];
  if (CFG.options) p.push(cstr('options'), cstr(CFG.options));
  const ver = Buffer.alloc(4); ver.writeInt32BE(196608);
  sock.write(msg(null, Buffer.concat([ver, ...p, Buffer.from([0])])));
  let scram = null;
  for (;;) {
    const m = await next();
    if (m.type === '!') throw new Error('connection closed during login');
    if (m.type === 'E') throw pgError(m.body);
    if (m.type === 'R') {
      const code = m.body.readInt32BE(0);
      if (code === 0) continue;
      if (code === 3) { sock.write(msg('p', cstr(CFG.password))); continue; }
      if (code === 5) { const salt = m.body.subarray(4, 8); const inner = crypto.createHash('md5').update(CFG.password + CFG.user).digest('hex'); const outer = 'md5' + crypto.createHash('md5').update(Buffer.concat([Buffer.from(inner), salt])).digest('hex'); sock.write(msg('p', cstr(outer))); continue; }
      if (code === 10) {
        const mechs = m.body.subarray(4).toString('utf8').split('\0');
        if (!mechs.includes('SCRAM-SHA-256')) throw new Error('Unsupported auth: ' + mechs.join(','));
        const nonce = crypto.randomBytes(18).toString('base64');
        scram = { nonce, bare: 'n=*,r=' + nonce };
        const first = Buffer.from('n,,' + scram.bare); const len = Buffer.alloc(4); len.writeInt32BE(first.length);
        sock.write(msg('p', Buffer.concat([cstr('SCRAM-SHA-256'), len, first]))); continue;
      }
      if (code === 11) {
        const sf = m.body.subarray(4).toString('utf8'); const a = Object.fromEntries(sf.split(',').map(x => [x[0], x.slice(2)]));
        if (!a.r.startsWith(scram.nonce)) throw new Error('SCRAM nonce mismatch');
        const salted = crypto.pbkdf2Sync(CFG.password.normalize('NFKC'), Buffer.from(a.s, 'base64'), +a.i, 32, 'sha256');
        const ck = hmac(salted, 'Client Key'), sk = hmac(salted, 'Server Key');
        const without = 'c=biws,r=' + a.r; const auth = scram.bare + ',' + sf + ',' + without;
        const proof = xor(ck, hmac(sha(ck), auth)).toString('base64');
        scram.server = hmac(sk, auth).toString('base64');
        sock.write(msg('p', Buffer.from(without + ',p=' + proof))); continue;
      }
      if (code === 12) { const v = m.body.subarray(4).toString('utf8'); if (v.slice(2) !== scram.server) throw new Error('SCRAM server signature mismatch'); continue; }
      throw new Error('Unsupported auth method ' + code);
    }
    if (m.type === 'S') { const [k, v] = m.body.toString('utf8').split('\0'); params[k] = v; continue; }
    if (m.type === 'K' || m.type === 'N') continue;
    if (m.type === 'Z') return;
  }
}
function parseVal(t, s) { if (s === null) return null; if (NUM.has(t)) return Number(s); if (t === 16) return s === 't' ? 1 : 0; return s; }
async function query(sql, args, simple) {
  await connect();
  if (simple) sock.write(msg('Q', cstr(sql)));
  else {
    const vals = (args || []).map(v => v === null || v === undefined || (typeof v === 'number' && !Number.isFinite(v)) ? null : typeof v === 'boolean' ? (v ? '1' : '0') : String(v));
    const n = Buffer.alloc(2); n.writeInt16BE(0);
    const bindParts = [cstr(''), cstr(''), (() => { const b = Buffer.alloc(2); b.writeInt16BE(0); return b; })(), (() => { const b = Buffer.alloc(2); b.writeInt16BE(vals.length); return b; })()];
    for (const v of vals) { if (v === null) { const b = Buffer.alloc(4); b.writeInt32BE(-1); bindParts.push(b); } else { const d = Buffer.from(v, 'utf8'); const l = Buffer.alloc(4); l.writeInt32BE(d.length); bindParts.push(l, d); } }
    bindParts.push((() => { const b = Buffer.alloc(2); b.writeInt16BE(0); return b; })());
    const exec = Buffer.alloc(4); exec.writeInt32BE(0);
    sock.write(Buffer.concat([msg('P', Buffer.concat([cstr(''), cstr(sql), n])), msg('B', Buffer.concat(bindParts)), msg('D', Buffer.concat([Buffer.from('P'), cstr('')])), msg('E', Buffer.concat([cstr(''), exec])), msg('S', Buffer.alloc(0))]));
  }
  let cols = [], rows = [], changes = 0, err = null;
  for (;;) {
    const m = await next();
    if (m.type === '!') throw new Error('connection closed');
    if (m.type === 'T') {
      const c = m.body.readInt16BE(0); cols = []; let i = 2;
      for (let k = 0; k < c; k++) { const end = m.body.indexOf(0, i); const name = m.body.subarray(i, end).toString('utf8'); i = end + 1; const type = m.body.readInt32BE(i + 6); i += 18; cols.push([name, type]); }
    } else if (m.type === 'D') {
      const c = m.body.readInt16BE(0); let i = 2; const row = {};
      for (let k = 0; k < c; k++) { const l = m.body.readInt32BE(i); i += 4; let v = null; if (l >= 0) { v = m.body.subarray(i, i + l).toString('utf8'); i += l; } row[cols[k][0]] = parseVal(cols[k][1], v); }
      rows.push(row);
    } else if (m.type === 'C') { const tag = m.body.toString('utf8').replace(/\0$/, '').split(' '); changes += +tag[tag.length - 1] || 0; }
    else if (m.type === 'E') err = pgError(m.body);
    else if (m.type === 'Z') { if (err) throw err; return { rows, changes }; }
  }
}
port.on('message', async (req) => {
  let out;
  try {
    let r;
    try { r = await query(req.sql, req.args, req.simple); }
    catch (e) { if (/connection closed|ECONNRESET|EPIPE|not connected/i.test(e.message) && !req.noRetry) { try { sock && sock.destroy(); } catch {} sock = null; r = await query(req.sql, req.args, req.simple); } else throw e; }
    out = { ok: true, rows: r.rows, changes: r.changes };
  } catch (e) { out = { ok: false, message: e.message, code: e.code, detail: e.detail }; }
  port.postMessage(out); Atomics.store(flag, 0, 1); Atomics.notify(flag, 0);
});
`;

function openPostgres(url) {
  const { Worker, MessageChannel, receiveMessageOnPort } = require('node:worker_threads');
  const sab = new SharedArrayBuffer(4); const flag = new Int32Array(sab);
  const { port1, port2 } = new MessageChannel();
  const worker = new Worker(WORKER, { eval: true, workerData: { sab, port: port2, url }, transferList: [port2] });
  worker.unref(); port1.unref();
  const cache = new Map();
  const tr = (sql) => { let s = cache.get(sql); if (s === undefined) { s = toPg(sql); cache.set(sql, s); } return s; };
  function call(sql, args, simple) {
    Atomics.store(flag, 0, 0);
    port1.postMessage({ sql, args, simple });
    const r = Atomics.wait(flag, 0, 0, +(process.env.DB_TIMEOUT_MS || 25000));
    if (r === 'timed-out') throw new Error('Database did not answer in time');
    const m = receiveMessageOnPort(port1);
    if (!m) throw new Error('Database reply missing');
    if (!m.message.ok) { const e = new Error(m.message.message); e.code = m.message.code; e.detail = m.message.detail; throw e; }
    return m.message;
  }
  return {
    kind: 'postgres',
    exec: (sql) => { call(ddlToPg(sql), [], true); },
    one: (sql, ...a) => call(tr(sql), a).rows[0],
    all: (sql, ...a) => call(tr(sql), a).rows,
    run: (sql, ...a) => { const r = call(tr(sql), a); return { changes: r.changes, lastInsertRowid: r.rows[0] && r.rows[0].id != null ? r.rows[0].id : 0 }; },
    addColumn: (table, col) => { call(ddlToPg(`ALTER TABLE ${table} ADD COLUMN IF NOT EXISTS ${col}`), [], true); },
    /* transaction-scoped lock: safe through connection poolers (PgBouncer / Neon -pooler) */
    lock() { call('BEGIN; SELECT pg_advisory_xact_lock(424242)', [], true); },
    unlock() { call('COMMIT', [], true); },
    /* all-or-nothing block; lockKey() inside it makes other servers wait their turn for the same trip */
    tx(fn) { call('BEGIN', [], true); try { const r = fn(); call('COMMIT', [], true); return r; } catch (e) { try { call('ROLLBACK', [], true); } catch {} throw e; } },
    lockKey(k) { call('SELECT pg_advisory_xact_lock(' + (Math.floor(+k) || 0) + ')', [], true); }
  };
}

function open({ url, sqliteFile }) { return url ? openPostgres(url) : openSqlite(sqliteFile); }
module.exports = { open, toPg, ddlToPg };
