#!/usr/bin/env python3
"""Deterministically author the Bauhaus watch-face vector asset set and native PNGs."""
from pathlib import Path
import math, json, shutil, subprocess, concurrent.futures
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.boundsPen import BoundsPen
ROOT=Path(__file__).resolve().parents[1]
SVG=ROOT/'svg'; PNG=ROOT/'png'; PREVIEW=ROOT/'preview'
CREAM='#F8EED7'; BLACK='#080808'; RED='#EF2511'; BLUE='#1543CE'; YELLOW='#FFD014'
PALETTE={'ivory':CREAM,'ink':BLACK,'vermilion':RED,'cobalt':BLUE,'yellow':YELLOW}
FONT=TTFont(Path(__file__).with_name('Jost_700Bold.ttf')); GS=FONT.getGlyphSet(); CMAP=FONT.getBestCmap(); HMTX=FONT['hmtx'].metrics
CAP=FONT['OS/2'].sCapHeight
ASSETS={}; RENDERS=[]
def svg(w,h,inner): return f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}">{inner}</svg>\n'
def path(d,c,extras=''): return f'<path d="{d}" fill="{c}" {extras}/>'
def rect(x,y,w,h,c,extra=''): return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="{c}" {extra}/>'
def circle(x,y,r,c,extra=''): return f'<circle cx="{x}" cy="{y}" r="{r}" fill="{c}" {extra}/>'
def ellipse(x,y,rx,ry,c,extra=''): return f'<ellipse cx="{x}" cy="{y}" rx="{rx}" ry="{ry}" fill="{c}" {extra}/>'
def line(d,w=1.5,c=BLACK): return f'<path d="{d}" fill="none" stroke="{c}" stroke-width="{w}" stroke-linecap="square" stroke-linejoin="miter"/>'
def grp(x,y,inner): return f'<g transform="translate({x} {y})">{inner}</g>'
def write_asset(key,w,h,body):
    p=SVG/(key+'.svg'); p.parent.mkdir(parents=True,exist_ok=True); p.write_text(svg(w,h,body),encoding='utf-8');
    dest=PNG/(key+'.png'); dest.parent.mkdir(parents=True,exist_ok=True)
    ASSETS[key]=(w,h,body); RENDERS.append((p,dest,None)); return body

def glyph_outline(ch):
    name=CMAP.get(ord(ch))
    if not name: raise ValueError(f'Unsupported glyph: {ch}')
    p=SVGPathPen(GS); GS[name].draw(p); return p.getCommands(),HMTX[name][0]

def font_text(s,w,h,cap,color=BLACK,tracking=0,align='center',baseline=None):
    items=[glyph_outline(c) for c in s]; scale=cap/CAP; widths=[a*scale for _,a in items]; expected=sum(widths)+tracking*(len(items)-1)
    if expected>w-1:
        scale*= (w-1)/(expected); widths=[a*scale for _,a in items]; expected=sum(widths)+tracking*(len(items)-1)
    x=(w-expected)/2 if align=='center' else (w-expected-0.5 if align=='right' else 0.5)
    baseline=baseline if baseline is not None else (h+cap)/2-0.5
    return ''.join(f'<path fill="{color}" transform="translate({x+sum(widths[:i])+i*tracking:.4f} {baseline:.4f}) scale({scale:.6f} {-scale:.6f})" d="{d}"/>' for i,(d,_) in enumerate(items))

def even(d,c): return path(d,c,'fill-rule="evenodd"')
# Main display glyphs — individually authored vector paths, all on the same cell.
# Holes in the colored rings are true transparent cutouts.
D={}
D['0']=even('M21 7 A20 29 0 1 1 21 65 A20 29 0 1 1 21 7 Z M28 20 A4.7 4.7 0 1 0 28 29.4 A4.7 4.7 0 1 0 28 20 Z',BLACK)
D['1']=path('M2 19 L29 1 H31 V73 H18 V25 H2 Z',BLACK)
D['2']=path('M2 26 A19 25 0 0 1 40 26 L2 26 Z',BLACK)+path('M40 23 C39 40 26 56 14 73 H0 L26 37 L40 23 Z',RED)+rect(13,59,28,14,BLACK)
D['3']=path('M2 1 H22 A18 18 0 0 1 40 19 A18 18 0 0 1 30 35 A20 19 0 0 1 40.5 53 A20 20 0 0 1 20.5 73 H2 V59 H19 A7 7 0 0 0 19 45 H11 V31 H19 A8 8 0 0 0 19 15 H2 Z',BLACK)+path('M30 35 A20 19 0 0 1 40.5 53 A20 20 0 0 1 20.5 73 H2 V59 H19 A7 7 0 0 0 19 45 H11 V35 Z',RED)
D['4']=path('M36 0 L1 50 H27 V73 H40 V50 H42 V37 H40 V0 Z',BLACK)+path('M36 0 L1 50 H13 L36 17 Z',BLACK)
D['5']=path('M6 1 H40 V15 H18 V30 H6 Z',BLACK)+path('M6 30 H21 A20 21.5 0 0 1 21 73 A20 21.5 0 0 1 1 51.5 H15 A6 7 0 0 0 21 59 A6 7 0 0 0 21 45 H6 Z',BLUE)
D['6']=path('M31 1 H13 L1 40 L15 40 L40 1 Z',BLACK)+even('M21 30 A20 21.5 0 1 1 21 73 A20 21.5 0 1 1 21 30 Z M21 43 A7 8.5 0 1 0 21 60 A7 8.5 0 1 0 21 43 Z',BLUE)
D['7']=path('M1 1 H41 V15 H1 Z',BLACK)+path('M25 15 H41 L17 73 H1 Z',YELLOW)+path('M38 15 H41 L17 73 H14 Z',BLACK)
D['8']=even('M21 1 A17.5 17 0 1 1 21 35 A17.5 17 0 1 1 21 1 Z M21 11 A5.5 7 0 1 0 21 25 A5.5 7 0 1 0 21 11 Z',BLUE)+even('M21 33 A20 20 0 1 1 21 73 A20 20 0 1 1 21 33 Z M21 45 A6.5 7.8 0 1 0 21 60.6 A6.5 7.8 0 1 0 21 45 Z',BLACK)
D['9']=path('M11 73 H29 L41 33 L26 33 L2 73 Z',BLACK)+even('M21 1 A20 21.5 0 1 1 21 44 A20 21.5 0 1 1 21 1 Z M21 14 A7 8.5 0 1 0 21 31 A7 8.5 0 1 0 21 14 Z',RED)
for d,body in D.items(): write_asset('time/'+d,42,74,body)
COLON=circle(7,26,5.3,BLACK)+circle(7,46,5.3,BLACK)
write_asset('time/colon',14,74,COLON)

# Supporting outlined glyphs. No system font installation is required to use SVG/PNG.
STYLES={'battery':(18,25,22,BLACK),'temperature':(20,29,25,BLACK),'metrics':(22,32,28,BLACK),'date':(15,25,20,CREAM)}
SPECIAL={'percent':'%','minus':'−','degree':'°','dot':'.','plus':'+'}
for style,(w,h,cap,c) in STYLES.items():
    for char in '0123456789': write_asset(f'{style}/{char}',w,h,font_text(char,w,h,cap,c))
    for name,ch in SPECIAL.items():
        if name=='degree': b=circle(w/2,6,3.8,'none',f'stroke="{c}" stroke-width="2"')
        elif name=='dot': b=circle(w/2,h-5,1.9,c)
        elif name=='minus': b=rect(w/2-5,h/2-1.6,10,3.2,c)
        elif name=='plus': b=rect(w/2-5,h/2-1.5,10,3,c)+rect(w/2-1.5,h/2-5,3,10,c)
        else: b=font_text(ch,w,h,cap,c)
        write_asset(f'{style}/{name}',w,h,b)
for day in ['MON','TUE','WED','THU','FRI','SAT','SUN']:
    write_asset('date/day_'+day,54,25,font_text(day,54,25,20,CREAM,tracking=1))
write_asset('metrics/bpm',44,18,font_text('BPM',44,18,14,BLACK,tracking=0.4))
# Distinctive matching constructivist icons.
heart=path('M16 8 A7.5 7.5 0 0 0 1 8 C1 15 9 23 16 28 V8 Z',RED)+path('M16 8 A7.5 7.5 0 0 1 31 8 C31 15 23 23 16 28 Z',RED)+path('M16 28 V22 L31 10 C30 17 23 23 16 28 Z',YELLOW)
walker=circle(18,5,4.7,BLACK)+path('M12 12 L20 13 L28 17 L24 20 L18 18 L8 32 H0 L12 12 Z',BLACK)+path('M18 22 L24 19 L32 32 H24 Z',BLUE)
write_asset('icons/heart',32,30,heart); write_asset('icons/walk',32,32,walker)

# Battery 10 equal segments (pre-rendered states and reusable atomic elements).
BATCOLS=[RED,RED,RED,RED,YELLOW,YELLOW,YELLOW,BLUE,BLUE,BLUE]
BATPOS=[]
for i in range(10):
    angle=math.radians(207+i*14)
    BATPOS.append([round(106+84*math.cos(angle),3),round(105+84*math.sin(angle),3)])
for i in range(11):
    body=''.join(circle(x,y,6.6,BATCOLS[j] if j<i else 'none',f'stroke="{BLACK}" stroke-width="1.25"') for j,(x,y) in enumerate(BATPOS))
    write_asset(f'battery/arc_{i*10:03d}',212,78,body)
for col,c in [('red',RED),('yellow',YELLOW),('blue',BLUE),('empty','none')]:
    write_asset(f'battery/dot_{col}',16,16,circle(8,8,6.6,c,f'stroke="{BLACK}" stroke-width="1.25"'))
# Step bar 8 blocks; transparent empties.
for i in range(9):
    body=''.join(rect(j*19+0.65,0.65,13.7,13.7,BLUE if j<i else 'none', '' if j<i else f'stroke="{BLACK}" stroke-width="1.25"') for j in range(8))
    write_asset(f'progress/blocks_{i:02d}',148,15,body)
write_asset('progress/filled',15,15,rect(.65,.65,13.7,13.7,BLUE));write_asset('progress/empty',15,15,rect(.65,.65,13.7,13.7,'none',f'stroke="{BLACK}" stroke-width="1.25"'))

# Weather artworks: no text or stand-alone right-side icon. Identical 130×82 placement.
# The partial disk matches the original face's left-hand geometry; rules are a separate top layer.
# Weather bottom y=68 lands on the fixed y=159 grid line (tile begins at y=91).
quarter=lambda c:path('M0 18 A50 50 0 0 1 50 68 H0 Z',c)
secloud=lambda x,y,w,c: path(f'M{x} {y} A{w/2} {w/2} 0 0 1 {x+w} {y} Z',c,f'stroke="{BLACK}" stroke-width="1.6" stroke-linejoin="round"')
star=lambda x,y,r,c:path(f'M{x} {y-r} Q{x+2} {y-2} {x+r} {y} Q{x+2} {y+2} {x} {y+r} Q{x-2} {y+2} {x-r} {y} Q{x-2} {y-2} {x} {y-r} Z',c)
rain=lambda x,y,n,c=BLUE: ''.join(path(f'M{x+i*12+10} {y} h3 L{x+i*12} {y+20} h-3 Z',c) for i in range(n))
cloudblue=quarter(BLUE)+secloud(19,54,49,BLACK)
W={}
W['clear_day']=quarter(RED)
W['partly_cloudy_day']=quarter(YELLOW)+secloud(19,68,58,CREAM)
W['overcast']=quarter(BLUE)+secloud(15,68,61,BLACK)+secloud(44,68,43,CREAM)
W['rain']=quarter(BLUE)+rain(55,24,3)
W['drizzle']=quarter(BLUE)+rain(55,30,2)+circle(83,48,2.1,BLUE)
W['heavy_rain']=quarter(BLUE)+secloud(21,46,56,BLACK)+rain(53,53,4)
W['thunderstorm']=quarter(BLUE)+secloud(15,46,55,BLACK)+path('M77 26 L61 49 H73 L62 70 L91 40 H76 L87 26 Z',YELLOW)+rain(94,47,2)
W['clear_night']=quarter(BLUE)+path('M25 31 A17 17 0 1 0 37 58 A15 15 0 0 1 25 31 Z',CREAM)+star(62,31,5,BLUE)
W['partly_cloudy_night']=quarter(BLUE)+path('M23 27 A15 15 0 1 0 34 49 A13 13 0 0 1 23 27 Z',CREAM)+secloud(29,68,53,CREAM)+star(76,29,4.5,BLUE)
W['snow']=quarter(BLUE)+circle(49,29,3.7,BLUE)+circle(68,39,4.6,'none',f'stroke="{BLACK}" stroke-width="1.5"')+circle(58,55,3.2,BLUE)+circle(87,58,3.2,'none',f'stroke="{BLACK}" stroke-width="1.5"')+circle(94,33,3,BLUE)+circle(104,48,2.7,BLUE)
W['sleet']=quarter(BLUE)+rain(47,30,2)+circle(80,40,4,'none',f'stroke="{BLACK}" stroke-width="1.5"')+circle(95,54,3.4,BLUE)+circle(75,63,3.3,BLUE)
W['hail']=quarter(BLUE)+rect(52,30,7,7,BLUE)+rect(74,38,7,7,'none',f'stroke="{BLACK}" stroke-width="1.5"')+rect(64,53,7,7,BLUE)+rect(91,56,7,7,BLUE)+rect(99,28,7,7,'none',f'stroke="{BLACK}" stroke-width="1.5"')
W['fog']=quarter(BLUE)+path('M17 33 H101 V38 H17 Z M32 47 H115 V52 H32 Z M5 61 H83 V66 H5 Z',CREAM)+line('M47 36 H110 M58 50 H117 M53 64 H96',2.2,BLACK)
W['wind']=quarter(YELLOW)+line('M33 31 H94 Q102 31 102 25 Q102 19 95 19 M42 43 H115 M36 55 H80 Q88 55 88 61 Q88 67 81 67',2.6,BLUE)
W['unknown']=quarter(BLUE)+font_text('?',39,39,32,BLACK)
# keep the fallback sign visible outside the partial disk
W['unknown']=quarter(BLUE)+grp(55,23,font_text('?',39,39,32,BLACK))
for name,body in W.items(): write_asset('weather/'+name,130,82,body)

# Base canvas, decorative grid, and optional combined static layer.
# A distinct upper and lower vertical stroke avoids merging into the main numerals.
base=rect(0,0,212,520,BLACK)+rect(3,3,206,514,CREAM,'rx="103"')+f'<defs><clipPath id="base_clip"><rect x="7" y="7" width="198" height="506" rx="99"/></clipPath></defs><g clip-path="url(#base_clip)">'+rect(4,404,28,116,YELLOW)+ellipse(215,537,112,79,BLUE)+path('M28 285 H201 L182 316 H10 Z',RED)+'</g>'+rect(7,7,198,506,'none',f'rx="99" stroke="{BLACK}" stroke-width="1.15"')
struct=line('M35 79 V186 M46 75 V185 M7 159 H126 M91 175 H184 M35 264 V283 M46 265 V283 M33 319 V472 M33 420 H183',1.45)
write_asset('layers/background',212,520,base);write_asset('layers/structure',212,520,struct)
# Frame order and placements. Date and all number positions are independent of values.
layout={
 'canvas':{'width':212,'height':520,'clip':'pill-shaped display','unit':'pixel'},
 'palette':PALETTE,'zOrder':['layers/background','weather','layers/structure','battery','time','date','metrics','progress'],
 'placements':{
 'background':{'x':0,'y':0,'width':212,'height':520},'structure':{'x':0,'y':0,'width':212,'height':520},
 'weather':{'x':7,'y':91,'width':130,'height':82,'asset':'weather/{condition}'},
 'batteryArc':{'x':0,'y':0,'width':212,'height':78,'asset':'battery/arc_{000..100}'},
 'batteryValue':{'centerX':106,'y':59,'glyphWidth':18,'glyphHeight':25,'suffix':'percent'},
 'temperature':{'rightX':193,'y':113,'glyphWidth':20,'glyphHeight':29,'suffix':'degree'},
 'time':{'y':188,'glyphWidth':42,'glyphHeight':74,'positionsX':[10,54,116,160],'colonX':98,'colonWidth':14},
 'date':{'x':29,'y':288,'glyphWidth':15,'glyphHeight':25,'format':'DD.MM','weekdayX':126,'weekdayWidth':54},
 'heart':{'x':43,'y':328,'width':32,'height':30},'pulseValue':{'rightX':137,'y':325,'glyphWidth':22,'glyphHeight':32},'bpm':{'x':141,'y':338,'width':44,'height':18},
 'walking':{'x':43,'y':365,'width':32,'height':32},'stepValue':{'rightX':195,'y':368,'glyphWidth':22,'glyphHeight':32},
 'stepProgress':{'x':36,'y':428,'width':148,'height':15,'asset':'progress/blocks_{00..08}'}},
 'batteryDotCenters':BATPOS,'batteryBucket':'floor(percent / 10); 100% => 10','stepsBucket':'round(8 * min(steps/goal,1))','exampleGoalSteps':10000,
 'weatherNames':list(W.keys()),'renderingNotes':'Every glyph is a fixed cell, all dynamic values position by cell. Temperature and metrics right-align by computing x = rightX - glyphWidth * length. Battery center-align. Weather draws before structure. PNG files are native 1x RGBA. No firmware mapping assumed.'}
(ROOT/'layout.json').write_text(json.dumps(layout,indent=2,ensure_ascii=False),encoding='utf-8')

def get(k): return ASSETS[k][2]
def run_chars(style,txt,x,y):
    w=STYLES[style][0]; reverse={'%':'percent','−':'minus','-':'minus','°':'degree','.':'dot','+':'plus'}
    return ''.join(grp(x+i*w,y,get(style+'/'+reverse.get(t,t))) for i,t in enumerate(txt))
def state(t,bat,temp,daydate,day,pulse,steps,weather):
    basebody=base+grp(7,91,get('weather/'+weather))+struct
    basebody+=get(f'battery/arc_{(bat//10)*10:03d}')
    b=str(bat)+'%'; basebody+=run_chars('battery',b,106-18*len(b)/2,59)
    tempstr=str(temp)+'°'; basebody+=run_chars('temperature',tempstr,193-20*len(tempstr),113)
    parts=t.replace(':',''); basebody+=''.join(grp(x,188,get('time/'+d)) for x,d in zip([10,54,116,160],parts))+grp(98,188,COLON)
    basebody+=run_chars('date',daydate,29,288)+grp(126,288,get('date/day_'+day))
    basebody+=grp(43,328,heart)+run_chars('metrics',str(pulse),137-22*len(str(pulse)),325)+grp(141,338,get('metrics/bpm'))
    basebody+=grp(43,365,walker)+run_chars('metrics',str(steps),195-22*len(str(steps)),368)
    n=min(8,round(8*steps/10000)); basebody+=grp(36,428,get(f'progress/blocks_{n:02d}'))
    return basebody
states=[('10:24',90,23,'17.12','THU',72,8420,'clear_day'),('12:08',60,14,'17.12','THU',68,5160,'partly_cloudy_day'),('16:42',40,8,'17.12','THU',85,9640,'rain'),('22:16',20,3,'17.12','THU',62,12040,'clear_night'),('07:05',10,-2,'18.12','FRI',65,240,'snow')]
# Avoid duplicated clipPath IDs in the multi-face preview.
PREVIEW.mkdir(exist_ok=True)
for s in states:
    write_asset('examples/'+s[-1],212,520,state(*s))
face_sheet=rect(0,0,1180,560,'#161616')
for i,s in enumerate(states):
    st=state(*s).replace('base_clip',f'base_clip_{i}')
    face_sheet+=grp(20+i*234,20,st)
(PREVIEW/'states.svg').write_text(svg(1180,560,face_sheet),encoding='utf-8');RENDERS.append((PREVIEW/'states.svg',PREVIEW/'states.png',2))
# Asset overview uses label text in preview only, not production files.
body=rect(0,0,1000,820,CREAM)+f'<text x="28" y="40" font-family="Jost, sans-serif" font-size="25" font-weight="bold" fill="{BLACK}">TIME GLYPHS / WEATHER ARTWORK / INDICATORS</text>'
for i,d in enumerate('0123456789'):
    x=33+i*94; body+=grp(x,64,D[d])+f'<text x="{x+21}" y="155" text-anchor="middle" font-family="sans-serif" font-size="12" fill="{BLACK}">{d}</text>'
body+=line('M26 176 H974',1.3)
for i,(name,weather) in enumerate(W.items()):
    x=29+(i%5)*195; y=190+(i//5)*120
    body+=rect(x,y,162,94,CREAM,f'stroke="{BLACK}" stroke-width="0.7"')+grp(x+11,y+4,weather)+f'<text x="{x+81}" y="{y+109}" text-anchor="middle" font-family="sans-serif" font-size="12" fill="{BLACK}">{name.replace("_"," ")}</text>'
body+=line('M26 560 H974',1.3)+grp(37,595,heart)+grp(100,594,walker)+grp(185,587,get('battery/arc_090'))+grp(445,619,get('progress/blocks_07'))+grp(660,598,get('time/colon'))
body+=f'<text x="28" y="711" font-family="sans-serif" font-size="15" fill="{BLACK}">Fixed 10-dot battery arc · eight-cell steps strip · geometric icons · outlined Jost supporting lettering</text>'
body+=grp(30,742,run_chars('metrics','0123456789',0,0))+grp(302,745,run_chars('battery','90%',0,0))+grp(420,742,run_chars('temperature','−2°',0,0))+rect(548,738,165,36,RED)+grp(553,742,run_chars('date','17.12',0,0))+grp(645,742,get('date/day_THU'))
(PREVIEW/'assets.svg').write_text(svg(1000,820,body),encoding='utf-8'); RENDERS.append((PREVIEW/'assets.svg',PREVIEW/'assets.png',1.5))

def render(record):
    source,dest,scale=record; args=['inkscape',str(source),'--export-type=png',f'--export-filename={dest}']
    if scale: args.append(f'--export-dpi={96*scale}')
    subprocess.run(args,check=True,stdout=subprocess.DEVNULL,stderr=subprocess.PIPE)
if __name__=='__main__':
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool: list(pool.map(render,RENDERS))
    print(f'Generated {len(ASSETS)} SVG/PNG asset pairs and 2 overviews.')
