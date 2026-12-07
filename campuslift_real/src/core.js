/* ==========================================================================
   CAMPUSLIFT — core: state, API client, live events, router, overlays, render
   ========================================================================== */
const state = {
  route:'/', params:{}, theme:'light', motion:'full',
  me:null, S:null, settings:{}, loaded:false, admin:null,
  find:{from:'', to:'', date:'', time:'', zone:'', route:'', results:null, loading:false},
  chat:{}, rideTab:'upcoming', adminFilter:{}, offerStep:1, offer:null, pendingScroll:null, popover:null
};
const LS = { get(k,d){ try{ const v = localStorage.getItem('cl.'+k); return v==null?d:JSON.parse(v); }catch(e){ return d; } }, set(k,v){ try{ localStorage.setItem('cl.'+k, JSON.stringify(v)); }catch(e){} } };
const prefs = Object.assign({theme:'system', motion:'system', textScale:1, sidebarCollapsed:false}, LS.get('prefs', {}));
function savePrefs(){ LS.set('prefs', prefs); }

/* ---------- utils ---------- */
function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
function inr(n){ return '₹'+(+n||0); }
function pad2(n){ return String(n).padStart(2,'0'); }
function el(sel, root){ return (root||document).querySelector(sel); }
function els(sel, root){ return Array.from((root||document).querySelectorAll(sel)); }
function today(){ return new Date().toLocaleDateString('en-CA'); }
function addDays(d, n){ const x = new Date(d+'T12:00:00'); x.setDate(x.getDate()+n); return x.toLocaleDateString('en-CA'); }
function fmtDate(d){ if(!d) return ''; const t = today(); if(d===t) return 'Today'; if(d===addDays(t,1)) return 'Tomorrow'; if(d===addDays(t,-1)) return 'Yesterday';
  return new Date(d+'T12:00:00').toLocaleDateString('en-IN',{weekday:'short', day:'numeric', month:'short'}); }
function fmtTime(hm){ if(!hm) return ''; const [h,m] = hm.split(':').map(Number); return ((h%12)||12)+':'+pad2(m)+' '+(h<12?'AM':'PM'); }
function ago(ts){ if(!ts) return ''; const s = Math.round((Date.now()-ts)/1000); if(s<45) return 'just now'; const m = Math.round(s/60); if(m<60) return m+' min ago'; const h = Math.round(m/60); if(h<24) return h+' h ago';
  return new Date(ts).toLocaleDateString('en-IN',{day:'numeric', month:'short'}); }
function clock(ts){ return new Date(ts).toLocaleTimeString('en-IN',{hour:'numeric', minute:'2-digit'}); }
function prefersDark(){ return window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches; }
function prefersReducedMotion(){ return window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches; }
function applyTheme(){ state.theme = prefs.theme==='system' ? (prefersDark()?'dark':'light') : prefs.theme; document.documentElement.setAttribute('data-theme', state.theme); }
function applyMotion(){ state.motion = prefs.motion==='system' ? (prefersReducedMotion()?'reduced':'full') : prefs.motion; document.documentElement.setAttribute('data-motion', state.motion); }
function applyTextScale(){ document.documentElement.style.setProperty('--text-scale', prefs.textScale||1); document.documentElement.style.fontSize = (100*(prefs.textScale||1))+'%'; }
function toggleTheme(){ prefs.theme = state.theme==='dark' ? 'light' : 'dark'; savePrefs(); applyTheme(); render(); }
function isOffline(){ return navigator.onLine===false; }

/* ---------- API ---------- */
async function api(path, body, method){
  const opt = {method: method || (body!==undefined ? 'POST' : 'GET'), headers:{}, credentials:'same-origin'};
  if(body!==undefined){ opt.headers['Content-Type'] = 'application/json'; opt.body = JSON.stringify(body); }
  let res;
  try{ res = await fetch(path, opt); }catch(e){ throw new Error('You appear to be offline. Check your connection and try again.'); }
  let data = {}; try{ data = await res.json(); }catch(e){}
  if(res.status===401 && state.me && !/\/api\/auth\//.test(path)){ state.me = null; state.S = null; nav('/join?mode=login'); }
  if(!res.ok) { const err = new Error(data.error || ('Request failed ('+res.status+')')); err.status = res.status; throw err; }
  return data;
}
/* run an action with a busy button, toast errors, refresh state */
async function run(btn, fn, okMsg){
  if(btn && btn.disabled) return;
  const label = btn ? btn.innerHTML : '';
  if(btn){ btn.disabled = true; btn.classList.add('is-busy'); }
  try{
    const out = await fn();
    if(okMsg) toast(okMsg);
    return out;
  }catch(e){ toast(esc(e.message), 'err'); return undefined; }
  finally{ if(btn && document.contains(btn)){ btn.disabled = false; btn.classList.remove('is-busy'); btn.innerHTML = label; } }
}
async function loadMe(){ const r = await api('/api/me'); state.me = r.user; state.settings = r.settings||{}; return r.user; }
async function refresh(silent){
  if(!state.me) return;
  try{
    const S = await api('/api/state'); state.S = S; state.me = S.me; state.settings = S.settings;
    if(state.me.role==='admin' && /^\/admin/.test(state.route)) state.admin = await api('/api/admin/state');
  }catch(e){ if(!silent) toast(esc(e.message),'err'); }
  if(!silent || !isTyping()) render();
}
function isTyping(){ const a = document.activeElement; return a && /input|textarea|select/i.test(a.tagName) && a.closest('#app') && !a.closest('[data-live-ok]'); }
let refreshTimer = null;
function softRefresh(){ clearTimeout(refreshTimer); refreshTimer = setTimeout(()=>refresh(true), 120); }

/* live updates over server-sent events */
let ES = null, POLL = null, lastEv = -1;
function onLive(d){
  if(d.toast && !(d.type==='message' && state.route==='/messages' && +state.params.id===d.booking)) toast(esc(d.toast), d.sos?'err':'');
  if(d.type==='message' && state.chat[d.booking]) loadChat(d.booking);
  softRefresh();
}
function connectEvents(){
  if(ES || POLL || !state.me) return;
  /* hosted on serverless (Vercel): ask for new events every few seconds; own server: one live stream */
  if((state.settings && state.settings.livePoll) || !window.EventSource){
    const tick = async()=>{ if(!state.me){ disconnectEvents(); return; } if(document.hidden) return;
      try{ const r = await fetch('/api/poll?after='+(lastEv<0?'':lastEv), {credentials:'same-origin'}); if(!r.ok) return; const j = await r.json();
        if(lastEv<0){ lastEv = j.last||0; return; } lastEv = j.last || lastEv; (j.events||[]).forEach(onLive); }catch(x){} };
    POLL = setInterval(tick, 3500); tick(); document.addEventListener('visibilitychange', ()=>{ if(!document.hidden && POLL) tick(); });
    return;
  }
  ES = new EventSource('/api/events');
  ES.onmessage = (e)=>{ let d = {}; try{ d = JSON.parse(e.data); }catch(x){} onLive(d); };
  ES.onerror = ()=>{ if(!state.me){ ES.close(); ES = null; } };
}
function disconnectEvents(){ if(ES){ ES.close(); ES = null; } if(POLL){ clearInterval(POLL); POLL = null; lastEv = -1; } }

/* ---------- router ---------- */
const ROUTES = {
  '/':              {screen:'HomeScreen',        group:'public', title:'Your campus route. One shared seat.'},
  '/join':          {screen:'JoinScreen',        group:'public', title:'Sign in or create an account'},
  '/policies':      {screen:'PoliciesScreen',    group:'public', title:'Policies & guidelines'},
  '/app':           {screen:'DashboardScreen',   group:'app', title:'Home', nav:'/app'},
  '/find':          {screen:'FindScreen',        group:'app', title:'Find a Ride', nav:'/find'},
  '/offer':         {screen:'OfferScreen',       group:'app', title:'Offer a Ride', nav:'/offer'},
  '/trips':         {screen:'TripsScreen',       group:'app', title:'My trips & requests', nav:'/trips', parent:'/offer'},
  '/rides':         {screen:'RidesScreen',       group:'app', title:'My Rides', nav:'/rides'},
  '/ride':          {screen:'RideScreen',        group:'app', title:'Ride', nav:'/rides', parent:'/rides'},
  '/messages':      {screen:'MessagesScreen',    group:'app', title:'Messages', nav:'/messages'},
  '/notifications': {screen:'NotificationsScreen',group:'app', title:'Notifications', nav:'/notifications'},
  '/commute':       {screen:'CommuteScreen',     group:'app', title:'Daily Commute', nav:'/commute'},
  '/safety':        {screen:'SafetyScreen',      group:'app', title:'Safety Centre', nav:'/safety'},
  '/support':       {screen:'SupportScreen',     group:'app', title:'Support', nav:'/support'},
  '/profile':       {screen:'ProfileScreen',     group:'app', title:'Profile', nav:'/profile'},
  '/vehicle':       {screen:'VehicleScreen',     group:'app', title:'Driver verification', nav:'/vehicle', parent:'/profile'},
  '/contacts':      {screen:'ContactsScreen',    group:'app', title:'Emergency contacts', nav:'/contacts', parent:'/profile'},
  '/zones':         {screen:'ZonesScreen',       group:'app', title:'Routes & pickup points', nav:'/zones', parent:'/profile'},
  '/settings':      {screen:'SettingsScreen',    group:'app', title:'Settings & privacy', nav:'/settings', parent:'/profile'}
};
const ADMIN_PAGES = [['overview','Overview','layout'],['drivers','Driver reviews','shield-check'],['safety','Safety & SOS','alert-triangle'],['support','Support cases','headphones'],
  ['users','Users','users'],['rides','Rides & trips','route'],['zones','Routes & zones','pin'],['settings','Operations & settings','settings'],['audit','Audit log','file']];
const OWNER_PAGES = ['settings','audit'];
function isOwnerMe(){ return !!(state.me && state.me.isOwner); }
function adminPages(){ return ADMIN_PAGES.filter(p=>isOwnerMe() || !OWNER_PAGES.includes(p[0])); }
ADMIN_PAGES.forEach(p=>{ ROUTES['/admin'+(p[0]==='overview'?'':'/'+p[0])] = {screen:'AdminScreen', group:'admin', title:p[1], adminPage:p[0], nav:p[0]}; });

function nav(path){ if(location.hash === '#'+path){ render(); return; } location.hash = path; }
function parseHash(){
  const raw = (location.hash||'#/').replace(/^#/,'') || '/';
  const [path, qs] = raw.split('?'); const params = {};
  if(qs) qs.split('&').forEach(p=>{ const [k,v] = p.split('='); params[decodeURIComponent(k)] = decodeURIComponent(v||''); });
  return {path:path||'/', params};
}

/* ---------- overlays ---------- */
let overlayReturn = null;
function focusables(root){ return els('a[href],button:not([disabled]),input:not([disabled]):not([type="hidden"]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])', root).filter(n=>n.offsetParent!==null || n.getClientRects().length); }
function overlayRoot(){ return el('[data-scrim][role="dialog"]') || el('[data-sheetwrap]') || el('[data-sidedrawer]'); }
function isOverlayOpen(){ return !!el('#overlay-host').children.length; }
function closeOverlay(){
  els('.scrim.is-open,.sheet-wrap.is-open,.side-drawer.is-open').forEach(n=>n.classList.remove('is-open'));
  document.body.classList.remove('is-locked');
  const back = overlayReturn; overlayReturn = null;
  setTimeout(()=>{ const h = el('#overlay-host'); if(h && !h.querySelector('.is-open')) h.innerHTML = ''; }, 250);
  if(back && document.contains(back)) { try{ back.focus({preventScroll:true}); }catch(e){} }
}
function beginOverlay(){ const a = document.activeElement; if(!isOverlayOpen() && a && a!==document.body) overlayReturn = a; closePopovers(); }
function openModal(html, opts){
  const o = opts||{}; beginOverlay();
  el('#overlay-host').innerHTML = '<div class="scrim" data-scrim role="dialog" aria-modal="true" aria-label="'+esc(o.label||'Dialog')+'">'
    + '<div class="modal '+(o.wide?'modal-wide':'')+'">'+(o.bare?html:'<div class="modal-body" style="padding-top:22px">'+html+'</div>')+'</div></div>';
  document.body.classList.add('is-locked');
  requestAnimationFrame(()=>{ const s = el('[data-scrim]'); if(!s) return; s.classList.add('is-open');
    s.addEventListener('mousedown', e=>{ if(e.target===s) closeOverlay(); });
    const f = s.querySelector('input:not([type=hidden]), textarea, select, button, [href]'); if(f) f.focus({preventScroll:true}); });
}
function openSheet(html, opts){
  const o = opts||{}; beginOverlay();
  el('#overlay-host').innerHTML = '<div class="scrim" data-scrim style="background:rgba(8,20,32,.32)"></div><div class="sheet-wrap" data-sheetwrap role="dialog" aria-modal="true" aria-label="'+esc(o.label||'Details')+'"><div class="sheet"><div class="sheet-grab"><span style="display:block;width:40px;height:4px;border-radius:99px;background:var(--line-strong);margin:8px auto"></span></div>'+html+'</div></div>';
  document.body.classList.add('is-locked');
  requestAnimationFrame(()=>{ const sc = el('[data-scrim]'); if(!sc) return; sc.classList.add('is-open'); el('[data-sheetwrap]').classList.add('is-open'); sc.addEventListener('click', closeOverlay);
    const f = el('[data-sheetwrap] button, [data-sheetwrap] [href]'); if(f) f.focus({preventScroll:true}); });
}
function confirmBox(title, body, okLabel, opts){
  const o = opts||{};
  return new Promise(resolve=>{
    openModal('<h3>'+esc(title)+'</h3><p class="small ink-2" style="margin:8px 0 14px">'+body+'</p>'
      + (o.reason ? '<div class="field"><label for="cf-reason">'+esc(o.reason)+'</label><textarea class="textarea" id="cf-reason" rows="3" maxlength="300"></textarea></div>' : '')
      + (o.input ? '<div class="field"><label for="cf-input">'+esc(o.input)+'</label><input class="input" id="cf-input" '+(o.inputAttrs||'')+'></div>' : '')
      + '<div class="row gap-8" style="justify-content:flex-end;margin-top:16px"><button class="btn btn-ghost" data-cf="no">Back</button><button class="btn '+(o.danger?'btn-danger':'btn-primary')+'" data-cf="yes">'+esc(okLabel||'Confirm')+'</button></div>', {label:title});
    setTimeout(()=>{
      const host = el('#overlay-host');
      host.querySelector('[data-cf="no"]').onclick = ()=>{ closeOverlay(); resolve(null); };
      host.querySelector('[data-cf="yes"]').onclick = ()=>{
        const r = host.querySelector('#cf-reason'), i = host.querySelector('#cf-input');
        if(o.reason && o.reasonRequired && r && !r.value.trim()){ r.focus(); r.classList.add('is-error'); return; }
        const val = {reason: r ? r.value.trim() : '', input: i ? i.value : ''}; closeOverlay(); resolve(val);
      };
    }, 20);
  });
}

/* ---------- toast ---------- */
function toast(msg, type, opts){
  const o = opts||{}; const host = el('#toast-host'); if(!host) return;
  const t = document.createElement('div'); t.className = 'toast '+(type||'');
  t.setAttribute('role', type==='err' ? 'alert' : 'status');
  t.innerHTML = icon(type==='err'||type==='warn'?'alert-triangle':'check-circle')+'<span style="flex:1">'+msg+'</span>';
  host.appendChild(t); requestAnimationFrame(()=>t.classList.add('is-in'));
  setTimeout(()=>{ t.classList.remove('is-in'); setTimeout(()=>t.remove(), 200); }, o.ms || (type==='err'?5600:3400));
}

/* ---------- reveal + counters ---------- */
let revealObserver = null;
function setupReveal(){
  if(revealObserver) revealObserver.disconnect();
  const nodes = els('.reveal:not(.is-in)'); if(!nodes.length) return;
  if(state.motion==='reduced' || !('IntersectionObserver' in window)){ nodes.forEach(n=>n.classList.add('is-in')); return; }
  revealObserver = new IntersectionObserver((entries)=>{ entries.forEach(en=>{ if(en.isIntersecting){ en.target.classList.add('is-in'); revealObserver.unobserve(en.target); } }); }, {rootMargin:'0px 0px -8% 0px', threshold:.08});
  nodes.forEach(n=>revealObserver.observe(n));
}
function countUp(){
  if(state.motion==='reduced' || !('IntersectionObserver' in window)) return;
  const nodes = els('[data-count]:not([data-counted])'); if(!nodes.length) return;
  const io = new IntersectionObserver((entries)=>{ entries.forEach(en=>{ if(!en.isIntersecting) return; const node = en.target; io.unobserve(node); node.setAttribute('data-counted','');
    const target = parseFloat(node.getAttribute('data-count')); const suffix = node.getAttribute('data-suffix')||''; const start = performance.now();
    (function tick(t){ const p = Math.min(1,(t-start)/900); node.textContent = Math.round(target*(1-Math.pow(1-p,3)))+suffix; if(p<1) requestAnimationFrame(tick); })(start); }); }, {threshold:.4});
  nodes.forEach(n=>io.observe(n));
}

/* ---------- render ---------- */
function render(){
  const {path, params} = parseHash();
  const r = ROUTES[path];
  if(!r){ location.replace('#/'); return; }
  if((r.group==='app' || r.group==='admin') && !state.me){ location.replace('#/join?mode=login&next='+encodeURIComponent(location.hash.slice(1) || path)); return; }
  if(r.group==='admin' && state.me.role!=='admin'){ location.replace('#/app'); return; }
  if(r.group==='admin' && OWNER_PAGES.includes(r.adminPage) && !isOwnerMe()){ location.replace('#/admin'); return; }
  if((r.group==='app'||r.group==='admin') && !state.S){ el('#app').innerHTML = '<div class="boot"><span class="brand-mark">'+icon('route')+'</span><span class="small muted">Loading your rides…</span></div>'; return; }
  if(r.group==='admin' && !state.admin){ api('/api/admin/state').then(a=>{ state.admin = a; render(); }).catch(e=>toast(esc(e.message),'err')); el('#app').innerHTML = '<div class="boot"><span class="small muted">Loading the console…</span></div>'; return; }
  const prevRoute = state.route, prevScroll = window.scrollY;
  const sbScroll = (el('.sb-scroll')||{}).scrollTop || 0;
  const changed = prevRoute !== path || JSON.stringify(params)!==JSON.stringify(state.params);
  state.route = path; state.params = params;
  const focusId = document.activeElement && document.activeElement.id;
  const screen = window[r.screen];
  let body; try{ body = screen ? screen(params, r) : '<div class="wrap section"><h1>Not found</h1></div>'; }catch(e){ console.error(e); body = '<div class="card card-pad"><b>Something went wrong showing this page.</b><p class="small muted">'+esc(e.message)+'</p></div>'; }
  const html = r.group==='admin' ? adminShell(body, r) : r.group==='app' ? appShell(body, r, params) : publicShell(body, r);
  el('#app').innerHTML = html;
  document.title = (r.title||'CampusLift') + ' · CampusLift';
  applyTheme(); applyMotion();
  const view = el('#view');
  if(prevRoute!==path && view && state.motion!=='reduced' && !window.__vt) view.classList.add('page-in');
  setupReveal(); countUp(); bindHeader();
  if(typeof afterRender==='function') afterRender(r, changed);
  const sb = el('.sb-scroll'); if(sb) sb.scrollTop = sbScroll;
  if(!changed){ window.scrollTo(0, prevScroll); if(focusId){ const f = document.getElementById(focusId); if(f) try{ f.focus({preventScroll:true}); }catch(e){} } }
  else if(state.pendingScroll){ const id = state.pendingScroll; state.pendingScroll = null; setTimeout(()=>scrollToId(id), 40); }
  else window.scrollTo(0,0);
  if(prevRoute!==path){ const live = el('#sr-live'); if(live) live.textContent = 'Opened '+(r.title||'page'); if(view) view.focus({preventScroll:true}); }
  if(typeof motionInit==='function') motionInit();
}
function scrollToId(id){ const n = document.getElementById(id); if(!n) return; window.scrollTo({top:n.getBoundingClientRect().top+window.scrollY-76, behavior: state.motion==='reduced'?'auto':'smooth'}); }
