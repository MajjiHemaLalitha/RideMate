/* ==========================================================================
   CAMPUSLIFT V3 PRO — Cinematic marketing chapters
   Scroll-scrubbed film hero · marquee · image chapter · product reel ·
   rule counters · film player. Assets are original renders made for this
   build (assets/film, assets/img, assets/shots) — no stock or AI-licensed media.
   ========================================================================== */
const ASSET = 'assets/';
const FILM_N = 120;
const CINE_BEATS = [
  {a:.13, b:.34, clock:'07:58', k:'Trip posted',     t:'Ravi publishes the ride he is already making.', s:'Benz Circle → VIT-AP University, Amaravati · one passenger seat · three approved pins.'},
  {a:.36, b:.52, clock:'08:15', k:'Approved pin',    t:'Prakasam Barrage stop. On the way to VIT-AP.', s:'Only admin-approved stops exist on the map — unsafe ones are shown as blocked.'},
  {a:.52, b:.64, clock:'08:16', k:'Pickup check',    t:'Plate. Person. Helmet. Code 4821.', s:'A one-time code confirms the handover. No helmet, no ride — there is no override.'},
  {a:.66, b:.85, clock:'08:29', k:'Ride window',     t:'Location is shared only inside the ride.', s:'ETA and last GPS update stay visible. SOS is one deliberate tap away.'},
  {a:.88, b:1.01,clock:'08:41', k:'Completed',       t:'VIT-AP main gate. Sharing ends. Same route, one shared seat.', s:'Trip-share links expire with the ride. Rate, get a receipt, get to class.'}
];

function filmHero(){
  return '<section class="cine" data-cine aria-label="CampusLift introduction and illustrative ride film">'
    + '<div class="cine-sticky">'
    +   '<div class="cine-media" aria-hidden="true">'
    +     '<img class="cine-poster" src="'+ASSET+'film/poster.jpg" alt="" decoding="async" fetchpriority="high">'
    +     '<canvas class="cine-canvas" data-film-canvas></canvas>'
    +     '<img class="cine-still" src="'+ASSET+'img/still-campus.webp" alt="" loading="lazy">'
    +     '<i class="cine-shade"></i><i class="cine-vignette"></i><i class="cine-grain"></i><i class="cine-glow" data-cine-glow></i>'
    +   '</div>'
    +   '<div class="wrap cine-ui">'
    +     '<div class="cine-copy" data-cine-copy>'
    +       '<div class="row gap-10 wrap-flex cine-badges"><span class="badge badge-glass">'+icon('sparkles')+'VIT-AP · Amaravati</span><span class="badge badge-glass">'+icon('shield-check')+'Verified students · 18+</span></div>'
    +       '<h1 class="cine-h1"><span class="ch-line" data-split-chars>Your campus route.</span><span class="ch-line kinetic-pro" data-split-chars>One shared seat.</span></h1>'
    +       '<p class="lead cine-lead">CampusLift connects <b>verified students</b> who are already travelling with students who need a seat on the same route. Pick an approved pickup point, see the fare up front, coordinate in-app — never by sharing a phone number.</p>'
    +       '<div class="row gap-12 wrap-flex cine-ctas">'
    +         '<a href="#/join?mode=signup&role=rider" class="btn btn-lg btn-teal" data-magnetic>'+icon('search')+'Find a seat</a>'
    +         '<a href="#/join?mode=signup&role=driver" class="btn btn-lg btn-ghost-light" data-magnetic>'+icon('plus-circle')+'Offer a ride</a>'
    +         '<button class="btn btn-lg btn-play" data-action="film-open" aria-label="Watch the 10-second illustrative film">'+'<span class="play-ring">'+icon('play')+'</span>Watch the film</button>'
    +       '</div>'
    +       '<div class="row gap-16 wrap-flex hero-micro cine-micro"><span>'+icon('check-circle')+'College-email sign-up</span><span>'+icon('check-circle')+'Fare shown before you ask</span><span>'+icon('check-circle')+'No phone numbers shared</span></div>'
    +     '</div>'
    +     '<div class="cine-trip" data-cine-trip aria-hidden="true">'
    +       '<div class="ct-row"><span class="avatar avatar-sm avatar-teal">RK</span><div class="grow"><b>Ravi · Pulsar 150</b><small>Verified · 4.9 ★ · 86 rides</small></div><b class="num ct-fare">₹30</b></div>'
    +       '<div class="ct-line"><i style="width:var(--cp,0%)"></i></div>'
    +       '<div class="ct-meta"><span>'+icon('navigation')+'Benz Circle stop</span><span class="num" data-cine-eta>ETA 8:41</span></div>'
    +     '</div>'
    +     '<ol class="cine-beats">'
    +       CINE_BEATS.map((b,i)=>'<li class="cine-beat" aria-hidden="true" data-beat="'+i+'" data-a="'+b.a+'" data-b="'+b.b+'"><span class="cb-k"><i class="num">'+b.clock+'</i>'+esc(b.k)+'</span><b>'+esc(b.t)+'</b><small>'+esc(b.s)+'</small>'
            + (i===CINE_BEATS.length-1 ? '<span class="row gap-10 wrap-flex" style="margin-top:14px"><a class="btn btn-teal" href="#/join?mode=signup" tabindex="-1">'+icon('user')+'Get started</a><a class="btn btn-ghost-light" href="#/join?mode=login" tabindex="-1">'+icon('log-in')+'Log in</a></span>' : '')
            + '</li>').join('')
    +     '</ol>'
    +     '<div class="cine-hud">'
    +       '<div class="hud-clock"><span class="pulse-dot" style="--c:var(--teal)"></span><b class="num" data-cine-clock>07:55</b><span data-cine-stage>Before the ride</span></div>'
    +       '<div class="hud-track" aria-hidden="true"><i data-cine-bar></i>'+CINE_BEATS.map(b=>'<em style="left:'+(b.a*100)+'%"></em>').join('')+'</div>'
    +       '<div class="hud-tags"><span class="tiny">'+icon('info','','style="width:12px;height:12px"')+'Rendered 3D film of one ride at dawn</span>'
    +       '<a class="hud-skip" href="#/" data-scroll="after-film">Skip film '+icon('chevron-down')+'</a></div>'
    +     '</div>'
    +   '</div>'
    +   '<div class="cine-sr sr-only">An illustrative animated film follows one ride at dawn: Ravi posts a trip at 7:58, Ananya meets him at the approved Benz Circle bus stop at 8:15, they verify plate, person, helmet after the driver accepted with her ride code, ride with location shared only inside the ride window, and arrive at the campus gate at 8:41 where sharing ends.</div>'
    + '</div></section><div id="after-film"></div>';
}

/* ---------- marquee ---------- */
function marqueeSection(){
  const a = ['Benz Circle','Prakasam Barrage','Undavalli','Mangalagiri','Tadepalli','Guntur bus stand','AIIMS Mangalagiri','VIT-AP main gate'];
  const b = ['18+ verified students','One seat · one booking','Fare before you ask','Ride code to accept','Helmet check','Location only in the ride window','No phone numbers shared','Tracked SOS cases'];
  const row = (list, ic, rev)=>'<div class="mq-row'+(rev?' is-rev':'')+'"><div class="mq-track">'
    + [0,1].map(k=>'<div class="mq-set"'+(k?' aria-hidden="true"':'')+'>'+list.map(x=>'<span class="mq-item">'+icon(ic)+esc(x)+'</span>').join('')+'</div>').join('')+'</div></div>';
  return '<section class="marquee" aria-label="Approved pickup points and product rules">'
    + row(a,'pin',false) + row(b,'check-circle',true) + '</section>';
}

/* ---------- image chapter (rendered still with clip reveal) ---------- */
function imageChapter(){
  return '<section class="section chapter" id="chapter-pickup"><div class="wrap">'
    + '<figure class="chapter-frame reveal clip-reveal">'
    +   '<div class="chapter-img" data-speed="-0.08"><img src="'+ASSET+'img/still-pickup.webp" alt="Illustration: a glowing approved pickup pin on a narrow street at dawn, with the shared route drawn in teal along the road" loading="lazy" decoding="async"></div>'
    +   '<figcaption class="chapter-copy">'
    +     '<span class="eyebrow" style="color:var(--teal)">Chapter · the pickup</span>'
    +     '<h2 data-split>Meet at a pin that was approved before you ever booked.</h2>'
    +     '<p>Drivers choose up to six stops along the road they already take. Every one is checked by campus admins for a safe, legal brief stop — so the handover happens somewhere public, lit and expected.</p>'
    +     '<div class="chapter-chips"><span>'+icon('pin')+'Admin-approved</span><span>'+icon('eye')+'Public &amp; lit</span><span>'+icon('clock')+'Brief stop only</span></div>'
    +   '</figcaption>'
    + '</figure></div></section>';
}

/* ---------- horizontal product reel (pinned on desktop, swipe on mobile) ---------- */
const REEL = [
  {img:'m-dashboard', t:'A dashboard that knows your 8 AM', d:'Your next ride, ride code, seat requests and what you have shared so far — in one glance.', to:'/app', tag:'Home'},
  {img:'m-find',      t:'Compare pins, not just drivers',   d:'Walk, ETA and the full fare for every pickup point, with a text list for each pin.', to:'/find', tag:'Find a Ride'},
  {img:'m-offer',     t:'Publish a trip in a minute',       d:'Route, time, approved pickup points and a capped cost share. Repeat it weekly.', to:'/offer', tag:'Offer a Seat'},
  {img:'m-ride',      t:'Mid-ride, the map is the hero',    d:'Ride code, plate check, live location inside the ride window and a press-and-hold SOS.', to:'/ride', tag:'Active ride'},
  {img:'m-chat',      t:'Chat without sharing numbers',     d:'Ride chat opens when a request is accepted and closes after the ride. Quick replies for the kerb.', to:'/messages', tag:'Messages'},
  {img:'m-safety',    t:'Safety without a paywall',         d:'Report, block, trip-share, emergency contacts and tracked cases — always free.', to:'/safety', tag:'Safety Centre'}
];
function reelSection(){
  return '<section class="reel" data-reel id="reel" aria-label="Product screens">'
    + '<div class="reel-sticky">'
    +   '<div class="wrap reel-head"><div class="stack gap-12"><span class="eyebrow">Inside the product</span><h2 data-split>The screens students actually live in.</h2></div>'
    +     '<div class="reel-meta"><span class="num" data-reel-count>01 / 0'+REEL.length+'</span><div class="reel-bar"><i data-reel-bar></i></div><a href="#/join?mode=signup" class="btn btn-outline btn-sm">'+icon('user')+'Create your account</a></div></div>'
    +   '<div class="reel-viewport"><div class="reel-track" data-reel-track>'
    +     REEL.map((r,i)=>'<article class="reel-card" data-reel-card>'
            + '<a class="device" href="#'+r.to+'" data-tilt aria-label="Open '+esc(r.tag)+' "><span class="device-screen"><span class="device-status" aria-hidden="true"><b>8:00</b><span class="device-island"></span><i></i></span><img src="'+ASSET+'shots/'+r.img+'.webp" alt="Screenshot of the CampusLift '+esc(r.tag)+' screen with fictional demo data" loading="lazy" decoding="async" width="390" height="844"></span><span class="device-glare"></span></a>'
            + '<div class="reel-cap"><span class="badge badge-outline">'+String(i+1).padStart(2,'0')+' · '+esc(r.tag)+'</span><h3>'+esc(r.t)+'</h3><p>'+esc(r.d)+'</p></div></article>').join('')
    +     '<article class="reel-card is-desk" data-reel-card><div class="laptop" data-tilt><span class="laptop-bar"><i></i><i></i><i></i><em>campuslift · staff console</em></span><img src="'+ASSET+'shots/d-admin.webp" alt="Screenshot of the CampusLift staff console overview with fictional data" loading="lazy" decoding="async"></div>'
            + '<div class="reel-cap"><span class="badge badge-navy">Behind the scenes</span><h3>A console with an audit trail</h3><p>Driver document reviews, SOS and safety cases, support replies, pickup zones and a pause switch — all audit-logged.</p></div></article>'
    +   '</div></div>'
    + '</div></section>';
}

/* ---------- product rules as numbers (rules, not fabricated metrics) ---------- */
function rulesSection(){
  const R = [
    {n:1,  s:'',    t:'seat per trip',            d:'A bike trip has exactly one passenger booking. Pins are choices, not seats.'},
    {n:6,  s:'',    t:'approved pins, at most',   d:'Every one checked by campus admins for a safe brief stop.'},
    {n:10, s:'', u:'min', t:'before pickup, sharing opens', d:'Location is visible only inside the ride window and ends at completion.'},
    {n:0,  s:'',    t:'phone numbers shared',     d:'Ride chat uses masked identity and closes when the ride does.'}
  ];
  return '<section class="section rules" aria-label="Product rules"><div class="wrap">'
    + '<div class="stack gap-12 reveal" style="max-width:60ch;margin-bottom:28px"><span class="eyebrow">Rules, not marketing numbers</span><h2 data-split>Four numbers we will never round up.</h2>'
    +   '<p class="lead">No fabricated user counts. These are the product rules every ride follows — built into the flows you can click through below.</p></div>'
    + '<div class="rules-grid">'+R.map((r,i)=>'<article class="rule-card reveal reveal-d'+(i+1)+'" data-tilt><b class="rule-n num"><span data-count="'+r.n+'">'+r.n+'</span>'+(r.u?'<small class="rule-u">'+r.u+'</small>':'')+'</b><span class="rule-t">'+esc(r.t)+'</span><p>'+esc(r.d)+'</p><i class="rule-line"></i></article>').join('')+'</div>'
    + '</div></section>';
}

/* ---------- film call-out ---------- */
function filmBand(){
  return '<section class="section-tight"><div class="wrap"><div class="film-band reveal clip-reveal">'
    + '<img class="fb-img" src="'+ASSET+'img/still-route.webp" alt="" loading="lazy" data-speed="-0.06">'
    + '<div class="fb-copy"><span class="eyebrow" style="color:var(--teal)">Ten seconds · no sound</span><h2 style="color:#fff">Watch one ride, from 7:58 to the campus gate.</h2>'
    +   '<p style="color:rgba(255,255,255,.75);max-width:46ch">An original 3D film rendered for CampusLift. Captions describe every step; the route and people are illustrative.</p>'
    +   '<button class="btn btn-lg btn-white" data-action="film-open" data-magnetic><span class="play-ring dark">'+icon('play')+'</span>Play the film</button></div>'
    + '</div></div></section>';
}

/* ---------- film player (modal, custom controls, captions) ---------- */
function openFilmPlayer(){
  openModal('<div class="film-player">'
    + '<div class="fp-head"><div><b>One ride at dawn</b><small>Illustrative 3D film · 10 s · no audio · captions on</small></div><button class="close-btn" data-action="close-overlay" aria-label="Close film">'+icon('x')+'</button></div>'
    + '<div class="fp-stage"><video id="film-video" playsinline muted preload="metadata" poster="'+ASSET+'film/poster.jpg" aria-describedby="fp-desc">'
    +   '<source src="'+ASSET+'film/campuslift-dawn-commute.webm" type="video/webm"><source src="'+ASSET+'film/campuslift-dawn-commute.mp4" type="video/mp4">'
    +   '<track kind="captions" srclang="en" label="English" src="'+ASSET+'film/captions.vtt" default></video>'
    +   '<div class="fp-cap" id="fp-cap" aria-live="polite"></div></div>'
    + '<div class="fp-controls"><button class="icon-btn fp-play" data-action="film-toggle" aria-label="Play">'+icon('play')+'</button>'
    +   '<input type="range" class="fp-range" id="fp-range" min="0" max="1000" value="0" aria-label="Seek film">'
    +   '<span class="num tiny fp-time" id="fp-time">0:00 / 0:10</span>'
    +   '<button class="btn btn-ghost btn-sm" data-action="film-cc" aria-pressed="true">CC</button></div>'
    + '<p class="tiny muted" id="fp-desc">Synthetic illustration made for this prototype. It does not show real students, a real route or live data.</p>'
    + '</div>', {label:'CampusLift film player', wide:true, bare:true});
  setTimeout(bindFilmPlayer, 30);
}
function bindFilmPlayer(){
  const v = el('#film-video'); if(!v) return;
  const range = el('#fp-range'), time = el('#fp-time'), cap = el('#fp-cap'), btn = el('.fp-play');
  const fmt = s=>Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0');
  const tr = v.textTracks && v.textTracks[0];
  if(tr) tr.mode = 'hidden';
  const CUES = [[0,1.3,'Before dawn. One trip is already planned across the city.'],[1.3,4.3,'7:58 — Ravi publishes the ride he is already making.'],[4.3,5.6,'8:15 — Benz Circle bus stop: an approved pickup pin.'],[5.6,6.7,'8:16 — Plate, person, helmet. The ride code was checked when he accepted.'],[6.7,8.7,'8:29 — Location shared only inside the ride window.'],[8.7,99,'8:41 — VIT-AP main gate. Sharing ends.']];
  const cue = ()=>{ const c = CUES.find(x=>v.currentTime>=x[0] && v.currentTime<x[1]); const t = c ? c[2] : ''; if(cap.textContent!==t) cap.textContent = t; };
  v.addEventListener('timeupdate', cue); cue();
  v.addEventListener('timeupdate', ()=>{ if(v.duration){ range.value = Math.round(v.currentTime/v.duration*1000); time.textContent = fmt(v.currentTime)+' / '+fmt(v.duration); } });
  const sync = ()=>{ if(!document.contains(v)) return; btn.innerHTML = icon(v.paused?'play':'pause'); btn.setAttribute('aria-label', v.paused?'Play':'Pause'); el('.film-player').classList.toggle('is-playing', !v.paused); };
  v.addEventListener('play', sync); v.addEventListener('pause', sync); v.addEventListener('ended', sync);
  range.addEventListener('input', ()=>{ if(v.duration) v.currentTime = range.value/1000*v.duration; });
  v.addEventListener('click', ()=>{ v.paused ? v.play() : v.pause(); });
  if(state.motion!=='reduced'){ const p = v.play(); if(p && p.catch) p.catch(()=>{}); }
}
act('film-open', ()=>openFilmPlayer());
act('film-toggle', ()=>{ const v = el('#film-video'); if(v){ v.paused ? v.play() : v.pause(); } });
act('film-cc', t=>{ const on = t.getAttribute('aria-pressed')!=='true'; t.setAttribute('aria-pressed', on); const c = el('#fp-cap'); if(c) c.hidden = !on; });

/* ==========================================================================
   Kerb-to-campus: two real clips, scrubbed by scroll, with scale-to-fullscreen
   ========================================================================== */
const CLIPS = { a:{n:94, dir:'a'}, b:{n:66, dir:'b'} };
const CLIP_BEATS = [
  {a:.14, b:.30, k:'01 · Wait', t:'Helmet in hand. At an approved pin.', s:'Pickups only happen at public, lit points that campus admins approved.'},
  {a:.32, b:.52, k:'01 · Wait', t:'Your ride code is ready.', s:'Four digits on your booking. The driver types it to accept — no code, no ride.'},
  {a:.62, b:.76, k:'02 · Pickup', t:'A verified student pulls in.', s:'Same route, same time. Licence, RC and insurance were checked before they could post.'},
  {a:.77, b:.90, k:'03 · Ride', t:'Code matched. Helmet on. Go.', s:'Location is shared only for this ride, and SOS is one long-press away.'}
];
function clipSection(){
  return '<section class="kerb" data-kerb aria-label="From the kerb to campus — a scroll-driven film">'
    + '<div class="kerb-sticky">'
    +   '<div class="kerb-type" aria-hidden="true"><span data-kt="0">WAIT</span><span data-kt="1">MATCH</span><span data-kt="2">RIDE</span></div>'
    +   '<div class="kerb-intro" data-kerb-intro><span class="eyebrow" style="color:var(--teal)">The kerb to the campus gate</span><h2>One seat that was going<br>to be empty anyway.</h2><p class="small">Scroll to ride along.</p></div>'
    +   '<figure class="kerb-frame" data-kerb-frame>'
    +     '<img class="kerb-poster" src="assets/clips/poster-1.webp" alt="" decoding="async">'
    +     '<canvas class="kerb-canvas" data-kerb-canvas aria-hidden="true"></canvas>'
    +     '<i class="kerb-flash" data-kerb-flash></i><i class="kerb-shade"></i><i class="kerb-bars"><b></b><b></b></i>'
    +     '<div class="kerb-beats">'+CLIP_BEATS.map((b,i)=>'<div class="kerb-beat" data-kb="'+i+'" data-a="'+b.a+'" data-b="'+b.b+'" aria-hidden="true"><span class="cb-k">'+esc(b.k)+'</span><b>'+esc(b.t)+'</b><small>'+esc(b.s)+'</small></div>').join('')+'</div>'
    +     '<div class="kerb-outro" data-kerb-outro><h2>Same route.<br>One shared seat.</h2><div class="row gap-10 wrap-flex"><a class="btn btn-lg btn-white" href="#/join?mode=signup&role=rider" tabindex="-1">'+icon('search')+'Find a seat</a><a class="btn btn-lg btn-teal" href="#/join?mode=signup&role=driver" tabindex="-1">'+icon('plus-circle')+'Offer a ride</a></div></div>'
    +   '</figure>'
    +   '<ol class="kerb-chapters" aria-hidden="true"><li data-kc="0"><i></i>Wait</li><li data-kc="1"><i></i>Pickup</li><li data-kc="2"><i></i>Ride</li></ol>'
    +   '<div class="kerb-progress" aria-hidden="true"><i data-kerb-bar></i></div>'
    + '</div>'
    + '<p class="sr-only">A student waits with a helmet at an approved pickup point at golden hour. A verified student rider pulls up on a motorcycle; they check the pickup code and ride away together.</p>'
    + '</section>';
}
