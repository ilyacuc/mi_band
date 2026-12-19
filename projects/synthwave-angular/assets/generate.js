const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

const ROOT=__dirname, W=212, H=520;
const C={pink:'#ff11bb', cyan:'#10e5ff', white:'#fff8ff', violet:'#b129f3'};
const specs={};
const defs=`
<defs>
  <linearGradient id="sun" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#ff93e3"/><stop offset=".34" stop-color="#ff31ca"/><stop offset="1" stop-color="#be087d"/></linearGradient>
  <linearGradient id="sunBlue" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#a9cfff"/><stop offset=".34" stop-color="#408dff"/><stop offset="1" stop-color="#173cc9"/></linearGradient>
  <linearGradient id="sunDay" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#fff5a8"/><stop offset=".4" stop-color="#ffc84b"/><stop offset="1" stop-color="#f97586"/></linearGradient>
  <linearGradient id="sunDawn" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#ffc0c6"/><stop offset=".5" stop-color="#ff6d97"/><stop offset="1" stop-color="#d329be"/></linearGradient>
  <linearGradient id="cloud" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#030d17"/><stop offset=".65" stop-color="#080611"/><stop offset="1" stop-color="#712157"/></linearGradient>
  <linearGradient id="cyan" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#abffff"/><stop offset=".36" stop-color="#10e5ff"/><stop offset="1" stop-color="#00cfff"/></linearGradient>
  <linearGradient id="clockFill" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#28ebff"/><stop offset=".55" stop-color="#10e5ff"/><stop offset="1" stop-color="#00cfff"/></linearGradient>
  <linearGradient id="pink" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#ff7fda"/><stop offset=".5" stop-color="#ff16c2"/><stop offset="1" stop-color="#d7099f"/></linearGradient>
  <radialGradient id="sky" cx="50%" cy="47%" r="65%"><stop stop-color="#200a28"/><stop offset=".47" stop-color="#0b0611"/><stop offset="1" stop-color="#020203"/></radialGradient>
  <radialGradient id="horizonGlow"><stop stop-color="#fff"/><stop offset=".15" stop-color="#fff"/><stop offset=".38" stop-color="#5fe6ff" stop-opacity=".85"/><stop offset=".58" stop-color="#ed30c6" stop-opacity=".42"/><stop offset="1" stop-color="#e322c1" stop-opacity="0"/></radialGradient>
  <radialGradient id="sunHalo"><stop stop-color="#ff38b7" stop-opacity=".4"/><stop offset=".7" stop-color="#ee119f" stop-opacity=".12"/><stop offset="1" stop-color="#ee119f" stop-opacity="0"/></radialGradient>
  <radialGradient id="sunBlueHalo"><stop stop-color="#397dff" stop-opacity=".4"/><stop offset=".7" stop-color="#2455ee" stop-opacity=".12"/><stop offset="1" stop-color="#2455ee" stop-opacity="0"/></radialGradient>
  <linearGradient id="rim" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#62216b"/><stop offset=".22" stop-color="#341641"/><stop offset=".48" stop-color="#17101f"/><stop offset=".78" stop-color="#361641"/><stop offset="1" stop-color="#602071"/></linearGradient>
  <filter id="soft" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="3"/></filter>
  <filter id="neon" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="1.7"/></filter>
  <clipPath id="pill"><rect x="1" y="1" width="210" height="518" rx="105"/></clipPath>
</defs>`;
const svg=(w,h,b)=>`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${defs}${b}</svg>`;
const neon=(content,opacity=.56)=>`<g opacity="${opacity}" filter="url(#neon)">${content}</g>${content}`;
function text(t,w,h,size,color='url(#cyan)',opts={}) {
  const {baseline=h-5,glow=true}=opts;
  const characters=String(t).split('');
  const fill=color==='url(#cyan)'?C.cyan:color==='url(#pink)'?C.pink:color;
  const sy=size*.74/50;
  const sx=Math.min(sy,(w-1)/(51+(characters.length-1)*42));
  const left=(w-(51+(characters.length-1)*42)*sx)/2;
  const top=baseline-53*sy;
  const s=characters.map((character,i)=>`<g transform="translate(${left+i*42*sx} ${top}) scale(${sx} ${sy})">${clockGlyph(character,fill,false)}</g>`).join('');
  return glow?neon(s,.34):s;
}
async function asset(name,w,h,body,position=null,desc=''){
  const relative=name+'.png', full=path.join(ROOT,'png',relative), source=path.join(ROOT,'svg',name+'.svg');
  fs.mkdirSync(path.dirname(full),{recursive:true}); fs.mkdirSync(path.dirname(source),{recursive:true});
  const file=svg(w,h,body); fs.writeFileSync(source,file);
  await sharp(Buffer.from(file),{density:216}).resize(w,h,{fit:'fill',kernel:'lanczos3'}).png().toFile(full);
  specs[name]={png:'png/'+relative,svg:'svg/'+name+'.svg',width:w,height:h,...(position?{x:position[0],y:position[1]}:{}),...(desc?{description:desc}:{})};
}
const P=(d,stroke=C.cyan,sw=1.6,fill='none',extra='')=>`<path d="${d}" stroke="${stroke}" stroke-width="${sw}" fill="${fill}" stroke-linejoin="round" stroke-linecap="round" ${extra}/>`;
const L=(x1,y1,x2,y2,stroke=C.cyan,sw=1,opacity=1)=>`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${stroke}" stroke-width="${sw}" opacity="${opacity}" stroke-linecap="round"/>`;
function sun(fill='url(#sun)',cx=66,cy=65,r=45,halo='url(#sunHalo)'){
  const stripes=[]; let y=cy-r;
  const id='sunClip';
  // Retro sun: a clean disc at the top; dark intervals widen near the base.
  for(let i=0;i<7;i++){const sy=cy-r+18+i*11; stripes.push(`<rect x="${cx-r-1}" y="${sy}" width="${2*r+2}" height="${3.1+i*.36}" fill="#09040c"/>`);}
  return `<circle cx="${cx}" cy="${cy}" r="${r+18}" fill="${halo}"/><circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}" opacity=".68" filter="url(#soft)"/><clipPath id="${id}"><circle cx="${cx}" cy="${cy}" r="${r}"/></clipPath><circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}"/><g clip-path="url(#${id})">${stripes.join('')}</g>`;
}
const cloudPath='M 24 78 C 13 78 9 73 9 64 C 9 51 20 41 34 41 C 41 23 54 17 70 17 C 87 17 100 28 106 40 C 121 37 139 50 139 65 C 139 73 135 78 126 78 Z';
function cloud(transform='translate(0 0)',stroke=C.cyan){
  return `<g transform="${transform}"> <path d="${cloudPath}" fill="none" stroke="${stroke}" stroke-width="4.3" opacity=".48" filter="url(#neon)"/><path d="${cloudPath}" fill="url(#cloud)" stroke="${stroke}" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/></g>`;
}
function snowflake(x,y,r=8) {
  let s=''; for(let i=0;i<3;i++){let a=i*Math.PI/3,dx=Math.cos(a)*r,dy=Math.sin(a)*r;s+=L(x-dx,y-dy,x+dx,y+dy,C.cyan,2.4);}
  return s;
}
function moon(cx=74,cy=55,r=32){
  let d=`M ${cx+18} ${cy-r} A ${r} ${r} 0 1 0 ${cx+20} ${cy+r-2} Q ${cx-8} ${cy+17} ${cx-8} ${cy-12} Q ${cx-6} ${cy-25} ${cx+18} ${cy-r}Z`;
  return neon(`<path d="${d}" fill="url(#cyan)"/>`,.46);
}
function smallerCloudScene(art,cy){
  return `<g transform="translate(83 ${cy}) scale(.85) translate(-83 ${-cy})">${art}</g>`;
}
const weather = {
  clear:sun(),
  clear_blue:sun('url(#sunBlue)',66,65,45,'url(#sunBlueHalo)'),
  cloud_overlay:cloud('translate(67 24) scale(.66)'),
  partly_cloudy:sun()+cloud('translate(67 24) scale(.66)'),
  cloudy:smallerCloudScene(cloud('translate(9 -7)'),40.5),
  rain:smallerCloudScene(cloud('translate(9 -24)')+neon([43,69,95,121].map(x=>L(x,60,x-15,78,C.cyan,4)).join(''),.48),35.5),
  snow:smallerCloudScene(cloud('translate(9 -24)')+neon([45,83,121].map(x=>snowflake(x,70,10)).join(''),.5),36.5),
  thunderstorm:smallerCloudScene(cloud('translate(9 -20)')+neon(`<path transform="translate(0 -20)" d="M88 79 L72 98 H86 L77 119 L104 92 H90 L99 79Z" fill="url(#pink)"/>`,.62),48),
  clear_day:sun('url(#sunDay)'),
  clear_dawn:sun('url(#sunDawn)'),
  clear_night:moon(),
  partly_cloudy_night:moon(54,48,30)+cloud('translate(65 24) scale(.67)'),
};
function mix(a,b,t){const ch=(v,i)=>parseInt(v.slice(1+i*2,3+i*2),16);return '#'+[0,1,2].map(i=>Math.round(ch(a,i)*(1-t)+ch(b,i)*t).toString(16).padStart(2,'0')).join('');}
const SEGMENTS=25;
function gauge(which,n){
  const upper=which==='battery', count=SEGMENTS, cy=upper?101:-12, cx=100, radius=90, start=upper?216:158,end=upper?324:22;
  let all='',bright='';
  for(let i=0;i<count;i++){
    const t=i/(count-1), angle=(start+(end-start)*t)*Math.PI/180, x=cx+radius*Math.cos(angle),y=cy+radius*Math.sin(angle);
    const color=upper?(t<.53?mix('#ff10bd','#bdb2ff',t/.53):mix('#bdb2ff','#10e5ff',(t-.53)/.47)):'#10e5ff';
    let line=`<line x1="${(x-3*Math.cos(angle)).toFixed(2)}" y1="${(y-3*Math.sin(angle)).toFixed(2)}" x2="${(x+3.8*Math.cos(angle)).toFixed(2)}" y2="${(y+3.8*Math.sin(angle)).toFixed(2)}" stroke="${i<n?color:(upper?'#123844':'#11343d')}" stroke-width="4.6" stroke-linecap="round"/>`;
    all+=line;if(i<n)bright+=line;
  }
  return `<g opacity=".56" filter="url(#neon)">${bright}</g>${all}`;
}
// Continuous, squared-off italic glyphs with a one-pixel raspberry outline.
const timePaths = [
  'M12 7 H26 Q32 7 32 13 V43 Q32 49 26 49 H12 Q6 49 6 43 V13 Q6 7 12 7 Z',
  'M9 7 H26 V49',
  'M6 7 H26 Q32 7 32 13 V20 Q32 26 26 29 L12 33 Q6 35 6 41 V49 H32',
  'M6 7 H26 Q32 7 32 13 V21 Q32 28 25 28 H15 M25 28 Q32 28 32 35 V43 Q32 49 26 49 H6',
  null, // 4 uses a filled outline to keep its diagonal junction clean.
  'M32 7 H6 V27 H26 Q32 27 32 33 V43 Q32 49 26 49 H6',
  'M32 7 H12 Q6 7 6 13 V43 Q6 49 12 49 H26 Q32 49 32 43 V34 Q32 28 26 28 H6',
  'M6 7 H32 L15 49',
  'M12 7 H26 Q32 7 32 13 V22 Q32 28 26 28 H12 Q6 28 6 22 V13 Q6 7 12 7 Z M12 28 H26 Q32 28 32 34 V43 Q32 49 26 49 H12 Q6 49 6 43 V34 Q6 28 12 28 Z',
  'M32 28 H12 Q6 28 6 22 V13 Q6 7 12 7 H26 Q32 7 32 13 V43 Q32 49 26 49 H6',
];
const letterPaths = {
  A:'M6 49 V17 L19 7 L32 17 V49 M6 30 H32',
  D:'M6 7 H21 Q32 7 32 19 V37 Q32 49 21 49 H6 Z',
  E:'M32 7 H6 V49 H32 M6 28 H28',
  F:'M32 7 H6 V49 M6 28 H28',
  H:'M6 7 V49 M32 7 V49 M6 28 H32',
  I:'M9 7 H29 M19 7 V49 M9 49 H29',
  M:'M4 49 V7 L19 28 L34 7 V49',
  N:'M6 49 V7 L32 49 V7',
  O:timePaths[0],
  R:'M6 49 V7 H26 Q32 7 32 13 V23 Q32 29 26 29 H6 M20 29 L34 49',
  S:'M32 7 H12 Q6 7 6 13 V21 Q6 28 13 28 H25 Q32 28 32 35 V43 Q32 49 26 49 H6',
  T:'M4 7 H34 M19 7 V49',
  U:'M6 7 V43 Q6 49 12 49 H26 Q32 49 32 43 V7',
  W:'M4 7 L8 49 L19 29 L30 49 L34 7',
  b:'M6 7 V49 H25 Q32 49 32 42 V30 Q32 23 25 23 H6',
  p:'M6 57 V23 H25 Q32 23 32 30 V42 Q32 49 25 49 H6',
  m:'M3 49 V24 H15 L19 28 L23 24 H33 V49 M19 28 V49',
  '%':'M6 49 L32 7 M10 7 H15 Q18 7 18 10 V18 Q18 21 15 21 H10 Q7 21 7 18 V10 Q7 7 10 7 Z M23 35 H28 Q31 35 31 38 V46 Q31 49 28 49 H23 Q20 49 20 46 V38 Q20 35 23 35 Z',
  '−':'M9 28 H30',
  '°':'M19 7 A7 7 0 1 1 18.99 7 Z',
  '.':'M17 49 H21',
};
function clockGlyph(character,fill,outlined){
  if(String(character)==='4'){
    const shape='M24 3.5 H31 V32.25 H35 V39.75 H31 V52.75 H23.5 V39.75 H2.25 V32.5 Z M23.5 15 L11 32.25 H23.5 Z';
    return `<path d="${shape}" transform="matrix(1 0 -0.29 1 14 0)" fill-rule="evenodd" fill="${fill}" ${outlined?`stroke="${C.pink}" stroke-width="2" stroke-linejoin="round" paint-order="stroke fill"`:''}/>`;
  }
  const d=/^\d$/.test(character)?timePaths[Number(character)]:letterPaths[character];
  if(!d) throw new Error('No vector outline for '+character);
  const shape = (color,width) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linejoin="round" stroke-linecap="square"/>`;
  return `<g transform="matrix(1 0 -0.29 1 14 0)">${outlined?shape(C.pink,9.5):''}${shape(fill,7.5)}</g>`;
}
// Solid chamfered numerals inspired by retro racing and varsity lettering.
// Each glyph is a filled silhouette, with counters cut out using even-odd fill.
const angularTimePaths = [
  'M11 3 H29 L36 10 V48 L29 55 H11 L4 48 V10 Z M15 11 H25 L28 14 V19 L12 37 V14 Z M28 25 V44 L25 47 H15 L12 44 V41 Z',
  'M8 11 L19 3 H29 V55 H21 V16 L8 23 Z',
  'M4 10 L11 3 H29 L36 10 V23 L13 47 H36 V55 H4 V44 L28 19 V14 L25 11 H15 L12 14 V21 H4 Z',
  'M4 3 H29 L36 10 V24 L31 29 L36 34 V48 L29 55 H4 V47 H25 L28 44 V36 L25 33 H12 V25 H25 L28 22 V14 L25 11 H4 Z',
  'M25 3 H35 V35 H40 V43 H35 V55 H27 V43 H2 V35 Z M27 16 L13 35 H27 Z',
  'M4 3 H36 V11 H12 V24 H29 L36 31 V48 L29 55 H4 V47 H25 L28 44 V35 L25 32 H4 Z',
  'M11 3 H36 V11 H15 L12 14 V24 H29 L36 31 V48 L29 55 H11 L4 48 V10 Z M12 32 V44 L15 47 H25 L28 44 V35 L25 32 Z',
  'M4 3 H36 V11 L18 55 H9 L27 11 H4 Z',
  'M11 3 H29 L36 10 V23 L31 29 L36 35 V48 L29 55 H11 L4 48 V35 L9 29 L4 23 V10 Z M12 14 V23 L15 26 H25 L28 23 V14 L25 11 H15 Z M12 35 V44 L15 47 H25 L28 44 V35 L25 32 H15 Z',
  'M11 3 H29 L36 10 V48 L29 55 H4 V47 H25 L28 44 V34 H11 L4 27 V10 Z M12 14 V23 L15 26 H28 V14 L25 11 H15 Z',
];
function outlinedClockPath(d,transform='') {
  const path=(stroke,width,fill)=>`<path d="${d}" fill="${fill}" fill-rule="evenodd" stroke="${stroke}" stroke-width="${width}" stroke-linejoin="bevel" paint-order="stroke fill"/>`;
  return `<g transform="${transform}"><g opacity=".35" filter="url(#neon)">${path('#10e5ff',3.6,'#10e5ff')}</g>${path(C.pink,3.6,'url(#clockFill)')}${path('#99f5ff',1.6,'url(#clockFill)')}</g>`;
}
const timeDigit=n=>outlinedClockPath(angularTimePaths[n],'matrix(1 0 -0.13 1 11 0)');
const bg=`<rect width="212" height="520" fill="#000"/><rect x="1" y="1" width="210" height="518" rx="105" fill="url(#sky)" stroke="url(#rim)" stroke-width="1.4"/><rect x="3" y="3" width="206" height="514" rx="103" fill="none" stroke="#791b7f" stroke-opacity=".18"/>`;
function landscape(){
  // All terrain is above the horizon, with a small unobtrusive grid below it.
  let cyanLines='',pinkLines='';
  const left=[[0,37],[28,15],[53,3],[76,18],[105,39]];
  const right=[[105,39],[138,19],[164,3],[188,17],[212,36]];
  const pathpoints=arr=>arr.map(([x,y],i)=>(i?'L':'M')+x+' '+y).join(' ');
  let contours=P(pathpoints(left),C.cyan,1.8)+P(pathpoints(right),C.cyan,1.8);
  const xA=[0,24,52,80,105],xB=[105,132,165,190,212];
  for(let x of xA)cyanLines+=L(53,3,x,39,C.cyan,.85,.82);
  for(let x of xB)cyanLines+=L(164,3,x,39,C.cyan,.85,.82);
  cyanLines+=P('M14 28 L38 26 L58 18 L73 24 L91 30',C.cyan,.8)+P('M120 30 L143 22 L163 14 L185 25 L201 29',C.cyan,.8);
  let dark=`<path d="${pathpoints(left)} L105 40 L0 40 Z" fill="#040813" fill-opacity=".92"/><path d="${pathpoints(right)} L212 40 L105 40 Z" fill="#040813" fill-opacity=".92"/>`;
  for(let x of [-75,-25,19,59,86,106,126,153,193,237,287])pinkLines+=L(106,39,x,56,'#d531b2',.7,.64);
  for(let y of [41,44,49,56])pinkLines+=L(0,y,212,y,'#e735b7',.75,.55);
  const horizon=L(0,39,212,39,'#b8e4ff',1.25,.78);
  return `${dark}${neon(contours,.55)}${cyanLines}${pinkLines}${neon(horizon,.6)}<ellipse cx="106" cy="39" rx="22" ry="15" fill="url(#horizonGlow)"/><path d="M 106 31 L107 38 L124 39 L107 40 L106 47 L105 40 L88 39 L105 38 Z" fill="#ecffff" opacity=".8"/>`;
}
const ecg = neon(P('M4 20 H18 L22 16 L27 23 L33 6 L38 32 L44 10 L50 20 L55 20 L59 18 L65 20 H69',C.pink,2.7),.56);
const heart = neon(P('M16 28 C12 25 3 19 3 12 C3 5 11 4 16 11 C21 4 29 5 29 12 C29 19 20 25 16 28 Z',C.pink,2.3),.52);
const runner = neon(`<path d="M12 14 H25 M5 21 H23 M1 28 H17" stroke="${C.pink}" stroke-width="1.3" stroke-linecap="round"/><circle cx="43" cy="7" r="2.6" fill="none" stroke="${C.cyan}" stroke-width="1.7"/>${P('M28 14 L35 9 L46 18 L51 14 M39 13 L30 24 L17 39 M30 24 L42 28 L34 37',C.cyan,2)}`,.35);
const statGroups={
  battery:{w:17,h:29,size:25,fill:C.white,extra:['percent'],symbol:{percent:'%'},baseline:24,glow:false},
  temperature:{w:21,h:32,size:29,fill:'url(#cyan)',extra:['minus','degree'],symbol:{minus:'−',degree:'°'},baseline:27},
  date:{w:16,h:28,size:25,fill:'url(#pink)',extra:['dot'],symbol:{dot:'.'},baseline:23},
  heart:{w:18,h:30,size:27,fill:'url(#cyan)',extra:[],symbol:{},baseline:25},
  steps:{w:21,h:33,size:30,fill:'url(#cyan)',extra:[],symbol:{},baseline:27}
};
async function main(){
  await asset('background',W,H,bg,[0,0],'Black AMOLED capsule with subtle violet edge.');
  await asset('landscape',212,60,landscape(),[0,169],'Foreground wireframe mountains and compact vanishing-point horizon.');
  for(const [name,body] of Object.entries(weather)) await asset('weather/'+name,170,138,'<g transform="translate(0 12)">'+body+'</g>',[21,84],'Weather art, render below landscape. Temperature is separate.');
  for(const group of ['battery','steps']){
    for(let i=0;i<=SEGMENTS;i++)await asset('gauges/'+group+'/'+String(i).padStart(2,'0'),200,88,gauge(group,i),group==='battery'?[6,5]:[6,431]);
  }
  for(let i=0;i<10;i++)await asset('digits/time/'+i,51,58,timeDigit(i),null,'Fixed-size time glyph.');
  await asset('digits/time/colon',14,58,outlinedClockPath('M4 17 H11 L10 24 H3 Z M3 34 H10 L9 41 H2 Z'));
  for (const [group,config] of Object.entries(statGroups)){
    for(let i=0;i<10;i++)await asset('digits/'+group+'/'+i,config.w,config.h,text(i,config.w,config.h,config.size,config.fill,{baseline:config.baseline,glow:config.glow}));
    for(const k of config.extra) {
      let w=k==='percent'?26:k==='degree'?13:k==='dot'?8:17;
      await asset('digits/'+group+'/'+k,w,config.h,text(config.symbol[k],w,config.h,config.size,config.fill,{baseline:config.baseline,glow:config.glow}));
    }
  }
  for(const day of ['MON','TUE','WED','THU','FRI','SAT','SUN']) await asset('labels/weekday_'+day,69,28,text(day,69,28,25,'url(#pink)',{baseline:23}));
  await asset('labels/bpm',40,25,text('bpm',40,25,18,'url(#cyan)',{baseline:21}),[159,360]);
  await asset('icons/ecg',73,38,ecg,[9,346]);
  await asset('icons/heart',33,35,heart,[82,348]);
  await asset('icons/runner',52,41,runner,[80,431]);
  // Composition helpers. Preview uses the actual exported PNG layers.
  function layer(key,x,y){const s=specs[key];return {input:path.join(ROOT,s.png),left:x??s.x,top:y??s.y};}
  function strLayers(group,value,x,y,spacing=0){
    let result=[];
    for(const c of String(value)){
      if(c===' '){x+=8;continue;}
      const key='digits/'+group+'/'+({'%':'percent','−':'minus','-':'minus','.':'dot','°':'degree'}[c]||c);
      result.push(layer(key,x,y));x+=specs[key].width+spacing;
    }
    return result;
  }
  const timeLayers=[layer('digits/time/1',7,231),layer('digits/time/0',50,231),layer('digits/time/colon',98,231),layer('digits/time/2',107,231),layer('digits/time/4',152,231)];
  const examples=[['clear','23'],['partly_cloudy','16'],['cloudy','11'],['rain','8'],['snow','−2'],['thunderstorm','12'],['clear_night','3'],['partly_cloudy_night','4'],['clear_day','25'],['clear_dawn','9']];
  const previewDir=path.join(ROOT,'previews');fs.mkdirSync(previewDir,{recursive:true});
  const previewFiles=[];
  for(const [weatherKey,temp] of examples){
    const tempText=temp+'°'; const tempWidth=[...tempText].reduce((sum,c)=>sum+specs['digits/temperature/'+({'−':'minus','°':'degree'}[c]||c)].width,0);
    const layers=[layer('background'),layer('gauges/battery/21'),...strLayers('battery','84%',76,42),...strLayers('temperature',tempText,201-tempWidth,81),layer('weather/'+weatherKey),layer('landscape'),...timeLayers,...strLayers('date','17.12',28,293),layer('labels/weekday_THU',105,293),layer('icons/ecg'),layer('icons/heart'),...strLayers('heart','72',116,351),layer('labels/bpm',154,355),...strLayers('steps','8 420',60,397),layer('icons/runner'),layer('gauges/steps/21')];
    const out=path.join(previewDir,weatherKey+'.png');
    await sharp({create:{width:W,height:H,channels:4,background:'#000'}}).composite(layers).png().toFile(out);
    previewFiles.push(out);
  }
  const composites=previewFiles.slice(0,6).map((input,i)=>({input,left:20+i*234,top:15}));
  await sharp({create:{width:6*234+18,height:550,channels:3,background:'#000'}}).composite(composites).png().toFile(path.join(ROOT,'preview.png'));
  const manifest={device:'Xiaomi Smart Band 10',screen:{width:212,height:520},format:'RGBA PNG, native pixel dimensions; SVG source included; all text outlined',origin:'top-left',zOrder:['background','gauges/battery','digits/battery','weather','digits/temperature','landscape','digits/time','digits/date','labels/weekday','icons/ecg','icons/heart','digits/heart','labels/bpm','digits/steps','icons/runner','gauges/steps'],gauge:{segments:SEGMENTS,frameFormula:'floor(clamp(percent, 0, 100) * 25 / 100) (00–25)',stepsFormula:'floor(clamp(steps / target, 0, 1) * 25)'},layout:{time:{y:231,x:[7,50,98,107,152],sequence:['hour_tens','hour_ones','colon','minute_tens','minute_ones']},battery:{y:42,center:106},temperature:{right:201,y:81},date:{x:28,y:293},weekday:{x:105,y:293},heart:{x:116,y:351,bpmX:'116 + number of heart-rate digits * 18',bpmY:355},steps:{center:106,y:397},sampleValues:{time:'10:24',date:'17.12 THU',battery:84,heart:72,steps:8420}},assets:specs};
  fs.writeFileSync(path.join(ROOT,'manifest.json'),JSON.stringify(manifest,null,2));
  fs.writeFileSync(path.join(ROOT,'README.md'),`# Synthwave Watch Face — Xiaomi Smart Band 10

Original modular recreation of the supplied design, at the device's native 212 × 520 pixel resolution.

## Files
- png/: individual native-resolution transparent RGBA PNG assets (background is opaque black).
- svg/: equivalent editable SVG sources.
- previews/: assembled watch-face examples.
- preview.png: six reference weather states at their real pixel size.
- manifest.json: positions, dimensions, stacking order and gauge frame selection.
- generate.js: generator (Node.js + sharp; no installed fonts needed).
- generate.js defines the chamfered clock glyphs and the original italic glyphs for other readouts, symbols and labels.

## Assembly
Set a 212 × 520 canvas. Render the background first. Place the weather icon before the landscape so the weather artwork can sit behind the mountain peaks. The temperature is separate from the icon. Add dynamic glyphs for the date, time, battery, pulse and steps. Align readouts using the layout in manifest.json; center battery and steps using the actual tile widths, including spaces. For the arcs, use the matching 00–25 frame (each segment is 4%). The step arc is steps divided by the user goal. Unlit segments remain visible.

Weather art includes the six reference states, plus optional dawn/day and two night variants. Sun color switching can be configured by the watch-face editor if it supports time-based conditions.

This archive is an asset pack, not a compiled or installable watch face. It does not claim compatibility with a specific custom face editor or firmware; actual data-source wiring is editor-dependent. All visible letters and digits are SVG geometry (no text elements or font dependencies). Use the PNG exports directly on the band.
`);
}
main().catch(e=>{console.error(e);process.exit(1);});
