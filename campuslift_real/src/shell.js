/* ==========================================================================
   CAMPUSLIFT — page shells: public site, student app, staff console
   ========================================================================== */
function brandLink(href){ return '<a href="'+href+'" class="brand" aria-label="CampusLift home"><span class="brand-mark">'+icon('route')+'</span><span>CampusLift</span></a>'; }
function themeButton(){ return '<button class="icon-btn" data-theme-btn data-action="toggle-theme" aria-label="'+(state.theme==='light'?'Switch to dark theme':'Switch to light theme')+'">'+icon(state.theme==='light'?'moon':'sun')+'</button>'; }
function publicLinks(){ return [['roles','Get started'],['story','How it works'],['safety','Safety'],['faq','FAQs']]; }
function offlineBanner(){
  if(!isOffline()) return '';
  return '<div class="banner-offline" role="status"><div class="wrap wrap-wide row gap-12 wrap-flex" style="justify-content:space-between"><span class="row gap-10">'+icon('wifi-off')
    + '<span><b>You are offline.</b> Booking, publishing and chat resume when you reconnect. In an emergency call <b>'+esc(state.settings.emergency||'112')+'</b>.</span></span>'
    + '<button class="btn btn-sm btn-outline" data-action="retry-online">'+icon('refresh')+'Retry</button></div></div>';
}
function ridesPausedBanner(){
  if(state.settings.ridesEnabled!==false) return '';
  return '<div class="banner-demo" role="status"><div class="wrap wrap-wide"><span class="badge badge-amber">'+icon('pause')+'Rides paused</span><span class="small">Campus admins have paused new bookings and trips for now. Existing chats, safety tools and support still work.</span></div></div>';
}

/* ---------------- public ---------------- */
function publicShell(body, r){
  const links = publicLinks().map(([id,l])=>'<a href="#/" data-scroll="'+id+'">'+esc(l)+'</a>').join('') + '<a href="#/policies">Policies</a>';
  const auth = state.me
    ? '<a href="#/app" class="btn btn-primary btn-sm">'+icon('layout')+'Open app</a>'
    : '<a href="#/join?mode=login" class="btn btn-ghost btn-sm hide-sm">Log in</a><a href="#/join?mode=signup" class="btn btn-primary btn-sm">Sign up</a>';
  const header = '<header class="site-header" data-header><div class="wrap header-inner">'+brandLink('#/')
    + '<nav class="nav" aria-label="Primary">'+links+'</nav>'
    + '<div class="header-actions">'+themeButton()+auth
    + '<button class="icon-btn hamburger" data-action="open-drawer" aria-label="Open menu" aria-expanded="false">'+icon('menu')+'</button></div></div></header>';
  const drawer = '<div class="drawer-scrim" data-drawer-scrim></div><aside class="drawer" data-drawer aria-label="Menu">'
    + '<div class="between">'+brandLink('#/')+'<button class="close-btn" data-action="close-drawer" aria-label="Close menu">'+icon('x')+'</button></div>'
    + '<nav>'+publicLinks().map(([id,l])=>'<a href="#/" data-scroll="'+id+'" data-action="close-drawer">'+icon('arrow-right')+'<span>'+esc(l)+'</span></a>').join('')
    + '<a href="#/policies" data-action="close-drawer">'+icon('file')+'<span>Policies</span></a></nav><div class="hr-soft"></div>'
    + '<div class="stack gap-10">'+(state.me ? '<a href="#/app" class="btn btn-primary" data-action="close-drawer">Open app</a>'
        : '<a href="#/join?mode=signup&role=rider" class="btn btn-primary" data-action="close-drawer">'+icon('search')+'Find a seat</a><a href="#/join?mode=signup&role=driver" class="btn btn-outline" data-action="close-drawer">'+icon('plus-circle')+'Offer a ride</a><a href="#/join?mode=login" class="btn btn-ghost" data-action="close-drawer">Log in</a>')
    + '</div></aside>';
  return '<div class="read-progress" aria-hidden="true"><i data-progress></i></div>'+header+offlineBanner()
    + '<main id="view" tabindex="-1">'+body+'</main>'+footerHTML()+drawer;
}
function footerHTML(){
  const s = state.settings||{};
  const col = (title, links)=>'<nav aria-label="'+esc(title)+'"><h5>'+esc(title)+'</h5><div class="footer-links">'+links.map(([h,l])=>'<a href="'+h+'">'+esc(l)+'</a>').join('')+'</div></nav>';
  return '<footer class="site-footer"><div class="wrap"><div class="footer-grid footer-grid-5">'
    + '<div class="stack gap-16 footer-brand">'+brandLink('#/')
    +   '<p class="small" style="max-width:36ch;color:rgba(255,255,255,.66)">Verified students sharing the seat on a journey they are already making — to '+esc(s.campus||'campus')+' and back.</p>'
    +   '<div class="footer-note">'+icon('info')+'<span>CampusLift is a technology platform that connects students. It does not provide transport, employ drivers or hold ride payments.</span></div></div>'
    + col('Product',[['#/join?mode=signup&role=rider','Find a seat'],['#/join?mode=signup&role=driver','Offer a ride'],['#/commute','Daily Commute'],['#/zones','Pickup points']])
    + col('Safety',[['#/policies?tab=safety','Safety rules'],['#/policies?tab=community','Community guidelines'],['#/safety','Safety Centre'],['#/policies?tab=grievance','Report an issue']])
    + col('Legal',[['#/policies?tab=terms','Terms of use'],['#/policies?tab=ride','Ride terms'],['#/policies?tab=privacy','Privacy'],['#/policies?tab=payments','Payments & refunds'],['#/policies?tab=grievance','Grievance officer']])
    + col('Contact',[['#/support','Help centre'],['#/policies?tab=grievance','Report a problem'],['#/join?mode=login','Log in']].concat(state.me && state.me.role==='admin' ? [['#/admin','Staff console']] : []))
    + '</div><div class="footer-bottom"><span>© '+new Date().getFullYear()+' CampusLift · '+esc(s.city||'')+'</span><span class="row gap-16 wrap-flex"><span>Emergency: '+esc(s.emergency||'112')+'</span>'+(s.womenHelpline?'<span>Women helpline: '+esc(s.womenHelpline)+'</span>':'')+'</span></div>'
    + '</div></footer>';
}

/* ---------------- student app ---------------- */
function unread(){ return (state.S && state.S.notifications || []).filter(n=>!n.read).length; }
function unreadChats(){ return (state.S && state.S.bookings || []).reduce((n,b)=>n+(b.unread||0),0); }
function pendingRequests(){ return (state.S && state.S.bookings || []).filter(b=>b.role==='driver' && b.status==='requested').length; }
function activeBooking(){ return (state.S && state.S.bookings || []).find(b=>['arrived','riding'].includes(b.status)) || null; }
function navGroups(){
  const me = state.me;
  const g = [
    {label:'Ride', items:[['/app','Home','home'],['/find','Find a Ride','search'],['/offer','Offer a Ride','plus-circle'],['/trips','My trips & requests','inbox','req'],['/rides','My Rides','route'],['/commute','Daily Commute','repeat']]},
    {label:'Inbox', items:[['/messages','Messages','message','chat'],['/notifications','Notifications','bell','notif']]},
    {label:'Safety & help', items:[['/safety','Safety Centre','shield'],['/support','Support','headphones'],['/zones','Routes & pickup points','pin']]},
    {label:'Account', items:[['/profile','Profile','user'],['/vehicle','Driver verification','shield-check'],['/contacts','Emergency contacts','phone'],['/settings','Settings & privacy','settings']]}
  ];
  if(me && me.role==='admin') g.push({label:'Staff', items:[['/admin','Staff console','lock']]});
  return g;
}
function navBadge(k){ return k==='chat' ? unreadChats() : k==='notif' ? unread() : k==='req' ? pendingRequests() : 0; }
function sidebarHTML(r){
  const me = state.me, collapsed = prefs.sidebarCollapsed;
  const groups = navGroups().map(g=>'<div class="sb-group"><div class="sb-group-h">'+esc(g.label)+'</div><div class="sb-items">'
    + g.items.map(([p,l,i,bk])=>{ const n = bk ? navBadge(bk) : 0; const on = r.nav===p;
        return '<a href="#'+p+'" class="sb-item'+(on?' is-active':'')+'" '+(on?'aria-current="page"':'')+' title="'+esc(l)+'">'+icon(i)+'<span class="sb-lbl">'+esc(l)+'</span>'+(n?'<span class="sb-badge" aria-label="'+n+' new">'+n+'</span>':'')+'</a>'; }).join('')
    + '</div></div>').join('');
  return '<aside class="sidebar'+(collapsed?' is-collapsed':'')+'" aria-label="App navigation"><div class="sb-top">'+brandLink('#/app')
    + '<button class="sb-collapse" data-action="toggle-sidebar" aria-label="'+(collapsed?'Expand sidebar':'Collapse sidebar')+'" aria-pressed="'+collapsed+'">'+icon(collapsed?'chevron-right':'chevron-left')+'</button></div>'
    + '<div class="sb-scroll">'+groups+'</div>'
    + '<a href="#/profile" class="sb-user" title="Profile"><span class="avatar">'+esc(me.initials)+'</span><span class="sb-user-t"><b>'+esc(me.name)+'</b><small>'+(me.driverStatus==='approved'?'Driver & passenger':'Passenger')+'</small></span></a></aside>';
}
function notifPopover(){
  const list = (state.S.notifications||[]).slice(0,6), un = unread();
  return '<div class="pop-head"><b>Notifications</b>'+(un?'<span class="badge badge-amber">'+un+' new</span>':'<span class="badge badge-outline">All read</span>')
    + '<button class="btn btn-ghost btn-sm" data-action="notif-read-all" '+(un?'':'disabled')+'>Mark all read</button></div><div class="pop-list">'
    + (list.length ? list.map(n=>'<a class="pop-item'+(n.read?'':' is-unread')+'" href="#'+esc(n.link||'/notifications')+'" data-action="notif-open" data-id="'+n.id+'"><span class="lr-ico">'+icon(notifIcon(n.kind))+'</span><span><b>'+esc(n.title)+'</b><small>'+esc(n.body)+'</small><em>'+esc(ago(n.created))+'</em></span></a>').join('')
      : '<div class="pop-empty">You are all caught up.</div>')
    + '</div><a class="pop-foot" href="#/notifications" data-action="close-pops">Open notification centre'+icon('arrow-right')+'</a>';
}
function notifIcon(k){ return ({request:'inbox', ride:'route', payment:'card', commute:'repeat', driver:'shield-check', safety:'shield', sos:'alert-triangle', support:'headphones', broadcast:'megaphone', report:'flag'})[k] || 'bell'; }
function userPopover(){
  const me = state.me;
  return '<div class="pop-user"><span class="avatar avatar-lg">'+esc(me.initials)+'</span><div><b>'+esc(me.name)+'</b><small>'+esc(me.email)+'</small></div></div>'
    + '<div class="pop-links"><a href="#/profile" data-action="close-pops">'+icon('user')+'Profile</a><a href="#/vehicle" data-action="close-pops">'+icon('shield-check')+'Driver verification</a>'
    + '<a href="#/settings" data-action="close-pops">'+icon('settings')+'Settings & privacy</a><a href="#/support" data-action="close-pops">'+icon('headphones')+'Support</a>'
    + (me.role==='admin'?'<a href="#/admin" data-action="close-pops">'+icon('lock')+'Staff console</a>':'')
    + '<button data-action="logout">'+icon('log-out')+'Log out</button></div>';
}
function appShell(body, r){
  const un = unread(), collapsed = prefs.sidebarCollapsed;
  const crumbs = '<nav class="crumbs" aria-label="Breadcrumb"><ol>'+(r.parent?'<li><a href="#'+r.parent+'">'+esc(ROUTES[r.parent].title)+'</a>'+icon('chevron-right')+'</li>':'')+'<li aria-current="page">'+esc(r.title)+'</li></ol></nav>';
  const act = activeBooking();
  const topbar = '<header class="topbar" data-header><div class="tb-mobile-brand">'+brandLink('#/app')+'</div>'+crumbs+'<span class="tb-title">'+esc(r.title)+'</span><div class="tb-actions">'
    + (act && state.route!=='/ride' ? '<a href="#/ride?id='+act.id+'" class="btn btn-sm btn-teal live-pill">'+'<span class="pulse-dot"></span>'+(act.status==='riding'?'Ride in progress':'Driver arrived')+'</a>' : '')
    + '<button class="search-trigger" data-action="open-search-palette" aria-label="Search or jump to a screen">'+icon('search')+'<span>Search or jump to…</span><kbd>Ctrl K</kbd></button>'
    + '<div class="pop-wrap"><button class="icon-btn" style="position:relative" data-action="toggle-pop" data-pop="notif" aria-haspopup="true" aria-expanded="false" aria-label="Notifications'+(un?', '+un+' unread':'')+'">'+icon('bell')+(un?'<span class="count-dot">'+un+'</span>':'')+'</button>'
    +   '<div class="popover" data-pop-panel="notif" role="region" aria-label="Notifications">'+notifPopover()+'</div></div>'
    + themeButton()
    + '<div class="pop-wrap"><button class="avatar avatar-btn" data-action="toggle-pop" data-pop="user" aria-haspopup="true" aria-expanded="false" aria-label="Account menu">'+esc(state.me.initials)+'</button>'
    +   '<div class="popover popover-sm" data-pop-panel="user" role="region" aria-label="Account menu">'+userPopover()+'</div></div>'
    + '</div></header>';
  const verifyBar = (!state.me.emailVerified && state.settings.smtp) ? '<div class="banner-demo"><div class="wrap wrap-wide"><span class="badge badge-amber">'+icon('mail')+'Verify email</span><span class="small">Confirm your college email to book and offer rides.</span><button class="btn btn-sm btn-outline" data-action="verify-email-open">Enter code</button></div></div>' : '';
  const foot = '<footer class="app-foot"><div class="wrap wrap-wide row between wrap-flex"><span class="tiny muted">© '+new Date().getFullYear()+' CampusLift · '+esc(state.settings.campus||'')+' · Emergency '+esc(state.settings.emergency||'112')+'</span>'
    + '<span class="row gap-16 tiny"><a class="link" href="#/policies?tab=privacy">Privacy</a><a class="link" href="#/policies?tab=terms">Terms</a><a class="link" href="#/support">Support</a><a class="link" href="#/safety">Safety</a></span></div></footer>';
  return '<div class="app-shell'+(collapsed?' is-collapsed':'')+'">'+sidebarHTML(r)+'<div class="app-main">'+topbar+offlineBanner()+ridesPausedBanner()+verifyBar
    + '<main id="view" tabindex="-1" class="has-mobile-nav"><div class="wrap wrap-wide view-in">'+body+'</div></main>'+foot+'</div></div>'+mobileNav(r.nav);
}
function mobileNav(k){
  const items = [['/app','Home','home'],['/find','Find','search'],['/offer','Offer','plus'],['/rides','Rides','route'],['/more','More','menu']];
  return '<nav class="mobile-nav" aria-label="Mobile">'+items.map(([p,l,i])=> p==='/more'
      ? '<button data-action="open-more"><span class="mn-ic" style="position:relative">'+icon(i)+((unread()+unreadChats())?'<span class="count-dot">'+(unread()+unreadChats())+'</span>':'')+'</span><span>'+l+'</span></button>'
      : '<a href="#'+p+'" class="'+(k===p?'is-active':'')+(p==='/offer'?' is-offer':'')+'" '+(k===p?'aria-current="page"':'')+'><span class="mn-ic">'+icon(i)+'</span><span>'+esc(l)+'</span></a>').join('')+'</nav>';
}
function openMoreSheet(){
  const links = [].concat(...navGroups().map(g=>g.items));
  openSheet('<div class="sheet-body" style="padding:6px 18px 22px"><h3 style="margin-bottom:10px">Everything</h3><div class="more-grid">'
    + links.map(([p,l,i,bk])=>{ const n = bk?navBadge(bk):0; return '<a href="#'+p+'" class="more-tile" data-action="close-overlay">'+icon(i)+'<span>'+esc(l)+'</span>'+(n?'<b class="count-dot" style="position:static">'+n+'</b>':'')+'</a>'; }).join('')
    + '</div><div class="row gap-8" style="margin-top:14px"><button class="btn btn-outline btn-sm" data-action="toggle-theme">'+icon(state.theme==='dark'?'sun':'moon')+'Theme</button><button class="btn btn-ghost btn-sm" data-action="logout">'+icon('log-out')+'Log out</button></div></div>', {label:'All screens'});
}

/* ---------------- staff console ---------------- */
function adminShell(body, r){
  const A = state.admin || {stats:{}}; const st = A.stats||{};
  const badge = {drivers:st.pendingDrivers, safety:st.openReports, support:st.openTickets};
  const side = '<aside class="sidebar sidebar-dark admin-side" aria-label="Staff navigation"><div class="sb-top"><a href="#/admin" class="brand"><span class="brand-mark">'+icon('route')+'</span><span>CampusLift <small class="staff-tag">Staff</small></span></a></div>'
    + '<div class="sb-scroll"><div class="sb-group"><div class="sb-items">'+adminPages().map(([k,l,i])=>'<a class="sb-item'+(r.nav===k?' is-active':'')+'" href="#/admin'+(k==='overview'?'':'/'+k)+'" '+(r.nav===k?'aria-current="page"':'')+'>'+icon(i)+'<span class="sb-lbl">'+esc(l)+'</span>'+(badge[k]?'<span class="sb-badge">'+badge[k]+'</span>':'')+'</a>').join('')+'</div></div></div>'
    + '<a href="#/app" class="sb-user"><span class="avatar" style="background:var(--teal);color:#062421">'+icon('arrow-left','','style="width:16px;height:16px"')+'</span><span class="sb-user-t"><b>Back to the app</b><small>'+esc(state.me.name)+'</small></span></a></aside>';
  const title = (ADMIN_PAGES.find(p=>p[0]===r.nav)||[])[1]||'Admin';
  const top = '<header class="topbar" data-header><button class="icon-btn hamburger" data-action="open-drawer" aria-label="Open staff menu">'+icon('menu')+'</button>'
    + '<nav class="crumbs" aria-label="Breadcrumb"><ol><li><a href="#/admin">Staff</a>'+icon('chevron-right')+'</li><li aria-current="page">'+esc(title)+'</li></ol></nav><span class="tb-title">'+esc(title)+'</span>'
    + '<div class="tb-actions">'+(st.openSOS?'<a href="#/admin/safety" class="badge badge-red">'+icon('alert-triangle')+st.openSOS+' open SOS</a>':'')
    + '<span class="badge '+(state.settings.ridesEnabled?'badge-verified':'badge-amber')+'">'+icon(state.settings.ridesEnabled?'check-circle':'pause')+'Rides '+(state.settings.ridesEnabled?'ON':'paused')+'</span>'
    + '<button class="icon-btn" data-action="admin-refresh" aria-label="Refresh">'+icon('refresh')+'</button>'+themeButton()+'</div></header>';
  const drawer = '<div class="drawer-scrim" data-drawer-scrim></div><aside class="drawer" data-drawer aria-label="Staff menu"><div class="between">'+brandLink('#/admin')+'<button class="close-btn" data-action="close-drawer" aria-label="Close menu">'+icon('x')+'</button></div>'
    + '<nav>'+adminPages().map(([k,l,i])=>'<a href="#/admin'+(k==='overview'?'':'/'+k)+'" data-action="close-drawer">'+icon(i)+'<span>'+esc(l)+'</span></a>').join('')+'</nav><a href="#/app" class="btn btn-outline btn-sm" style="margin-top:auto">'+icon('arrow-left')+'Back to the app</a></aside>';
  return '<div class="app-shell admin-shell">'+side+'<div class="app-main">'+top+offlineBanner()+'<main id="view" tabindex="-1"><div class="wrap wrap-wide view-in">'+body+'</div></main></div></div>'+drawer;
}

/* ---------------- popovers, drawer, header ---------------- */
function closePopovers(){ els('.popover.is-open').forEach(p=>p.classList.remove('is-open')); els('[data-action="toggle-pop"][aria-expanded="true"]').forEach(b=>b.setAttribute('aria-expanded','false')); state.popover = null; }
function togglePopover(btn){ const id = btn.getAttribute('data-pop'); const panel = el('[data-pop-panel="'+id+'"]'); if(!panel) return; const was = panel.classList.contains('is-open'); closePopovers(); if(!was){ panel.classList.add('is-open'); btn.setAttribute('aria-expanded','true'); state.popover = id; } }
function openDrawer(){ const d = el('[data-drawer]'), s = el('[data-drawer-scrim]'); if(!d) return; d.classList.add('is-open'); if(s) s.classList.add('is-open'); document.body.classList.add('is-locked'); }
function closeDrawer(){ const d = el('[data-drawer]'), s = el('[data-drawer-scrim]'); if(d) d.classList.remove('is-open'); if(s) s.classList.remove('is-open'); document.body.classList.remove('is-locked'); }
function bindHeader(){
  const onScroll = ()=>{ const h = el('[data-header]'); if(h) h.classList.toggle('is-stuck', window.scrollY>8);
    const bar = el('[data-progress]'); if(bar){ const max = document.documentElement.scrollHeight - window.innerHeight; bar.style.transform = 'scaleX('+(max>0?Math.min(1, window.scrollY/max):0)+')'; } };
  onScroll(); window.removeEventListener('scroll', window.__clScroll||(()=>{})); window.__clScroll = onScroll; window.addEventListener('scroll', onScroll, {passive:true});
}
