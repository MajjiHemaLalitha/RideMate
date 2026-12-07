/* ==========================================================================
   CAMPUSLIFT — actions, forms, live location, SOS, maps and boot
   ========================================================================== */
function formData(form){
  const o = {};
  els('input,select,textarea', form).forEach(n=>{
    if(!n.name || n.disabled) return;
    if(n.type==='checkbox'){ if(form.querySelectorAll('[name="'+n.name+'"]').length>1){ (o[n.name] = o[n.name]||[]); if(n.checked) o[n.name].push(n.value); } else o[n.name] = n.checked; }
    else if(n.type==='radio'){ if(n.checked) o[n.name] = n.value; }
    else o[n.name] = n.value;
  });
  return o;
}
const FORMS = {
  async signup(d){ const r = await api('/api/auth/signup', d); if(r.needVerify){ auth.email = r.email; nav('/join?mode=verify'); return; }
    await afterLogin(d.role==='driver' ? '/vehicle' : '/find'); toast('Welcome to CampusLift!'); },
  async login(d){ const r = await api('/api/auth/login', d); if(r.needVerify){ auth.email = r.email; toast('We emailed you a verification code.'); nav('/join?mode=verify'); return; } await afterLogin(/^\/[a-z]/i.test(d.next||'') ? d.next : '/app'); },
  async verify(d){ await api('/api/auth/verify', d); closeOverlay(); await afterLogin('/app'); toast('Email verified.'); },
  async forgot(d){ await api('/api/auth/forgot', d); auth.email = d.email; auth.step = 'reset'; render(); toast('If that account exists, a code is on its way.'); },
  async reset(d){ await api('/api/auth/reset', d); auth.step = 'form'; await afterLogin('/app'); toast('Password updated.'); },
  async search(d){ Object.assign(state.find, {from:d.from, to:d.to, date:d.date, time:d.time, zone:d.zone, route:d.route}); await doSearch(); },
  async book(d){ const r = await api('/api/bookings', d); closeOverlay(); toast('Request sent. You will be notified when the driver answers.'); state.find.results = null; await refresh(true); nav('/ride?id='+r.id); },
  async offer(d){
    if(!d.ready) throw new Error('Please confirm your documents, vehicle and passenger helmet.');
    if(!(d.pins||[]).length) throw new Error('Choose at least one pickup point.');
    if(d.pins.length > (state.settings.maxPins||6)) throw new Error('Choose at most '+(state.settings.maxPins||6)+' pickup points.');
    const r = await api('/api/trips', d); state.offer = null; toast(r.ids.length>1 ? r.ids.length+' trips published.' : 'Trip published. Students on your route can request it now.'); await refresh(true); nav('/trips'); },
  async start(d){ await api('/api/bookings/'+d.id+'/start', {helmet: d.helmet===true || d.helmet==='1'}); toast('Ride started. Ride safe.'); await refresh(true); },
  async accept(d){ await api('/api/bookings/'+d.id+'/accept', {code:String(d.code||'').trim()}); toast('Code matched — ride accepted. The passenger has been notified.'); await refresh(true); },
  async rate(d){ await api('/api/bookings/'+d.id+'/rate', {stars:+d.stars, tags:d.tags||[], comment:d.comment}); toast('Thanks for rating.'); await refresh(true); },
  async chat(d, form){ if(!d.body.trim()) return; await api('/api/bookings/'+d.id+'/messages', {body:d.body}); form.querySelector('[name=body]').value = ''; await loadChat(d.id); const i = el('.chat-form [name=body]'); if(i) i.focus(); },
  async commute(d){ await api('/api/commute', {commute:{active:d.active, from:d.from, to:d.to, days:d.days||[], start:d.start, end:d.end}}); toast('Commute saved. We will notify you about matching trips.'); await refresh(true); },
  async report(d){ const sel = el('#r-bk'); const opt = sel && sel.selectedOptions[0]; const r = await api('/api/reports', {category:d.category, booking_id:d.booking_id||null, subject_id: opt && opt.dataset.other || null, details:d.details}); toast('Report #'+r.id+' sent to campus safety.'); await refresh(true); },
  async ticket(d){ const r = await api('/api/tickets', d); toast('Case #'+r.id+' opened. We reply within two working days.'); await refresh(true); },
  async 'ticket-reply'(d){ await api('/api/tickets/'+d.id+'/reply', {body:d.body}); toast('Reply sent.'); await refresh(true); },
  async profile(d){ await api('/api/profile', d); toast('Profile saved.'); await refresh(true); },
  async vehicle(d){ await api('/api/vehicle', d); toast('Vehicle saved.'); await refresh(true); },
  async contacts(d, form){ const rows = els('.contact-row', form).map(r=>({name:r.querySelector('[name=name]').value, relation:r.querySelector('[name=relation]').value, phone:r.querySelector('[name=phone]').value})).filter(c=>c.name.trim() && c.phone.trim());
    await api('/api/contacts', {contacts:rows}); toast('Emergency contacts saved.'); await refresh(true); },
  async password(d, form){ await api('/api/password', d); form.reset(); toast('Password updated. Other devices were signed out.'); },
  async 'ad-report'(d){ await api('/api/admin/report/'+d.id, d); toast('Case updated.'); await adminReload(); },
  async 'ad-ticket'(d){ await api('/api/admin/ticket/'+d.id, d); toast('Reply sent.'); await adminReload(); },
  async 'ad-staff'(d){ const r = await api('/api/admin/staff', d); toast(esc(r.name||'They')+' now has staff access.'); await adminReload(); },
  async 'ad-usersearch'(d){ nav('/admin/users?q='+encodeURIComponent(d.q||'')); },
  async 'ad-zone'(d){ await api('/api/admin/zones', d); closeOverlay(); toast('Pickup point saved.'); await adminReload(); await refresh(true); },
  async 'ad-route'(d){ await api('/api/admin/routes', {id:d.id, name:d.name, via:d.via, stops:d.stops||[]}); closeOverlay(); toast('Route saved.'); await adminReload(); await refresh(true); },
  async 'ad-settings'(d){ const body = Object.assign({}, d, {rides_enabled:d.rides_enabled?'1':'0', auto_approve_drivers:d.auto_approve_drivers?'1':'0', require_helmet:d.require_helmet?'1':'0'});
    await api('/api/admin/settings', body); toast('Settings saved.'); await loadMe(); await adminReload(); },
  async 'ad-broadcast'(d){ await api('/api/admin/broadcast', d); closeOverlay(); toast('Sent to every student.'); }
};
async function afterLogin(to){ await loadMe(); state.S = null; nav(to); await refresh(true); connectEvents(); }
async function adminReload(){ state.admin = await api('/api/admin/state'); render(); }

document.addEventListener('submit', async (ev)=>{
  const form = ev.target.closest('form[data-form]'); if(!form) return;
  ev.preventDefault();
  const name = form.getAttribute('data-form'), fn = FORMS[name]; if(!fn) return;
  const req = els('[required]', form).find(n=>!n.value.trim()); if(req){ req.focus(); req.classList.add('is-error'); toast('Please fill in '+esc((form.querySelector('label[for="'+req.id+'"]')||{}).textContent||'the required fields')+'.','err'); return; }
  if(name==='signup'){ const d = formData(form); if(!d.adult||!d.agree){ toast('Please confirm you are 18+ and accept the terms.','err'); return; } }
  const btn = form.querySelector('[type=submit]');
  await run(btn, ()=>fn(formData(form), form));
});

/* ---------------- click actions ---------------- */
const B = (id)=>bookings().find(b=>String(b.id)===String(id));
act('toggle-theme', ()=>toggleTheme());
act('toggle-sidebar', ()=>{ prefs.sidebarCollapsed = !prefs.sidebarCollapsed; savePrefs(); render(); });
act('toggle-pop', t=>togglePopover(t));
act('close-pops', ()=>closePopovers());
act('close-overlay', ()=>closeOverlay());
act('open-drawer', ()=>openDrawer());
act('close-drawer', ()=>closeDrawer());
act('open-more', ()=>openMoreSheet());
act('retry-online', ()=>{ render(); refresh(); });
act('logout', async ()=>{ await api('/api/auth/logout', {}).catch(()=>{}); disconnectEvents(); stopLocation(); state.me = null; state.S = null; state.admin = null; closeOverlay(); nav('/'); toast('You are logged out.'); });
act('pw-toggle', t=>{ const i = t.parentNode.querySelector('input'); const show = i.type==='password'; i.type = show?'text':'password'; t.setAttribute('aria-label', show?'Hide password':'Show password'); t.innerHTML = icon(show?'eye-off':'eye'); });
act('resend-code', t=>run(t, ()=>api('/api/auth/resend', {email:auth.email || (state.me&&state.me.email)}), 'A new code is on its way.'));
act('verify-email-open', async ()=>{ await api('/api/auth/resend', {}).catch(()=>{}); auth.email = state.me.email;
  openModal('<h3>Verify your email</h3><p class="small muted" style="margin:6px 0 12px">We sent a 6-digit code to '+esc(state.me.email)+'.</p><form data-form="verify" class="stack gap-10"><input type="hidden" name="email" value="'+esc(state.me.email)+'">'+field('code','Code','text','inputmode="numeric" maxlength="6" required')+'<button class="btn btn-primary" type="submit">Verify</button></form>', {label:'Verify email'}); });
act('notif-read-all', async t=>{ await run(t, ()=>api('/api/notifications/read', {all:true})); refresh(true); });
act('notif-clear', async t=>{ await run(t, ()=>api('/api/notifications/clear', {})); refresh(true); });
act('notif-open', (t)=>{ const n = (state.S.notifications||[]).find(x=>String(x.id)===t.dataset.id); if(n && !n.read){ n.read = true; api('/api/notifications/read', {id:n.id}).then(()=>softRefresh()).catch(()=>{}); } closePopovers(); return 'follow'; });
act('find-quick', t=>{ state.find.date = addDays(today(), +t.dataset.d); doSearch(); });
act('find-clear', ()=>{ Object.assign(state.find, {from:'', to:'', date:'', time:'', zone:'', route:''}); doSearch(); });
act('route-show', t=>{ const n = el('#zones-map'); if(n) n.scrollIntoView({block:'center', behavior: state.motion==='reduced'?'auto':'smooth'}); highlightRoute(+t.dataset.id); });
function highlightRoute(id){ const L2 = state.routeLayers||{}; const m = state.zmap; if(!m || !L2[id]) return;
  Object.entries(L2).forEach(([k,l])=>l.setStyle(+k===+id ? {weight:7, opacity:1} : {weight:3, opacity:.22})); L2[id].bringToFront(); m.fitBounds(L2[id].getBounds(), {padding:[40,40], maxZoom:14});
  els('.route-card').forEach(c=>c.classList.toggle('is-on', c.dataset.route===String(id))); }
act('route-all', ()=>{ Object.values(state.routeLayers||{}).forEach(l=>l.setStyle({weight:4, opacity:.85})); els('.route-card.is-on').forEach(c=>c.classList.remove('is-on')); });
act('set-to', t=>{ const i = document.getElementById(t.dataset.target); if(i){ i.value = t.dataset.v; i.focus(); } });
act('route-find', t=>{ Object.assign(state.find, {from:'', to:'', date:'', time:'', zone:'', route:t.dataset.id}); state.find.results = null; nav('/find'); });
act('offer-route', t=>{ const form = el('form[data-form=offer]'); const d = formData(form); const r = (state.S.routes||[]).find(x=>String(x.id)===t.dataset.id); if(!r) return;
  const max = state.settings.maxPins||8; const stops = r.stops.filter(id=>zoneById(id)).slice(0, max); const first = zoneById(stops[0]);
  state.offer = Object.assign(state.offer||{}, {from: first?first.area:d.from, to: dest(), date:d.date, depart:d.depart, km:d.km, repeat:d.repeat, pins:stops, route_id:r.id});
  render(); toast(esc(r.name)+' selected — '+stops.length+' pickup points ticked.'); });
act('find-commute', ()=>{ const c = state.me.commute||{}; Object.assign(state.find, {from:c.from||'', to:c.to||'', time:c.start||'', date:'', zone:''}); state.find.results = null; nav('/find'); });
act('request-seat', t=>{ const trip = (state.find.results||[]).find(x=>String(x.id)===t.dataset.id); if(trip) openRequestModal(trip); });
act('rides-tab', t=>{ state.rideTab = t.dataset.tab; nav('/rides?tab='+t.dataset.tab); });
act('bk-accept', t=>run(t, async()=>{ await api('/api/bookings/'+t.dataset.id+'/accept', {}); await refresh(true); }, 'Accepted. Chat is open — the passenger has been notified.'));
act('bk-decline', async t=>{ const v = await confirmBox('Decline this request?', 'The student is told the request was declined. A short reason helps.', 'Decline', {reason:'Reason (optional)'}); if(v) run(null, async()=>{ await api('/api/bookings/'+t.dataset.id+'/decline', {reason:v.reason}); await refresh(true); }, 'Request declined.'); });
act('bk-cancel', async t=>{ const v = await confirmBox('Cancel this ride?', 'The other student is notified straight away. Nothing is owed for a ride that did not happen.', 'Cancel ride', {reason:'Reason', reasonRequired:true, danger:true}); if(v) run(null, async()=>{ await api('/api/bookings/'+t.dataset.id+'/cancel', {reason:v.reason}); await refresh(true); }, 'Ride cancelled.'); });
act('bk-arrived', t=>run(t, async()=>{ await api('/api/bookings/'+t.dataset.id+'/arrived', {}); await refresh(true); }, 'Passenger notified that you have arrived.'));
act('bk-complete', async t=>{ const v = await confirmBox('Complete this ride?', 'Only when the passenger has been dropped off safely. Location sharing stops for both of you.', 'Complete ride'); if(v) run(null, async()=>{ await api('/api/bookings/'+t.dataset.id+'/complete', {}); await refresh(true); }, 'Ride completed.'); });
act('bk-paid', t=>run(t, async()=>{ await api('/api/bookings/'+t.dataset.id+'/paid', {method:t.dataset.method}); await refresh(true); }, 'Marked as paid in cash. The driver will confirm.'));
act('bk-confirm-paid', t=>run(t, async()=>{ await api('/api/bookings/'+t.dataset.id+'/confirm-paid', {}); await refresh(true); }, 'Cash received — confirmed.'));
act('bk-dispute', async t=>{ const v = await confirmBox('Payment not received?', 'This opens a case with campus support, who will contact both of you.', 'Open a case', {reason:'What happened?', reasonRequired:true}); if(v) run(null, async()=>{ await api('/api/bookings/'+t.dataset.id+'/confirm-paid', {dispute:true, details:v.reason}); await refresh(true); }, 'Case opened.'); });
act('trip-cancel', async t=>{ const v = await confirmBox('Cancel this trip?', 'Every student with a request or booking on it is notified.', 'Cancel trip', {reason:'Reason (shared with passengers)', danger:true}); if(v) run(null, async()=>{ await api('/api/trips/'+t.dataset.id+'/cancel', {reason:v.reason}); await refresh(true); }, 'Trip cancelled.'); });
act('quick-msg', t=>run(null, async()=>{ await api('/api/bookings/'+t.dataset.id+'/messages', {body:t.dataset.text}); await loadChat(t.dataset.id); }));
act('report-user', async t=>{
  openModal('<h3>Report or block</h3><form data-form="report" class="stack gap-10" style="margin-top:10px"><select class="select" name="category" aria-label="Category">'+['Unsafe riding','Harassment or abuse','No helmet','Wrong person or vehicle','No-show','Payment problem','Other'].map(x=>'<option>'+x+'</option>').join('')+'</select>'
    + '<select hidden id="r-bk" name="booking_id"><option value="'+esc(t.dataset.booking||'')+'" data-other="'+esc(t.dataset.id)+'" selected></option></select>'
    + field('details','What happened?','textarea','rows="3" required')+'<div class="row gap-8 wrap-flex" style="justify-content:space-between"><button type="button" class="btn btn-ghost btn-sm" data-action="block-user" data-id="'+esc(t.dataset.id)+'">'+icon('slash')+'Block this student</button><button class="btn btn-primary" type="submit">Send report</button></div></form>', {label:'Report'});
});
act('block-user', async t=>{ const v = await confirmBox('Block this student?', 'You will not see each other’s trips, and they cannot request yours.', 'Block'); if(v) run(null, async()=>{ await api('/api/blocks', {user_id:+t.dataset.id}); await refresh(true); }, 'Blocked.'); });
act('unblock', t=>run(t, async()=>{ await api('/api/blocks', {user_id:+t.dataset.id, on:false}); await refresh(true); }, 'Unblocked.'));
act('share-trip', t=>{ const b = B(t.dataset.id); if(!b) return; const url = location.origin+'/share/'+b.shareToken; const c = (state.me.contacts||[])[0];
  const msg = 'I’m on a CampusLift ride with '+(b.other?b.other.name:'a student')+' ('+(b.vehicle||'')+(b.plate?', '+b.plate:'')+'). Follow live until I arrive: '+url;
  openModal('<h3>Share your live trip</h3><p class="small muted" style="margin:6px 0 12px">Anyone with this link can see the ride status and your last location until the ride ends.</p><div class="row gap-8"><input class="input" value="'+esc(url)+'" readonly aria-label="Trip link"><button class="btn btn-outline" data-action="copy" data-text="'+esc(url)+'">'+icon('copy')+'Copy</button></div>'
    + '<div class="stack gap-8" style="margin-top:12px">'+(c?'<a class="btn btn-primary" target="_blank" rel="noopener" href="https://wa.me/'+esc(c.phone.replace(/[^\d]/g,''))+'?text='+encodeURIComponent(msg)+'">'+icon('message')+'Send to '+esc(c.name)+' on WhatsApp</a><a class="btn btn-outline" href="sms:'+esc(c.phone)+'?body='+encodeURIComponent(msg)+'">'+icon('phone')+'Send by SMS</a>':'<a class="btn btn-outline" href="#/contacts" data-action="close-overlay">Add an emergency contact</a>')
    + (navigator.share?'<button class="btn btn-ghost" data-action="native-share" data-text="'+esc(msg)+'">'+icon('share')+'More options…</button>':'')+'</div>', {label:'Share trip'}); });
act('copy', t=>{ navigator.clipboard && navigator.clipboard.writeText(t.dataset.text).then(()=>toast('Copied.')).catch(()=>toast('Copy failed — select the text instead.','err')); });
act('native-share', t=>{ navigator.share({text:t.dataset.text}).catch(()=>{}); });
act('print-receipt', ()=>window.print());
act('driver-submit', t=>run(t, async()=>{ await api('/api/driver/submit', {}); await refresh(true); }, state.settings.autoApprove ? 'Approved — you can offer rides now.' : 'Submitted. A campus admin will review your documents.'));
act('delete-account', async ()=>{ const v = await confirmBox('Delete your account?', 'This permanently removes your profile, trips, bookings, chats and documents. It cannot be undone.', 'Delete forever', {input:'Type your password to confirm', inputAttrs:'type="password" autocomplete="current-password"', danger:true});
  if(v) run(null, async()=>{ await api('/api/account/delete', {password:v.input}); state.me = null; state.S = null; disconnectEvents(); nav('/'); }, 'Your account was deleted.'); });
act('admin-refresh', t=>run(t, ()=>adminReload()));
act('ad-driver', async t=>{ const d = t.dataset.d; const v = d==='approve' ? await confirmBox('Approve this driver?', 'They can publish trips immediately. Make sure you opened every document.', 'Approve') : await confirmBox(d==='reject'?'Ask for changes':'Revoke driver access', 'The student sees your reason.', d==='reject'?'Send':'Revoke', {reason:'Reason', reasonRequired:true, danger:d==='revoke'});
  if(v) run(null, async()=>{ await api('/api/admin/driver/'+t.dataset.id, {decision:d, reason:v.reason}); await adminReload(); }, 'Saved.'); });
act('ad-user', async t=>{ const a = t.dataset.a; const needR = a==='suspend';
  const v = await confirmBox({suspend:'Suspend this account?', unsuspend:'Unsuspend?', 'verify-email':'Mark email verified?', 'reset-password':'Reset password?', 'make-staff':'Give this person staff access?', 'remove-staff':'Remove their staff access?'}[a]||a, a==='reset-password'?'A temporary password is generated. Give it to the student privately; they should change it in Settings.':'This is written to the audit log.', 'Confirm', {reason:needR?'Reason (shown to the student)':'Reason (optional)', reasonRequired:needR, danger:a==='suspend'});
  if(!v) return; const r = await run(null, ()=>api('/api/admin/user/'+t.dataset.id, {action:a, reason:v.reason}));
  if(r && r.tempPassword) openModal('<h3>Temporary password</h3><p class="small muted">Share it privately. It works once until they change it.</p><div class="row gap-8" style="margin-top:10px"><input class="input num" value="'+esc(r.tempPassword)+'" readonly aria-label="Temporary password"><button class="btn btn-outline" data-action="copy" data-text="'+esc(r.tempPassword)+'">'+icon('copy')+'Copy</button></div>', {label:'Temporary password'});
  else if(r) toast('Done.'); await adminReload(); });
act('ad-zone', t=>{ const z = (state.admin.zones||[]).find(x=>String(x.id)===t.dataset.id) || {};
  openModal('<h3>'+(z.id?'Edit':'Add')+' pickup point</h3><form data-form="ad-zone" class="stack gap-10" style="margin-top:10px"><input type="hidden" name="id" value="'+esc(z.id||'')+'">'+field('name','Name','text','required value="'+esc(z.name||'')+'"')+field('area','Area','text','value="'+esc(z.area||'')+'"')
    + '<div class="field"><label for="z-rg">Region</label><select class="select" id="z-rg" name="region">'+['Vijayawada','Amaravati','Mangalagiri','Guntur'].map(r=>'<option '+(z.region===r?'selected':'')+'>'+r+'</option>').join('')+'</select></div>'
    + '<div class="zone-pick-map" id="zone-pick-map"></div><span class="field-hint">Click the map to set the exact spot.</span>'
    + '<div class="grid g-2" style="gap:10px">'+field('lat','Latitude','text','inputmode="decimal" value="'+esc(z.lat==null?'':z.lat)+'"')+field('lng','Longitude','text','inputmode="decimal" value="'+esc(z.lng==null?'':z.lng)+'"')+'</div>'
    + '<div class="field"><label for="z-st">Status</label><select class="select" id="z-st" name="status"><option value="approved" '+(z.status!=='blocked'?'selected':'')+'>Approved</option><option value="blocked" '+(z.status==='blocked'?'selected':'')+'>Blocked (shown as not allowed)</option></select></div>'
    + field('note','Note','text','value="'+esc(z.note||'')+'"')+'<button class="btn btn-primary" type="submit">Save</button></form>', {label:'Pickup point'});
  setTimeout(()=>{ const box = el('#zone-pick-map'); if(!box || !window.L) return; const la = el('#overlay-host [name=lat]'), ln = el('#overlay-host [name=lng]'); const c = [z.lat||16.4965, z.lng||80.5000];
    const m = L.map(box).setView(c, z.lat?16:12); tiles(m); let mk = z.lat ? L.marker(c).addTo(m) : null;
    m.on('click', e=>{ la.value = e.latlng.lat.toFixed(5); ln.value = e.latlng.lng.toFixed(5); if(mk) mk.setLatLng(e.latlng); else mk = L.marker(e.latlng).addTo(m); }); }, 300); });
act('ad-route', t=>{ const r = (state.admin.routes||[]).find(x=>String(x.id)===t.dataset.id) || {stops:[]}; const Z = state.admin.zones.filter(z=>z.status==='approved' && z.kind!=='destination');
  openModal('<h3>'+(r.id?'Edit':'Add')+' route</h3><form data-form="ad-route" class="stack gap-10" style="margin-top:10px"><input type="hidden" name="id" value="'+esc(r.id||'')+'">'+field('name','Route name','text','required value="'+esc(r.name||'')+'"')+field('via','Short description','text','value="'+esc(r.via||'')+'" placeholder="Benz Circle · Barrage · Undavalli"')
    + '<div class="field-label">Stops (ordered automatically from farthest to nearest the destination)</div><div class="route-stop-pick">'+Z.map(z=>'<label class="check-field"><input type="checkbox" name="stops" value="'+z.id+'" '+(r.stops.includes(z.id)?'checked':'')+'><span>'+esc(z.name)+' <small class="muted">'+esc(z.region||'')+'</small></span></label>').join('')+'</div>'
    + '<div class="row gap-8" style="justify-content:space-between">'+(r.id?'<button type="button" class="btn btn-ghost btn-sm" data-action="ad-route-del" data-id="'+r.id+'">Remove route</button>':'<span></span>')+'<button class="btn btn-primary" type="submit">Save route</button></div></form>', {label:'Route', wide:true}); });
act('ad-route-del', async t=>{ closeOverlay(); const v = await confirmBox('Remove this route?', 'Existing trips keep working. Drivers will no longer see it as a choice.', 'Remove', {danger:true}); if(v) run(null, async()=>{ await api('/api/admin/routes/'+t.dataset.id+'/delete', {}); await adminReload(); await refresh(true); }, 'Route removed.'); });
act('ad-rides-toggle', async ()=>{ const on = state.settings.ridesEnabled; const v = await confirmBox(on?'Pause all ride operations?':'Resume ride operations?', on?'New trips, requests and acceptances stop for every student until you resume.':'Students can publish and book again.', on?'Pause':'Resume', {reason:'Reason (audit log)', reasonRequired:true, danger:on});
  if(v) run(null, async()=>{ await api('/api/admin/settings', {rides_enabled:on?'0':'1', reason:v.reason}); await loadMe(); await adminReload(); }, on?'Ride operations paused.':'Ride operations resumed.'); });
act('ad-broadcast', ()=>openModal('<h3>Broadcast to every student</h3><form data-form="ad-broadcast" class="stack gap-10" style="margin-top:10px">'+field('title','Title','text','required maxlength="120"')+field('body','Message','textarea','rows="3" maxlength="500"')+'<button class="btn btn-primary" type="submit">'+icon('megaphone')+'Send</button></form>', {label:'Broadcast'}));
act('open-search-palette', ()=>openPalette());
act('faq', t=>{ const i = t.getAttribute('data-i'); const panel = el('[data-faq-a="'+i+'"]'); const open = t.getAttribute('aria-expanded')==='true'; t.setAttribute('aria-expanded', String(!open)); if(panel){ panel.classList.toggle('is-open', !open); panel.style.maxHeight = !open ? panel.scrollHeight+'px' : '0px'; } });

document.addEventListener('click', (ev)=>{
  const t = ev.target.closest('[data-action]');
  if(!ev.target.closest('.pop-wrap') && state.popover) closePopovers();
  const sc = ev.target.closest('[data-scroll]');
  if(sc && !t){ ev.preventDefault(); closeDrawer(); const id = sc.getAttribute('data-scroll'); if(state.route!=='/'){ state.pendingScroll = id; nav('/'); } else scrollToId(id); return; }
  if(!t) return;
  const fn = A2[t.getAttribute('data-action')]; if(!fn) return;
  const tag = t.tagName;
  const out = fn(t, ev);
  if(out!=='follow' && (tag==='A' || tag==='BUTTON')) ev.preventDefault();
  if(sc){ const id = sc.getAttribute('data-scroll'); if(state.route!=='/'){ state.pendingScroll = id; nav('/'); } else scrollToId(id); }
});
document.addEventListener('change', async (ev)=>{
  const t = ev.target;
  if(t.closest && t.closest('form[data-form=offer]')) updateFarePreview();
  const dc = t.getAttribute && t.getAttribute('data-change');
  if(dc==='pref-theme'){ prefs.theme = t.value; savePrefs(); applyTheme(); render(); }
  else if(dc==='pref-motion'){ prefs.motion = t.value; savePrefs(); applyMotion(); render(); }
  else if(dc==='pref-text'){ prefs.textScale = +t.value; savePrefs(); applyTextScale(); }
  const up = t.getAttribute && t.getAttribute('data-upload');
  if(up && t.files && t.files[0]){
    const f = t.files[0]; const maxMB = (state.settings && state.settings.maxDocMB) || 6;
    if(!/^image\//.test(f.type) && f.size > maxMB*1e6){ toast('PDF files must be under '+maxMB+' MB. Photos are shrunk automatically.','err'); return; }
    const expiry = (el('[data-expiry="'+up+'"]')||{}).value || '';
    let data = await new Promise(res=>{ const r = new FileReader(); r.onload = ()=>res(r.result); r.readAsDataURL(f); });
    if(/^image\//.test(f.type) && f.size > 900e3) data = await shrinkImage(data, 1800, 0.85).catch(()=>data);
    if(data.length*0.75 > maxMB*1e6){ toast('That file is too large (max '+maxMB+' MB).','err'); return; }
    await run(t.closest('label'), async()=>{ await api('/api/docs', {kind:up, filename:f.name, data, expiry}); await refresh(true); }, 'Uploaded.');
  }
});
document.addEventListener('input', (ev)=>{
  const t = ev.target;
  if(t.closest && t.closest('form[data-form=offer]')) updateFarePreview();
  if(t.classList && t.classList.contains('is-error') && t.value) t.classList.remove('is-error');
});
document.addEventListener('keydown', (ev)=>{
  if(ev.key==='Escape'){ if(isOverlayOpen()) closeOverlay(); closePopovers(); closeDrawer(); }
  if((ev.ctrlKey||ev.metaKey) && ev.key.toLowerCase()==='k' && state.me){ ev.preventDefault(); openPalette(); }
  if(ev.key==='Tab' && isOverlayOpen()){ const root = overlayRoot(); if(!root) return; const f = focusables(root); if(!f.length) return; const first = f[0], last = f[f.length-1];
    if(ev.shiftKey && document.activeElement===first){ ev.preventDefault(); last.focus(); } else if(!ev.shiftKey && document.activeElement===last){ ev.preventDefault(); first.focus(); } }
});

/* ---------------- palette ---------------- */
function openPalette(){
  const items = Object.entries(ROUTES).filter(([p,r])=>r.group==='app' || (r.group==='admin' && state.me && state.me.role==='admin')).map(([p,r])=>[p, r.title, r.group==='admin'?'Staff':'Screen']);
  openModal('<div class="palette"><input class="input" id="pal-q" placeholder="Jump to…" aria-label="Search screens" autocomplete="off"><div class="pal-list" id="pal-list"></div></div>', {label:'Quick jump'});
  const draw = (q)=>{ const l = el('#pal-list'); if(!l) return; const m = items.filter(i=>!q || i[1].toLowerCase().includes(q.toLowerCase())).slice(0,12);
    l.innerHTML = m.map(([p,t,k])=>'<a class="list-row" href="#'+p+'" data-action="close-overlay" data-go="'+p+'"><span class="grow small"><b>'+esc(t)+'</b></span><span class="tiny muted">'+k+'</span></a>').join('') || '<p class="small muted">No matches.</p>'; };
  setTimeout(()=>{ draw(''); const q = el('#pal-q'); q.addEventListener('input', ()=>draw(q.value)); q.addEventListener('keydown', e=>{ if(e.key==='Enter'){ const a = el('#pal-list a'); if(a){ closeOverlay(); nav(a.dataset.go); } } }); }, 30);
}
A2['close-overlay'] = (t)=>{ closeOverlay(); if(t.dataset.go){ nav(t.dataset.go); return; } return t.tagName==='A' ? 'follow' : undefined; };

/* ---------------- SOS (press and hold) ---------------- */
let sosTimer = null;
document.addEventListener('pointerdown', (ev)=>{
  const b = ev.target.closest('[data-sos]'); if(!b) return;
  ev.preventDefault(); b.classList.add('is-holding');
  sosTimer = setTimeout(()=>{ b.classList.remove('is-holding'); fireSOS(b.dataset.sos); }, 2000);
});
['pointerup','pointerleave','pointercancel'].forEach(t=>document.addEventListener(t, (ev)=>{ const b = ev.target.closest && ev.target.closest('[data-sos]'); if(sosTimer && (b || t!=='pointerleave')){ clearTimeout(sosTimer); sosTimer = null; els('.is-holding').forEach(n=>n.classList.remove('is-holding')); } }, true));
document.addEventListener('keydown', (ev)=>{ const b = document.activeElement && document.activeElement.closest && document.activeElement.closest('[data-sos]'); if(b && (ev.key==='Enter'||ev.key===' ') && !ev.repeat){ ev.preventDefault(); b.classList.add('is-holding'); sosTimer = setTimeout(()=>{ b.classList.remove('is-holding'); fireSOS(b.dataset.sos); }, 2000); } });
document.addEventListener('keyup', (ev)=>{ if((ev.key==='Enter'||ev.key===' ') && sosTimer){ clearTimeout(sosTimer); sosTimer = null; els('.is-holding').forEach(n=>n.classList.remove('is-holding')); } });
async function fireSOS(bookingId){
  if(navigator.vibrate) navigator.vibrate([80,40,80]);
  const s = state.settings, c = (state.me.contacts||[])[0], b = B(bookingId);
  openModal('<div class="sos-modal"><span class="feature-ico" style="background:var(--red-soft);color:var(--red)">'+icon('alert-triangle')+'</span><h3>SOS sent to campus safety</h3><p class="small ink-2" id="sos-st">Sending your location…</p>'
    + '<a class="btn btn-danger btn-lg btn-block" href="tel:'+esc(s.emergency||'112')+'">'+icon('phone')+'Call '+esc(s.emergency||'112')+' now</a>'
    + (s.campusSecurity?'<a class="btn btn-outline btn-block" href="tel:'+esc(s.campusSecurity)+'">'+icon('phone')+'Call campus security</a>':'')
    + (c && b && b.shareToken ? '<a class="btn btn-outline btn-block" target="_blank" rel="noopener" href="https://wa.me/'+esc(c.phone.replace(/[^\d]/g,''))+'?text='+encodeURIComponent('SOS — I need help on my CampusLift ride. Live trip: '+location.origin+'/share/'+b.shareToken)+'">'+icon('message')+'Alert '+esc(c.name)+' on WhatsApp</a>' : '')
    + '<button class="btn btn-ghost btn-block" data-action="close-overlay">Close</button></div>', {label:'SOS'});
  const send = (pos)=>api('/api/sos', {booking_id:bookingId, lat:pos&&pos.coords.latitude, lng:pos&&pos.coords.longitude, acc:pos&&pos.coords.accuracy})
    .then(r=>{ const st = el('#sos-st'); if(st) st.textContent = 'Case #'+r.id+' is with campus safety staff'+(pos?' with your location':'')+'. If you are in danger, call '+(s.emergency||'112')+'.'; })
    .catch(e=>{ const st = el('#sos-st'); if(st) st.textContent = 'Could not reach the server: '+e.message+'. Call '+(s.emergency||'112')+'.'; });
  if(navigator.geolocation) navigator.geolocation.getCurrentPosition(send, ()=>send(null), {enableHighAccuracy:true, timeout:6000}); else send(null);
}

/* ---------------- live location during the ride window ---------------- */
let geoWatch = null, lastPost = 0, lastPos = null;
function syncLocation(){
  const live = bookings().filter(b=>b.live);
  if(!live.length){ stopLocation(); return; }
  if(geoWatch!==null || !navigator.geolocation) return;
  geoWatch = navigator.geolocation.watchPosition((p)=>{ lastPos = p; postLocation(); }, (e)=>{ if(e.code===1) toast('Location is off. Turn it on so your ride partner can see where you are.', 'warn'); }, {enableHighAccuracy:true, maximumAge:10000, timeout:20000});
}
function postLocation(force){
  if(!lastPos || (!force && Date.now()-lastPost < 15000)) return; lastPost = Date.now();
  bookings().filter(b=>b.live).forEach(b=>api('/api/bookings/'+b.id+'/location', {lat:lastPos.coords.latitude, lng:lastPos.coords.longitude, acc:lastPos.coords.accuracy}).catch(()=>{}));
}
function stopLocation(){ if(geoWatch!==null && navigator.geolocation){ navigator.geolocation.clearWatch(geoWatch); } geoWatch = null; }
setInterval(()=>{ if(state.me && bookings().some(b=>b.live)){ postLocation(); if(state.route==='/ride') softRefresh(); } }, 20000);

/* ---------------- maps (Leaflet; CARTO tiles from OpenStreetMap data, with OSM fallback) ---------------- */
function tiles(m, opts){
  const k = (state.settings||{}).mapKey;
  const o = {maxZoom:19, referrerPolicy:'strict-origin-when-cross-origin'};
  let streets, sat, labels = null;
  if(k){
    streets = L.tileLayer('https://api.maptiler.com/maps/streets-v2/256/{z}/{x}/{y}.png?key='+encodeURIComponent(k), Object.assign({attribution:'© MapTiler © OpenStreetMap contributors'}, o));
    sat = L.tileLayer('https://api.maptiler.com/maps/hybrid/256/{z}/{x}/{y}.jpg?key='+encodeURIComponent(k), Object.assign({attribution:'© MapTiler © OpenStreetMap contributors'}, o));
  } else {
    streets = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}', Object.assign({attribution:'Tiles © Esri — Esri, HERE, Garmin, OpenStreetMap contributors'}, o));
    sat = L.layerGroup([L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', Object.assign({attribution:'Imagery © Esri, Maxar, Earthstar Geographics'}, o)),
      L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}', o)]);
  }
  const pref = LS.get('mapLayer','streets');
  (pref==='satellite' ? sat : streets).addTo(m);
  const ctl = L.control.layers({'Streets':streets, 'Satellite':sat}, null, {position:'topright'}).addTo(m);
  if(k){ /* if MapTiler refuses the key (wrong key, origin not allowed, quota), fall back to free Esri tiles */
    let bad = 0; const esri = ()=>{ const st = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}', Object.assign({attribution:'Tiles © Esri'}, o));
      const sa = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', Object.assign({attribution:'Imagery © Esri'}, o));
      [streets, sat].forEach(l=>{ if(m.hasLayer(l)) m.removeLayer(l); ctl.removeLayer(l); }); st.addTo(m); ctl.addBaseLayer(st,'Streets'); ctl.addBaseLayer(sa,'Satellite');
      if(state.me && state.me.role==='admin' && !window.__mapWarned){ window.__mapWarned = true; toast('MapTiler refused the map key — showing free Esri maps. Check the key and its allowed origins.','warn'); } };
    [streets, sat].forEach(l=>l.on('tileerror', ()=>{ if(++bad===3) esri(); })); }
  m.on('baselayerchange', e=>LS.set('mapLayer', e.name==='Satellite'?'satellite':'streets'));
  L.control.scale({imperial:false}).addTo(m);
  if(!(opts&&opts.noLocate)) addLocate(m);
}
function addLocate(m){
  const C = L.Control.extend({options:{position:'topleft'}, onAdd(){ const b = L.DomUtil.create('a','leaflet-bar leaflet-control map-locate'); b.href='#'; b.title='Show my location'; b.setAttribute('role','button'); b.setAttribute('aria-label','Show my location'); b.innerHTML = icon('navigation');
    L.DomEvent.on(b,'click', e=>{ L.DomEvent.preventDefault(e); if(!navigator.geolocation){ toast('Location is not available in this browser.','warn'); return; }
      navigator.geolocation.getCurrentPosition(p=>{ const ll=[p.coords.latitude,p.coords.longitude]; if(m._me) m._me.setLatLng(ll); else m._me = L.circleMarker(ll,{radius:8,color:'#fff',weight:3,fillColor:'#2F6FB0',fillOpacity:1}).addTo(m).bindPopup('You are here'); m.setView(ll, 15); }, ()=>toast('Allow location access to see where you are.','warn'), {enableHighAccuracy:true, timeout:8000}); });
    return b; }});
  m.addControl(new C());
}
const ROUTE_COLORS = ['#0E7C72','#E07A2E','#5B5BD6','#C4453A','#1F8A4C','#B0429B','#2F6FB0','#8A6D1F','#3DA0A8'];
function destIcon(){ return L.divIcon({className:'dest-pin', html:'<span>'+icon('flag')+'</span>', iconSize:[30,30], iconAnchor:[15,28]}); }
function drawMaps(){
  if(!window.L) return;
  const rm = el('#ride-map');
  if(rm && rm.dataset.plat){
    rm.innerHTML = ''; const m = L.map(rm, {zoomControl:true, attributionControl:true}).setView([+rm.dataset.plat, +rm.dataset.plng], 15);
    tiles(m);
    L.marker([+rm.dataset.plat, +rm.dataset.plng]).addTo(m).bindPopup('Pickup: '+esc(rm.dataset.pname));
    if(rm.dataset.lat && rm.dataset.lat!==rm.dataset.plat){ L.circleMarker([+rm.dataset.lat, +rm.dataset.lng], {radius:9, color:'#0E7C72', fillColor:'#3DD6C4', fillOpacity:.9}).addTo(m).bindPopup(esc(rm.dataset.oname)); m.fitBounds([[+rm.dataset.lat,+rm.dataset.lng],[+rm.dataset.plat,+rm.dataset.plng]], {padding:[40,40], maxZoom:16}); }
  }
  const zm = el('#zones-map');
  if(zm){
    const Z = (state.route.startsWith('/admin') ? (state.admin.zones||[]).filter(z=>z.kind!=='destination') : (state.S.zones||[]).map(z=>Object.assign({status:'approved'}, z))).filter(z=>z.lat!=null);
    if(!Z.length){ zm.innerHTML = '<div class="map-fallback">'+icon('map')+'<span>Add coordinates to pickup points to see them here.</span></div>'; return; }
    zm.innerHTML = ''; const m = L.map(zm).setView([Z[0].lat, Z[0].lng], 12); tiles(m); state.zmap = m;
    const D = state.S && state.S.destination; const destId = D && D.id;
    const byId = {}; Z.forEach(z=>byId[z.id]=z);
    state.routeLayers = {};
    if(D && D.lat){ ((state.route.startsWith('/admin') ? state.admin.routes : state.S.routes)||[]).forEach((r,i)=>{ const pts = r.stops.map(id=>byId[id]).filter(z=>z&&z.lat!=null).map(z=>[z.lat,z.lng]); if(!pts.length) return;
        const line = L.polyline(pts.concat([[D.lat,D.lng]]), {color:ROUTE_COLORS[i%ROUTE_COLORS.length], weight:4, opacity:.85, lineCap:'round', lineJoin:'round'}).addTo(m).bindTooltip(esc(r.name), {sticky:true});
        line.on('click', ()=>highlightRoute(r.id)); state.routeLayers[r.id] = line; });
      L.marker([D.lat, D.lng], {icon:destIcon(), zIndexOffset:1000}).addTo(m).bindPopup('<b>'+esc(D.name)+'</b><br>Main campus · ready-made routes end here'); }
    Z.filter(z=>z.id!==destId && z.kind!=='destination').forEach(z=>L.circleMarker([z.lat, z.lng], {radius:5.5, color:'#fff', weight:2, fillColor: z.status==='blocked'?'#C4453A':'#0E7C72', fillOpacity:1}).addTo(m).bindPopup('<b>'+esc(z.name)+'</b><br>'+esc(z.area||'')+(z.region?' · '+esc(z.region):'')+'<br><a href="https://www.google.com/maps/dir/?api=1&destination='+z.lat+','+z.lng+'" target="_blank" rel="noopener">Directions</a>'));
    const near = Z.filter(z=>z.region!=='Guntur').map(z=>[z.lat, z.lng]).concat(D&&D.lat?[[D.lat,D.lng]]:[]);
    m.fitBounds(near.length?near:Z.map(z=>[z.lat,z.lng]), {padding:[24,24], maxZoom:14});
    if(state.pendingRoute){ const id = state.pendingRoute; state.pendingRoute = null; setTimeout(()=>highlightRoute(id), 200); }

  }
}

/* ---------------- after every render ---------------- */
function updateFarePreview(){
  const box = el('[data-fare-preview]'); const form = el('form[data-form=offer]'); if(!box || !form) return;
  const d = formData(form); const D = destCoords(d.to); const pins = (d.pins||[]).map(id=>zoneById(+id)).filter(Boolean);
  if(!pins.length){ box.innerHTML = '<span class="tiny muted">Tick pickup points to see each passenger’s fare.</span>'; return; }
  if(!D && !d.km){ box.innerHTML = '<span class="tiny" style="color:var(--amber-deep,#9a6a00)">'+icon('info','','style="width:13px;height:13px"')+' We can’t place “'+esc(d.to||'your destination')+'” on the map — enter the distance in km below.</span>'; return; }
  box.innerHTML = '<b class="tiny">Fare per pickup point</b><div class="fp-list">'+pins.map(p=>{ const f = fareFor(p, D, d.km); return '<span>'+esc(p.name)+'<b class="num">'+(f?inr(f.fare):'—')+'</b><small>'+(f?'~'+f.km+' km':'')+'</small></span>'; }).join('')+'</div>';
}
function afterRender(r){
  if(state.route==='/offer') updateFarePreview();
  if(state.me) syncLocation();
  if(state.route==='/messages'){ const b = el('#chat-body'); if(b) b.scrollTop = b.scrollHeight; }
  if(state.route==='/' && typeof homeAfter==='function') homeAfter();
  setTimeout(drawMaps, 0);
}

/* ---------------- boot ---------------- */
(async function boot(){
  applyTheme(); applyMotion(); applyTextScale();
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', ()=>{ if(prefs.theme==='system'){ applyTheme(); render(); } });
  window.addEventListener('online', ()=>render()); window.addEventListener('offline', ()=>render());
  try{ await loadMe(); }catch(e){}
  if(state.me){ refresh(true).then(()=>connectEvents()); }
  render();
  window.addEventListener('hashchange', ()=>{ closeOverlay(); closePopovers(); closeDrawer();
    const go = ()=>{ if(/^\/admin/.test(parseHash().path) && state.me && state.me.role==='admin'){ api('/api/admin/state').then(a=>{ state.admin = a; render(); }).catch(()=>{}); } render(); };
    if(typeof routeWithTransition==='function') routeWithTransition(go); else go(); });
})();

/* phone photos of licences are often 4–8 MB: resize to ≤1800px JPEG before upload */
function shrinkImage(dataUrl, max, q){
  return new Promise((res, rej)=>{ const img = new Image(); img.onload = ()=>{ const k = Math.min(1, max/Math.max(img.width, img.height)); const c = document.createElement('canvas'); c.width = Math.round(img.width*k); c.height = Math.round(img.height*k);
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0,0,c.width,c.height); g.drawImage(img, 0, 0, c.width, c.height); res(c.toDataURL('image/jpeg', q)); }; img.onerror = rej; img.src = dataUrl; });
}
