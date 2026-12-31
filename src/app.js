const $=s=>document.querySelector(s);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const safe=u=>/^https:\/\/[\w.-]+\//.test(u||'')?esc(u):'';
const ext=(u,t)=>safe(u)?`<a href="${safe(u)}" target="_blank" rel="noopener">${esc(t)}</a>`:'';
const hm=m=>m<60?`${m} 分鐘`:`${m/60|0} 小時${m%60?` ${m%60} 分`:''}`;
const md=d=>`${+d.slice(0,2)}/${+d.slice(3)}`;
const id=d=>'day-'+d.d.replace('-','');
const tot=d=>(d.legs||[]).filter(l=>!l[5]).reduce((a,l)=>[a[0]+l[2],a[1]+l[3]],[0,0]);

// ---- 時間：降落奧克蘭前用台灣時間，之後用紐西蘭夏令時間 ----
const LAND=Date.parse('2027-01-16T19:00:00Z');
// 只給測試用：網址加 ?now=2027-01-17T09:00+13:00（要帶時區）就把那個時間當成現在
const TEST=(new URLSearchParams(location.search).get('now')||'').replace(' ','+'); // 網址裡的 + 會被讀成空白
if(/T.*(Z|[+-]\d\d:\d\d)$/.test(TEST))globalThis.__now=Date.parse(TEST)||0;
const NOW=()=>globalThis.__now||Date.now();
const local=(t=NOW())=>new Date(t+(t<LAND?8:13)*36e5).toISOString();
const today=()=>{const s=local();return s.startsWith('2027-')?DAYS.findIndex(d=>s.startsWith('2027-'+d.d)):-1};
const nz=t=>{const s=new Date(Date.parse(t)+13*36e5).toISOString();return `${+s.slice(5,7)}/${+s.slice(8,10)} ${s.slice(11,16)}`};
const ago=t=>{const m=Math.max(0,Math.round((NOW()-Date.parse(t))/6e4));return m<60?`${m} 分鐘前`:m<2880?`${Math.round(m/60)} 小時前`:`${Math.round(m/1440)} 天前`};
const old=t=>NOW()-Date.parse(t)>864e5;

function sunset(d,lon,lat){ // NOAA 近似式，紐西蘭夏令時間
 const n=(Date.UTC(2027,+d.slice(0,2)-1,+d.slice(3))-Date.UTC(2027,0,1))/864e5+.75,g=2*Math.PI/365*n,R=Math.PI/180;
 const eq=229.18*(.000075+.001868*Math.cos(g)-.032077*Math.sin(g)-.014615*Math.cos(2*g)-.040849*Math.sin(2*g));
 const de=.006918-.399912*Math.cos(g)+.070257*Math.sin(g)-.006758*Math.cos(2*g)+.000907*Math.sin(2*g)-.002697*Math.cos(3*g)+.00148*Math.sin(3*g);
 const ha=Math.acos(Math.cos(90.833*R)/(Math.cos(lat*R)*Math.cos(de))-Math.tan(lat*R)*Math.tan(de))/R;
 const m=Math.round(720-4*(lon-ha)-eq+780);return `${m/60|0}:${String(m%60).padStart(2,'0')}`}

// ---- 地圖 ----
const X=lon=>(lon-166)*713.25,Y=lat=>(-40-lat)*1000;
const wid=s=>[...s].reduce((a,c)=>a+(c.charCodeAt(0)>0x2e80?14.5:8),0);
function verts(p){let x=0,y=0,c='L',o=[];for(const m of p.matchAll(/([MLml])?\s*(-?[\d.]+)[ ,]?(-?[\d.]+)/g)){if(m[1])c=m[1];if(c>='a'){x+=+m[2];y+=+m[3]}else{x=+m[2];y=+m[3]}o.push([x,y])}return o}
function draw(el){
 const W=el.clientWidth||390,H=el.clientHeight||(el.classList.contains('all')?500:250),all=el.classList.contains('all');
 const d=all?null:DAYS[+el.dataset.day],road=el.classList.contains('roads');
 let pts,paths,b;
 if(all){pts=[['1/17','chc',1],['1/18','tek',2],['1/20','cook',4],['1/21','wan',5],['1/23','qtn',7],['1/25','tea',9],['1/26','mil',10],['1/27','dud',11],['1/28','oam',12]].map(([t,k,i])=>({x:X(PT[k][0]),y:Y(PT[k][1]),t:PT[k][2],i}));paths=Object.values(MAP.routes);b=[250,2900,5050,6700]}
 else{pts=d.pts.map(p=>{const[k,t]=p.split(':');return{x:X(PT[k][0]),y:Y(PT[k][1]),t:t||PT[k][2]}});paths=MAP.routes[d.map]?[MAP.routes[d.map]]:[];
  b=[1e9,1e9,-1e9,-1e9];for(const[x,y]of[...paths.flatMap(verts),...pts.map(p=>[p.x,p.y])])b=[Math.min(b[0],x),Math.min(b[1],y),Math.max(b[2],x),Math.max(b[3],y)]}
 const px=all?6:58,py=all?10:34,bw=Math.max(b[2]-b[0],60),bh=Math.max(b[3]-b[1],60);
 const k=Math.min((W-2*px)/bw,(H-2*py)/bh),tx=W/2-(b[0]+b[2])/2*k,ty=H/2-(b[1]+b[3])/2*k;
 const P=pts.map(p=>({...p,x:p.x*k+tx,y:p.y*k+ty})),used=P.map(p=>[p.x-8,p.y-8,p.x+8,p.y+8]);
 const hit=(a,c)=>Math.max(0,Math.min(a[2],c[2])-Math.max(a[0],c[0]))*Math.max(0,Math.min(a[3],c[3])-Math.max(a[1],c[1]));
 // 路況標記：先放嚴重的；太擠就往旁邊挪，再拉一條線指回原位
 const S=stale('roads'),mk=all&&!road?[]:marks(d?.d),seat=[];
 for(const m of mk){const r=m.small?9:m.t=='unknown'?11:13,x=X(m.at[0])*k+tx,y=Y(m.at[1])*k+ty;let at=[x,y];
  find:for(let q=0;q<=72;q+=6)for(let a=0;a<(q?16:1);a++){const c=[x+q*Math.cos(a*Math.PI/8),y+q*Math.sin(a*Math.PI/8)];
   if(c[0]>r+2&&c[0]<W-r-2&&c[1]>r+2&&c[1]<H-r-2&&seat.every(s=>Math.hypot(s.x-c[0],s.y-c[1])>=s.r+r+3)){at=c;break find}}
  seat.push({m,r,x:at[0],y:at[1],ox:x,oy:y});used.push([at[0]-r-2,at[1]-r-2,at[0]+r+2,at[1]+r+2])}
 const mil=all?road:d.d=='01-26',ms=mil&&milState(),dd=v=>'M'+v.map(p=>p.map(n=>n.toFixed(1)).join(' ')).join('L');
 const seg=(t,v)=>`<path class="sgc ${t}" d="${dd(v)}"/><path class="sg ${t}" d="${dd(v)}"/>`,own=ms&&ms!='open'&&MAP.routes.d11; // Milford 那段依狀態另外畫
 if(own)verts(own).forEach(([x,y])=>used.push([x*k+tx-8,y*k+ty-8,x*k+tx+8,y*k+ty+8])); // 地名不要蓋住這段
 const segs=(own?seg(ms,verts(own).map(([x,y])=>[x*k+tx,y*k+ty])):'')+mk.filter(m=>m.line&&!m.small&&(m.t=='closed'||m.t=='delay')).reverse().map(m=>seg(m.t,m.line.map(p=>[X(p[0])*k+tx,Y(p[1])*k+ty]))).join('');
 const pins=seat.map(s=>`${Math.hypot(s.x-s.ox,s.y-s.oy)>3?`<path class="ld" d="M${s.ox.toFixed(1)} ${s.oy.toFixed(1)}L${s.x.toFixed(1)} ${s.y.toFixed(1)}"/><circle class="ldp" cx="${s.ox.toFixed(1)}" cy="${s.oy.toFixed(1)}" r="3"/>`:''}<a class="mk" href="#roads" data-go="${s.m.go}" aria-label="${esc(s.m.label)}${S&&s.m.t!='unknown'?'（舊資料）':''}" transform="translate(${s.x.toFixed(1)} ${s.y.toFixed(1)})"><circle r="${s.r+3}" fill="transparent"/>${SIGN(s.m.t,s.m.small)}</a>`).reverse().join('');
 const dated=S&&(road||mk.some(m=>m.t!='unknown')); // 舊資料：路況頁整張變淡，每日頁只淡掉標記
 el.classList.toggle('aged',dated);
 // 比例尺
 const km=[1,2,5,10,20,50,100].find(v=>v/.1112*k>=46)||100,sl=km/.1112*k;used.push([0,H-34,sl+30,H]);
 const near=W/k*.1112<40; // 小範圍時底圖的湖岸太粗，不畫
 const line=[];for(const r of paths){const v=verts(r).map(([x,y])=>[x*k+tx,y*k+ty]);v.forEach((a,i)=>{const c=v[i+1]||a,n=Math.max(1,Math.hypot(c[0]-a[0],c[1]-a[1])/6|0);for(let j=0;j<n;j++){const x=a[0]+(c[0]-a[0])*j/n,y=a[1]+(c[1]-a[1])*j/n;line.push([x-3,y-3,x+3,y+3])}})}
 let lab='';
 for(const p of P){const w=wid(p.t),h=17;let best,bs=1e9;
  for(const[dx,dy]of[[12,5],[-w/2,-13],[-12-w,5],[-w/2,25],[9,-9],[9,20],[-9-w,-9],[-9-w,20],[12,-22],[12,34],[-12-w,-22],[-12-w,34],...(mk.length?[[30,5],[30,20],[-30-w,5],[-w/2,42],[-w/2,-32]]:[])]){const q=[p.x+dx,p.y+dy-13,p.x+dx+w,p.y+dy+4];
   const s=used.reduce((a,u)=>a+hit(q,u),0)*(mk.length?10:4)+line.reduce((a,u)=>a+hit(q,u),0)*(mk.length?2:1)+(Math.abs(dx)==30||dy==42||dy==-32?250:0)+(Math.abs(dy-5)>18&&Math.abs(dx)==12?40:0)+P.reduce((a,o)=>o==p?a:a+(Math.hypot(Math.max(q[0]-o.x,0,o.x-q[2]),Math.max(q[1]-o.y,0,o.y-q[3]))<Math.hypot(Math.max(q[0]-p.x,0,p.x-q[2]),Math.max(q[1]-p.y,0,p.y-q[3]))+7?200:0),0)+((Math.max(0,4-q[0])+Math.max(0,q[2]-W+4))*h+(Math.max(0,3-q[1])+Math.max(0,q[3]-H+3))*w)*(mk.length?20:3);if(s<bs-.5){bs=s;best=q}}
  used.push(best);const body=`<circle class="pt" cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="5"/><text class="lb" x="${best[0].toFixed(1)}" y="${(best[1]+13).toFixed(1)}">${esc(p.t)}</text>`;
  lab+=all&&!road?`<a href="#${id(DAYS[p.i])}" aria-label="${esc(p.t)}，${md(DAYS[p.i].d)}"><circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="20" fill="transparent"/>${body}</a>`:body}
 el.innerHTML=`<svg viewBox="0 0 ${W} ${H}" role="${all||mk.length?'group':'img'}" aria-label="${esc(road?'路況地圖，點標記看說明':all?'南島全程路線，點地名看那一天':'路線：'+P.map(p=>p.t).join('、'))}"><g transform="translate(${tx.toFixed(2)} ${ty.toFixed(2)}) scale(${k.toFixed(5)})"><path class="land" d="${MAP.coast}"/>${near?"":`<path class="lake" d="${MAP.lakes}"/>`}${paths.filter(r=>r!=own).map(r=>`<path class="rt" d="${r}"/>`).join('')}</g><g class="rk">${segs}</g>${lab}<path class="sc" d="M12 ${H-16}v6h${sl.toFixed(1)}v-6"/><text class="lb" x="16" y="${H-17}">${km} 公里</text><g class="rk">${pins}</g></svg>${dated?`<p class="aw">這是 ${nz(live.roads.checkedAt).split(' ')[0]} 的舊${road?'資料':'路況'}</p>`:''}`}

// ---- 天氣與路況資料 ----
let live={weather:BASE.weather,roads:BASE.roads},conn={weather:'wait',roads:'wait'};
const newer=(k,v)=>{if(v&&typeof v.checkedAt=='string'&&Date.parse(v.checkedAt)>Date.parse(live[k].checkedAt)&&(k=='weather'?v.days:v.milford)){live[k]=v;return 1}};
for(const k of['weather','roads'])try{newer(k,JSON.parse(localStorage.getItem('nz-'+k)))}catch{}
const COND={sun:'晴',part:'多雲時晴',cloud:'陰',shower:'陣雨',rain:'下雨',heavy:'大雨',wind:'強風',snow:'下雪',fog:'有霧'};
const CL='<path d="M9 23h13a5 5 0 0 0 .6-10A8 8 0 0 0 7.5 14.6 4.3 4.3 0 0 0 9 23z"/>',CU='<path d="M9 18h13a5 5 0 0 0 .6-10A8 8 0 0 0 7.5 9.6 4.3 4.3 0 0 0 9 18z"/>';
// WMO 天氣代碼 → 上面的代碼
const wmo=c=>c<2?'sun':c==2?'part':c==3?'cloud':c<50?'fog':c<55?'shower':c==65||c==82||c>=95?'heavy':c>=71&&c<=77||c==85||c==86?'snow':c==80||c==81?'shower':'rain';
// 白天（8–20 時）每小時的代碼 → 當天圖示：看白天大部分時間的樣子，不取最差的那一小時（但白天只要有一小時大雨，至少標下雨）。g 是白天最大陣風（公里／時）
const daytime=(cs,g)=>{const n=k=>cs.filter(c=>c==k).length,wet=n('shower')+n('rain')+n('heavy')+n('snow');
 if(n('heavy')>=2)return'heavy';if(n('snow')>=2)return'snow';if(n('rain')+n('heavy')>=4||n('heavy'))return'rain';if(wet>=2)return'shower';
 if(n('fog')*2>=cs.length)return'fog';if(g>=60)return'wind';
 const m=cs.reduce((t,c)=>t+(c=='sun'?0:c=='part'?1:2),0)/cs.length;return m<.6?'sun':m<1.5?'part':'cloud'};
const ICON={sun:'<g class="s"><circle cx="16" cy="16" r="6"/><path d="M16 3v3M16 26v3M3 16h3M26 16h3M7 7l2 2M23 23l2 2M25 7l-2 2M9 23l-2 2"/></g>',
part:'<g class="s"><path d="M8 11a5 5 0 0 1 8-4M11 1.500v1.500M3 10h1.500M5 4l1.200 1.200"/></g>'+CL,cloud:CL,shower:CU+'<path class="r" d="M12 22l-1 4M20 22l-1 4"/>',
rain:CU+'<path class="r" d="M10 22l-1.500 6M16 22l-1.500 6M22 22l-1.500 6"/>',heavy:CU+'<path class="r" stroke-width="3" d="M9 22l-2 7M14 22l-2 7M19 22l-2 7M24 22l-2 7"/>',
wind:'<path d="M3 12h16a4 4 0 1 0-4-4M3 17h22a4 4 0 1 1-4 4M3 22h11"/>',snow:CU+'<path class="r" d="M10 24h.01M16 24h.01M22 24h.01M13 28h.01M19 28h.01" stroke-width="3"/>',fog:CU+'<path d="M6 23h20M9 27h14"/>'};
const icon=c=>`<svg class="ic" viewBox="0 0 32 32" aria-hidden="true">${ICON[c]||ICON.cloud}</svg>`;
const fc=(p,d)=>{const v=live.weather.days?.[p]?.['2027-'+d];return Array.isArray(v)?v:null};
const norm=p=>{const q=PLACES[p];return `一月平均 ${q.lo}–${q.hi}°${q.wet?`，一個月約 ${q.wet} 天下雨`:`，一個月雨量約 ${q.mm} 毫米`}`};
// 資料超過一天就改請人看官方即時頁。抓得到 roads.json 不代表它是新的（排程可能停了），所以只看查的時間，不看 conn
const stale=k=>old(live[k].checkedAt);
const FROM=()=>live.weather.source=='Open-Meteo'?ext('https://open-meteo.com/','Weather data by Open-Meteo.com'):esc(live.weather.source);
function stamp(k,src){const t=live[k].checkedAt,off=conn[k]=='none'?'剛才連不上，這是上次的資料。':'';
 if(stale(k))return `<p class="stamp old">這一頁存的是 ${nz(t).split(' ')[0]} 的${k=='weather'?'天氣':'路況'}，已經舊了。出門前請點${k=='weather'?'各地的「即時預報」':'下面的官方頁'}，那邊是即時的，不用登入。${off}</p>`;
 return `<p class="stamp${off?' old':''}">${off}${esc(src)}，${ago(t)}查的（紐西蘭 ${nz(t)}）。這不是即時資料。</p>`}
const evs=d=>(live.roads.events||[]).filter(e=>(e.days||[]).includes(d));
const TAG={closed:['封閉','bad'],delay:['延誤','bad'],caution:['注意',''],open:['開放',''],unknown:['狀態不明','']};
const hw=s=>esc(String(s??'').replace(/^SH(\d+[A-Z]?)$/,'$1 號公路（SH$1）'));
// 路況符號：形狀和圖案都不同，不只靠顏色。small＝附近或日期碰不到的，空心
const SIGN=(t,small)=>`<g class="sn ${t}${small?' sm':''}"${small?' transform="scale(.68)"':t=='unknown'?' transform="scale(.85)"':''}>${{closed:'<circle class="f" r="12"/><path class="g" d="M-6 0H6" stroke-width="4.500"/>',
delay:'<rect class="f" x="-11" y="-11" width="22" height="22" rx="4"/><path class="g" d="M-5-6.500H5M-5 6.500H5M-4-6.500C-4-1 4 1 4 6.500M4-6.500C4-1-4 1-4 6.500"/>',
caution:'<path class="f" d="M0-12L13 10H-13z"/><path class="g" d="M0-4V2.500M0 6.500V6.600" stroke-width="3"/>',
unknown:'<circle class="f" r="12"/><path class="g" d="M-3.500-3.500C-3.500-8 4-8 4-3.500C4-.5 0-.5 0 2.500M0 6.500V6.600" stroke-width="2.600"/>'}[t]}</g>`;
const sig=(t,s)=>`<svg class="si" viewBox="-15 -15 30 30" aria-hidden="true">${SIGN(t,s)}</svg>`;
const kind=i=>['closed','delay','caution'].includes(i)?i:'caution';
// 資料舊了，頁面就不講 Milford 狀態，地圖也當成不明
const milState=()=>{const s=live.roads.milford.state;return stale('roads')?'unknown':s=='open'||s=='unknown'?s:kind(s)};
const pt=a=>Array.isArray(a)&&a.length==2&&a.every(Number.isFinite);
// 地圖上要放的標記，依嚴重程度排。day 空白＝路況頁（全部），有日期＝只放那天的
function marks(day){
 const r=live.roads,o=[],near=!day&&!stale('roads'),same=(a,l)=>(l||[]).some(e=>pt(e.at)&&e.at+''==a+'');
 const add=(e,go,small)=>{if(pt(e.at)){const t=kind(e.impact);o.push({t,at:e.at,line:Array.isArray(e.line)&&e.line.length>1&&e.line.every(pt)?e.line:null,go,small,label:`${TAG[t][0]}：${e.hw} ${e.place}${small?'（附近，或日期碰不到）':''}`})}};
 (r.events||[]).forEach((e,i)=>{if(!day||(e.days||[]).includes(day))add(e,'e'+i)});
 o.sort((a,b)=>(a.t!='closed')-(b.t!='closed')||(a.t!='delay')-(b.t!='delay'));
 const ms=milState(),m=r.milford,v=verts(MAP.routes.d11),c=v[v.length>>1],mid=[c[0]/713.25+166,-40-c[1]/1000],at=ms!='unknown'&&pt(m.at)?m.at:mid;
 const mil=(!day||day=='01-26')&&ms!='open'&&!(ms!='unknown'&&same(at,r.events));
 if(mil)o.push({t:ms,at,go:'rd-mil',label:`Milford 公路 SH94：${TAG[ms][0]}`});
 for(const[d,p,n]of[['01-23','crown','Crown Range 公路'],['01-25','bobs','Glenorchy 公路']])if(!day||day==d)o.push({t:'unknown',at:PT[p].slice(0,2),go:'rd-loc',label:n+'：NZTA 不列，查不到不等於暢通'});
 if(near)(r.nearby||[]).forEach((e,i)=>{if(!(mil&&ms!='unknown'&&pt(e.at)&&e.at+''==at+''))add(e,'n'+i,1)});
 return o}
const tag=i=>{const t=TAG[i]||TAG.caution;return `${i=='open'?'':sig(i=='unknown'?i:kind(i))}<span class="tag ${t[1]}">${t[0]}</span>`};

// ---- 畫面 ----
const row=x=>`<li class="${x[2]?'k':''}" data-t="${esc(x[0])}"><time>${esc(x[0])}</time><span>${esc(x[1])}</span></li>`;
const nav=(q,o,w)=>`https://www.google.com/maps/dir/?api=1${o?`&origin=${encodeURIComponent(o)}`:''}&destination=${encodeURIComponent(q)}${w?`&waypoints=${encodeURIComponent(w)}`:''}&travelmode=driving`;
const ORIGIN={'01-17':'Omega Rental Cars Christchurch Airport','01-18':'The Milano Christchurch','01-20':'Lake Tekapo','01-21':'The Hermitage Hotel Mt Cook','01-23':'Wanaka','01-25':'Queenstown','01-27':'Te Anau','01-28':'The Octagon, Dunedin','01-29':'Oamaru'};
function dayView(i){
 const d=DAYS[i],[km,min]=tot(d),p=PT[d.wx[0]],legs=d.legs||[],bus=legs.find(l=>l[5]);
 const wx=d.wx.map(k=>{const f=fc(k,d.d);return `<span>${esc(PLACES[k].n)}：${f?`${COND[f[0]]||''} ${+f[2]}–${+f[1]}°`:norm(k)}</span>`}).join('');
 const has=d.wx.some(k=>fc(k,d.d));
 const facts=[d.ride&&['接送',`<span>${esc(d.ride[0])}</span><span class="small">${esc(d.ride[1])}</span><span class="small">客服 <a href="tel:${RIDE_TEL[1]}">${RIDE_TEL[0]}</a></span>`],i<14&&['住宿',`<span>${esc(d.stay)}</span>${d.stayNote?`<span class="small">${esc(d.stayNote)}</span>`:''}`],
  min&&['車程',`${km} 公里，純開車約 ${hm(min)}`],bus&&['車程',`巴士單程 ${bus[2]} 公里，不用自己開`],
  d.wx.length&&['天氣',wx+(has?`<span class="small">${ago(live.weather.checkedAt)}查的預報，不是即時。${FROM()}</span>`:`<span class="small">${stale('weather')?d.wx.map(k=>ext('https://www.metservice.com/'+PLACES[k].u,PLACES[k].n+'即時預報')).join('、'):'還沒有這天的預報，出發前兩週左右才有'}</span>`)],
  p&&i<14&&['日落',sunset(d.d,PT[d.wx.at(-1)][0],PT[d.wx.at(-1)][1])],
  d.wx.includes('mil')&&['公路',stale('roads')?`Milford 公路<span class="small">${ext('https://www.nzta.govt.nz/projects/sh94-milford-road','看官方即時狀態')}</span>`:`Milford 公路 ${tag(live.roads.milford.state)}${esc(live.roads.milford.text)}<span class="small">${ago(live.roads.checkedAt)}查的。<a href="#roads">看路況</a>，${ext('https://www.nzta.govt.nz/projects/sh94-milford-road','官方即時狀態')}</span>`]].filter(Boolean);
 const warn=[...(d.warn||[]).map(esc),...evs(d.d).map(e=>`<i id="e${live.roads.events.indexOf(e)}"></i>${tag(e.impact)}<b>${hw(e.hw)} ${esc(e.place)}</b>：${esc(e.text)}<span class="small"> ${ago(live.roads.checkedAt)}查的</span>`)];
 let whole='';if(legs.length>1&&ORIGIN[d.d]){const q=legs.filter(l=>!['Omarama','Tarras','Frankton'].includes(l[1])).map(l=>l[4]); // 手機版 Google 地圖最多三個中途點
 whole=`<a class="btn" href="${esc(nav(q.at(-1),ORIGIN[d.d],q.slice(0,-1).join('|')))}" target="_blank" rel="noopener">在 Google 地圖打開整天路線</a>`}
 const tl=(d.split||[]).map(([n,l])=>`<h3 class="who">${n}</h3><ol class="tl">${l.map(row).join('')}</ol>`).join('')+(d.tt?`<h3 class="who">${d.tt}</h3>`:'')+`<ol class="tl">${d.t.map(row).join('')}</ol>`;
 const a=DAYS[i-1],z=DAYS[i+1];
 return `<div class="two${d.map?'':' nomap'}">${d.map?`<div class="pic"><div class="map" data-day="${i}"></div><p class="credit wrap">路線 © OpenStreetMap 貢獻者，地形 Natural Earth</p></div>`:''}
 <div class="wrap"><header class="head"><p class="date">1/${+d.d.slice(3)} 週${d.w}，第 ${i+1} 天</p><h1 tabindex="-1">${esc(d.title)}</h1><p class="sum">${esc(d.sum)}</p></header>
 ${warn.length?`<section class="note"><h3>要留意</h3><ul class="dots">${warn.map(w=>`<li>${w}</li>`).join('')}</ul></section>`:''}
 <dl class="facts">${facts.map(([k,v])=>`<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>
 <h2>當天時間</h2>${d.tz?`<p class="small">${d.tz}</p>`:''}${tl}
 ${legs.length?`<h2>路段</h2><ul class="legs">${legs.map(l=>`<li><a href="${esc(nav(l[4]))}" target="_blank" rel="noopener"><span><b>${esc(l[0])} → ${esc(l[1])}</b><span class="small">${l[2]} 公里，${hm(l[3])}${l[5]?`，${esc(l[5])}`:''}</span></span><i>導航</i></a></li>`).join('')}</ul>${whole}`:''}
 ${d.tips?`<h2>提醒</h2><ul class="dots">${d.tips.map(t=>`<li>${esc(t)}</li>`).join('')}</ul>`:''}
 ${d.links?`<p class="links">${d.links.map(l=>ext(l[1],l[0])).join('')}</p>`:''}
 <nav class="pn" aria-label="前後一天">${a?`<a href="#${id(a)}">← ${md(a.d)} ${esc(a.place)}</a>`:'<span></span>'}${z?`<a href="#${id(z)}">${md(z.d)} ${esc(z.place)} →</a>`:''}</nav></div></div>`}
const num=n=>Number(n).toLocaleString('en-US');
function spendView(){
 return `<h2>花費記錄</h2>${SPEND.length?`<ul class="spend">${SPEND.map(s=>{const m=[s.twd!=null?`${num(s.twd)} 台幣`:'',s.nzd!=null?`${num(s.nzd)} 紐幣`:''].filter(Boolean);
 return `<li><time>${+s.d.slice(5,7)}/${+s.d.slice(8)}</time><span><b>${esc(s.what)}</b><span class="small">${esc(s.who)}付${s.twd&&s.nzd?`，匯率 ${(s.twd/s.nzd).toFixed(2)}`:''}</span></span><span class="amt">${m.map(v=>`<span>${v}</span>`).join('')}</span></li>`}).join('')}</ul>`:'<p class="small">還沒有記錄。</p>'}`}
function mapView(){
 const t=today(),left=Math.ceil((Date.parse('2027-01-16T00:00:00+08:00')-NOW())/864e5),all=DAYS.reduce((a,d)=>a+tot(d)[0],0);
 return `<div class="two"><div class="pic"><div class="map all"></div><p class="credit wrap">點地名看那一天。路線 © OpenStreetMap 貢獻者，地形 Natural Earth</p></div>
 <div class="wrap"><header class="head"><p class="date">2027 年 1/16 到 1/30${left>0?`，還有 ${left} 天出發`:t>=0?`，今天是第 ${t+1} 天`:''}</p><h1 tabindex="-1">紐西蘭南島自駕</h1><p class="sum">15 天，自己開約 ${Math.round(all/10)*10} 公里，從基督城繞一圈回來。</p></header>
 <h2>每天去哪裡</h2><ul class="days">${DAYS.map((d,i)=>{const s=tot(d);return `<li class="${i==t?'today':''}"><a href="#${id(d)}"><time>${md(d.d)} ${d.w}</time><b>${esc(d.title)}</b><span class="small">${s[0]>30?`開 ${hm(s[1])}`:''}</span></a></li>`}).join('')}</ul>
 ${spendView()}
 <h2>沒訊號的時候</h2><p>行程和地圖都存在 App 裡。加到主畫面後，有網路時先打開一次，之後沒網路也能看；天氣和路況會停在上次抓到的。導航要另外在 Google 地圖下載離線地圖。</p>
 <h2>資料來源</h2><p>行程整理自 Notion，12/25 的版本。車程用 OpenStreetMap 估，只算開車、不含停留，Google 地圖通常會短一點。店家營業時間照 Notion 寫的，出發前再看一次。訂位代碼、預約編號、住家地址、證件、付款資料和個人電話都沒有放。</p><p>天氣來自 ${ext('https://open-meteo.com/','Open-Meteo')}，路況來自 NZTA 紐西蘭公路局。</p></div></div>`}
function wxView(){
 const w=live.weather,s=local().slice(0,10);
 return `<div class="wrap"><header class="head"><h1 tabindex="-1">沿途天氣</h1></header>${stamp('weather',w.source+' 預報')}
 <p style="margin-top:14px">這裡不含官方天氣警報，出門前另外看一下。</p>
 <p class="links">${ext('https://www.metservice.com/warnings/home','MetService 官方天氣警報')}</p>
 <p class="small">${FROM()}${w.source=='Open-Meteo'?`（${ext('https://creativecommons.org/licenses/by/4.0/','CC BY 4.0')}，天氣代碼已換成中文、溫度取整數）`:''}</p>
 ${Object.entries(PLACES).map(([k,p])=>{const f=Object.entries(w.days?.[k]||{}).filter(([d])=>d>=s).sort().slice(0,6);const on=DAYS.filter(d=>d.wx.includes(k)).map(d=>'2027-'+d.d);
 return `<section class="wx"><header><h3>${esc(p.n)}</h3><span class="small">你們 ${esc(p.on)} 在這裡</span></header>${f.length?`<ul class="fc">${f.map(([d,v])=>`<li class="${on.includes(d)?'trip':''}"><small>${+d.slice(5,7)}/${+d.slice(8)}</small>${icon(v[0])}<b>${+v[1]}°</b>${+v[2]}°<small>${esc((COND[v[0]]||'').replace('多雲時晴','多雲'))}</small></li>`).join('')}</ul>`:''}
 <p class="small">${norm(k)}${p.note?`。${esc(p.note)}`:''}</p><p class="links">${ext('https://www.metservice.com/'+p.u,p.n+' 即時預報')}</p></section>`}).join('')}
 <p class="small">一月平均是 1991 到 2020 年的統計（NIWA），不是預報。每天的圖示看白天 8 點到 20 點大部分時間的天氣，只有清晨或半夜的霧和雨不算；沒下雨而白天陣風到時速 60 公里以上會標強風。預報最多 16 天，越遠越不準；這裡列最近 6 天，你們在的日期會標成粉紅色，更遠的在「每日」那頁看。</p></div>`}
function rdView(){
 const r=live.roads,m=r.milford,L=(a,f)=>a&&a.length?a.map(f).join(''):'<p>查的時候沒有。</p>';
 const ev=p=>(e,i)=>`<li class="rd" id="${p+i}">${tag(e.impact)}<b>${hw(e.hw)} ${esc(e.place)}</b><p>${esc(e.text)}</p>${e.days?.length?`<p class="small">會碰到：${e.days.map(d=>{const x=DAYS.find(y=>y.d==d);return x?`<a href="#${id(x)}">${md(d)} ${esc(x.title)}</a>`:''}).join('、')}</p>`:''}</li>`;
 const S=stale('roads'),off=`<h2>${S?'即時路況':'出發前看官方的'}</h2><ul class="legs">${[['NZTA 坎特伯雷路況','https://www.journeys.nzta.govt.nz/highway-conditions/canterbury','基督城、Tekapo、Mt Cook、Oamaru 以北'],['NZTA Otago 路況','https://www.journeys.nzta.govt.nz/highway-conditions/otago','Wānaka、皇后鎮、但尼丁'],['NZTA Southland 路況','https://www.journeys.nzta.govt.nz/highway-conditions/southland','Te Anau、Milford'],['NZTA 路況快報','https://www.journeys.nzta.govt.nz/traffic-bulletins','封路和事故的新聞'],['皇后鎮市議會 Facebook','https://www.facebook.com/QLDCinfo/','Crown Range、Glenorchy 公路，NZTA 不會列']].map(l=>`<li><a href="${l[1]}" target="_blank" rel="noopener"><span><b>${l[0]}</b><span class="small">${l[2]}</span></span><i>打開</i></a></li>`).join('')}</ul>`;
 return `<div class="wrap"><header class="head"><h1 tabindex="-1">路況</h1></header>${stamp('roads','NZTA 紐西蘭公路局')}${S?off:''}
 <h2>地圖</h2><div class="map all roads"></div>
 <ul class="lg">${[['closed','封閉，不能走'],['delay','延誤'],['caution','注意'],['unknown','狀態不明，不等於暢通'],...S?[]:[['closed','空心小圖：附近，或日期碰不到',1]]].map(([t,n,s])=>`<li>${sig(t,s)}${n}</li>`).join('')}</ul>
 ${(r.events||[]).length?'':`<p>NZTA ${S?'當時':'目前'}沒有列出路線上的事件，不代表一定暢通。</p>`}
 <p class="small">點標記看說明。${(n=>n?`有 ${n} 則沒有座標，地圖上沒標，請看下面清單。`:'')([...r.events||[],...S?[]:r.nearby||[]].filter(e=>!pt(e.at)).length)}</p>
 <h2 id="rd-mil">Milford 公路（SH94）</h2>${S?'':`<p class="big">${tag(m.state)}${esc(m.text)}</p>${m.weather?`<p>${esc(m.weather)}</p>`:''}${m.next?`<p class="small">${esc(m.next)}</p>`:''}`}<p class="links">${ext('https://www.nzta.govt.nz/projects/sh94-milford-road','Milford 公路官方狀態')}</p>
 <h2>你們路線上</h2><ul>${L(r.events,ev('e'))}</ul>
 <p class="small" id="rd-loc">事件說明是 NZTA 的英文原文。Crown Range 和 Glenorchy 公路是地方道路，NZTA 不會列，查不到不等於暢通，要看皇后鎮市議會。</p>
 ${S?'':`<h2>附近，或日期碰不到的</h2><ul>${L(r.nearby,ev('n'))}</ul>
 ${r.news?.length?`<h2>最近的新聞</h2><ul>${L(r.news,n=>`<li class="rd"><p class="small">${esc(n.date)}</p>${ext(n.url,n.title)||esc(n.title)}<p>${esc(n.note)}</p></li>`)}</ul>`:''}
`}${S?'':off}</div>`}

const ro=typeof ResizeObserver=='function'?new ResizeObserver(e=>e.forEach(x=>{const w=x.target.clientWidth+'x'+x.target.clientHeight;if(x.target.dataset.w!=w){x.target.dataset.w=w;draw(x.target)}})):null;
let cur='',jump='';
// 點地圖標記：這一頁有那一則就捲過去，沒有就先換到路況頁
function show(k){let e=document.getElementById(k);if(!e)return;e=e.closest('li')||e;
 e.tabIndex=-1;e.scrollIntoView({block:'center'});e.focus({preventScroll:true});e.classList.remove('hit');void e.offsetWidth;e.classList.add('hit')}
$('#main').addEventListener('click',e=>{const a=e.target.closest('[data-go]');if(!a)return;e.preventDefault();
 if(document.getElementById(a.dataset.go))show(a.dataset.go);else{jump=a.dataset.go;location.hash='roads'}});
function render(keep){
 const t=today();let h=location.hash.slice(1),i=DAYS.findIndex(d=>id(d)==h);
 if(i<0&&!['map','weather','roads'].includes(h)){if(t>=0){i=t;h=id(DAYS[t])}else h='map'}
 const y=scrollY,main=$('#main');
 $('#strip').hidden=i<0;$('#strip').style.display=i<0?'none':'';
 ro?.disconnect();
 main.innerHTML=i>=0?dayView(i):h=='weather'?wxView():h=='roads'?rdView():mapView();
 main.querySelectorAll('.map').forEach(m=>{draw(m);m.dataset.w=m.clientWidth+'x'+m.clientHeight;ro?.observe(m)});
 document.querySelectorAll('#tabs a').forEach(a=>{const on=a.dataset.v==(i>=0?'day':h);on?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current')});
 $('#tabs a').href='#'+id(DAYS[i>=0?i:Math.max(t,0)]);
 [...$('#strip').children].forEach((b,j)=>{j==i?b.setAttribute('aria-current','date'):b.removeAttribute('aria-current');b.classList.toggle('today',j==t);if(j==i)$('#strip').scrollLeft=b.offsetLeft-($('#strip').clientWidth-48)/2});
 if(i>=0&&i==t){const n=local().slice(11,16);main.querySelectorAll('.tl').forEach(l=>{const c=[...l.children].filter(e=>/^\d/.test(e.dataset.t)&&e.dataset.t<=n&&!(DAYS[i].d=='01-18'&&e.dataset.t=='01:00')).at(-1);if(c){c.classList.add('now');c.lastElementChild.insertAdjacentHTML('beforeend','<em>現在</em>')}})}
 if(keep)scrollTo(0,y);else if(cur&&cur!=h){scrollTo(0,0);main.querySelector('h1')?.focus({preventScroll:true})}
 cur=h;if(jump&&h=='roads'){show(jump);jump=''}}
$('#strip').innerHTML=DAYS.map(d=>`<button type="button" data-h="${id(d)}" aria-label="1月${+d.d.slice(3)}日 週${d.w} ${esc(d.title)}"><small>${d.w}</small>${+d.d.slice(3)}</button>`).join('');
$('#strip').addEventListener('click',e=>{const b=e.target.closest('button');if(b)location.hash=b.dataset.h});
addEventListener('hashchange',()=>render());
render();

// ---- 抓最新資料：天氣直接讀 Open-Meteo，路況讀排程產生的 roads.json ----
const GET={
 async weather(){
  const ks=Object.keys(PLACES),at=i=>ks.map(k=>PT[k][i]).join();
  const r=await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${at(1)}&longitude=${at(0)}&daily=weather_code,temperature_2m_max,temperature_2m_min&hourly=weather_code,wind_gusts_10m&timezone=Pacific%2FAuckland&forecast_days=16`,{cache:'no-store',signal:AbortSignal.timeout?.(2e4)});
  if(!r.ok)throw r.status;
  const a=await r.json(),days={};
  if(!Array.isArray(a)||a.length!=ks.length)throw 'format';
  ks.forEach((k,i)=>{const d=a[i].daily,h=a[i].hourly,by={};days[k]={};
   h?.time?.forEach((t,j)=>{const hr=+t.slice(11,13),c=h.weather_code?.[j];if(hr<8||hr>20||!Number.isFinite(c))return;const o=by[t.slice(0,10)]??={cs:[],g:0};o.cs.push(wmo(c));o.g=Math.max(o.g,h.wind_gusts_10m?.[j]||0)});
   d.time.forEach((t,j)=>{const v=[d.weather_code[j],d.temperature_2m_max[j],d.temperature_2m_min[j]],o=by[t];if(v.every(Number.isFinite))days[k][t]=[o?.cs.length>=7?daytime(o.cs,o.g):wmo(v[0]),Math.round(v[1]),Math.round(v[2])]})});
  if(!ks.every(k=>Object.keys(days[k]).length))throw 'empty';
  return{checkedAt:new Date().toISOString(),source:'Open-Meteo',days,warnings:[]}},
 async roads(){
  const r=await fetch('roads.json',{cache:'no-store',signal:AbortSignal.timeout?.(2e4)});if(!r.ok)throw r.status;
  const v=await r.json();if(!v.milford||!Date.parse(v.checkedAt))throw 'format';
  if(r.headers.get('x-from-cache')){newer('roads',v);throw 'offline'} // sw.js 給的是上次的，不算抓到
  return v}};
const got={weather:0,roads:0},busy={};
async function pull(k){
 if(busy[k])return;busy[k]=1;
 try{const v=await GET[k]();if(newer(k,v))try{localStorage.setItem('nz-'+k,JSON.stringify(v))}catch{}conn[k]='ok';got[k]=Date.now()}catch{conn[k]='none'}
 busy[k]=0;render(1)}
const refresh=all=>{for(const k in GET)if(all||Date.now()-got[k]>18e5)pull(k)};
document.addEventListener('visibilitychange',()=>{if(!document.hidden){render(1);refresh()}});
addEventListener('online',()=>refresh(1));
refresh(1);
navigator.serviceWorker?.register('sw.js').catch(()=>{});
