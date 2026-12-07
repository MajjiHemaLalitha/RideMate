/* ==========================================================================
   CAMPUSLIFT — Stylised vector map renderer (no network, no map vendor)
   ========================================================================== */
function mulberry32(a){
  return function(){
    a|=0; a=a+0x6D2B79F5|0;
    let t=Math.imul(a^a>>>15,1|a);
    t=t+Math.imul(t^t>>>7,61|t)^t;
    return ((t^t>>>14)>>>0)/4294967296;
  };
}

/* Smooth a polyline into a Catmull-Rom derived bezier path */
function smoothPath(pts, tension){
  if(!pts || pts.length===0) return '';
  if(pts.length===1) return 'M'+pts[0].x+' '+pts[0].y;
  const t = tension===undefined?0.22:tension;
  let d = 'M'+pts[0].x+' '+pts[0].y;
  for(let i=0;i<pts.length-1;i++){
    const p0 = pts[i-1] || pts[i];
    const p1 = pts[i];
    const p2 = pts[i+1];
    const p3 = pts[i+2] || p2;
    const c1x = p1.x + (p2.x-p0.x)*t, c1y = p1.y + (p2.y-p0.y)*t;
    const c2x = p2.x - (p3.x-p1.x)*t, c2y = p2.y - (p3.y-p1.y)*t;
    d += ' C'+c1x.toFixed(1)+' '+c1y.toFixed(1)+' '+c2x.toFixed(1)+' '+c2y.toFixed(1)+' '+p2.x+' '+p2.y;
  }
  return d;
}

const MAP_ROADS = [
  {d:[[-30,158],[240,146],[520,176],[790,150],[1030,132]], w:17, main:true},
  {d:[[-30,430],[230,438],[520,414],[800,436],[1030,424]], w:15, main:true},
  {d:[[-30,624],[300,606],[640,636],[1030,606]], w:12, main:false},
  {d:[[176,-30],[198,240],[164,470],[192,730]], w:13, main:false},
  {d:[[484,-30],[508,250],[476,480],[504,730]], w:15, main:true},
  {d:[[764,-30],[742,250],[792,460],[770,730]], w:12, main:false},
  {d:[[-30,712],[250,566],[512,474],[754,338],[1030,246]], w:16, main:true},
  {d:[[280,-40],[300,180],[286,520],[300,730]], w:8, main:false},
  {d:[[620,-40],[634,180],[606,430],[624,730]], w:8, main:false},
  {d:[[900,-30],[886,220],[912,470],[896,730]], w:9, main:false}
];

function mapBlocks(){
  const rnd = mulberry32(20261204);
  let out = '';
  for(let row=0; row<7; row++){
    for(let col=0; col<9; col++){
      const bw = 62 + rnd()*46;
      const bh = 44 + rnd()*40;
      const x = col*112 + 16 + rnd()*22;
      const y = row*100 + 12 + rnd()*20;
      const r = 5 + rnd()*4;
      out += '<rect class="m-block" x="'+x.toFixed(0)+'" y="'+y.toFixed(0)+'" width="'+bw.toFixed(0)+'" height="'+bh.toFixed(0)+'" rx="'+r.toFixed(0)+'"/>';
      if(rnd() > 0.45){
        const w2 = bw*(0.3+rnd()*0.28), h2 = bh*(0.3+rnd()*0.3);
        out += '<rect class="m-building" x="'+(x+bw*0.14).toFixed(0)+'" y="'+(y+bh*0.16).toFixed(0)+'" width="'+w2.toFixed(0)+'" height="'+h2.toFixed(0)+'" rx="2.5"/>';
      }
      if(rnd() > 0.72){
        out += '<rect class="m-green" x="'+(x+bw*0.6).toFixed(0)+'" y="'+(y+bh*0.55).toFixed(0)+'" width="'+(bh*0.32).toFixed(0)+'" height="'+(bh*0.3).toFixed(0)+'" rx="6"/>';
      }
    }
  }
  return out;
}

function mapPin(p, i){
  const kind = p.kind || 'pickup';
  const active = p.active ? ' is-active' : '';
  const label = p.label || '';
  const letter = p.letter || '';
  const w = 30, h = 38;
  let inner = '';
  if(kind === 'you'){
    inner = '<circle class="mp-inner-you" cx="'+p.x+'" cy="'+(p.y-17)+'" r="7"/>';
  } else if(letter){
    inner = '<text class="mp-letter" x="'+p.x+'" y="'+(p.y-13)+'" text-anchor="middle">'+letter+'</text>';
  } else {
    inner = '<circle class="mp-inner" cx="'+p.x+'" cy="'+(p.y-17)+'" r="3.4"/>';
  }
  return '<g class="mpin mpin-'+kind+active+'" style="--i:'+i+'" transform="translate('+p.x+' '+p.y+')">'
    + '<ellipse class="mp-shadow" cx="0" cy="1" rx="9" ry="3"/>'
    + '<path class="mp-body" d="M0 0C-2 -12 -13 -16 -13 -26a13 13 0 0 1 26 0C13 -16 2 -12 0 0Z" transform="translate(0 -2)"/>'
    + '</g>'
    + '<g>' + inner + '</g>'
    + (label ? '<text class="m-label" x="'+(p.x+16)+'" y="'+(p.y-24)+'">'+esc(label)+'</text>' : '');
}

function mapSVG(opts){
  const o = Object.assign({pins:[], route:[], markers:[], draw:true, labels:true, height:null, cls:''}, opts||{});
  const routeD = smoothPath(o.route);
  const markers = (o.markers||[]).map(m=>{
    if(m.type==='driver'){
      return '<g class="mv-marker mv-driver"><circle class="mv-halo" cx="'+m.x+'" cy="'+m.y+'" r="16"/>'
        + '<circle class="mv-core" cx="'+m.x+'" cy="'+m.y+'" r="7"/>'
        + '<circle class="mv-ring" cx="'+m.x+'" cy="'+m.y+'" r="11"/></g>';
    }
    return '<g class="mv-marker mv-passenger"><circle class="mv-halo" cx="'+m.x+'" cy="'+m.y+'" r="13"/>'
      + '<rect class="mv-core-sq" x="'+(m.x-5)+'" y="'+(m.y-5)+'" width="10" height="10" rx="2.5"/></g>';
  }).join('');

  const labels = o.labels ? (
      '<text class="m-street" x="36" y="140">MG Road</text>'
    + '<text class="m-street" x="700" y="404">Eluru Road</text>'
    + '<text class="m-street" x="520" y="112">Bandar Road</text>'
    + '<text class="m-street" x="300" y="690">Kanaka Durga Varadhi</text>'
    + '<text class="m-area" x="590" y="262">VIT-AP campus</text>'
    + '<text class="m-street" x="824" y="600">Krishna river canal</text>'
  ) : '';

  return '<svg class="cl-map '+(o.cls||'')+'" viewBox="0 0 1000 720" preserveAspectRatio="xMidYMid slice" role="img" aria-label="'+(o.aria||'Illustrated map of approved pickup points and route')+'">'
    + '<defs>'
    +   '<linearGradient id="mWater" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="var(--map-water)"/><stop offset="1" stop-color="var(--map-water-2)"/></linearGradient>'
    +   '<filter id="pinShadow" x="-50%" y="-50%" width="200%" height="200%"><feDropShadow dx="0" dy="2" stdDeviation="2.4" flood-color="#0F1E2E" flood-opacity=".22"/></filter>'
    + '</defs>'
    + '<rect class="m-bg" x="0" y="0" width="1000" height="720"/>'
    + mapBlocks()
    + '<path class="m-water" d="M1000 470 C 930 500, 900 600, 866 720 L 1000 720 Z" fill="url(#mWater)"/>'
    + '<rect class="m-park" x="556" y="186" width="176" height="122" rx="14"/>'
    + '<rect class="m-park-inner" x="572" y="200" width="144" height="94" rx="10"/>'
    + MAP_ROADS.map(r=>'<path class="m-road-case" d="'+smoothPath(r.d.map(p=>({x:p[0],y:p[1]})))+'" style="stroke-width:'+(r.w+5)+'"/>').join('')
    + MAP_ROADS.map(r=>'<path class="m-road'+(r.main?' m-road-main':'')+'" d="'+smoothPath(r.d.map(p=>({x:p[0],y:p[1]})))+'" style="stroke-width:'+r.w+'"/>').join('')
    + labels
    + (routeD ? '<path class="m-route-case" d="'+routeD+'"/>' : '')
    + (routeD ? '<path class="m-route'+(o.draw?' route-path':'')+'" d="'+routeD+'" style="--dash:1800"/>' : '')
    + (o.altRoute ? '<path class="m-route-alt" d="'+o.altRoute+'"/>' : '')
    + markers
    + (o.pins||[]).map(mapPin).join('')
    + '</svg>';
}

/* ---- Reusable map snippets ---------------------------------------------- */
const MAP_POINTS = {
  alc:{x:628, y:236, label:'VIT-AP University, Main Gate'},
  benz:{x:492, y:404, label:'Benz Circle'},
  benzStop:{x:466, y:446, label:'Benz Circle bus stop'},
  labbipet:{x:404, y:470, label:'Labbipet library gate'},
  gunadamba:{x:520, y:520, label:'Gunadamba Centre'},
  patamata:{x:296, y:330, label:'Patamata bus stop'},
  moghal:{x:700, y:352, label:'Moghalrajpuram'},
  ramavar:{x:158, y:196, label:'Ramavarappadu Ring'},
  station:{x:820, y:556, label:'Vijayawada Railway Station'},
  hostel:{x:250, y:392, label:'Sri Durga hostel, Patamata'},
  kbn:{x:604, y:576, label:'KBN College'},
  ntr:{x:838, y:404, label:'NTR Circle'},
  gollapudi:{x:126, y:520, label:'Gollapudi' },
  chittinagar:{x:560, y:196, label:'Chittinagar'}
};
