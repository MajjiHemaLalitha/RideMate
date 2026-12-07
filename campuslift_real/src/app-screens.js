/* ==========================================================================
   CAMPUSLIFT — student app screens (all data comes from the server)
   ========================================================================== */
const STATUS = {
  requested:['Request sent','amber','clock'], accepted:['Accepted','teal','check-circle'], arrived:['Driver arrived','teal','pin'], riding:['Ride in progress','teal','navigation'],
  completed:['Completed','verified','check-circle'], declined:['Declined','red','x'], cancelled:['Cancelled','red','x']
};
function stBadge(b){ let [l,t,i] = STATUS[b.status]||[b.status,'outline','info']; if(b.role==='driver' && b.status==='requested'){ l = 'Needs your answer'; } return '<span class="badge badge-'+t+'">'+icon(i)+esc(l)+'</span>'; }
function avatar(p, cls){ return '<span class="avatar '+(cls||'')+'">'+esc(p ? p.initials : '?')+'</span>'; }
function stars(r, n){ return r ? '<span class="rating">'+icon('star')+'<b class="num">'+r.toFixed(1)+'</b>'+(n?'<span class="muted"> ('+n+')</span>':'')+'</span>' : '<span class="tiny muted">New</span>'; }
function userLine(p){ return '<b>'+esc(p ? p.name : 'Deleted user')+'</b>'+(p && p.verified?' <span class="badge badge-verified tiny-badge">'+icon('shield-check')+'Verified</span>':'')+(p && p.driver?'':''); }
function when(d, t){ return fmtDate(d)+' · '+fmtTime(t); }
function bookings(){ return (state.S && state.S.bookings) || []; }
function upcomingBookings(){ return bookings().filter(b=>['requested','accepted','arrived','riding'].includes(b.status)).sort((a,b)=>a.start-b.start); }
function mapsLink(lat, lng){ return 'https://www.google.com/maps/search/?api=1&query='+lat+','+lng; }
function rideRow(b){
  return '<a class="list-row ride-row" href="#/ride?id='+b.id+'">'+avatar(b.other, b.role==='driver'?'avatar-teal':'')
    + '<div class="grow"><div class="row gap-8 wrap-flex"><b class="small">'+esc(b.other?b.other.name:'Student')+'</b><span class="badge badge-outline tiny-badge">'+(b.role==='driver'?'Your passenger':'Your driver')+'</span>'+(b.unread?'<span class="badge badge-amber tiny-badge">'+b.unread+' new</span>':'')+'</div>'
    + '<div class="tiny muted">'+esc(when(b.date,b.depart))+' · '+esc(b.pickup?b.pickup.name:b.from)+' → '+esc(b.to)+'</div></div>'
    + '<div class="stack gap-4" style="align-items:flex-end"><b class="num">'+inr(b.fare)+'</b>'+stBadge(b)+'</div></a>';
}

function dest(){ return (state.S && state.S.destination && state.S.destination.name) || state.settings.destination || 'VIT-AP University'; }
const PLACE_SUGGESTIONS = ['SRM University AP, Neerukonda','Amrita University, Kuragallu','KL University, Vaddeswaram','AIIMS Mangalagiri','AP Secretariat, Velagapudi','Vijayawada Railway Station','PNBS Bus Stand, Vijayawada','Benz Circle, Vijayawada','Guntur Bus Stand','Mangalagiri'];
function rate(){ return state.settings.ratePerKm || 3; }
function destCoords(text){ const q = String(text||'').toLowerCase().trim(); if(!q) return null;
  const zs = (state.S.zones||[]).filter(z=>z.lat!=null); let z = zs.find(z=>z.name.toLowerCase()===q); if(z) return z;
  const p = (state.settings.places||[]).find(p=>p.keys.some(k=>q.includes(k))); if(p) return p;
  z = zs.find(z=>q.includes(z.name.toLowerCase()) || z.name.toLowerCase().includes(q)); return (z && q.length>4) ? z : null; }
function kmBetween(a,b){ const r = Math.PI/180, dLa=(b.lat-a.lat)*r, dLo=(b.lng-a.lng)*r; const h = Math.sin(dLa/2)**2 + Math.cos(a.lat*r)*Math.cos(b.lat*r)*Math.sin(dLo/2)**2; return 2*6371*Math.asin(Math.sqrt(h)); }
function fareFor(pin, d, kmManual){ let k = null; if(d && pin && pin.lat!=null) k = kmBetween(pin, d)*(state.settings.roadFactor||1.3); else if(kmManual) k = +kmManual; if(k==null) return null; k = Math.max(1, Math.round(k*10)/10); return {km:k, fare:Math.ceil((Math.round(k*10)*Math.round(rate()*100))/1000)}; }
function fareRange(t){ return t.fareMax && t.fareMax!==t.fare ? inr(t.fare)+'–'+inr(t.fareMax) : inr(t.fare); }
function placeList(id){ const names = [dest()].concat(PLACE_SUGGESTIONS, (state.S.zones||[]).map(z=>z.name)); return '<datalist id="'+id+'">'+[...new Set(names)].map(n=>'<option value="'+esc(n)+'">').join('')+'</datalist>'; }
function destChips(target){ return '<div class="row gap-6 wrap-flex" style="margin-top:6px"><button type="button" class="chip chip-sm" data-action="set-to" data-target="'+target+'" data-v="'+esc(dest())+'">'+icon('flag')+esc(state.settings.campus||'VIT-AP University')+'</button><button type="button" class="chip chip-sm" data-action="set-to" data-target="'+target+'" data-v="">Other place</button></div>'; }
function regions(zones){ const g = {}; zones.forEach(z=>{ (g[z.region||'Other'] = g[z.region||'Other'] || []).push(z); }); return ['Vijayawada','Amaravati','Mangalagiri','Guntur'].filter(k=>g[k]).concat(Object.keys(g).filter(k=>!['Vijayawada','Amaravati','Mangalagiri','Guntur'].includes(k))).map(k=>[k,g[k]]); }
function zoneById(id){ return (state.S.zones||[]).find(z=>z.id===id); }
function routeStops(r){ return r.stops.map(zoneById).filter(Boolean); }

/* ---------------- dashboard ---------------- */
function DashboardScreen(){
  const me = state.me, S = state.S;
  const up = upcomingBookings(), next = up[0];
  const reqs = bookings().filter(b=>b.role==='driver' && b.status==='requested');
  const done = bookings().filter(b=>b.status==='completed');
  const shared = done.reduce((n,b)=>n+b.fare,0);
  const hour = new Date().getHours();
  const greet = hour<12?'Good morning':hour<17?'Good afternoon':'Good evening';
  const head = '<div class="dash-hero reveal"><div><span class="eyebrow">'+esc(new Date().toLocaleDateString('en-IN',{weekday:'long', day:'numeric', month:'long'}))+'</span>'
    + '<h1>'+greet+', '+esc(me.first)+'.</h1><p class="small muted">'+(next ? 'Your next ride is '+esc(fmtDate(next.date).toLowerCase())+' at '+esc(fmtTime(next.depart))+'.' : 'No rides planned yet — find a seat or offer yours.')+'</p></div>'
    + '<div class="row gap-8 wrap-flex"><button class="btn btn-ghost btn-sm" data-action="tour-start">'+icon('compass')+'Tour</button><a href="#/safety" class="btn btn-outline btn-sm">'+icon('shield')+'Safety Centre</a></div></div>';
  const doors = '<div class="dash-actions reveal">'
    + '<a href="#/find" class="role-card" data-tilt><span class="feature-ico">'+icon('search')+'</span><b>I need a ride</b><span class="small muted">Search trips on your route</span>'+icon('arrow-right','rc-go')+'</a>'
    + '<a href="#/offer" class="role-card is-primary" data-tilt><span class="feature-ico">'+icon('plus-circle')+'</span><b>I’m offering a seat</b><span class="small" style="opacity:.75">'+(me.driverStatus==='approved'?'Post a trip in under a minute':'Get verified as a driver')+'</span>'+icon('arrow-right','rc-go')+'</a></div>';
  const nextCard = next ? '<section class="card next-ride reveal"><div class="panel-head"><b>Next ride</b>'+stBadge(next)+'</div><div class="card-pad">'
      + '<div class="row gap-12">'+avatar(next.other,'avatar-lg')+'<div class="grow"><div>'+userLine(next.other)+'</div><div class="small muted">'+(next.role==='driver'?'Passenger':'Driver')+(next.vehicle&&next.role==='passenger'?' · '+esc(next.vehicle):'')+' · '+stars(next.other&&next.other.rating, next.other&&next.other.ratings)+'</div></div><b class="fare num">'+inr(next.fare)+'</b></div>'
      + '<div class="meta-grid" style="margin-top:14px"><div class="meta"><span class="m-lbl">When</span><span class="m-val">'+esc(when(next.date,next.depart))+'</span></div><div class="meta"><span class="m-lbl">Pickup</span><span class="m-val">'+esc(next.pickup?next.pickup.name:'—')+'</span></div><div class="meta"><span class="m-lbl">To</span><span class="m-val">'+esc(next.to)+'</span></div>'
      + (next.otp?'<div class="meta"><span class="m-lbl">Ride code</span><span class="m-val num" style="letter-spacing:.2em">'+esc(next.otp)+'</span></div>':'')+'</div>'
      + '<div class="row gap-8 wrap-flex" style="margin-top:14px"><a class="btn btn-primary btn-sm" href="#/ride?id='+next.id+'">'+icon('route')+'Open ride</a>'+(next.chatOpen?'<a class="btn btn-outline btn-sm" href="#/messages?id='+next.id+'">'+icon('message')+'Chat'+(next.unread?' ('+next.unread+')':'')+'</a>':'')+'</div></div></section>'
    : '<section class="card card-pad reveal">'+emptyState('route','No upcoming rides','Search for a seat on a trip that is already happening, or offer yours.','<a class="btn btn-primary btn-sm" href="#/find">Find a ride</a><a class="btn btn-outline btn-sm" href="#/offer">Offer a ride</a>')+'</section>';
  const reqCard = reqs.length ? panelCard('Seat requests waiting for you', reqs.slice(0,4).map(rideRow).join('')+(reqs.length>4?'<a class="link small" href="#/trips">See all '+reqs.length+'</a>':''), {badge:'<span class="badge badge-amber">'+reqs.length+'</span>', flush:false, cls:'reveal'}) : '';
  const impact = '<section class="card impact-card reveal" data-widget="impact"><div class="panel-head"><b>Your CampusLift so far</b><span class="badge badge-outline">From your completed rides</span></div><div class="card-pad"><div class="kpis">'
    + kpi(done.length,'Rides completed') + kpi(done.filter(b=>b.role==='driver').length,'As driver') + kpi(done.filter(b=>b.role==='passenger').length,'As passenger') + kpi('₹'+shared,'Cost shared')
    + '</div><p class="tiny muted" style="margin-top:10px">'+(me.rating?'Your rating: '+me.rating.toFixed(1)+' ★ from '+me.ratings+' ratings.':'Ratings appear after your first completed ride.')+'</p></div></section>';
  const cm = me.commute||{};
  const commute = panelCard('Daily Commute', cm.active ? '<div class="small"><b>'+esc(cm.from)+' → '+esc(cm.to)+'</b><div class="muted tiny">'+esc((cm.days||[]).join(', '))+(cm.start?' · '+fmtTime(cm.start)+'–'+fmtTime(cm.end):'')+' · we notify you when a matching trip is posted</div></div>'
      : '<p class="small muted">Save the route you take every day and get notified when a matching trip is posted.</p>', {action:'<a class="btn btn-ghost btn-sm" href="#/commute">'+(cm.active?'Edit':'Set up')+'</a>', cls:'reveal'});
  const notes = (S.notifications||[]).slice(0,4);
  const notifCard = panelCard('Latest', notes.length ? notes.map(n=>'<a class="list-row" href="#'+esc(n.link||'/notifications')+'" data-action="notif-open" data-id="'+n.id+'"><span class="lr-ico">'+icon(notifIcon(n.kind))+'</span><div class="grow"><b class="small">'+esc(n.title)+'</b><div class="tiny muted">'+esc(n.body)+'</div></div><span class="tiny muted">'+esc(ago(n.created))+'</span></a>').join('') : '<p class="small muted">Nothing new.</p>', {action:'<a class="btn btn-ghost btn-sm" href="#/notifications">All</a>', cls:'reveal'});
  const setup = [];
  if(!(me.contacts||[]).length) setup.push(['phone','Add an emergency contact','/contacts']);
  if(me.driverStatus==='none') setup.push(['shield-check','Become a driver','/vehicle']);
  if(me.driverStatus==='rejected') setup.push(['alert-triangle','Driver profile needs changes','/vehicle']);
  const setupCard = setup.length ? panelCard('Finish setting up', setup.map(([i,t,h])=>'<a class="list-row" href="#'+h+'"><span class="lr-ico">'+icon(i)+'</span><span class="grow small"><b>'+esc(t)+'</b></span>'+icon('chevron-right','lr-chev')+'</a>').join(''), {cls:'reveal'}) : '';
  return head + doors + '<div class="dash-grid"><div class="dash-main stack gap-16">'+nextCard+reqCard+impact+'</div><div class="stack gap-16">'+setupCard+commute+notifCard+'</div></div>';
}
function kpi(v, l){ return '<div class="kpi"><span class="k-val num">'+esc(v)+'</span><span class="k-lbl">'+esc(l)+'</span></div>'; }

/* ---------------- find ---------------- */
function FindScreen(params){
  const f = state.find, zones = state.S.zones||[];
  if(f.results===null && !f.loading) setTimeout(()=>doSearch(params.trip), 0);
  const form = '<form data-form="search" class="card card-pad find-form reveal"><div class="find-grid">'
    + '<div class="field"><label for="s-from">From</label><input class="input" id="s-from" name="from" list="zone-list" placeholder="Area, hostel or stop" value="'+esc(f.from)+'"></div>'
    + '<div class="field"><label for="s-to">To</label><input class="input" id="s-to" name="to" list="to-list" placeholder="Any destination" value="'+esc(f.to)+'">'+placeList('to-list')+'</div>'
    + '<div class="field"><label for="s-route">Route</label><select class="select" id="s-route" name="route"><option value="">Any route</option>'+(state.S.routes||[]).map(r=>'<option value="'+r.id+'" '+(String(f.route)===String(r.id)?'selected':'')+'>'+esc(r.name)+'</option>').join('')+'</select></div>'
    + '<div class="field"><label for="s-date">Date</label><input class="input" id="s-date" name="date" type="date" min="'+today()+'" value="'+esc(f.date)+'"></div>'
    + '<div class="field"><label for="s-time">Around</label><input class="input" id="s-time" name="time" type="time" value="'+esc(f.time)+'"></div>'
    + '<div class="field"><label for="s-zone">Pickup point</label><select class="select" id="s-zone" name="zone"><option value="">Any approved point</option>'+regions(zones).map(([g,list])=>'<optgroup label="'+esc(g)+'">'+list.map(z=>'<option value="'+z.id+'" '+(String(f.zone)===String(z.id)?'selected':'')+'>'+esc(z.name)+'</option>').join('')+'</optgroup>').join('')+'</select></div>'
    + '<div class="field find-go"><button class="btn btn-primary btn-block" type="submit">'+icon('search')+'Search</button></div></div>'
    + '<datalist id="zone-list">'+zones.map(z=>'<option value="'+esc(z.name)+'">').join('')+'<option value="'+esc(state.settings.campus||'')+'"></datalist>'
    + '<div class="row gap-8 wrap-flex" style="margin-top:8px"><button type="button" class="chip" data-action="find-quick" data-d="0">Today</button><button type="button" class="chip" data-action="find-quick" data-d="1">Tomorrow</button><button type="button" class="chip" data-action="find-clear">Show all upcoming</button>'
    + ((state.me.commute||{}).from?'<button type="button" class="chip" data-action="find-commute">'+icon('repeat')+'My commute</button>':'')+'</div></form>';
  let list;
  if(f.loading) list = '<div class="stack gap-10">'+[1,2,3].map(()=>'<div class="card card-pad sk" style="height:110px"></div>').join('')+'</div>';
  else if(!f.results || !f.results.length) list = '<div class="card card-pad">'+emptyState('search','No trips match yet','Try another date or pickup point, or save your commute to get notified when a matching trip is posted.','<a class="btn btn-outline btn-sm" href="#/commute">'+icon('repeat')+'Set up Daily Commute</a><button class="btn btn-ghost btn-sm" data-action="find-clear">Show all upcoming</button>')+'</div>';
  else list = '<div class="between" style="margin:6px 2px 10px"><b class="small">'+f.results.length+' trip'+(f.results.length===1?'':'s')+'</b><span class="tiny muted">Live from students on '+esc(dest())+'</span></div><div class="stack gap-12">'+f.results.map(tripCard).join('')+'</div>';
  return pageHead('Find a Ride','Find a seat on a trip that is already happening', 'Every driver is a verified student. Pick an approved pickup point; the fare you see is the full cost share.')
    + form + '<div style="margin-top:16px">'+list+'</div>';
}
function tripCard(t){
  const d = t.driver||{};
  const mine = t.myBooking;
  return '<article class="card trip-card reveal" id="trip-'+t.id+'"><div class="card-pad"><div class="row gap-12">'+avatar(d,'avatar-lg')
    + '<div class="grow"><div class="row gap-8 wrap-flex">'+userLine(d)+'</div><div class="small muted">'+(d.vehicle?esc(d.vehicle.model)+(d.vehicle.color?' · '+esc(d.vehicle.color):''):'Vehicle on file')+' · '+stars(d.rating,d.ratings)+' · '+d.rides+' rides</div></div>'
    + '<div class="stack" style="align-items:flex-end"><b class="fare num">'+fareRange(t)+'</b><span class="tiny muted">₹'+rate()+'/km · cash</span><span class="tiny muted">'+t.seatsLeft+' seat'+(t.seatsLeft===1?'':'s')+' left</span></div></div>'
    + '<div class="trip-line"><div><span class="m-lbl">Leaves</span><b>'+esc(when(t.date,t.depart))+'</b></div><div><span class="m-lbl">From</span><b>'+esc(t.from)+'</b></div><div><span class="m-lbl">To</span><b>'+esc(t.to)+'</b></div></div>'
    + (t.route?'<div class="tiny muted" style="margin-top:10px">'+icon('route','','style="width:13px;height:13px;vertical-align:-2px"')+' '+esc(t.route)+'</div>':'')
    + '<div class="chip-row" style="margin-top:10px">'+t.pins.map(p=>'<span class="chip chip-static">'+icon('pin')+esc(p.name)+(p.fare!=null?' · <b>'+inr(p.fare)+'</b>':'')+'</span>').join('')+'</div>'
    + (t.notes?'<p class="small ink-2" style="margin-top:10px">“'+esc(t.notes)+'”</p>':'')
    + '<div class="row gap-8 wrap-flex" style="margin-top:12px;justify-content:flex-end">'
    + (mine ? '<a class="btn btn-outline btn-sm" href="#/ride?id='+mine.id+'">'+icon('route')+'View your request</a>' : '<button class="btn btn-primary btn-sm" data-action="request-seat" data-id="'+t.id+'"'+(state.settings.ridesEnabled?'':' disabled')+'>'+icon('check-circle')+'Request seat</button>')
    + '</div></div></article>';
}
async function doSearch(tripId){
  const f = state.find; f.loading = true; render();
  const qs = new URLSearchParams({from:f.from, to:f.to||'', date:f.date, time:f.time, zone:f.zone, route:f.route||''}).toString();
  try{ const r = await api('/api/trips/search?'+qs); f.results = r.trips; }catch(e){ toast(esc(e.message),'err'); f.results = []; }
  f.loading = false; render();
  if(tripId){ const n = document.getElementById('trip-'+tripId); if(n){ n.scrollIntoView({block:'center'}); n.classList.add('is-flash'); } }
}
function openRequestModal(t){
  openModal('<h3>Request a seat</h3><p class="small muted" style="margin:4px 0 14px">'+esc(t.driver.name)+' · '+esc(when(t.date,t.depart))+' · fare depends on your pickup point (₹'+rate()+' per km), paid in cash to the driver</p>'
    + '<form data-form="book" class="stack gap-12"><input type="hidden" name="trip_id" value="'+t.id+'"><fieldset class="field"><legend class="field-label">Where should '+esc(t.driver.first||'the driver')+' pick you up?</legend><div class="stack gap-8">'
    + t.pins.map((p,i)=>'<label class="radio-card"><input type="radio" name="zone_id" value="'+p.id+'" '+(i===0?'checked':'')+'><span>'+icon('pin')+'<b>'+esc(p.name)+'</b>'+(p.km!=null?'<small class="muted"> · ~'+p.km+' km</small>':'')+'</span><b class="num pin-fare">'+inr(p.fare)+'</b></label>').join('')
    + '</div></fieldset>'+field('note','Note for the driver (optional)','text','maxlength="200" placeholder="e.g. I’ll be at the shelter in a blue jacket"')
    + '<div class="banner banner-teal">'+icon('shield')+'<span class="small">Before you sit: match the plate, the person and the helmet, then sit. Pay the fare in cash, by hand, to the driver after the ride. No online payments.</span></div>'
    + '<div class="row gap-8" style="justify-content:flex-end"><button type="button" class="btn btn-ghost" data-action="close-overlay">Cancel</button><button class="btn btn-primary" type="submit">'+icon('check-circle')+'Send request</button></div></form>', {label:'Request a seat'});
}

/* ---------------- offer ---------------- */
function OfferScreen(){
  const me = state.me, s = state.settings, zones = state.S.zones||[];
  if(me.driverStatus!=='approved'){
    const st = {none:['Become a driver','Add your vehicle and upload your licence, RC and insurance. Campus admins review them'+(s.autoApprove?' — approval is instant right now':'')+'.'],
      pending:['Your documents are being reviewed','You will get a notification as soon as a campus admin approves your driver profile.'],
      rejected:['Your driver profile needs changes', me.driverNote||'Update your documents and submit again.']}[me.driverStatus] || ['Become a driver',''];
    return pageHead('Offer a Ride','Share the seat on a trip you already make','')
      + '<section class="card card-pad reveal offer-gate"><span class="feature-ico">'+icon(me.driverStatus==='pending'?'clock':'shield-check')+'</span><h2>'+esc(st[0])+'</h2><p class="small ink-2" style="max-width:56ch">'+esc(st[1])+'</p>'
      + '<a class="btn btn-primary" href="#/vehicle">'+icon('arrow-right')+(me.driverStatus==='pending'?'View status':'Go to driver verification')+'</a></section>';
  }
  const v = me.vehicle||{}; const o = state.offer || (state.offer = {date: addDays(today(),1), depart:'08:15', pins:[], repeat:0});
  return pageHead('Offer a Ride','Publish a trip','Students on your route can request your seat. You choose who to accept.', '<a class="btn btn-outline btn-sm" href="#/trips">'+icon('inbox')+'My trips & requests</a>')
    + (s.ridesEnabled ? '' : '<div class="banner banner-warn">'+icon('pause')+'<span>Ride operations are paused by campus admins. You can publish again when they are switched back on.</span></div>')
    + '<form data-form="offer" class="offer-grid reveal"><section class="card card-pad stack gap-14">'
    + '<h3>Route and time</h3><p class="tiny muted" style="margin-top:-6px">Going to '+esc(state.settings.campus||'VIT-AP')+'? Pick a ready-made route — or skip this and choose your own points below.</p><div class="route-pick">'+(state.S.routes||[]).map(r=>'<button type="button" class="route-chip'+(String(o.route_id)===String(r.id)?' is-on':'')+'" data-action="offer-route" data-id="'+r.id+'"><b>'+esc(r.name)+'</b><small>'+esc(r.via||routeStops(r).map(z=>z.area).join(' · '))+'</small></button>').join('')+'</div>'
    + '<input type="hidden" name="route_id" value="'+esc(o.route_id||'')+'"><span class="field-hint">Pick the road you already take — it fills in the pickup points below. You can still change them.</span>'
    + '<div class="grid g-2" style="gap:12px">'
    + '<div class="field"><label for="o-from">Starting from</label><input class="input" id="o-from" name="from" list="zone-list" required placeholder="e.g. Patamata" value="'+esc(o.from||(me.commute&&me.commute.from)||'')+'"></div>'
    + '<div class="field"><label for="o-to">Going to</label><input class="input" id="o-to" name="to" list="to-list" required placeholder="e.g. '+esc(state.settings.campus||'VIT-AP University')+'" value="'+esc(o.to||'')+'">'+placeList('to-list')+destChips('o-to')+'</div>'
    + '<div class="field"><label for="o-date">Date</label><input class="input" id="o-date" type="date" name="date" min="'+today()+'" max="'+addDays(today(),30)+'" required value="'+esc(o.date)+'"></div>'
    + '<div class="field"><label for="o-dep">Departure</label><input class="input" id="o-dep" type="time" name="depart" required value="'+esc(o.depart)+'"></div></div>'
    + '<datalist id="zone-list">'+zones.map(z=>'<option value="'+esc(z.name)+'">').join('')+'<option value="'+esc(s.campus||'')+'"></datalist>'
    + '<fieldset class="field"><legend class="field-label">Pickup points on your route <span class="muted">(up to '+(s.maxPins||6)+')</span></legend><div class="pin-pick">'
    + regions(zones).map(([g,list])=>'<div class="pin-region">'+esc(g)+'</div>'+list.map(z=>'<label class="pin-opt"><input type="checkbox" name="pins" value="'+z.id+'" '+(o.pins.includes(z.id)?'checked':'')+'><span>'+icon('pin')+esc(z.name)+(z.area?'<small>'+esc(z.area)+'</small>':'')+'</span></label>').join('')).join('')
    + '</div><span class="field-hint">Only campus-approved points appear here. <a class="link" href="#/zones">See them on a map</a>.</span></fieldset>'
    + '</section><section class="card card-pad stack gap-14"><h3>Seat and fare</h3>'
    + '<div class="fare-rule">'+icon('card')+'<div><b>₹'+rate()+' per km · cash by hand</b><span class="tiny muted">Each passenger pays for the distance from their pickup point to your destination (road distance, estimated). Paid in cash after the ride — no online payments.</span></div></div>'
    + '<div class="fare-preview" data-fare-preview></div>'
    + '<div class="field"><label for="o-km">Distance to destination (km) <span class="muted">— only if we can’t find it on the map</span></label><input class="input" id="o-km" name="km" type="number" min="1" max="200" step="0.5" value="'+esc(o.km||'')+'" placeholder="e.g. 18"></div>'
    + (v.type==='car' ? '<div class="field"><label for="o-seats">Seats</label><select class="select" id="o-seats" name="seats">'+[1,2,3,4].map(n=>'<option>'+n+'</option>').join('')+'</select></div>' : '<div class="meta"><span class="m-lbl">Seats</span><span class="m-val">1 passenger · '+esc(v.model||'two-wheeler')+'</span></div>')
    + '<div class="field"><label for="o-rep">Repeat weekly</label><select class="select" id="o-rep" name="repeat">'+[0,1,2,3,4,6,8].map(n=>'<option value="'+n+'" '+(+o.repeat===n?'selected':'')+'>'+(n?'Same day for '+n+' more week'+(n>1?'s':''):'Just this date')+'</option>').join('')+'</select></div>'
    + field('notes','Note for passengers (optional)','text','maxlength="300" placeholder="e.g. I wait 3 minutes at the shelter"')
    + checkField('ready','My documents are current, my vehicle is roadworthy and I carry a passenger helmet.')
    + '<button class="btn btn-primary btn-lg btn-block" type="submit"'+(s.ridesEnabled?'':' disabled')+'>'+icon('send')+'Publish trip</button></section></form>';
}

/* ---------------- my trips (driver) ---------------- */
function TripsScreen(){
  const trips = state.S.trips||[];
  const upcoming = trips.filter(t=>['open','full'].includes(t.status) && t.start > Date.now()-3*3600e3).sort((a,b)=>a.start-b.start);
  const past = trips.filter(t=>!upcoming.includes(t));
  const bk = (tid)=>bookings().filter(b=>b.tripId===tid && b.role==='driver');
  const card = (t)=>{
    const list = bk(t.id); const req = list.filter(b=>b.status==='requested'); const acc = list.filter(b=>!['requested','declined','cancelled'].includes(b.status));
    return '<article class="card reveal"><div class="panel-head"><div class="row gap-10 wrap-flex"><b>'+esc(when(t.date,t.depart))+'</b><span class="badge badge-'+(t.status==='open'?'teal':t.status==='full'?'verified':t.status==='cancelled'?'red':'outline')+'">'+esc(t.status==='full'?'Seat filled':t.status)+'</span></div><b class="num">'+fareRange(t)+'<small class="tiny muted"> cash</small>'+'</b></div><div class="card-pad">'
      + '<div class="small"><b>'+esc(t.from)+'</b> → <b>'+esc(t.to)+'</b></div><div class="chip-row" style="margin:8px 0">'+t.pins.map(p=>'<span class="chip chip-static">'+icon('pin')+esc(p.name)+(p.fare!=null?' · <b>'+inr(p.fare)+'</b>':'')+'</span>').join('')+'</div>'
      + (req.length ? '<div class="sub-h">Requests</div>'+req.map(b=>'<div class="req-row">'+avatar(b.other)+'<div class="grow"><b class="small">'+esc(b.other?b.other.name:'Student')+'</b> '+stars(b.other&&b.other.rating)+'<div class="tiny muted">Pickup: '+esc(b.pickup?b.pickup.name:'')+(b.note?' · “'+esc(b.note)+'”':'')+'</div></div>'
          + '</div><div class="req-actions">'+'<form data-form="accept" class="accept-form row gap-8 wrap-flex"><input type="hidden" name="id" value="'+b.id+'"><input class="input otp-input num otp-sm" name="code" inputmode="numeric" maxlength="4" pattern="[0-9]{4}" placeholder="Ride code" aria-label="Passenger’s 4-digit ride code" autocomplete="off" required>'+'<button class="btn btn-primary btn-sm" type="submit">'+icon('check')+'Accept · '+inr(b.fare)+'</button></form><button class="btn btn-ghost btn-sm" data-action="bk-decline" data-id="'+b.id+'">Decline</button></div>').join('') : '')
      + (acc.length ? '<div class="sub-h">Passenger</div>'+acc.map(rideRow).join('') : '')
      + (!req.length && !acc.length && ['open','full'].includes(t.status) ? '<p class="tiny muted">No requests yet. Students on your route can see this trip now.</p>' : '')
      + (['open','full'].includes(t.status) ? '<div class="row gap-8" style="justify-content:flex-end;margin-top:10px"><button class="btn btn-ghost btn-sm" data-action="trip-cancel" data-id="'+t.id+'">'+icon('x')+'Cancel trip</button></div>' : '')
      + '</div></article>';
  };
  return pageHead('Offer a Ride','My trips & requests','Accept the student you want to ride with. Others are told the seat is filled.', '<a class="btn btn-primary btn-sm" href="#/offer">'+icon('plus')+'New trip</a>')
    + (upcoming.length ? '<div class="stack gap-14">'+upcoming.map(card).join('')+'</div>' : '<div class="card card-pad">'+emptyState('inbox','No upcoming trips','Publish the trip you already make and students on your route can request the seat.','<a class="btn btn-primary btn-sm" href="#/offer">Offer a ride</a>')+'</div>')
    + (past.length ? '<details class="card card-pad" style="margin-top:16px"><summary><b>Past and cancelled trips ('+past.length+')</b></summary><div class="stack gap-12" style="margin-top:12px">'+past.slice(0,30).map(card).join('')+'</div></details>' : '');
}

/* ---------------- my rides ---------------- */
function RidesScreen(params){
  const tab = params.tab || state.rideTab;
  const all = bookings();
  const groups = {upcoming: upcomingBookings(), completed: all.filter(b=>b.status==='completed'), cancelled: all.filter(b=>['cancelled','declined'].includes(b.status))};
  const list = groups[tab] || groups.upcoming;
  return pageHead('My Rides','My Rides','Every ride you booked or drove, newest first.', '<a class="btn btn-primary btn-sm" href="#/find">'+icon('search')+'Find a ride</a>')
    + tabsHTML([['upcoming','Upcoming',groups.upcoming.length],['completed','Completed',groups.completed.length],['cancelled','Cancelled',groups.cancelled.length]], tab, 'rides-tab', 'Ride status')
    + '<div class="card" style="margin-top:14px">'+(list.length ? list.map(rideRow).join('') : '<div class="card-pad">'+emptyState('route','Nothing here yet','Rides you book or drive show up here.','<a class="btn btn-outline btn-sm" href="#/find">Find a ride</a>')+'</div>')+'</div>';
}

/* ---------------- one ride (live) ---------------- */
function RideScreen(params){
  const b = bookings().find(x=>String(x.id)===String(params.id));
  if(!b) return pageHead('Ride','Ride not found','') + '<div class="card card-pad">'+emptyState('route','This ride is not in your account','It may have been removed.','<a class="btn btn-outline btn-sm" href="#/rides">My Rides</a>')+'</div>';
  const isD = b.role==='driver', s = state.settings, o = b.other||{};
  const steps = [['requested','Request'],['accepted','Accepted'],['arrived','Arrived'],['riding','Riding'],['completed','Done']];
  const idx = steps.findIndex(x=>x[0]===b.status);
  const track = ['cancelled','declined'].includes(b.status) ? '' : '<ol class="ride-steps">'+steps.map((x,i)=>'<li class="'+(i<idx?'done':i===idx?'now':'')+'"><i></i><span>'+x[1]+'</span></li>').join('')+'</ol>';
  let primary = '';
  if(isD){
    if(b.status==='requested') primary = '<label class="field-label">Type '+esc(o.first||'the passenger')+'’s 4-digit ride code to accept</label><p class="tiny muted">The code is on their booking. Ask them in chat or on a call — fare '+inr(b.fare)+' cash'+(b.km?' (~'+b.km+' km × ₹'+rate()+')':'')+'.</p>'+'<form data-form="accept" class="accept-form row gap-8 wrap-flex"><input type="hidden" name="id" value="'+b.id+'"><input class="input otp-input num" name="code" inputmode="numeric" maxlength="4" pattern="[0-9]{4}" placeholder="Ride code" aria-label="Passenger’s 4-digit ride code" autocomplete="off" required>'+'<button class="btn btn-primary" type="submit">'+icon('check')+'Accept ride</button></form><button class="btn btn-ghost btn-sm" data-action="bk-decline" data-id="'+b.id+'" style="margin-top:8px">Decline</button>';
    else if(b.status==='accepted') primary = '<button class="btn btn-primary btn-lg" data-action="bk-arrived" data-id="'+b.id+'">'+icon('pin')+'I’ve arrived at the pickup</button><p class="tiny muted">Tap when you are at '+esc(b.pickup?b.pickup.name:'the pickup')+'.</p>';
    else if(b.status==='arrived') primary = '<form data-form="start" class="stack gap-10 start-form"><input type="hidden" name="id" value="'+b.id+'"><p class="small ink-2">'+icon('check-circle')+' Ride code already verified. Check it is '+esc(o.first||'the passenger')+' and start.</p>'
      + (s.requireHelmet?checkField('helmet','The passenger is wearing a helmet.'):'<input type="hidden" name="helmet" value="1">')
      + '<button class="btn btn-primary btn-lg" type="submit">'+icon('navigation')+'Start ride</button></form>';
    else if(b.status==='riding') primary = '<button class="btn btn-primary btn-lg" data-action="bk-complete" data-id="'+b.id+'">'+icon('check-circle')+'Complete ride</button>';
    else if(b.status==='completed') primary = b.paid==='marked' ? '<div class="banner banner-teal">'+icon('card')+'<span>'+esc(o.first||'The passenger')+' says they paid '+inr(b.fare)+' in cash.</span></div><div class="row gap-8 wrap-flex"><button class="btn btn-primary" data-action="bk-confirm-paid" data-id="'+b.id+'">'+icon('check')+'I received the cash</button><button class="btn btn-ghost" data-action="bk-dispute" data-id="'+b.id+'">Not received</button></div>'
      : b.paid==='confirmed' ? '<div class="banner banner-teal">'+icon('check-circle')+'<span>Payment of '+inr(b.fare)+' confirmed.</span></div>' : b.paid==='disputed' ? '<div class="banner banner-warn">'+icon('alert-triangle')+'<span>Payment disputed — campus support is on the case.</span></div>' : '<p class="small muted">Collect '+inr(b.fare)+' in cash from '+esc(o.first||'the passenger')+'.</p>';
  } else {
    if(b.status==='requested') primary = '<div class="otp-show otp-issued"><span class="m-lbl">Your ride code</span><div class="otp-digits">'+String(b.otp||'').split('').map(d=>'<span class="num">'+esc(d)+'</span>').join('')+'</div><p class="small ink-2">Give this code to '+esc(o.first||'your driver')+'. They type it to accept your ride. Fare: <b>'+inr(b.fare)+' cash</b>'+(b.km?' (~'+b.km+' km × ₹'+rate()+'/km)':'')+'.</p></div>';
    else if(['accepted','arrived'].includes(b.status)) primary = '<div class="otp-show"><span class="m-lbl">Your ride code · verified ✓</span><div class="otp-digits">'+String(b.otp||'').split('').map(d=>'<span class="num">'+esc(d)+'</span>').join('')+'</div>'
      + (b.status==='arrived' ? '<div class="checklist small">'+['Plate ends in '+(b.plate?b.plate.slice(-4):'— (see vehicle)'),'Vehicle: '+(b.vehicle||'as listed'),'Person: '+(o.name||'your driver'),'Helmet on before you sit'].map(x=>'<div>'+icon('check-circle')+esc(x)+'</div>').join('')+'</div>' : '<p class="tiny muted">'+esc(o.first||'Your driver')+' accepted with this code. At pickup, check the plate and helmet before you sit.</p>')+'</div>';
    else if(b.status==='riding') primary = '<p class="small ink-2">Enjoy the ride. Your trip can be shared with a trusted contact below.</p>';
    else if(b.status==='completed') primary = b.paid==='unpaid' ? '<div class="pay-box"><b>Pay '+esc(o.first||'your driver')+' '+inr(b.fare)+' in cash</b><p class="tiny muted">'+(b.km?'~'+b.km+' km × ₹'+rate()+'/km. ':'')+'Hand the cash to the driver. CampusLift has no online payments.</p><div class="row gap-8 wrap-flex">'
        + '<button class="btn btn-primary" data-action="bk-paid" data-id="'+b.id+'" data-method="cash">'+icon('check')+'I’ve paid '+inr(b.fare)+' in cash</button></div></div>'
      : '<div class="banner banner-teal">'+icon('check-circle')+'<span>'+(b.paid==='confirmed'?'Payment confirmed by the driver.':b.paid==='disputed'?'The driver reported this payment as not received. Support will contact you.':'You marked this ride as paid. Waiting for the driver to confirm.')+'</span></div>';
  }
  const rateCard = (b.status==='completed' && !b.rated) ? '<section class="card card-pad"><h3>Rate '+esc(o.first||'this ride')+'</h3><form data-form="rate" class="stack gap-10"><input type="hidden" name="id" value="'+b.id+'"><div class="star-pick" role="radiogroup" aria-label="Stars">'+[1,2,3,4,5].map(n=>'<label><input type="radio" name="stars" value="'+n+'" '+(n===5?'checked':'')+'><span>'+icon('star')+'</span><em class="sr-only">'+n+' stars</em></label>').join('')+'</div>'
      + '<div class="chip-row">'+['On time','Safe riding','Friendly','Helmet provided','Clean vehicle'].map(t=>'<label class="chip chip-check"><input type="checkbox" name="tags" value="'+t+'">'+t+'</label>').join('')+'</div>'+field('comment','Comment (optional)','text','maxlength="300"')+'<button class="btn btn-primary" type="submit">Submit rating</button></form></section>' : '';
  const canCancel = ['requested','accepted','arrived'].includes(b.status);
  const loc = b.otherLoc;
  const mapBlock = '<div class="ride-map" id="ride-map" data-lat="'+(loc?loc.lat:(b.pickup&&b.pickup.lat)||'')+'" data-lng="'+(loc?loc.lng:(b.pickup&&b.pickup.lng)||'')+'" data-plat="'+((b.pickup&&b.pickup.lat)||'')+'" data-plng="'+((b.pickup&&b.pickup.lng)||'')+'" data-pname="'+esc(b.pickup?b.pickup.name:'')+'" data-oname="'+esc(o.first||'')+'">'
    + '<div class="map-fallback">'+icon('map')+'<span>'+(b.pickup&&b.pickup.lat?'<a class="link" target="_blank" rel="noopener" href="'+mapsLink(b.pickup.lat,b.pickup.lng)+'">Open pickup in Maps</a>':'Pickup: '+esc(b.pickup?b.pickup.name:''))+'</span></div></div>'
    + '<div class="loc-strip">'+(b.live ? (loc ? '<span class="pulse-dot"></span><span class="small"><b>'+esc(o.first||'Other person')+'</b> · updated '+esc(ago(loc.at))+' · <a class="link" target="_blank" rel="noopener" href="'+mapsLink(loc.lat,loc.lng)+'">open in Maps</a></span>'+(Date.now()-loc.at>120000?'<span class="badge badge-amber">Location may be delayed</span>':'') : '<span class="small muted">'+icon('navigation')+' Location sharing is on for this ride window — waiting for '+esc(o.first||'the other person')+'’s first update.</span>')
      : '<span class="small muted">'+icon('lock')+' Location is shared only from '+(s.pickupWindow||10)+' min before pickup until the ride ends.</span>')+'</div>';
  const share = (!isD && b.shareToken) ? '<button class="btn btn-outline btn-sm" data-action="share-trip" data-id="'+b.id+'">'+icon('share')+'Share live trip</button>' : '';
  const sos = ['accepted','arrived','riding'].includes(b.status) ? '<button class="sos-btn" data-sos="'+b.id+'" aria-label="SOS — press and hold for 2 seconds"><span class="sos-ring"></span>'+icon('alert-triangle')+'<b>SOS</b><small>Hold 2s</small></button>' : '';
  const events = (b.events||[]).slice().reverse().map(e=>'<li><b class="small">'+esc(e.label)+'</b><span class="tiny muted">'+esc(clock(e.at))+' · '+esc(fmtDate(new Date(e.at).toLocaleDateString('en-CA')))+'</span></li>').join('');
  return '<div class="ride-head reveal"><a href="#/rides" class="link tiny row gap-4">'+icon('arrow-left')+'My Rides</a><div class="between wrap-flex gap-10"><h1>'+esc(when(b.date,b.depart))+'</h1>'+stBadge(b)+'</div><p class="small muted">'+esc(b.pickup?b.pickup.name:b.from)+' → '+esc(b.to)+' · '+inr(b.fare)+'</p>'+track+'</div>'
    + '<div class="ride-grid"><div class="stack gap-16">'
    + '<section class="card reveal">'+mapBlock+'</section>'
    + '<section class="card card-pad reveal ride-primary">'+primary+'</section>'+rateCard
    + (['cancelled','declined'].includes(b.status) ? '<div class="banner banner-warn">'+icon('info')+'<span>'+(b.status==='declined'?'This request was declined':'This ride was cancelled')+(b.cancelReason?': '+esc(b.cancelReason):'.')+'</span></div>' : '')
    + '</div><div class="stack gap-16">'
    + '<section class="card card-pad reveal"><div class="row gap-12">'+avatar(o,'avatar-lg')+'<div class="grow"><div>'+userLine(o)+'</div><div class="small muted">'+(isD?'Passenger':'Driver')+' · '+stars(o.rating,o.ratings)+' · '+(o.rides||0)+' rides</div></div></div>'
    + (!isD && b.vehicle ? '<div class="meta-grid" style="margin-top:12px"><div class="meta"><span class="m-lbl">Vehicle</span><span class="m-val">'+esc(b.vehicle)+'</span></div><div class="meta"><span class="m-lbl">Plate</span><span class="m-val num">'+esc(b.plate||'Shown after acceptance')+'</span></div></div>' : '')
    + '<div class="row gap-8 wrap-flex" style="margin-top:12px">'+(b.chatOpen?'<a class="btn btn-primary btn-sm" href="#/messages?id='+b.id+'">'+icon('message')+'Chat'+(b.unread?' ('+b.unread+')':'')+'</a>':'')+share
    + (canCancel?'<button class="btn btn-ghost btn-sm" data-action="bk-cancel" data-id="'+b.id+'">'+icon('x')+'Cancel</button>':'')
    + '<button class="btn btn-ghost btn-sm" data-action="report-user" data-id="'+b.otherId+'" data-booking="'+b.id+'">'+icon('flag')+'Report</button></div></section>'
    + (sos ? '<section class="card card-pad sos-card reveal"><div class="grow"><b>Emergency?</b><p class="tiny muted">Call <a class="link" href="tel:'+esc(s.emergency||'112')+'">'+esc(s.emergency||'112')+'</a>, or hold SOS to alert campus safety with your location.</p></div>'+sos+'</section>' : '')
    + (events ? '<section class="card card-pad reveal"><b class="small">Timeline</b><ol class="ev-list">'+events+'</ol></section>' : '')
    + ((b.status==='completed') ? '<section class="card card-pad reveal"><b class="small">Receipt</b>'+kvList([['Ride','#'+b.id],['Date',esc(when(b.date,b.depart))],['Route',esc((b.pickup?b.pickup.name:b.from)+' → '+b.to)],['Distance',b.km?'~'+b.km+' km':'—'],['Fare (₹'+rate()+'/km)',inr(b.fare),1],['Payment','Cash · '+esc(b.paid==='confirmed'?'received':b.paid==='marked'?'paid, awaiting driver':b.paid)]])+'<button class="btn btn-ghost btn-sm" data-action="print-receipt">'+icon('file')+'Print</button></section>' : '')
    + '</div></div>';
}

/* ---------------- messages ---------------- */
function MessagesScreen(params){
  const threads = bookings().filter(b=>b.chatOpen || b.lastMsg).sort((a,b)=>((b.lastMsg&&b.lastMsg.created)||b.updated)-((a.lastMsg&&a.lastMsg.created)||a.updated));
  const id = params.id || (window.innerWidth>900 && threads[0] ? threads[0].id : null);
  const cur = threads.find(t=>String(t.id)===String(id)) || bookings().find(t=>String(t.id)===String(id));
  if(cur && !state.chat[cur.id]) setTimeout(()=>loadChat(cur.id), 0);
  const list = '<div class="thread-list">'+(threads.length ? threads.map(t=>'<a class="thread'+(cur&&cur.id===t.id?' is-active':'')+'" href="#/messages?id='+t.id+'">'+avatar(t.other)+'<div class="grow"><div class="between"><b class="small">'+esc(t.other?t.other.name:'Student')+'</b><span class="tiny muted">'+esc(t.lastMsg?ago(t.lastMsg.created):'')+'</span></div><div class="tiny muted ellip">'+esc(t.lastMsg?(t.lastMsg.mine?'You: ':'')+t.lastMsg.body:fmtDate(t.date)+' · '+fmtTime(t.depart))+'</div></div>'+(t.unread?'<span class="sb-badge">'+t.unread+'</span>':'')+'</a>').join('')
    : '<div class="card-pad">'+emptyState('message','No chats yet','Chat opens when a driver accepts a request, and closes 24 hours after the ride.','')+'</div>')+'</div>';
  let pane = '<div class="chat-empty">'+icon('message')+'<p class="small muted">Choose a conversation.</p></div>';
  if(cur){
    const msgs = state.chat[cur.id];
    pane = '<div class="chat-head"><a href="#/messages" class="icon-btn only-sm" aria-label="Back">'+icon('arrow-left')+'</a>'+avatar(cur.other)+'<div class="grow"><b class="small">'+esc(cur.other?cur.other.name:'')+'</b><div class="tiny muted">'+esc(when(cur.date,cur.depart))+' · '+esc(cur.pickup?cur.pickup.name:'')+'</div></div><a class="btn btn-ghost btn-sm" href="#/ride?id='+cur.id+'">Ride</a></div>'
      + '<div class="chat-body" id="chat-body" aria-live="polite">'+(msgs ? (msgs.length ? msgs.map(m=>'<div class="bubble'+(m.mine?' is-mine':'')+'"><span>'+esc(m.body)+'</span><em>'+esc(clock(m.created))+'</em></div>').join('') : '<p class="tiny muted center" style="margin:auto">Say hello — keep it about the ride. Passengers: send your 4-digit ride code here so the driver can accept.</p>') : '<p class="tiny muted center">Loading…</p>')+'</div>'
      + (cur.chatOpen ? '<div class="quick-row">'+['On my way','Reached the pickup point','Running 5 min late','Where exactly are you?'].map(q=>'<button class="chip" data-action="quick-msg" data-id="'+cur.id+'" data-text="'+esc(q)+'">'+esc(q)+'</button>').join('')+'</div>'
        + '<form data-form="chat" class="chat-form"><input type="hidden" name="id" value="'+cur.id+'"><input class="input" name="body" autocomplete="off" maxlength="1000" placeholder="Message '+esc(cur.other?cur.other.first:'')+'" aria-label="Message" data-live-ok><button class="btn btn-primary" type="submit" aria-label="Send">'+icon('send')+'</button></form>'
        : '<div class="chat-closed tiny muted">'+icon('lock')+' Chat is closed for this ride.</div>');
  }
  return '<div class="chat-shell'+(params.id?' has-open':'')+'">'+list+'<section class="chat-pane">'+pane+'</section></div>';
}
async function loadChat(id){
  try{ const r = await api('/api/bookings/'+id+'/messages'); state.chat[id] = r.messages;
    if(state.route==='/messages'){ const body = el('#chat-body'); if(body && String(state.params.id||'')===String(id) || body){ render(); const b = el('#chat-body'); if(b) b.scrollTop = b.scrollHeight; } }
    const bk = bookings().find(b=>b.id===+id); if(bk && bk.unread){ bk.unread = 0; }
  }catch(e){ toast(esc(e.message),'err'); }
}

/* ---------------- notifications ---------------- */
function NotificationsScreen(){
  const list = state.S.notifications||[];
  return pageHead('Inbox','Notifications','', '<button class="btn btn-outline btn-sm" data-action="notif-read-all">'+icon('check')+'Mark all read</button><button class="btn btn-ghost btn-sm" data-action="notif-clear">Clear read</button>')
    + '<div class="card">'+(list.length ? list.map(n=>'<a class="list-row'+(n.read?'':' is-unread')+'" href="#'+esc(n.link||'/notifications')+'" data-action="notif-open" data-id="'+n.id+'"><span class="lr-ico">'+icon(notifIcon(n.kind))+'</span><div class="grow"><b class="small">'+esc(n.title)+'</b><div class="tiny muted">'+esc(n.body)+'</div></div><span class="tiny muted">'+esc(ago(n.created))+'</span></a>').join('')
      : '<div class="card-pad">'+emptyState('bell','You are all caught up','Requests, acceptances, chat and safety updates appear here.','')+'</div>')+'</div>';
}

/* ---------------- commute ---------------- */
function CommuteScreen(){
  const c = state.me.commute||{}; const days = c.days||['Mon','Tue','Wed','Thu','Fri'];
  return pageHead('Daily Commute','Save the commute once','We notify you whenever a driver posts a trip that matches your days, time window and route. You still choose and request every ride.')
    + '<form data-form="commute" class="card card-pad stack gap-14 reveal" style="max-width:760px">'
    + switchRow('Commute alerts on','Get a notification when a matching trip is posted','name="active"', c.active!==false && !!c.from)
    + '<div class="grid g-2" style="gap:12px">'+field('from','From (area, hostel or stop)','text','list="zone-list" required value="'+esc(c.from||'')+'"')+'<div class="field"><label for="c-to">To</label><input class="input" id="c-to" name="to" list="to-list" required placeholder="e.g. '+esc(state.settings.campus||'VIT-AP University')+'" value="'+esc(c.to||'')+'">'+placeList('to-list')+destChips('c-to')+'</div>'+'</div>'
    + '<datalist id="zone-list">'+(state.S.zones||[]).map(z=>'<option value="'+esc(z.name)+'">').join('')+'</datalist>'
    + '<fieldset class="field"><legend class="field-label">Days</legend><div class="chip-row">'+['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(d=>'<label class="chip chip-check"><input type="checkbox" name="days" value="'+d+'" '+(days.includes(d)?'checked':'')+'>'+d+'</label>').join('')+'</div></fieldset>'
    + '<div class="grid g-2" style="gap:12px">'+field('start','Earliest departure','time','value="'+esc(c.start||'07:45')+'"')+field('end','Latest departure','time','value="'+esc(c.end||'08:45')+'"')+'</div>'
    + '<div class="row gap-8"><button class="btn btn-primary" type="submit">'+icon('check')+'Save commute</button>'+(c.from?'<button type="button" class="btn btn-outline" data-action="find-commute">'+icon('search')+'See matching trips now</button>':'')+'</div></form>';
}

/* ---------------- safety ---------------- */
function SafetyScreen(){
  const s = state.settings, me = state.me, reps = state.S.reports||[];
  const recent = bookings().filter(b=>b.status!=='requested').slice(0,15);
  const nums = [[s.emergency||'112','Emergency (police, ambulance, fire)']].concat(s.womenHelpline?[[s.womenHelpline,'Women helpline']]:[]).concat(s.campusSecurity?[[s.campusSecurity,'Campus security']]:[]);
  return pageHead('Safety','Safety Centre','Report anything that felt wrong. Every report gets a case number and a human reviewer.')
    + '<div class="safety-grid"><section class="card card-pad sos-panel reveal"><span class="feature-ico" style="background:var(--red-soft);color:var(--red)">'+icon('alert-triangle')+'</span><h3>In danger right now?</h3>'
    + '<div class="stack gap-8">'+nums.map(([n,l])=>'<a class="btn btn-danger btn-block" href="tel:'+esc(n)+'">'+icon('phone')+'Call '+esc(n)+' · '+esc(l)+'</a>').join('')+'</div>'
    + '<p class="tiny muted">During a ride, hold the SOS button on the ride screen to alert campus safety with your live location.</p></section>'
    + '<section class="card card-pad reveal"><h3>Emergency contacts</h3>'+((me.contacts||[]).length ? (me.contacts.map(c=>'<div class="list-row">'+icon('user')+'<div class="grow small"><b>'+esc(c.name)+'</b> · '+esc(c.relation)+'</div><span class="tiny num">'+esc(c.phone)+'</span></div>').join('')) : '<p class="small muted">Add someone you trust so you can share a live trip with them in one tap.</p>')
    + '<a class="btn btn-outline btn-sm" href="#/contacts">'+icon('edit')+'Manage contacts</a></section></div>'
    + '<form data-form="report" class="card card-pad stack gap-12 reveal" style="margin-top:16px"><h3>Report a problem</h3>'
    + '<div class="grid g-2" style="gap:12px"><div class="field"><label for="r-cat">What happened?</label><select class="select" id="r-cat" name="category">'+['Unsafe riding','Harassment or abuse','No helmet','Wrong person or vehicle','Route deviation','Payment problem','No-show','Fake profile','Other'].map(x=>'<option>'+x+'</option>').join('')+'</select></div>'
    + '<div class="field"><label for="r-bk">Related ride (optional)</label><select class="select" id="r-bk" name="booking_id"><option value="">Not about a ride</option>'+recent.map(b=>'<option value="'+b.id+'" data-other="'+b.otherId+'">'+esc(fmtDate(b.date)+' · '+(b.other?b.other.name:'')+' · '+b.status)+'</option>').join('')+'</select></div></div>'
    + field('details','Details','textarea','rows="4" required minlength="5" maxlength="2000" placeholder="What happened, when and where. Be as specific as you can."')
    + '<div class="row gap-8"><button class="btn btn-primary" type="submit">'+icon('flag')+'Submit report</button></div></form>'
    + '<section class="card reveal" style="margin-top:16px"><div class="panel-head"><b>My reports</b><span class="badge badge-outline">'+reps.length+'</span></div>'
    + (reps.length ? reps.map(r=>'<div class="list-row"><span class="lr-ico">'+icon(r.kind==='sos'?'alert-triangle':'flag')+'</span><div class="grow"><b class="small">#'+r.id+' · '+esc(r.category)+'</b><div class="tiny muted">'+esc(r.details).slice(0,140)+'</div>'+(r.staffNote?'<div class="tiny" style="margin-top:4px"><b>Staff:</b> '+esc(r.staffNote)+'</div>':'')+'</div>'+statusBadge(r.status==='closed'?'Resolved':r.status==='investigating'?'In review':'Open')+'</div>').join('') : '<div class="card-pad small muted">No reports. That is good.</div>')+'</section>'
    + ((state.S.blocked||[]).length ? '<section class="card card-pad reveal" style="margin-top:16px"><b>Blocked students</b>'+state.S.blocked.map(x=>'<div class="list-row"><span class="grow small">'+esc(x.name)+'</span><button class="btn btn-ghost btn-sm" data-action="unblock" data-id="'+x.id+'">Unblock</button></div>').join('')+'</section>' : '');
}

/* ---------------- support ---------------- */
function SupportScreen(){
  const T = state.S.tickets||[];
  return pageHead('Help','Support','Payments, lost items, account problems or anything else. We reply within two working days.')
    + '<div class="support-grid"><form data-form="ticket" class="card card-pad stack gap-12 reveal"><h3>Open a case</h3><div class="field"><label for="t-cat">Topic</label><select class="select" id="t-cat" name="category">'+['Account','Payment','Lost & found','Ride problem','Driver verification','Feedback','Other'].map(x=>'<option>'+x+'</option>').join('')+'</select></div>'
    + field('subject','Subject','text','required maxlength="120"')+field('body','Describe it','textarea','rows="5" required maxlength="3000"')+'<button class="btn btn-primary" type="submit">'+icon('send')+'Send to support</button></form>'
    + '<section class="stack gap-12">'+(T.length ? T.map(t=>'<details class="card ticket reveal"'+(t.status!=='closed'?' open':'')+'><summary class="panel-head"><div class="row gap-10"><b class="small">#'+t.id+' · '+esc(t.subject)+'</b></div>'+statusBadge(t.status==='closed'?'Resolved':t.status==='waiting'?'Replied':'Open')+'</summary><div class="card-pad stack gap-8">'
        + t.msgs.map(m=>'<div class="bubble'+(m.staff?'':' is-mine')+'"><span>'+(m.staff?'<b>Support: </b>':'')+esc(m.body)+'</span><em>'+esc(ago(m.created))+'</em></div>').join('')
        + (t.status!=='closed'?'<form data-form="ticket-reply" class="chat-form"><input type="hidden" name="id" value="'+t.id+'"><input class="input" name="body" placeholder="Reply" required aria-label="Reply"><button class="btn btn-outline" type="submit">'+icon('send')+'</button></form>':'')+'</div></details>').join('')
      : '<div class="card card-pad">'+emptyState('headphones','No cases yet','Your support cases and replies appear here.','')+'</div>')+'</section></div>';
}

/* ---------------- profile & account ---------------- */
function ProfileScreen(){
  const me = state.me;
  return pageHead('Account','Profile','What other students see: your short name, initials, verification and rating. Never your phone or email.')
    + '<div class="profile-grid"><section class="card card-pad profile-card reveal"><span class="avatar avatar-xl">'+esc(me.initials)+'</span><h2>'+esc(me.name)+'</h2><div class="small muted">'+esc(me.college||'')+(me.course?' · '+esc(me.course):'')+'</div>'
    + '<div class="row gap-8 wrap-flex" style="justify-content:center;margin:10px 0">'+(me.emailVerified?'<span class="badge badge-verified">'+icon('shield-check')+'Email verified</span>':'<span class="badge badge-amber">'+icon('mail')+'Email not verified</span>')
    + (me.driverStatus==='approved'?'<span class="badge badge-teal">'+icon('shield-check')+'Approved driver</span>':'')+(me.role==='admin'?'<span class="badge badge-navy">'+icon('lock')+(me.isOwner?'Owner':'Staff')+'</span>':'')+'</div>'
    + '<div class="kpis">'+kpi(me.rating?me.rating.toFixed(1)+'★':'—','Rating')+kpi(me.ratings,'Ratings')+kpi(bookings().filter(b=>b.status==='completed').length,'Rides')+'</div>'
    + '<div class="stack gap-2" style="margin-top:14px;text-align:left">'+[['/vehicle','shield-check','Driver verification'],['/contacts','phone','Emergency contacts'],['/settings','settings','Settings & privacy']].map(([h,i,l])=>'<a class="list-row" href="#'+h+'">'+icon(i)+'<span class="grow small">'+l+'</span>'+icon('chevron-right','lr-chev')+'</a>').join('')+'</div></section>'
    + '<form data-form="profile" class="card card-pad stack gap-12 reveal"><h3>Your details</h3><div class="grid g-2" style="gap:12px">'
    + field('name','Full name','text','required value="'+esc(me.name)+'"')+field('phone','Mobile','tel','value="'+esc(me.phone||'')+'"','Only campus staff can see it.')
    + field('college','College','text','value="'+esc(me.college||'')+'"')+field('course','Course & year','text','value="'+esc(me.course||'')+'"')+'</div>'
    + field('bio','About you (optional)','textarea','rows="2" maxlength="300"')
    + '<div class="row gap-8"><button class="btn btn-primary" type="submit">'+icon('check')+'Save profile</button></div></form></div>';
}
const DOC_KINDS = [['licence','Driving licence',true],['rc','Registration certificate (RC)',true],['insurance','Insurance policy',true],['puc','PUC certificate',false],['college_id','College ID card',false]];
function VehicleScreen(){
  const me = state.me, v = me.vehicle||{}, docs = state.S.docs||[];
  const st = {none:['outline','Not submitted'],pending:['amber','In review'],approved:['verified','Approved'],rejected:['red','Needs changes']}[me.driverStatus]||['outline',me.driverStatus];
  return pageHead('Account','Driver verification','Add your vehicle and documents. Campus admins check them before you can offer rides.', '<span class="badge badge-'+st[0]+'">'+esc(st[1])+'</span>')
    + (me.driverStatus==='rejected'?'<div class="banner banner-warn">'+icon('alert-triangle')+'<span><b>Changes needed:</b> '+esc(me.driverNote||'')+'</span></div>':'')
    + (me.driverStatus==='pending'?'<div class="banner banner-teal">'+icon('clock')+'<span>Your documents are with a campus admin. You will be notified when they are reviewed.</span></div>':'')
    + '<div class="grid g-2 vehicle-grid" style="gap:16px;align-items:start"><form data-form="vehicle" class="card card-pad stack gap-12 reveal"><h3>1 · Vehicle</h3>'
    + '<div class="field"><label for="v-type">Type</label><select class="select" id="v-type" name="type"><option value="bike" '+(v.type!=='car'?'selected':'')+'>Motorcycle / scooter</option><option value="car" '+(v.type==='car'?'selected':'')+'>Car</option></select></div>'
    + field('model','Make & model','text','required placeholder="e.g. Bajaj Pulsar 150" value="'+esc(v.model||'')+'"')+'<div class="grid g-2" style="gap:12px">'+field('color','Colour','text','value="'+esc(v.color||'')+'"')+field('plate','Number plate','text','required placeholder="AP 16 BX 1234" value="'+esc(v.plate||'')+'"')+'</div>'
    + '<div class="field"><label for="v-helm">Passenger helmets you carry</label><select class="select" id="v-helm" name="helmets">'+[0,1,2].map(n=>'<option '+(+v.helmets===n?'selected':'')+'>'+n+'</option>').join('')+'</select></div>'
    + '<button class="btn btn-outline" type="submit">'+icon('check')+'Save vehicle</button></form>'
    + '<section class="card card-pad stack gap-10 reveal"><h3>2 · Documents</h3><p class="tiny muted">PDF, JPG, PNG or WebP. Photos are resized automatically; PDFs up to '+((state.settings||{}).maxDocMB||6)+' MB. Stored privately — only you and campus admins can open them.</p>'
    + DOC_KINDS.map(([k,l,req])=>{ const d = docs.find(x=>x.kind===k);
        return '<div class="doc-row"><div class="grow"><b class="small">'+esc(l)+(req?' <span class="req">*</span>':'')+'</b><div class="tiny muted">'+(d?esc(d.filename)+' · '+Math.round(d.size/1024)+' KB · '+esc(d.status)+(d.expiry?' · expires '+esc(d.expiry):''):'Not uploaded')+'</div></div>'
          + (['licence','insurance','puc'].includes(k)?'<label class="exp-field"><span class="tiny muted">Expiry</span><input class="input input-sm" type="date" data-expiry="'+k+'" aria-label="'+esc(l)+' expiry date" value="'+esc(d&&d.expiry||'')+'"></label>':'')
          + (d?'<a class="btn btn-ghost btn-sm" href="/api/docs/'+d.id+'" target="_blank" rel="noopener">View</a>':'')
          + '<label class="btn btn-outline btn-sm">'+icon('upload')+(d?'Replace':'Upload')+'<input type="file" accept="application/pdf,image/png,image/jpeg,image/webp" data-upload="'+k+'" hidden></label></div>'; }).join('')
    + '<div class="hr-soft"></div><h3>3 · Submit</h3><p class="tiny muted">You need your vehicle, licence, RC and insurance.</p>'
    + '<button class="btn btn-primary" data-action="driver-submit" '+(me.driverStatus==='pending'||me.driverStatus==='approved'?'disabled':'')+'>'+icon('send')+(me.driverStatus==='approved'?'Approved':me.driverStatus==='pending'?'Submitted':'Submit for review')+'</button></section></div>';
}
function ContactsScreen(){
  const list = (state.me.contacts||[]).concat([{}]).slice(0,5);
  return pageHead('Account','Emergency contacts','People you trust. You can share a live trip with them in one tap; they never get an account or see your other rides.')
    + '<form data-form="contacts" class="card card-pad stack gap-12 reveal" style="max-width:820px">'
    + list.map((c,i)=>'<div class="contact-row"><span class="badge badge-outline">'+(i===0?'Primary':'#'+(i+1))+'</span>'
      + '<input class="input" name="name" placeholder="Name" aria-label="Contact '+(i+1)+' name" value="'+esc(c.name||'')+'">'
      + '<input class="input" name="relation" placeholder="Relation" aria-label="Contact '+(i+1)+' relation" value="'+esc(c.relation||'')+'">'
      + '<input class="input" name="phone" type="tel" placeholder="+91…" aria-label="Contact '+(i+1)+' phone" value="'+esc(c.phone||'')+'"></div>').join('')
    + '<p class="tiny muted">Leave a row empty to remove it. Up to 5 contacts.</p><div><button class="btn btn-primary" type="submit">'+icon('check')+'Save contacts</button></div></form>';
}
function ZonesScreen(){
  const Z = state.S.zones||[], B = state.S.blockedZones||[], R = state.S.routes||[];
  return pageHead('Campus','Routes & pickup points','Ready-made routes to '+esc(dest())+', plus every approved pickup point. Rides can go to any destination — pickups happen only at these public, lit points.')
    + '<section class="card reveal map-card"><div class="zones-map" id="zones-map"></div><div class="map-legend"><span><i class="lg-dest"></i>'+esc(dest())+'</span><span><i class="lg-pin"></i>Approved pickup point</span><span class="tiny muted">Click a route line or “Show on map” to highlight it.</span><button class="btn btn-ghost btn-sm" data-action="route-all">Show all routes</button></div></section>'
    + '<h3 class="sub-h" style="margin-top:20px">Routes to '+esc(dest())+'</h3><div class="route-grid">'
    + R.map((r,i)=>'<article class="card card-pad route-card reveal" data-route="'+r.id+'"><div class="row gap-8" style="align-items:flex-start"><i class="route-dot" style="background:'+ROUTE_COLORS[i%ROUTE_COLORS.length]+'"></i><b class="grow">'+esc(r.name)+'</b></div><div class="row gap-6" style="margin-top:8px"><button class="btn btn-outline btn-sm" data-action="route-show" data-id="'+r.id+'">'+icon('map')+'Show on map</button><button class="btn btn-ghost btn-sm" data-action="route-find" data-id="'+r.id+'">'+icon('search')+'Trips</button></div><ol class="route-stops">'+routeStops(r).map(z=>'<li>'+esc(z.name)+'</li>').join('')+'<li class="is-dest">'+esc(dest())+'</li></ol></article>').join('')
    + '</div><div class="grid g-2" style="gap:16px;margin-top:16px"><section class="card reveal"><div class="panel-head"><b>Approved pickup points</b><span class="badge badge-verified">'+Z.length+'</span></div>'
    + regions(Z).map(([g,list])=>'<div class="sub-h" style="padding:0 16px">'+esc(g)+'</div>'+list.map(z=>'<div class="list-row"><span class="lr-ico" style="color:var(--green)">'+icon('pin')+'</span><div class="grow"><b class="small">'+esc(z.name)+'</b><div class="tiny muted">'+esc(z.area||'')+'</div></div>'+(z.lat?'<a class="btn btn-ghost btn-sm" target="_blank" rel="noopener" href="'+mapsLink(z.lat,z.lng)+'">Map</a>':'')+'</div>').join('')).join('')+'</section>'
    + '<section class="card reveal"><div class="panel-head"><b>Not allowed</b><span class="badge badge-red">'+B.length+'</span></div>'+(B.length?B.map(z=>'<div class="list-row"><span class="lr-ico" style="color:var(--red)">'+icon('x')+'</span><div class="grow"><b class="small">'+esc(z.name)+'</b><div class="tiny muted">'+esc(z.note||'')+'</div></div></div>').join(''):'<div class="card-pad small muted">None listed.</div>')
    + '<div class="card-pad"><a class="btn btn-outline btn-sm" href="#/support">'+icon('plus')+'Suggest a new pickup point</a></div></section></div>';
}
function SettingsScreen(){
  const me = state.me;
  return pageHead('Account','Settings & privacy','')
    + '<div class="grid g-2" style="gap:16px;align-items:start"><section class="card card-pad stack gap-12 reveal"><h3>Appearance</h3>'
    + '<div class="field"><label for="st-theme">Theme</label><select class="select" id="st-theme" data-change="pref-theme">'+[['system','Match my device'],['light','Light'],['dark','Dark']].map(([k,l])=>'<option value="'+k+'" '+(prefs.theme===k?'selected':'')+'>'+l+'</option>').join('')+'</select></div>'
    + '<div class="field"><label for="st-motion">Motion</label><select class="select" id="st-motion" data-change="pref-motion">'+[['system','Match my device'],['full','Full motion'],['reduced','Reduced motion']].map(([k,l])=>'<option value="'+k+'" '+(prefs.motion===k?'selected':'')+'>'+l+'</option>').join('')+'</select></div>'
    + '<div class="field"><label for="st-text">Text size</label><select class="select" id="st-text" data-change="pref-text">'+[[1,'Default'],[1.1,'Large'],[1.2,'Larger']].map(([k,l])=>'<option value="'+k+'" '+(+prefs.textScale===k?'selected':'')+'>'+l+'</option>').join('')+'</select></div></section>'
    + '<form data-form="password" class="card card-pad stack gap-12 reveal"><h3>Change password</h3>'+field('old','Current password','password','autocomplete="current-password" required')+field('password','New password','password','autocomplete="new-password" minlength="8" required')+'<div><button class="btn btn-primary" type="submit">Update password</button></div></form>'
    + '<section class="card card-pad stack gap-10 reveal"><h3>Your data</h3><p class="small muted">Download everything CampusLift stores about you as a JSON file.</p><div><a class="btn btn-outline" href="/api/export" download>'+icon('download')+'Download my data</a></div></section>'
    + '<section class="card card-pad stack gap-10 reveal danger-zone"><h3>Delete account</h3><p class="small muted">Permanently removes your profile, trips, bookings, chats and documents. Active rides must be finished first.</p><div class="row gap-8"><button class="btn btn-danger" data-action="delete-account">'+icon('trash')+'Delete my account</button><button class="btn btn-ghost" data-action="logout">'+icon('log-out')+'Log out</button></div></section></div>';
}
