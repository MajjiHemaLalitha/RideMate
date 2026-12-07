/* ==========================================================================
   CAMPUSLIFT V2.5 — Public marketing home (13-part narrative)
   1 announce · 2 nav · 3 hero · 4 trust strip · 5 try-it · 6 six-stage story
   7 bento + tabs · 8 safety chapter · 9 product preview · 10 FAQ · 11 CTA · 12 footer
   ========================================================================== */
function trustStrip(){
  const items = [
    ['user','18+ students only','No age bypass'],
    ['graduation-cap','Verified college email','Allow-listed domains'],
    ['clipboard-check','Document-checked drivers','Licence · RC · insurance · PUC'],
    ['pin','Admin-approved pickup pins','Unsafe stops cannot exist'],
    ['clock','Location only in the ride window','Ends at completion'],
    ['users','One seat, one booking','Pins are choices, not seats']
  ];
  return '<section class="trust-band" aria-label="What is verifiable today"><div class="wrap"><ul>'
    + items.map(([i,t,s])=>'<li class="reveal"><span class="tb-ic">'+icon(i)+'</span><span><b>'+esc(t)+'</b><small>'+esc(s)+'</small></span></li>').join('')
    + '</ul></div></section>';
}

/* ---------- try it (interactive search / commute preview) ---------- */
const STORY = [
  {k:'post',    n:'01', t:'Post a trip',        s:'Open trip',       tone:'teal',
   p:'A verified student bike owner publishes a journey they are already making — route, departure time and up to six approved pickup pins.',
   b:['Driver documents are current','One passenger seat','Pins are alternatives, not seats'],
   card:{title:'Trip published', rows:[['Route','Benz Circle → VIT-AP'],['Departs','8:15 AM'],['Seat','1 of 1 open'],['Pickup pins','3 approved']], foot:'Visible to verified students only. Documents are never shown.'}},
  {k:'choose',  n:'02', t:'Choose a pickup',    s:'Browsing',        tone:'amber',
   p:'A passenger searches, sees only pins within their walking limit, and compares driver, bike, walk, ETA and the full fare.',
   b:['Walking distance shown per pin','Fare visible before you ask','Pins have text labels too'],
   card:{title:'Benz Circle bus stop', rows:[['Walk','180 m · 3 min'],['Pickup ETA','8:22 AM'],['Drop','Campus gate · 8:41'],['Cost share','₹30']], foot:'Compared with 2 other pins on the same route.'}},
  {k:'confirm', n:'03', t:'Confirm the seat',   s:'Accepted',        tone:'green',
   p:'The passenger requests the seat; the driver accepts or declines manually. On acceptance the fare is locked and ride chat opens.',
   b:['Manual acceptance is the default','Seat locked once, server-side','Calendar and trip-share unlock'],
   card:{title:'Request accepted', rows:[['Fare','₹30 · locked'],['Chat','Opened'],['Cancel free','until 7:45 AM'],['Booking ref','CL-8841']], foot:'Neither side can change the fare or pin alone.'}},
  {k:'meet',    n:'04', t:'Meet and verify',    s:'Driver arrived',  tone:'teal',
   p:'The pickup window opens. Driver marks arrived; passenger checks face, plate and helmet; a one-time code confirms the handover.',
   b:['Plate · person · helmet checks','Ride code checked at accept','Location sharing starts now'],
   card:{title:'Pickup check', otp:true, rows:[['Plate','AP 16 BX 4417'],['Helmet','Confirmed'],['Sharing','On · window open']], foot:'No helmet, no ride — there is no override.'}},
  {k:'ride',    n:'05', t:'Ride together',      s:'Ride started',    tone:'teal',
   p:'The map is the hero. ETA, last GPS update and route stage are always visible, and SOS is reachable without scrolling.',
   b:['“Location may be delayed” when GPS is stale','SOS with a confirm step','Trip share link for one contact'],
   card:{title:'On the way', rows:[['ETA','8:41 AM'],['GPS','Updated 12 s ago'],['Stage','Ride in progress']], sos:true, foot:'Position is only as live as the connected tracking service.'}},
  {k:'done',    n:'06', t:'Complete and rate',  s:'Completed',       tone:'green',
   p:'The ride ends with an explicit confirmation. Location sharing stops immediately and trip-share links expire.',
   b:['Sharing ends at completion','Rate with helpful tags','Receipt and report options'],
   card:{title:'Ride completed', rows:[['Location sharing','Ended 8:41'],['Share link','Expired'],['Payment','Pending confirmation']], foot:'Rating and receipt are one tap away.'}}
];
function storyCardHTML(i){
  const s = STORY[i], c = s.card;
  return '<div class="sc-head"><span class="badge badge-'+(s.tone==='green'?'verified':s.tone)+'">'+esc(s.s)+'</span><span class="tiny muted">Stage '+(i+1)+' of 6</span></div>'
    + '<b class="sc-title">'+esc(c.title)+'</b>'
    + (c.otp ? '<div class="otp-demo" aria-label="Example pickup code 4 8 2 1">'+'4821'.split('').map(d=>'<span class="num">'+d+'</span>').join('')+'</div>' : '')
    + '<dl class="sc-rows">'+c.rows.map(r=>'<div><dt>'+esc(r[0])+'</dt><dd class="num">'+esc(r[1])+'</dd></div>').join('')+'</dl>'
    + (c.sos ? '<div class="sos-demo">'+icon('alert-triangle')+'SOS</div>' : '')
    + '<p class="tiny muted">'+esc(c.foot)+'</p>'
    + '<div class="sc-dots" aria-hidden="true">'+STORY.map((_,j)=>'<i class="'+(j===i?'on':j<i?'done':'')+'"></i>').join('')+'</div>';
}
function storyMap(){
  const route = [MAP_POINTS.hostel, MAP_POINTS.labbipet, MAP_POINTS.benzStop, MAP_POINTS.alc];
  const pins = [
    {x:MAP_POINTS.hostel.x, y:MAP_POINTS.hostel.y, kind:'you', label:'Start'},
    {x:MAP_POINTS.labbipet.x, y:MAP_POINTS.labbipet.y, kind:'pickup', letter:'A'},
    {x:MAP_POINTS.benzStop.x, y:MAP_POINTS.benzStop.y, kind:'pickup', letter:'B', active:true},
    {x:MAP_POINTS.benz.x, y:MAP_POINTS.benz.y, kind:'pickup', letter:'C'},
    {x:MAP_POINTS.alc.x, y:MAP_POINTS.alc.y, kind:'drop', letter:'E', label:'Campus gate'}
  ];
  let svg = mapSVG({route:route, pins:pins, labels:false, draw:false, aria:'Illustrated route that updates as you scroll through the six ride stages'});
  svg = svg.replace('</svg>', '<g class="story-marker" aria-hidden="true"><circle r="18" class="hm-halo"/><circle r="8" class="hm-core"/></g></svg>');
  return svg;
}
function storySection(){
  return '<section class="story" id="story" data-story>'
    + '<div class="wrap">'
    +   '<div class="story-intro reveal"><span class="eyebrow">How it works</span><h2 data-split>One ride, six stages.</h2>'
    +     '<p class="lead" style="max-width:58ch">Verified students, a pickup point you choose, and coordination that lives inside the ride. Scroll to follow a single illustrative trip — the map stays put and the card updates.</p></div>'
    +   '<ol class="three-ideas reveal">'
    +     '<li><span class="num">1</span><b>Verified students</b><small>College email, 18+ check, drivers add documents.</small></li>'
    +     '<li><span class="num">2</span><b>Choose a pickup point</b><small>Approved pins on the driver’s own route.</small></li>'
    +     '<li><span class="num">3</span><b>Ride-specific coordination</b><small>Chat, ride code and location only for this booking.</small></li></ol>'
    +   '<div class="story-grid">'
    +     '<div class="story-sticky"><div class="story-stage" data-stage="0">'
    +       '<div class="map-shell story-map">'+storyMap()+'<span class="map-badge story-badge">'+icon('info')+'How one ride works</span></div>'
    +       '<div class="story-card" data-story-card aria-live="polite">'+storyCardHTML(0)+'</div></div></div>'
    +     '<ol class="story-steps">'
    +       STORY.map((s,i)=>'<li class="story-step'+(i===0?' is-active':'')+'" data-step="'+i+'" tabindex="0"><span class="ss-n num">'+s.n+'</span><h3>'+esc(s.t)+'</h3><p>'+esc(s.p)+'</p>'
            + '<ul>'+s.b.map(x=>'<li>'+icon('check')+esc(x)+'</li>').join('')+'</ul></li>').join('')
    +     '</ol>'
    +   '</div>'
    + '</div></section>';
}

/* ---------- features: tabs + bento hub ---------- */
/* ---------- safety chapter ---------- */
function safetySection(){
  return '<section class="section safety-chapter" id="safety"><div class="sc-bg" aria-hidden="true"></div><div class="sc-photo" aria-hidden="true"><img src="'+ASSET+'img/still-night.webp" alt="" loading="lazy" data-speed="-0.1"></div><div class="wrap" style="position:relative">'
    + '<div class="grid" style="grid-template-columns:minmax(0,.9fr) minmax(0,1.1fr);gap:clamp(28px,4vw,64px);align-items:start">'
    +   '<div class="stack gap-20 reveal"><span class="eyebrow" style="color:var(--teal)">Safety &amp; trust</span>'
    +     '<h2 data-split style="color:#fff">Trust is a workflow,<br>not a badge.</h2>'
    +     '<p class="lead" style="color:rgba(255,255,255,.72);max-width:48ch">Verification, a helmet check, a bounded location window and a tracked SOS — designed together, and described honestly. Nothing here promises that a journey is risk-free.</p>'
    +     '<div class="stack gap-10">'
    +       safetyRow('shield-check','Verification before visibility','Student email, 18+ confirmation and — for drivers — licence, RC, insurance, PUC and college ID. Passengers see a badge, never documents.')
    +       safetyRow('helmet','Helmet readiness','The driver confirms a passenger helmet for every trip and both sides confirm it at pickup. No helmet, no ride.')
    +       safetyRow('headphones','Support you can reach','Every report gets a case ID and an owner. Essential safety and support are never subscription-gated.')
    +     '</div>'
    +     '<div class="row gap-12 wrap-flex"><a href="#/safety" class="btn btn-teal">'+icon('shield')+'Open Safety Centre</a><a href="#/policies?tab=community" class="btn btn-ghost-light">Community guidelines</a></div>'
    +   '</div>'
    +   '<div class="stack gap-16 reveal reveal-d1">'
    +     '<div class="sc-panel"><div class="between" style="margin-bottom:14px"><b style="color:#fff">Location-sharing window</b><span class="badge badge-glass">Every ride</span></div>'
    +       '<div class="win-bar" aria-label="Location sharing starts 10 minutes before pickup and ends at ride completion"><i class="wb-off l"></i><i class="wb-on"><span class="wb-fill"></span></i><i class="wb-off r"></i>'
    +         '<b class="wb-t t1">8:05<small>Window opens</small></b><b class="wb-t t2">8:15<small>Pickup</small></b><b class="wb-t t3">8:41<small>Completed · sharing ends</small></b></div>'
    +       '<p class="small" style="color:rgba(255,255,255,.62);margin-top:46px">Sharing is off before the window, visible while it runs, and ends the moment the ride completes or is cancelled. Trip-share links expire with it.</p></div>'
    +     '<div class="sc-panel"><div class="between" style="margin-bottom:12px"><b style="color:#fff">If you press SOS</b><span class="badge" style="background:rgba(196,69,58,.22);color:#FFB4AC">'+icon('alert-triangle')+'Hold 2 s</span></div>'
    +       '<ol class="sos-steps"><li><b>Hold for 2 seconds</b><small>A deliberate hold prevents accidental alerts.</small></li><li><b>Case created with your location</b><small>A tracked SOS case opens instantly.</small></li><li><b>Campus safety alerted</b><small>Staff are notified live in the console.</small></li><li><b>Call 112 in one tap</b><small>And send your live trip to a trusted contact.</small></li></ol></div>'
    +     '<div class="sc-panel" style="background:rgba(61,214,196,.08);border-color:rgba(61,214,196,.3)"><div class="row gap-10" style="margin-bottom:6px">'+icon('info','','style="width:17px;height:17px;color:var(--teal)"')+'<b class="small" style="color:#fff">What we do not promise</b></div>'
    +       '<p class="small" style="color:rgba(255,255,255,.72)">Verification reduces risk; it does not remove it. Always check the plate, the person and the helmet before you sit. You can cancel before the ride starts without penalty if something feels wrong.</p></div>'
    +   '</div>'
    + '</div></div></section>';
}
function safetyRow(ic, title, body){
  return '<div class="safety-item"><span class="safety-ico">'+icon(ic)+'</span><div><div style="font-weight:600;font-size:.95rem;letter-spacing:-.01em;color:#fff">'+esc(title)+'</div><p class="small" style="color:rgba(255,255,255,.62);margin-top:3px">'+esc(body)+'</p></div></div>';
}

/* ---------- FAQ + CTA ---------- */
const HOME_FAQS = [
  {q:'Who can use CampusLift?', a:'Students aged 18 or over who sign up with their college email. Drivers also add their vehicle and upload their licence, RC and insurance for a campus admin to review.'},
  {q:'How does a booking work?', a:'Search trips on your route, pick one of the driver’s approved pickup points and send a request. You get a 4-digit ride code on your booking straight away — give it to the driver, who types it to accept. Fare is ₹3 per km, paid in cash by hand.'},
  {q:'How much does it cost?', a:'₹3 per km, from your pickup point to the destination. You see your exact fare before you request, and you pay the driver in cash, by hand, after the ride. There are no online payments and CampusLift charges no commission.'},
  {q:'When is my location shared?', a:'Only during your ride window — from a few minutes before pickup until the ride is completed or cancelled — and only with the other student on that booking, or campus safety if you press SOS.'},
  {q:'What happens in an emergency?', a:'Call 112 first. On the ride screen, hold SOS for two seconds: campus safety staff get a case with your location, and you can send your live trip to an emergency contact.'},
  {q:'Can I cancel?', a:'Yes, either side can cancel before the ride starts. Nothing is owed for a ride that did not happen.'},
  {q:'Is this a taxi service?', a:'No. CampusLift is a technology platform that connects students who are already travelling the same way. It does not provide transport or employ drivers.'}
];
function faqSection(){
  const all = HOME_FAQS;
  return '<section class="section" id="faq" style="background:var(--surface-2);border-block:1px solid var(--line)"><div class="wrap">'
    + '<div class="grid" style="grid-template-columns:minmax(0,.8fr) minmax(0,1.2fr);gap:clamp(24px,4vw,56px)">'
    +   '<div class="stack gap-16 reveal"><span class="eyebrow">FAQ</span><h2 data-split>Questions students ask first.</h2>'
    +     '<p class="lead">Still unsure? The Support Centre and the policy pages explain the rules in plain language.</p>'
    +     '<div class="row gap-10 wrap-flex"><a href="#/policies?tab=grievance" class="btn btn-outline btn-sm">'+icon('headphones')+'Report an issue</a><a href="#/policies" class="btn btn-ghost btn-sm">Read the policies</a></div></div>'
    +   '<div class="faq reveal reveal-d1">'+all.map((f,i)=>
        '<div class="faq-item"><button class="faq-q" aria-expanded="false" data-action="faq" data-i="'+i+'"><span>'+esc(f.q)+'</span>'+icon('chevron-down','chev')+'</button>'
      + '<div class="faq-a" data-faq-a="'+i+'"><div class="inner">'+esc(f.a)+'</div></div></div>').join('')
    + '</div></div></div></section>';
}
function finalCta(){
  return '<section class="section"><div class="wrap"><div class="cta-panel cta-pro reveal clip-reveal"><img class="cta-img" src="'+ASSET+'img/still-campus.webp" alt="" loading="lazy" data-speed="-0.07">'
    + '<svg class="cta-contours" viewBox="0 0 800 300" preserveAspectRatio="none" aria-hidden="true"><g fill="none" stroke="currentColor"><path d="M-10 220C120 170 240 270 380 220S620 130 810 190"/><path d="M-10 250C124 202 246 298 384 250S624 164 810 222"/><path d="M-10 90C100 50 250 130 390 80S630 20 810 70"/></g></svg>'
    + '<div class="stack gap-12" style="max-width:54ch;position:relative"><h2 data-split>Same route? Share the seat.</h2>'
    +   '<p class="lead" style="color:rgba(255,255,255,.8)">Sign up with your college email in under a minute. Find a seat on a trip that is already happening — or share the empty seat on yours.</p></div>'
    + '<div class="row gap-12 wrap-flex" style="position:relative"><a href="#/join?mode=signup&role=rider" class="btn btn-lg btn-white" data-magnetic>'+icon('search')+'Find a seat</a><a href="#/join?mode=signup&role=driver" class="btn btn-lg btn-ghost-light">'+icon('plus-circle')+'Offer a ride</a></div>'
    + '</div></div></section>';
}

function HomeScreen(){
  if(!homeStats.loaded && !homeStats.loading){ homeStats.loading = true; api('/api/public/stats').then(r=>{ Object.assign(homeStats, r, {loaded:true}); if(state.route==='/') updateHomeLive(); }).catch(()=>{}); }
  return filmHero() + clipSection() + rolesSection() + marqueeSection() + liveBand() + storySection() + imageChapter() + reelSection() + rulesSection() + safetySection() + filmBand() + faqSection() + finalCta();
}
const homeStats = {loaded:false, loading:false, openTrips:0, students:0, completed:0, zones:[]};
function rolesSection(){
  return '<section class="section roles" id="roles"><div class="wrap"><div class="stack gap-12 reveal" style="max-width:60ch;margin-bottom:26px"><span class="eyebrow">Choose how you ride</span><h2 data-split>Two ways in. One verified campus.</h2></div>'
    + '<div class="roles-grid">'
    + '<a class="role-big reveal" href="#/join?mode=signup&role=rider" data-tilt><img src="assets/clips/poster-1.webp" alt="A student waiting at a pickup point with a helmet in hand" loading="lazy"><div class="rb-copy"><span class="badge badge-glass">Rider</span><h3>Find a seat</h3><p>Find a verified student already riding your route. Pick a pin on their route, see the time and the full fare, and request the seat.</p><span class="btn btn-white">'+icon('search')+'Find a seat</span></div></a>'
    + '<a class="role-big reveal reveal-d1" href="#/join?mode=signup&role=driver" data-tilt><img src="assets/clips/poster-2.webp" alt="Two students riding a motorcycle past a sunlit wall" loading="lazy"><div class="rb-copy"><span class="badge badge-glass">Driver</span><h3>Offer a ride</h3><p>Post the trip you already make. Choose approved pickup points on your route, accept who you ride with, and split the petrol.</p><span class="btn btn-teal">'+icon('plus-circle')+'Offer a ride</span></div></a>'
    + '</div>' + (state.me ? '' : '<p class="small center" style="margin-top:16px">Already on CampusLift? <a class="link" href="#/join?mode=login">Log in</a></p>') + '</div></section>';
}
function liveBand(){
  const s = homeStats;
  return '<section class="live-band"><div class="wrap live-grid">'
    + [['openTrips','Open trips right now'],['students','Students signed up'],['completed','Rides completed'],['zonesN','Approved pickup points']].map(([k,l])=>'<div class="live-stat reveal"><b class="num" data-live="'+k+'">'+(k==='zonesN'?(s.zones||[]).length:(s[k]||0))+'</b><span>'+l+'</span></div>').join('')
    + '</div><p class="wrap tiny live-note">Live from the CampusLift database — no rounding, no made-up numbers.</p></section>';
}
function updateHomeLive(){
  const s = homeStats; els('[data-live]').forEach(n=>{ const k = n.getAttribute('data-live'); const v = k==='zonesN' ? (s.zones||[]).length : (s[k]||0); n.textContent = v; });
  const z = (s.zones||[]).map(x=>x.name); if(z.length){ const set = el('.mq-row .mq-set'); if(set){ const html = z.map(x=>'<span class="mq-item">'+icon('pin')+esc(x)+'</span>').join(''); els('.mq-row:first-child .mq-set').forEach(n=>n.innerHTML = html); } }
}
function homeAfter(){ initHome(); if(homeStats.loaded) updateHomeLive(); }

/* ---------- home behaviours ---------- */
let storyObserver = null;
function setStoryStage(i){
  const stage = el('.story-stage'); if(!stage) return;
  const prev = +stage.getAttribute('data-stage');
  stage.setAttribute('data-stage', i);
  const card = el('[data-story-card]');
  if(card && (prev!==i || !card.innerHTML.trim())){ card.innerHTML = storyCardHTML(i); card.classList.remove('swap'); void card.offsetWidth; card.classList.add('swap'); }
  els('.story-step').forEach((n,j)=>n.classList.toggle('is-active', j===i));
  positionStoryMarker(i);
}
function positionStoryMarker(i){
  const path = el('.story-map .m-route'); const mk = el('.story-marker');
  if(!path || !mk) return;
  const total = path.getTotalLength();
  /* find the length closest to the selected pickup pin */
  if(!path._pickLen){
    const tgt = MAP_POINTS.benzStop; let best = 0, bd = 1e9;
    for(let l=0; l<=total; l+=total/200){ const p = path.getPointAtLength(l); const d = Math.hypot(p.x-tgt.x, p.y-tgt.y); if(d<bd){ bd=d; best=l; } }
    path._pickLen = best;
  }
  const pick = path._pickLen;
  const fr = [0, 0, 0, pick, pick + (total-pick)*0.55, total][i];
  const p = path.getPointAtLength(fr);
  mk.style.transform = 'translate('+p.x+'px,'+p.y+'px)';
  /* pins: 0 start, 1 A, 2 B (selected), 3 C, 4 campus — once B is chosen the alternatives dim */
  els('.story-map .mpin').forEach((pn,idx)=>{
    pn.classList.toggle('is-dim', i>=2 && (idx===1||idx===3));
    pn.classList.toggle('is-active', i>=1 && idx===2);
  });
}
function initHome(){
  window.__homeBound = true;
  const stage = el('.story-stage');
  if(storyObserver){ storyObserver.disconnect(); storyObserver = null; }
  if(stage && 'IntersectionObserver' in window){
    setStoryStage(0);
    storyObserver = new IntersectionObserver(entries=>{
      entries.forEach(en=>{ if(en.isIntersecting){ setStoryStage(+en.target.getAttribute('data-step')); } });
    }, {rootMargin:'-42% 0px -42% 0px', threshold:0});
    els('.story-step').forEach(n=>storyObserver.observe(n));
    els('.story-step').forEach(n=>n.addEventListener('focus', ()=>setStoryStage(+n.getAttribute('data-step'))));
  }
  positionTabs();
  /* hero pointer parallax — decorative layers only, capable desktop devices only */
  const hv = el('[data-parallax]');
  const fine = window.matchMedia && matchMedia('(hover:hover) and (pointer:fine)').matches;
  if(hv && fine && state.motion!=='reduced'){
    const layers = els('[data-depth]', hv);
    hv.addEventListener('pointermove', e=>{
      const r = hv.getBoundingClientRect();
      const dx = (e.clientX - r.left)/r.width - .5, dy = (e.clientY - r.top)/r.height - .5;
      layers.forEach(l=>{ const d = +l.getAttribute('data-depth'); l.style.setProperty('--px', (dx*d).toFixed(1)+'px'); l.style.setProperty('--py', (dy*d).toFixed(1)+'px'); });
    });
    hv.addEventListener('pointerleave', ()=>layers.forEach(l=>{ l.style.setProperty('--px','0px'); l.style.setProperty('--py','0px'); }));
  }
  /* pause SMIL marker loop for reduced motion */
  if(state.motion==='reduced'){ els('svg').forEach(s=>{ try{ s.pauseAnimations(); }catch(e){} }); els('.hero-marker animateMotion').forEach(a=>a.remove()); }
}

/* moving underline for any .tabs[data-tabs] */
function positionTabs(){
  els('[data-tabs]').forEach(t=>{
    const ind = t.querySelector('.tab-ind'); const on = t.querySelector('[aria-selected="true"]');
    if(!ind || !on) return;
    ind.style.width = on.offsetWidth + 'px';
    ind.style.transform = 'translateX(' + on.offsetLeft + 'px)';
    ind.style.opacity = '1';
  });
}
window.addEventListener('resize', ()=>positionTabs());
