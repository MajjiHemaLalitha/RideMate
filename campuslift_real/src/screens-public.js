/* ==========================================================================
   CAMPUSLIFT — sign up / log in / verify / reset, and the policy pages
   ========================================================================== */
const auth = { mode:'signup', role:'', step:'form', email:'', err:'' };

function JoinScreen(params){
  if(state.me && params.mode!=='verify'){ setTimeout(()=>nav(params.next || '/app'), 0); return ''; }
  const mode = params.mode==='login' ? 'login' : params.mode==='forgot' ? 'forgot' : params.mode==='verify' ? 'verify' : 'signup';
  const role = params.role==='driver' ? 'driver' : params.role==='rider' ? 'rider' : '';
  const s = state.settings||{};
  const side = '<aside class="join-side reveal"><img src="assets/clips/poster-2.webp" alt="" loading="lazy"><div class="join-side-copy">'
    + '<span class="eyebrow" style="color:var(--teal)">'+esc(s.campus||'Your campus')+'</span><h2 style="color:#fff">Same route. One shared seat.</h2>'
    + '<ul class="join-points">'+['Verified students only, 18+','Approved pickup points on the driver’s route','₹'+((state.settings||{}).ratePerKm||3)+' per km, paid in cash','Ride code to accept + helmet check every ride','No phone numbers shared — chat in the app'].map(x=>'<li>'+icon('check-circle')+esc(x)+'</li>').join('')+'</ul></div></aside>';
  let form = '';
  if(mode==='signup' && !role){
    form = '<h1 class="join-h">How will you use CampusLift?</h1><p class="small muted" style="margin-bottom:18px">You can do both later — this just decides where we take you first.</p>'
      + '<div class="role-pick">'
      + '<a class="role-card" href="#/join?mode=signup&role=rider" data-tilt><span class="feature-ico">'+icon('search')+'</span><b>Find a seat</b><span class="small muted">Ride with a verified student who is already going your way.</span>'+icon('arrow-right','rc-go')+'</a>'
      + '<a class="role-card is-primary" href="#/join?mode=signup&role=driver" data-tilt><span class="feature-ico">'+icon('plus-circle')+'</span><b>Offer a ride</b><span class="small" style="opacity:.75">Share the empty seat on a trip you already make, and split the petrol.</span>'+icon('arrow-right','rc-go')+'</a>'
      + '</div><p class="small" style="margin-top:20px">Already have an account? <a class="link" href="#/join?mode=login">Log in</a></p>';
  } else if(mode==='signup'){
    const dom = s.allowedDomains ? s.allowedDomains.split(',')[0].trim() : '';
    form = '<a href="#/join?mode=signup" class="link tiny row gap-4" style="margin-bottom:10px">'+icon('arrow-left')+'Change</a>'
      + '<h1 class="join-h">'+(role==='driver'?'Offer a ride':'Find a seat')+' — create your account</h1>'
      + '<p class="small muted" style="margin-bottom:16px">'+(role==='driver'?'After sign-up you will add your vehicle and documents for a quick campus review.':'After sign-up you can search rides on your route straight away.')+'</p>'
      + '<form data-form="signup" class="stack gap-12" novalidate><input type="hidden" name="role" value="'+role+'">'
      + field('name','Full name','text','autocomplete="name" required minlength="2"')
      + field('email','College email','email','autocomplete="email" required', dom ? 'Use your @'+esc(dom)+' address.' : 'Use your college email address.')
      + field('password','Password','password','autocomplete="new-password" required minlength="8"','At least 8 characters.')
      + '<div class="g-2 grid" style="gap:12px">'+field('phone','Mobile (optional)','tel','autocomplete="tel"','Never shown to other students.')+field('college','College','text','value="'+esc(s.campus||'')+'"')+'</div>'
      + checkField('adult','I am 18 or older and a currently enrolled student.')
      + checkField('agree','I agree to the <a class="link" href="#/policies?tab=terms" target="_blank">Terms</a>, <a class="link" href="#/policies?tab=ride" target="_blank">Ride terms</a> and <a class="link" href="#/policies?tab=community" target="_blank">Community guidelines</a>.')
      + '<button class="btn btn-primary btn-lg btn-block" type="submit">'+icon('user')+'Create account</button>'
      + '</form><p class="small" style="margin-top:16px">Already have an account? <a class="link" href="#/join?mode=login">Log in</a></p>';
  } else if(mode==='login'){
    form = '<h1 class="join-h">Welcome back</h1><p class="small muted" style="margin-bottom:16px">Log in with your college email.</p>'
      + '<form data-form="login" class="stack gap-12" novalidate><input type="hidden" name="next" value="'+esc(params.next||'')+'">'
      + field('email','College email','email','autocomplete="email" required')
      + field('password','Password','password','autocomplete="current-password" required')
      + '<div class="between"><label class="row gap-8 small"><input type="checkbox" checked disabled> Keep me signed in</label><a class="link small" href="#/join?mode=forgot">Forgot password?</a></div>'
      + '<button class="btn btn-primary btn-lg btn-block" type="submit">'+icon('log-in')+'Log in</button></form>'
      + '<p class="small" style="margin-top:16px">New here? <a class="link" href="#/join?mode=signup">Create an account</a></p>';
  } else if(mode==='forgot'){
    const sent = auth.step==='reset';
    form = '<h1 class="join-h">Reset your password</h1>'
      + (s.smtp ? (sent
          ? '<p class="small muted" style="margin-bottom:16px">We emailed a 6-digit code to <b>'+esc(auth.email)+'</b>.</p><form data-form="reset" class="stack gap-12"><input type="hidden" name="email" value="'+esc(auth.email)+'">'+field('code','6-digit code','text','inputmode="numeric" maxlength="6" autocomplete="one-time-code" required')+field('password','New password','password','autocomplete="new-password" minlength="8" required')+'<button class="btn btn-primary btn-block" type="submit">Set new password</button></form>'
          : '<p class="small muted" style="margin-bottom:16px">Enter your account email and we will send a reset code.</p><form data-form="forgot" class="stack gap-12">'+field('email','College email','email','required')+'<button class="btn btn-primary btn-block" type="submit">Send code</button></form>')
        : '<div class="banner banner-teal">'+icon('info')+'<span>Ask a campus admin to reset your password from the staff console — you will get a temporary password to log in with, then change it in Settings.</span></div>')
      + '<p class="small" style="margin-top:16px"><a class="link" href="#/join?mode=login">Back to log in</a></p>';
  } else {
    form = '<h1 class="join-h">Check your email</h1><p class="small muted" style="margin-bottom:16px">Enter the 6-digit code we sent to <b>'+esc(auth.email || (state.me&&state.me.email) || '')+'</b>.</p>'
      + '<form data-form="verify" class="stack gap-12"><input type="hidden" name="email" value="'+esc(auth.email || (state.me&&state.me.email) || '')+'">'+field('code','6-digit code','text','inputmode="numeric" maxlength="6" autocomplete="one-time-code" required')
      + '<button class="btn btn-primary btn-block" type="submit">Verify email</button></form><button class="btn btn-ghost btn-sm" style="margin-top:10px" data-action="resend-code">Send a new code</button>';
  }
  return '<section class="join-wrap"><div class="wrap join-grid"><div class="join-main card card-pad">'+form+'</div>'+side+'</div></section>';
}
function field(name, label, type, attrs, hint){
  const id = 'f-'+name+'-'+Math.random().toString(36).slice(2,6);
  return '<div class="field"><label for="'+id+'">'+esc(label)+'</label>'
    + (type==='password' ? '<div class="pw-wrap"><input class="input" id="'+id+'" name="'+name+'" type="password" '+(attrs||'')+'><button type="button" class="pw-eye" data-action="pw-toggle" aria-label="Show password">'+icon('eye')+'</button></div>'
       : type==='textarea' ? '<textarea class="textarea" id="'+id+'" name="'+name+'" '+(attrs||'')+'></textarea>'
       : '<input class="input" id="'+id+'" name="'+name+'" type="'+type+'" '+(attrs||'')+'>')
    + (hint?'<span class="field-hint">'+hint+'</span>':'')+'</div>';
}
function checkField(name, html, checked){ return '<label class="check-field"><input type="checkbox" name="'+name+'" '+(checked?'checked':'')+'><span>'+html+'</span></label>'; }

/* ---------------- policies ---------------- */
const POLICY_TABS = [['terms','Terms of Use'],['ride','Ride terms'],['safety','Safety rules'],['community','Community guidelines'],['privacy','Privacy'],['payments','Payments & refunds'],['driver','Driver terms'],['grievance','Report an issue · Grievance']];
function policyContent(){
  const s = state.settings||{};
  const em = s.emergency||'112';
  return {
    terms:{intro:'The agreement between you and CampusLift, in plain language.', sections:[
      ['What CampusLift is','A technology platform that connects verified students. A student who is already making a journey offers an unused seat to another student going the same way, and the two share the running cost. CampusLift does not provide transport, does not employ or pay drivers, and does not own, operate or insure the vehicles listed.'],
      ['Who can use it','You must be 18 or older, a currently enrolled student at '+(s.campus||'a participating college')+', and use your own account with your real name. One account per person.'],
      ['Your responsibilities','Keep your details accurate, follow the Safety rules and Community guidelines, confirm the person, the vehicle and the ride code for every booking, and wear a helmet on two-wheelers. Drivers must hold a valid licence, registration and insurance for the vehicle, and comply with traffic law.'],
      ['Suspension','Campus admins can pause or suspend an account for safety reports, fraud, harassment, repeated no-shows or expired documents. You can ask for a review through Support.'],
      ['Liability','Each driver is responsible for their vehicle, licence and insurance. Use of CampusLift does not replace your own judgement — if something feels wrong, do not start the ride. Mandatory rights under Indian law are not affected.']]},
    ride:{intro:'What you agree to each time you book or offer a seat.', sections:[
      ['Who travels','The passenger and the driver named on the booking, on the vehicle shown. No extra passengers.'],
      ['Pickup and drop','The passenger picks one approved pickup point on the driver’s route. The drop is the trip destination unless both agree otherwise in chat.'],
      ['Fare','₹'+(s.ratePerKm||3)+' per km, from your pickup point to the trip’s destination (estimated road distance). You see your exact fare before you request, and it cannot be changed afterwards.'],
      ['Pickup check','The driver taps “I’ve arrived”. The passenger checks the plate, the person and the helmet before sitting. The ride starts only after the driver confirms the helmet'+(s.requireHelmet?'':' (if required)')+'.'],
      ['Ride code','Every booking gets its own 4-digit ride code, shown to the passenger on the booking. The driver must type that code to accept the ride — a request cannot be accepted without it, and five wrong tries lock the request.'],
      ['Location window','Location is shared only between the two people on the booking, from '+(s.pickupWindow||10)+' minutes before pickup until the ride is completed or cancelled. Trip-share links stop working when the ride ends.'],
      ['Cancelling','Either side can cancel before the ride starts, with a reason. Nothing is owed for a ride that did not happen. Repeated late cancellations can lead to a review.']]},
    safety:{intro:'The non-negotiables on every ride.', sections:[
      ['In an emergency','Call '+em+' first. On the ride screen, press and hold the SOS button for 2 seconds — it alerts campus safety staff with your location and lets you share your live trip with an emergency contact.'],
      ['Before you sit','Match the plate, the vehicle and the person with the booking. If anything is different, do not start the ride — cancel and report.'],
      ['Helmets','Both rider and passenger wear a helmet on two-wheelers, every time. Drivers confirm the passenger’s helmet before starting.'],
      ['Approved pickup points','Pickups happen only at points approved by campus admins: public, lit and safe for a brief stop.'],
      ['On the ride','No phone use while riding, no stunts, no speeding, no unagreed detours. Passengers can share their live trip with a trusted contact.'],
      ['After the ride','Rate honestly. Low ratings and reports go to a trained campus reviewer.']]},
    community:{intro:'How every student is expected to behave.', sections:[
      ['Respect','No harassment, threats, discriminatory language or unwanted contact — on the ride or in chat. Block or report from the ride and chat screens.'],
      ['Honesty','Do not misrepresent documents, your college status or a ride you did not take.'],
      ['Privacy of others','Do not share another student’s location, plate, photos or messages outside CampusLift.'],
      ['Reliability','Turn up on time, and cancel early if plans change.'],
      ['Reporting','Every report gets a case number and a human reviewer. Retaliation for reporting is itself a breach.']]},
    privacy:{intro:'What we collect, why, and your controls.', sections:[
      ['What we collect','Your account details (name, college email, optional phone, college), emergency contacts you add, vehicle and documents if you drive, trips, bookings, ride chat, ratings, reports and support cases.'],
      ['Who sees what','Other students see your short name, initials, verification, rating and — for drivers — vehicle model and last digits of the plate. Your phone number and email are never shown to other students.'],
      ['Location','Only during an active ride window, only to the other person on that booking (and campus safety if you press SOS). It is cleared when the ride ends.'],
      ['Documents','Stored privately on the CampusLift server and visible only to you and campus admins. Every admin view is written to the audit log.'],
      ['Your controls','Download all your data or delete your account from Settings & privacy.']]},
    payments:{intro:'Cash by hand only. CampusLift has no online payments and never takes or holds money.', sections:[
      ['Paying for a ride','After the ride, the passenger hands the fare to the driver in cash and taps “I’ve paid in cash”. The driver confirms they received it, and both get a receipt in the app. There is no UPI, card or wallet payment.'],
      ['If a ride doesn’t happen','Nothing is owed. A cancelled or declined request costs nothing.'],
      ['Fares','₹'+(s.ratePerKm||3)+' per km — a cost share for petrol. Distance is measured from the passenger’s pickup point to the destination. No surge, no hidden fees, no commission.'],
      ['Disagreements','A driver can mark a payment as not received; this opens a case that campus staff help both sides resolve.']]},
    driver:{intro:'What drivers must hold before offering rides.', sections:[
      ['Documents','Valid driving licence for the vehicle class, registration certificate (RC), insurance and PUC. Upload them in Driver verification — campus admins review them'+(s.autoApprove?' (currently auto-approved)':'')+'.'],
      ['Vehicle','Roadworthy, with working lights and brakes, and a spare helmet for the passenger on two-wheelers.'],
      ['Trips','Post trips you are already making. Choose approved pickup points on your route. Do not take more passengers than the seats you offer.'],
      ['Updates','Re-upload documents before they expire. Updating a document sends your profile back for a quick re-review.']]},
    grievance:{intro:'How to report a problem and what happens next.', sections:[
      ['In an emergency','Call '+em+' first'+(s.campusSecurity?', then campus security on '+s.campusSecurity:'')+'. During a ride, hold the SOS button on the ride screen.'],
      ['Everything else','Open a case in Support or the Safety Centre. Include the ride and what happened. You get a case number straight away.'],
      ['Response times','Safety reports are reviewed as a priority. Other cases get a reply within two working days.'],
      ['Grievance officer','If you are unhappy with how a case was handled, reply on the case and ask for escalation to the grievance officer named by '+(s.campus||'your campus')+'.']]}
  };
}
function PoliciesScreen(params){
  const C = policyContent(); const tab = C[params.tab] ? params.tab : 'terms'; const c = C[tab];
  return '<section class="section"><div class="wrap">'
    + '<div class="stack gap-12 reveal" style="max-width:62ch;margin-bottom:26px"><span class="eyebrow">Policies</span><h1 style="font-size:clamp(1.8rem,3.4vw,2.6rem)">The rules, in plain language.</h1>'
    + '<p class="lead">Short, readable and the same rules the app enforces.</p></div>'
    + '<div class="chip-row" style="margin-bottom:22px">'+POLICY_TABS.map(([k,l])=>'<a class="chip '+(tab===k?'is-active':'')+'" href="#/policies?tab='+k+'">'+esc(l)+'</a>').join('')+'</div>'
    + '<div class="grid policy-grid"><article class="card card-pad reveal"><h2 style="margin-bottom:8px">'+esc(POLICY_TABS.find(t=>t[0]===tab)[1])+'</h2><p class="small muted" style="margin-bottom:20px">'+esc(c.intro)+'</p>'
    + c.sections.map(([h,b])=>'<div style="padding:16px 0;border-top:1px solid var(--line)"><h3 style="font-size:1.02rem;margin-bottom:6px">'+esc(h)+'</h3><p class="small ink-2" style="max-width:74ch">'+esc(b)+'</p></div>').join('')
    + (tab==='grievance' ? '<div class="row gap-8 wrap-flex" style="margin-top:14px"><a class="btn btn-primary" href="#/support">'+icon('headphones')+'Open a support case</a><a class="btn btn-outline" href="#/safety">'+icon('shield')+'Report a safety issue</a><a class="btn btn-danger" href="tel:'+esc(state.settings.emergency||'112')+'">'+icon('phone')+'Call '+esc(state.settings.emergency||'112')+'</a></div>' : '')
    + '</article><aside class="stack gap-16"><div class="card card-pad"><h4 style="margin-bottom:10px">All policies</h4><div class="stack gap-2">'
    + POLICY_TABS.map(([k,l])=>'<a class="list-row" href="#/policies?tab='+k+'" style="padding:10px 0"><span class="lr-title">'+esc(l)+'</span>'+icon('chevron-right','lr-chev')+'</a>').join('')
    + '</div></div></aside></div></div></section>';
}
