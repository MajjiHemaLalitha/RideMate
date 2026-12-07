/* ==========================================================================
   CAMPUSLIFT V3 PRO — Motion engine
   One rAF scroll loop (transform/opacity only), scroll-scrubbed film canvas,
   pinned horizontal reel, parallax, split-text reveals, spotlight + tilt +
   magnetic + ripple micro-interactions, view transitions, keyboard shortcuts.
   Everything is off for reduced motion; native scrolling is never hijacked.
   ========================================================================== */
Object.assign(ICONS, {
  copy:'<rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
  inbox:'<path d="M3 13h5l1.5 3h5L16 13h5"/><path d="M5.5 5h13L21 13v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-5z"/>',
  layout:'<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M3 9h18M9 21V9"/>',
  'log-in':'<path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/><path d="M10 17l5-5-5-5M15 12H3"/>',
  mail:'<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="m3.5 7 8.5 6 8.5-6"/>',
  megaphone:'<path d="M3 11v2a1 1 0 0 0 1 1h3l6 4V6L7 10H4a1 1 0 0 0-1 1z"/><path d="M17 8.5a5 5 0 0 1 0 7"/>',
  send:'<path d="M21 3 10 14"/><path d="m21 3-7 18-4-7-7-4z"/>',
  slash:'<circle cx="12" cy="12" r="9"/><path d="m5.6 5.6 12.8 12.8"/>',
  keyboard:'<rect x="2.5" y="6" width="19" height="12" rx="2.5"/><path d="M6.5 10h.01M10 10h.01M13.5 10h.01M17 10h.01M7.5 14h9"/>',
  leaf:'<path d="M5 19c0-8 5-13 15-14-1 10-6 15-14 15"/><path d="M5 19 13 11"/>',
  compass:'<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5z"/>'
});

const MO = { loop:false, last:-1, film:{imgs:[], ready:[], started:false, drawn:-1, ctx:null}, fine:false };
function motionFull(){ return state.motion!=='reduced'; }
function finePointer(){ return !!(window.matchMedia && matchMedia('(hover:hover) and (pointer:fine)').matches); }

/* ---------- film frames: progressive load (coarse → fine) ---------- */
function filmLoad(){
  const F = MO.film; if(F.started) return; F.started = true;
  const order = []; const seen = {};
  [16,8,4,2,1].forEach(step=>{ for(let i=0;i<FILM_N;i+=step){ if(!seen[i]){ seen[i]=1; order.push(i); } } });
  if(!seen[FILM_N-1]) order.push(FILM_N-1);
  let k = 0, inflight = 0;
  const next = ()=>{
    while(inflight<6 && k<order.length){
      const i = order[k++]; inflight++;
      const im = new Image(); im.decoding = 'async';
      im.onload = ()=>{ F.imgs[i] = im; F.ready[i] = true; inflight--; if(i===0 || F.drawn<0) MO.last = -1; next(); };
      im.onerror = ()=>{ inflight--; next(); };
      im.src = ASSET + 'film/seq/' + String(i).padStart(3,'0') + '.webp';
    }
  };
  next();
}
function filmNearest(i){
  const R = MO.film.ready; if(R[i]) return i;
  for(let d=1; d<FILM_N; d++){ if(R[i-d]) return i-d; if(R[i+d]) return i+d; }
  return -1;
}
function filmDraw(p){
  const cv = el('[data-film-canvas]'); if(!cv) return;
  const want = Math.round(p*(FILM_N-1)); const i = filmNearest(want);
  if(i<0) return;
  const dpr = Math.min(1.5, window.devicePixelRatio||1);
  const w = Math.round(cv.clientWidth*dpr), h = Math.round(cv.clientHeight*dpr);
  if(cv.width!==w || cv.height!==h){ cv.width = w; cv.height = h; MO.film.drawn = -1; }
  if(MO.film.drawn===i) return;
  const im = MO.film.imgs[i]; const ctx = cv.getContext('2d');
  const s = Math.max(w/im.naturalWidth, h/im.naturalHeight);
  const dw = im.naturalWidth*s, dh = im.naturalHeight*s;
  ctx.drawImage(im, (w-dw)/2, (h-dh)/2, dw, dh);
  MO.film.drawn = i;
  cv.classList.add('is-live');
}

/* ---------- per-frame scroll work ---------- */
function sectionProgress(node){
  const r = node.getBoundingClientRect(); const vh = window.innerHeight;
  const span = r.height - vh; if(span<=0) return r.top<0 ? 1 : 0;
  return clampN(-r.top/span, 0, 1);
}
function clampN(v,a,b){ return Math.max(a, Math.min(b, v)); }
function tick(){
  if(!MO.loop) return;
  const y = window.scrollY, vw = window.innerWidth, vh = window.innerHeight;
  const key = y + ':' + vw + ':' + vh + ':' + MO.film.ready.length + ':' + KERB.v;
  if(key!==MO.last){
    MO.last = key;
    /* film hero */
    const cine = el('[data-cine]');
    if(cine){
      const p = sectionProgress(cine);
      filmDraw(p);
      cine.style.setProperty('--p', p.toFixed(4));
      const copy = el('[data-cine-copy]');
      if(copy){ const k = clampN(p/0.12,0,1); copy.style.opacity = (1-k).toFixed(3); copy.style.transform = 'translate3d(0,'+(-k*60).toFixed(1)+'px,0) scale('+(1-k*.04).toFixed(3)+')'; copy.style.pointerEvents = k>.6?'none':''; copy.setAttribute('aria-hidden', k>.6?'true':'false'); }
      const trip = el('[data-cine-trip]');
      if(trip){ const k = clampN((p-.08)/.06,0,1)*(1-clampN((p-.86)/.06,0,1)); trip.style.opacity = k.toFixed(3); trip.style.transform = 'translate3d(0,'+((1-k)*24).toFixed(1)+'px,0)'; trip.style.setProperty('--cp', Math.round(clampN((p-.12)/.8,0,1)*100)+'%'); }
      let stage = 'Before the ride';
      els('.cine-beat').forEach(b=>{
        const a = +b.getAttribute('data-a'), e = +b.getAttribute('data-b');
        const kin = clampN((p-a)/.035,0,1), kout = 1-clampN((p-(e-.035))/.035,0,1);
        const k = Math.min(kin,kout);
        b.style.opacity = k.toFixed(3);
        b.style.transform = 'translate3d(0,'+((1-kin)*28 - (1-kout)*28).toFixed(1)+'px,0)';
        b.classList.toggle('is-on', k>.5); b.setAttribute('aria-hidden', k>.5?'false':'true');
        b.querySelectorAll('a').forEach(x=>x.tabIndex = k>.5 ? 0 : -1);
        if(p>=a) stage = b.querySelector('.cb-k').lastChild.textContent;
      });
      const mins = 7*60+55 + Math.round(p*46);
      const ck = el('[data-cine-clock]'); if(ck) ck.textContent = String(Math.floor(mins/60)).padStart(2,'0')+':'+String(mins%60).padStart(2,'0');
      const st = el('[data-cine-stage]'); if(st && st.textContent!==stage) st.textContent = stage;
      const bar = el('[data-cine-bar]'); if(bar) bar.style.transform = 'scaleX('+p.toFixed(4)+')';
    }
    kerbTick(vw, vh);
    /* horizontal reel */
    const reel = el('[data-reel]'); const track = el('[data-reel-track]');
    if(reel && track && reel.classList.contains('is-pinned')){
      const p = sectionProgress(reel);
      const max = track.scrollWidth - track.parentNode.clientWidth;
      track.style.transform = 'translate3d('+(-p*max).toFixed(1)+'px,0,0)';
      const bar = el('[data-reel-bar]'); if(bar) bar.style.transform = 'scaleX('+Math.max(.04,p).toFixed(3)+')';
      const cards = els('[data-reel-card]', track);
      const n = Math.min(cards.length, 1+Math.round(p*(cards.length-1)));
      const c = el('[data-reel-count]'); if(c) c.textContent = String(n).padStart(2,'0')+' / '+String(cards.length).padStart(2,'0');
      const cx = vw/2;
      cards.forEach(card=>{
        const r = card.getBoundingClientRect(); const off = clampN(((r.left+r.width/2)-cx)/vw, -1.2, 1.2);
        const d = card.querySelector('.device, .laptop');
        if(d && !d.matches(':hover')) d.style.transform = 'perspective(1400px) rotateY('+(-off*16).toFixed(2)+'deg) translateZ('+(-Math.abs(off)*80).toFixed(1)+'px)';
        card.style.opacity = (1-Math.min(.55, Math.abs(off)*.45)).toFixed(3);
      });
    }
    /* parallax */
    els('[data-speed]').forEach(n=>{
      const r = n.parentNode.getBoundingClientRect(); if(r.bottom<-200 || r.top>vh+200) return;
      const off = (r.top + r.height/2 - vh/2) * (+n.getAttribute('data-speed'));
      n.style.transform = 'translate3d(0,'+off.toFixed(1)+'px,0) scale(1.12)';
    });
  }
  requestAnimationFrame(tick);
}

/* ---------- split text (words / characters) ---------- */
function splitText(root){
  els('[data-split]:not([data-split-done])', root).forEach(n=>{
    n.setAttribute('data-split-done','');
    n.setAttribute('aria-label', n.textContent.trim());
    const words = n.innerHTML.split(/(\s+|<br>)/);
    let i = 0;
    n.innerHTML = words.map(w=>{ if(/^\s+$/.test(w)) return ' '; if(w==='<br>') return w; if(!w) return ''; return '<span class="sw" aria-hidden="true"><span style="--i:'+(i++)+'">'+w+'</span></span>'; }).join('');
    if(!n.classList.contains('reveal') && !n.closest('.reveal')) n.classList.add('reveal');
    if(!n.closest('.reveal') || n.classList.contains('reveal')) n.classList.add('split-host'); else n.closest('.reveal').classList.add('split-host');
  });
  els('[data-split-chars]:not([data-split-done])', root).forEach(n=>{
    n.setAttribute('data-split-done','');
    const txt = n.textContent; n.setAttribute('aria-label', txt);
    let i = 0;
    n.innerHTML = txt.split(' ').map(w=>'<span class="sc-w" aria-hidden="true">'+w.split('').map(ch=>'<span class="sc" style="--i:'+(i++)+'">'+esc(ch)+'</span>').join('')+'</span>').join(' ');
  });
}

/* ---------- init after every render ---------- */
function motionInit(){
  const full = motionFull();
  document.documentElement.classList.toggle('mo-fine', finePointer());
  splitText(document);
  hdrDark();
  if(motionFull()) setupReveal();
  if(!full){ MO.loop = false; els('[data-split-done]').forEach(n=>n.classList.add('is-in')); return; }
  const cine = el('[data-cine]');
  const reel = el('[data-reel]');
  const kerb = el('[data-kerb]');
  if(kerb) requestAnimationFrame(()=>kerb.classList.add('is-ready'));
  if(reel){ reel.classList.toggle('is-pinned', window.innerWidth>=900); }
  if(cine){
    const save = navigator.connection && navigator.connection.saveData;
    if(!save){ if('requestIdleCallback' in window) requestIdleCallback(filmLoad, {timeout:600}); else setTimeout(filmLoad, 200); }
    requestAnimationFrame(()=>cine.classList.add('is-ready'));
  }
  MO.last = -1;
  if(!MO.loop && (cine || reel || kerb || el('[data-speed]'))){ MO.loop = true; requestAnimationFrame(tick); }
  if(!cine && !reel && !kerb && !el('[data-speed]')) MO.loop = false;
}
function hdrDark(){ const over = ['[data-cine]','[data-kerb]'].some(q=>{ const n = el(q); if(!n) return false; const r = n.getBoundingClientRect(); return r.top < 60 && r.bottom > 70; }); document.body.classList.toggle('hdr-dark', over); }
window.addEventListener('scroll', hdrDark, {passive:true});
window.addEventListener('resize', ()=>{ const reel = el('[data-reel]'); if(reel){ reel.classList.toggle('is-pinned', window.innerWidth>=900); if(window.innerWidth<900){ const t = el('[data-reel-track]'); if(t) t.style.transform=''; } } MO.last = -1; });

/* ---------- pointer micro-interactions (delegated once) ---------- */
const SPOT = '.card, .hub-card, .role-card, .feat-panel, .try-card, .sc-panel, .rule-card, .reel-cap, .chapter-frame, .film-band, .cta-panel, .list-row, .ride-card';
document.addEventListener('pointermove', e=>{
  if(e.pointerType!=='mouse' || !motionFull()) return;
  const s = e.target.closest && e.target.closest(SPOT);
  if(s){ const r = s.getBoundingClientRect(); s.style.setProperty('--mx', (e.clientX-r.left)+'px'); s.style.setProperty('--my', (e.clientY-r.top)+'px'); }
  const t = e.target.closest && e.target.closest('[data-tilt]');
  if(t){ const r = t.getBoundingClientRect(); const dx = (e.clientX-r.left)/r.width-.5, dy = (e.clientY-r.top)/r.height-.5;
    t.style.transform = 'perspective(1100px) rotateX('+(-dy*7).toFixed(2)+'deg) rotateY('+(dx*9).toFixed(2)+'deg) translateY(-4px)';
    t.style.setProperty('--gx', ((dx+.5)*100).toFixed(1)+'%'); t.style.setProperty('--gy', ((dy+.5)*100).toFixed(1)+'%'); t.classList.add('is-tilting'); }
  const m = e.target.closest && e.target.closest('[data-magnetic]');
  if(m){ const r = m.getBoundingClientRect(); const dx = e.clientX-(r.left+r.width/2), dy = e.clientY-(r.top+r.height/2);
    m.style.transform = 'translate3d('+(dx*.22).toFixed(1)+'px,'+(dy*.3).toFixed(1)+'px,0)'; }
  const glow = el('[data-cine-glow]');
  if(glow && e.target.closest('[data-cine]')){ glow.style.transform = 'translate3d('+(e.clientX-300)+'px,'+(e.clientY-300)+'px,0)'; glow.style.opacity = '1'; }
}, {passive:true});
document.addEventListener('pointerout', e=>{
  const t = e.target.closest && e.target.closest('[data-tilt]');
  if(t && !t.contains(e.relatedTarget)){ t.style.transform = ''; t.classList.remove('is-tilting'); }
  const m = e.target.closest && e.target.closest('[data-magnetic]');
  if(m && !m.contains(e.relatedTarget)) m.style.transform = '';
}, {passive:true});
document.addEventListener('pointerdown', e=>{
  if(!motionFull()) return;
  const b = e.target.closest && e.target.closest('.btn, .chip, .role-card, .icon-btn, .sb-link, .bn-item');
  if(!b || b.disabled) return;
  const r = b.getBoundingClientRect(); const s = Math.max(r.width, r.height)*2.2;
  const rp = document.createElement('span'); rp.className = 'ripple';
  rp.style.cssText = 'width:'+s+'px;height:'+s+'px;left:'+(e.clientX-r.left-s/2)+'px;top:'+(e.clientY-r.top-s/2)+'px';
  if(getComputedStyle(b).position==='static') b.style.position = 'relative';
  b.appendChild(rp); setTimeout(()=>rp.remove(), 650);
}, {passive:true});

/* ---------- view transitions between routes ---------- */
function routeWithTransition(run){
  const next = parseHash().path;
  if(next===state.route || !document.startViewTransition || !motionFull() || navigator.webdriver){ run(); return; }
  const toApp = (ROUTES[next]||{}).group, fromApp = (ROUTES[state.route]||{}).group;
  document.documentElement.dataset.vt = toApp===fromApp && toApp!=='public' ? 'inner' : 'page';
  window.__vt = true;
  const vt = document.startViewTransition(()=>{ run(); });
  vt.ready.catch(()=>{}); vt.updateCallbackDone.catch(()=>{});
  vt.finished.catch(()=>{}).finally(()=>{ window.__vt = false; });
}

/* ---------- keyboard shortcuts:  ?  and  g + key ---------- */
const SHORTCUTS = [['h','/app','Home dashboard'],['f','/find','Find a Ride'],['o','/offer','Offer a Ride'],['r','/rides','My Rides'],['m','/messages','Messages'],['n','/notifications','Notifications'],['s','/safety','Safety Centre'],['p','/profile','Profile'],['w','/','Public website']];
let gPending = 0;
document.addEventListener('keydown', e=>{
  const tag = (document.activeElement||{}).tagName||'';
  if(/input|textarea|select/i.test(tag) || e.metaKey || e.ctrlKey || e.altKey) return;
  if(e.key==='?' && !isOverlayOpen()){ e.preventDefault(); openShortcuts(); return; }
  if(isOverlayOpen()) return;
  if(e.key==='g'){ gPending = Date.now(); return; }
  if(gPending && Date.now()-gPending < 1200){
    const s = SHORTCUTS.find(x=>x[0]===e.key.toLowerCase()); gPending = 0;
    if(s){ e.preventDefault(); nav(s[1]); }
  }
});
function openShortcuts(){
  openModal('<div class="modal-head" style="padding:0 0 12px"><h3>Keyboard shortcuts</h3><button class="close-btn" data-action="close-overlay" aria-label="Close">'+icon('x')+'</button></div>'
    + '<div class="kbd-grid">'
    + [['Ctrl/⌘ K','Quick jump palette'],['/','Quick jump palette'],['?','This sheet'],['Esc','Close dialogs and menus']].map(r=>'<div class="kbd-row"><span>'+esc(r[1])+'</span><kbd>'+esc(r[0])+'</kbd></div>').join('')
    + SHORTCUTS.map(s=>'<div class="kbd-row"><span>'+esc(s[2])+'</span><span><kbd>g</kbd> then <kbd>'+s[0]+'</kbd></span></div>').join('')
    + '</div><p class="tiny muted" style="margin-top:12px">Shortcuts never fire while you type in a field.</p>', {label:'Keyboard shortcuts'});
}
act('shortcuts', ()=>openShortcuts());

/* ---------- guided dashboard tour (spotlight + coachmark) ---------- */
const TOUR = [
  {sel:'.dash-actions', t:'Two big doors', d:'Everything starts here: find a seat on someone’s journey, or offer the seat on yours.'},
  {sel:'.dash-main > *:first-child', t:'Your next ride', d:'Status, pickup time and point, partner and one “Open ride” action. Cancel-free time is always shown.'},
  {sel:'[data-widget="impact"], .impact-card', t:'Commute impact', d:'Estimated money, distance and emissions shared this month — labelled as estimates, never as verified data.'},
  {sel:'[data-action="customize-dashboard"]', t:'Make it yours', d:'Reorder or hide optional widgets. Ride actions and the safety shortcut stay fixed.'},
  {sel:'.sb-link[href="#/safety"], [href="#/safety"]', t:'Safety is never buried', d:'The Safety Centre is one tap from every screen, and SOS is always visible during an active ride.'},
  {sel:'.search-trigger', t:'Jump anywhere', d:'Press Ctrl/⌘ K or “/” to search screens and actions. Press “?” for every shortcut.'}
];
let tourI = 0;
function startTour(){
  if(state.route!=='/app'){ nav('/app'); setTimeout(startTour, 450); return; }
  closeOverlay(); tourI = 0; renderTour();
}
function tourTarget(i){ const s = TOUR[i]; const n = el(s.sel); return n && n.getClientRects().length ? n : null; }
function renderTour(){
  let host = el('#tour-host');
  if(!host){ host = document.createElement('div'); host.id = 'tour-host'; document.body.appendChild(host); }
  while(tourI < TOUR.length && !tourTarget(tourI)) tourI++;
  if(tourI >= TOUR.length){ endTour(true); return; }
  const n = tourTarget(tourI), s = TOUR[tourI];
  n.scrollIntoView({block:'center', behavior: motionFull()?'smooth':'auto'});
  setTimeout(()=>{
    const r = n.getBoundingClientRect(); const pad = 8;
    const vis = TOUR.map((_,j)=>j).filter(j=>tourTarget(j)); const pos = vis.indexOf(tourI)+1;
    host.innerHTML = '<div class="tour-hole" style="left:'+(r.left-pad)+'px;top:'+(r.top-pad)+'px;width:'+(r.width+pad*2)+'px;height:'+(r.height+pad*2)+'px"></div>'
      + '<div class="tour-card" role="dialog" aria-modal="true" aria-labelledby="tour-t" tabindex="-1">'
      +   '<div class="between"><span class="eyebrow">Tour · '+pos+' of '+vis.length+'</span><button class="close-btn" data-action="tour-end" aria-label="End tour">'+icon('x')+'</button></div>'
      +   '<h3 id="tour-t">'+esc(s.t)+'</h3><p class="small ink-2">'+esc(s.d)+'</p>'
      +   '<div class="tour-dots">'+vis.map(j=>'<i class="'+(j===tourI?'on':'')+'"></i>').join('')+'</div>'
      +   '<div class="row gap-8" style="justify-content:flex-end"><button class="btn btn-ghost btn-sm" data-action="tour-prev" '+(pos===1?'disabled':'')+'>Back</button><button class="btn btn-primary btn-sm" data-action="tour-next">'+(pos===vis.length?'Finish':'Next')+'</button></div></div>';
    const card = host.querySelector('.tour-card');
    const below = r.bottom + 16 + 220 < window.innerHeight;
    const left = clampN(r.left, 12, window.innerWidth - 352);
    card.style.left = left+'px'; card.style.top = (below ? r.bottom+16 : Math.max(12, r.top-16-card.offsetHeight))+'px';
    host.classList.add('is-open'); card.focus({preventScroll:true});
  }, motionFull()?380:0);
}
function endTour(done){ const h = el('#tour-host'); if(h){ h.classList.remove('is-open'); setTimeout(()=>{ h.innerHTML=''; }, 220); } if(done) toast('Tour complete. Press “?” any time for shortcuts.'); }
act('tour-start', ()=>startTour());
act('tour-next', ()=>{ tourI++; renderTour(); });
act('tour-prev', ()=>{ tourI--; while(tourI>0 && !tourTarget(tourI)) tourI--; renderTour(); });
act('tour-end', ()=>endTour(false));
document.addEventListener('keydown', e=>{ const h = el('#tour-host.is-open'); if(!h) return;
  if(e.key==='Escape'){ e.stopImmediatePropagation(); endTour(false); }
  else if(e.key==='ArrowRight'){ tourI++; renderTour(); } else if(e.key==='ArrowLeft' && tourI>0){ tourI--; renderTour(); } }, true);
window.addEventListener('resize', ()=>{ if(el('#tour-host.is-open')) renderTour(); });
window.addEventListener('hashchange', ()=>{ if(el('#tour-host.is-open') && state.route!=='/app') endTour(false); });

/* ---------- commute impact widget (estimates, clearly labelled) ---------- */
function ring(pct, label, val, sub){
  const C = 2*Math.PI*30;
  return '<div class="ring"><svg viewBox="0 0 72 72" aria-hidden="true"><circle cx="36" cy="36" r="30" class="ring-bg"/><circle cx="36" cy="36" r="30" class="ring-fg" style="--off:'+(C*(1-pct)).toFixed(1)+';--c:'+C.toFixed(1)+'"/></svg>'
    + '<div class="ring-val"><b class="num">'+val+'</b><small>'+esc(sub)+'</small></div><span class="ring-l">'+esc(label)+'</span></div>';
}
function impactWidget(){
  const weeks = [2,3,4,3,5,4,3,5];
  return '<section class="card impact-card reveal" data-widget="impact">'
    + '<div class="panel-head"><div class="row gap-10"><b style="font-size:.93rem;letter-spacing:-.01em">Commute impact · December</b><span class="badge badge-amber">'+icon('info')+'Estimate · demo</span></div><a href="#/rides" class="btn btn-ghost btn-sm">My Rides</a></div>'
    + '<div class="card-pad impact-body">'
    +   '<div class="rings">'+ring(.7,'Rides shared','14','of 20 commute days')+ring(.56,'Cost shared','₹420','vs. ~₹750 solo auto')+ring(.48,'Distance shared','96','km on one bike')+'</div>'
    +   '<div class="impact-side"><div class="row gap-8">'+icon('leaf','','style="width:18px;height:18px;color:var(--green)"')+'<b class="small">≈ 7.8 kg CO₂ avoided</b></div>'
    +     '<p class="tiny muted">Estimated from shared distance against a solo two-wheeler trip. Not a verified emissions figure.</p>'
    +     '<div class="spark-wrap"><span class="tiny muted">Rides per week</span>'+sparkBars(weeks,{w:150,h:40,gap:5})+'</div></div>'
    + '</div></section>';
}

/* ---------- kerb-to-campus clip sequences ---------- */
const KERB = { v:0, seq:{}, drawn:'' };
function kerbSeq(id){
  if(KERB.seq[id]) return KERB.seq[id];
  const c = CLIPS[id]; const S = KERB.seq[id] = {n:c.n, imgs:[], ready:[]};
  const order = [], seen = {};
  [12,6,3,1].forEach(st=>{ for(let i=0;i<c.n;i+=st){ if(!seen[i]){ seen[i]=1; order.push(i); } } }); if(!seen[c.n-1]) order.push(c.n-1);
  let k = 0, fly = 0;
  const next = ()=>{ while(fly<6 && k<order.length){ const i = order[k++]; fly++; const im = new Image(); im.decoding = 'async';
    im.onload = ()=>{ S.imgs[i] = im; S.ready[i] = true; fly--; KERB.v++; next(); }; im.onerror = ()=>{ fly--; next(); };
    im.src = 'assets/clips/'+c.dir+'/'+String(i+1).padStart(3,'0')+'.webp'; } };
  next(); return S;
}
function kerbNearest(S, i){ if(S.ready[i]) return i; for(let d=1; d<S.n; d++){ if(S.ready[i-d]) return i-d; if(S.ready[i+d]) return i+d; } return -1; }
function kerbDraw(cv, layers){
  const dpr = Math.min(1.75, window.devicePixelRatio||1);
  const w = Math.round(cv.clientWidth*dpr), h = Math.round(cv.clientHeight*dpr); if(!w || !h) return;
  const key = layers.map(l=>l.id+l.i+':'+l.a.toFixed(2)+':'+l.z.toFixed(3)).join('|')+w+'x'+h;
  if(key===KERB.drawn) return;
  if(cv.width!==w || cv.height!==h){ cv.width = w; cv.height = h; }
  const ctx = cv.getContext('2d'); let drew = false;
  layers.forEach((l,j)=>{ const S = KERB.seq[l.id]; if(!S) return; const i = kerbNearest(S, l.i); if(i<0) return; const im = S.imgs[i];
    const sc = Math.max(w/im.naturalWidth, h/im.naturalHeight)*l.z; const dw = im.naturalWidth*sc, dh = im.naturalHeight*sc;
    ctx.globalAlpha = l.a; if(j===0 && l.a<1){ ctx.fillStyle = '#0B1622'; ctx.fillRect(0,0,w,h); } ctx.drawImage(im, (w-dw)*(w<h ? (l.id==='a'?.3:.42) : .5), (h-dh)/2, dw, dh); drew = true; });
  ctx.globalAlpha = 1; if(drew){ KERB.drawn = key; cv.classList.add('is-live'); }
}
function kerbTick(vw, vh){
  const k = el('[data-kerb]'); if(!k) return;
  const r = k.getBoundingClientRect();
  if(r.top < vh*2.2 && r.bottom > -vh){ kerbSeq('a'); if(r.top < vh) kerbSeq('b'); }
  const p = sectionProgress(k); k.style.setProperty('--kp', p.toFixed(4));
  const E = t=>{ t = clampN(t,0,1); return 1-Math.pow(1-t,3); };
  const enter = E(p/.12), exit = E((p-.92)/.08);
  const frame = el('[data-kerb-frame]');
  if(frame){
    const narrow = vw < 760;
    const s0 = narrow ? .84 : .56;
    const sc = (s0 + (1-s0)*enter) * (1 - .14*exit);
    const rad = (1-enter)*40 + exit*28;
    frame.style.transform = 'translate3d(0,'+((1-enter)*(narrow?4:11)).toFixed(2)+'vh,0) scale('+sc.toFixed(4)+')';
    frame.style.borderRadius = rad.toFixed(1)+'px';
  }
  const intro = el('[data-kerb-intro]'); if(intro){ const t = clampN(p/.07,0,1); intro.style.opacity = (1-t).toFixed(3); intro.style.transform = 'translate3d(0,'+(-t*40).toFixed(1)+'px,0)'; }
  /* which frames */
  const A = CLIPS.a.n, Bn = CLIPS.b.n; let layers;
  const zoomA = 1 + .07*clampN((p-.12)/.44,0,1), zoomB = 1.02 + .05*clampN((p-.62)/.3,0,1);
  if(p < .56) layers = [{id:'a', i: Math.round(clampN((p-.12)/.44,0,1)*(A-1)), a:1, z:zoomA}];
  else if(p < .62){ const t = (p-.56)/.06; layers = [{id:'a', i:A-1, a:1, z:zoomA + t*.08}, {id:'b', i:0, a:E(t), z:1.12 - t*.1}]; }
  else layers = [{id:'b', i: Math.round(clampN((p-.62)/.30,0,1)*(Bn-1)), a:1, z:zoomB}];
  const cv = el('[data-kerb-canvas]'); if(cv) kerbDraw(cv, layers);
  const fl = el('[data-kerb-flash]'); if(fl) fl.style.opacity = Math.max(0, 1 - Math.abs(p-.595)/.025).toFixed(3);
  els('.kerb-beat').forEach(b=>{ const a = +b.dataset.a, e = +b.dataset.b; const kin = clampN((p-a)/.03,0,1), kout = 1-clampN((p-(e-.03))/.03,0,1); const v = Math.min(kin,kout);
    b.style.opacity = v.toFixed(3); b.style.transform = 'translate3d('+((1-kin)*-30 + (1-kout)*30).toFixed(1)+'px,0,0)'; b.style.clipPath = 'inset(0 '+((1-kin)*100).toFixed(1)+'% 0 0)'; b.setAttribute('aria-hidden', v>.5?'false':'true'); });
  const ch = p < .56 ? 0 : p < .77 ? 1 : 2;
  els('[data-kc]').forEach(n=>n.classList.toggle('is-on', +n.dataset.kc===ch));
  els('[data-kt]').forEach((n,i)=>{ const sp = [1, -.8, .6][i]; n.style.transform = 'translate3d('+((p-.5)*sp*60).toFixed(2)+'vw,0,0)'; n.classList.toggle('is-on', i===ch && p>.1 && p<.93); });
  const out = el('[data-kerb-outro]'); if(out){ const t = clampN((p-.91)/.05,0,1); out.style.opacity = t.toFixed(3); out.style.transform = 'translate3d(0,'+((1-t)*30).toFixed(1)+'px,0)'; out.style.pointerEvents = t>.6?'auto':'none'; els('a', out).forEach(a=>a.tabIndex = t>.6?0:-1); }
  const bar = el('[data-kerb-bar]'); if(bar) bar.style.transform = 'scaleX('+p.toFixed(4)+')';
  k.classList.toggle('is-active', p>0 && p<1);
}
