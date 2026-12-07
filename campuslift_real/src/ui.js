/* ==========================================================================
   CAMPUSLIFT V2.5 — Reusable UI helpers (design-system components)
   ========================================================================== */

/* action registries: A2 = click actions, A2c = change actions (inputs/selects with data-action) */
const A2 = {}, A2c = {};
function act(name, fn){ A2[name] = fn; }
function actc(name, fn){ A2c[name] = fn; }

/* status label → visual tone. Colour is never the only signal: text label always shown. */
function statusTone(label){
  const l = String(label||'').toLowerCase();
  if(/^(paid|resolved|completed|approved|accepted|verified|published|active now|matching on|booked)/.test(l)) return 'verified';
  if(/(pending|open|review|request sent|needs|waiting|draft|looking|new|unassigned|in review|triage|proposed)/.test(l)) return 'amber';
  if(/(fail|cancel|reject|expire|suspend|blocked|declined|prohibited|withdrawn|closed)/.test(l)) return 'red';
  if(/(refund|in progress|active|on the way|started|paused|matching)/.test(l)) return 'teal';
  if(/(disput)/.test(l)) return 'navy';
  return 'outline';
}
function statusBadge(label, ic){
  const t = statusTone(label);
  return '<span class="badge badge-'+t+'">'+(ic?icon(ic):'')+esc(label)+'</span>';
}

function pageHead(eyebrow, title, sub, actions, lead){
  return '<div class="app-head">'
    + '<div class="page-title">'+(lead||'')+'<div>'
    +   (eyebrow?'<div class="eyebrow">'+esc(eyebrow)+'</div>':'')
    +   '<h1 style="font-size:clamp(1.5rem,2.5vw,1.95rem)">'+esc(title)+'</h1>'
    +   (sub?'<p class="small muted" style="margin-top:3px;max-width:68ch">'+sub+'</p>':'')
    + '</div></div>'
    + (actions?'<div class="row gap-8 wrap-flex">'+actions+'</div>':'')
    + '</div>';
}

function emptyState(ic, title, body, actionHTML){
  return '<div class="empty-state"><div class="es-ic">'+icon(ic)+'</div><b>'+esc(title)+'</b>'
    + '<p class="small muted">'+body+'</p>'+(actionHTML?'<div class="row gap-8 wrap-flex" style="justify-content:center">'+actionHTML+'</div>':'')+'</div>';
}

function tabsHTML(items, active, action, label){
  return '<div class="tabs tabs-scroll" role="tablist" aria-label="'+esc(label||'Sections')+'" data-tabs>'
    + items.map(([k,l,n])=>'<button role="tab" data-action="'+action+'" data-tab="'+k+'" aria-selected="'+(active===k)+'">'+esc(l)+(n!=null?'<span class="tab-n">'+n+'</span>':'')+'</button>').join('')
    + '<span class="tab-ind"></span></div>';
}

function panelCard(title, body, opts){
  const o = opts||{};
  return '<section class="card '+(o.cls||'')+'">'
    + '<div class="panel-head"><div class="row gap-10"><b style="font-size:.93rem;letter-spacing:-.01em">'+title+'</b>'+(o.badge||'')+'</div>'+(o.action||'')+'</div>'
    + '<div class="card-pad" style="'+(o.flush?'padding:0':'')+'">'+body+'</div></section>';
}

function switchRow(label, sub, attrs, checked, disabled){
  return '<label class="switch-row"><span><b class="small">'+esc(label)+'</b>'+(sub?'<small class="muted">'+sub+'</small>':'')+'</span>'
    + '<span class="switch"><input type="checkbox" '+attrs+' '+(checked?'checked':'')+' '+(disabled?'disabled':'')+'><span class="track"></span></span></label>';
}

function kvList(rows){
  return '<dl style="margin:0">'+rows.map(r=>'<div class="kv"><dt>'+esc(r[0])+'</dt><dd'+(r[2]?' class="num"':'')+'>'+r[1]+'</dd></div>').join('')+'</dl>';
}

/* tiny aggregated bar/spark visuals (inline SVG, no libs) */
function sparkBars(vals, opts){
  const o = Object.assign({h:44, w:120, gap:4}, opts||{});
  const max = Math.max(1, ...vals);
  const bw = (o.w - o.gap*(vals.length-1))/vals.length;
  return '<svg viewBox="0 0 '+o.w+' '+o.h+'" width="'+o.w+'" height="'+o.h+'" role="img" aria-label="Bar chart: '+vals.join(', ')+'" style="display:block">'
    + vals.map((v,i)=>{ const h = Math.max(2, v/max*(o.h-4)); return '<rect x="'+(i*(bw+o.gap)).toFixed(1)+'" y="'+(o.h-h).toFixed(1)+'" width="'+bw.toFixed(1)+'" height="'+h.toFixed(1)+'" rx="3" fill="'+(v===max?'var(--teal-deep)':'var(--teal)')+'" opacity="'+(v===max?1:.55)+'"/>'; }).join('')+'</svg>';
}
function lineChart(series, labels, opts){
  const o = Object.assign({w:520, h:180, pad:28}, opts||{});
  const all = [].concat.apply([], series.map(s=>s.v));
  const max = Math.max(...all)*1.1, w=o.w, h=o.h, pad=o.pad;
  const x = i=>pad + i*((w-pad*2)/(labels.length-1));
  const y = v=>h-pad - (v/max)*(h-pad*2);
  const grid = [0,.25,.5,.75,1].map(t=>'<line x1="'+pad+'" x2="'+(w-pad)+'" y1="'+(h-pad-t*(h-pad*2))+'" y2="'+(h-pad-t*(h-pad*2))+'" stroke="var(--line)"/>').join('');
  const lines = series.map(s=>{
    const pts = s.v.map((v,i)=>x(i).toFixed(1)+','+y(v).toFixed(1)).join(' ');
    return '<polyline fill="none" stroke="'+s.c+'" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" points="'+pts+'"/>'
      + s.v.map((v,i)=>'<circle cx="'+x(i).toFixed(1)+'" cy="'+y(v).toFixed(1)+'" r="3.2" fill="var(--surface)" stroke="'+s.c+'" stroke-width="2"/>').join('');
  }).join('');
  const xl = labels.map((l,i)=>'<text x="'+x(i)+'" y="'+(h-8)+'" text-anchor="middle" font-size="10" fill="var(--ink-3)">'+l+'</text>').join('');
  return '<svg viewBox="0 0 '+w+' '+h+'" style="width:100%;height:auto;display:block" role="img" aria-label="Line chart of '+series.map(s=>s.n).join(', ')+' by week">'+grid+lines+xl+'</svg>'
    + '<div class="row gap-16 wrap-flex tiny" style="margin-top:6px">'+series.map(s=>'<span class="row gap-6"><i style="width:10px;height:10px;border-radius:3px;background:'+s.c+'"></i>'+s.n+'</span>').join('')+'</div>';
}

function fileChip(name){ return '<span class="badge badge-outline">'+icon('file')+esc(name)+'</span>'; }
function demoTag(text){ return '<span class="badge badge-amber">'+icon('info')+esc(text||'Demo data')+'</span>'; }
