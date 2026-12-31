import sharp from '../../.toolkit/node_modules/sharp/lib/index.js';
import {readFileSync,writeFileSync} from 'node:fs';

const width=212, height=520;
const raw={width:400,height:983,channels:3};
const rawSize=400*983*3;
const screen=buf=>sharp(buf,{raw}).extract({left:8,top:5,width:384,height:973})
  .resize(width,height,{fit:'fill'}).raw().toBuffer();
const base=await screen(readFileSync('build/base.rgb'));
const sequence=readFileSync('build/sequence.rgb');
if(sequence.length!==100*rawSize) throw Error('Incomplete frame sequence');
const scene='assets/scene.png';
await sharp(base,{raw:{width,height,channels:3}}).png().toFile(scene);
const normal=[{id:'scene',type:'image',asset:scene,x:0,y:0,z:0,allowOverlap:true}];
const digitSets={};
// Rounded monoline numerals, drawn at the same optical height as the draft.
const paths=[
 'M20 6 C3 6 3 48 20 48 S37 6 20 6 Z',
 'M10 14 L22 6 V48',
 'M8 12 C14 3 32 3 32 17 Q32 25 22 33 L8 47 H33',
 'M9 10 C17 3 32 5 31 16 Q31 26 18 26 C39 25 36 48 20 48 Q13 48 8 44',
 'M27 48 V6 L6 35 H35',
 'M32 7 H11 L9 26 C19 21 33 23 33 35 C33 49 16 51 8 44',
 'M30 9 C16 -1 5 15 7 35 C8 53 33 52 33 35 C33 19 11 19 7 33',
 'M7 7 H33 L14 48',
 'M20 26 C5 26 4 6 20 6 S35 26 20 26 C2 26 3 48 20 48 S38 26 20 26 Z',
 'M10 45 C24 55 35 39 33 19 C32 1 7 2 7 19 C7 35 29 35 33 21'
];
async function clock(id,w,h,gap,y,color) {
 const widgets=[];
 const digits=[];
 for(const [i,d] of [...paths,'M11 27H29','M9 17v.1 M9 37v.1'].entries()){
  const colon=i===11;
  const asset='assets/'+id+'-'+i+'.png';
  const svg='<svg xmlns="http://www.w3.org/2000/svg" width="'+(colon?gap:w)*4+'" height="'+h*4+'" viewBox="0 0 '+(colon?18:40)+' 54"><path fill="none" stroke="'+color+'" stroke-width="9.5" stroke-linecap="round" stroke-linejoin="round" d="'+d+'"/></svg>';
  await sharp(Buffer.from(svg)).resize(colon?gap:w,h).png().toFile(asset);
  if(colon)widgets.push({id:id+'-colon',type:'image',asset,x:106-gap/2,y,z:4,allowOverlap:true});
  else digits.push(asset);
 }
 const minus=digits.pop();
 digitSets[id]={digits,minus};
 for(const [i,source] of ['hourHigh','hourLow','minuteHigh','minuteLow'].entries()){
  widgets.push({id:id+'-'+source,type:'number',source,digitSet:id,digits:1,
   x:106+(i-2)*w+(i<2?-gap:gap)/2,y,z:4,leadingZero:true,align:'left',allowOverlap:true});
 }
 return widgets;
}
const day=await clock('time',41,54,18,75,'#ffe5ae');
const night=await clock('dim',26,35,12,242,'#ac804e');
const animations=[
 ['hearth',0,302,112,160,1],
 ['window',112,159,100,238,1],
 ['mantel',0,220,102,40,4]
].map(([id,x,y,w,h,step])=>({id,x,y,w,h,step,frames:[]}));
for(let n=0;n<100;n++){
 const frame=await screen(sequence.subarray(n*rawSize,(n+1)*rawSize));
 for(const {id,x,y,w,h,step,frames} of animations){
  if(n%step)continue;
  // Only store pixels affected by the moving lights, snow or flames.
  const pixels=Buffer.alloc(w*h*4);
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){
   const k=((y+j)*width+x+i)*3,p=(j*w+i)*4;
   if(Math.max(...[0,1,2].map(c=>Math.abs(base[k+c]-frame[k+c])))<4)continue;
   pixels[p]=frame[k];pixels[p+1]=frame[k+1];pixels[p+2]=frame[k+2];pixels[p+3]=255;
  }
  const file='assets/'+id+'-'+String(n/step).padStart(2,'0')+'.png';
  await sharp(pixels,{raw:{width:w,height:h,channels:4}}).png({palette:true,dither:0,effort:1}).toFile(file);
  frames.push(file);
 }
}
for(const {id,x,y,step,frames} of animations)
 normal.push({id,type:'animation',frames,intervalMs:step*100,repeat:0,x,y,z:2,allowOverlap:true});
normal.push(...day);
const layout={formatVersion:1,canvas:{width,height,clip:'pill'},assets:{digitSets},
 normal:{background:'#000000',widgets:normal},aod:{enabled:true,background:'#000000',widgets:night}};
writeFileSync('layout.json',JSON.stringify(layout,null,2)+'\n');
for(let n=0;n<100;n++){
 const layers=normal.slice(1).map(({asset,frames,intervalMs,digitSet,x,y},i)=>({
  input:asset??frames?.[Math.floor(n*100/intervalMs)]??digitSets[digitSet].digits[Number('2359'[i-4])],
  left:x,top:y
 }));
 const preview=await sharp(scene).composite(layers).png().toBuffer();
 writeFileSync('build/demo-'+n+'.png',preview);
 if(!n)writeFileSync('preview.png',preview);
}
