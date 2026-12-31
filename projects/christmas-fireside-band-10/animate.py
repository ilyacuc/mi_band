from math import pi, sin, tau
from pathlib import Path
from random import Random
import json

import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont

HERE=Path(__file__).parent
OUT=HERE
W,H,S=212,520,2
SIZE=(W*S,H*S)
N=72
config=json.loads((HERE/'placement.json').read_text())
fire_x,fire_y,fire_w,fire_h=config['fire']
bg=Image.open(HERE/'background.png').convert('RGB')
if 'crop' in config:
    bg=bg.crop(tuple(config['crop']))
bg=bg.resize(SIZE,Image.Resampling.LANCZOS)
mask=Image.new('L',SIZE)
ImageDraw.Draw(mask).rounded_rectangle((0,0,SIZE[0]-1,SIZE[1]-1),radius=W*S//2,fill=255)
blank=Image.new('RGB',SIZE,(5,4,5))
background=np.asarray(bg).astype(np.float32)
yy,xx=np.mgrid[:SIZE[1],:SIZE[0]].astype(np.float32)/S

def ellipse_field(x,y,rx,ry):
    return np.exp(-((xx-x)/rx)**2-((yy-y)/ry)**2)

font=ImageFont.truetype('/usr/share/fonts/truetype/open-sans/OpenSans-ExtraBold.ttf',68*S)
digits=Image.new('L',(450,165))
dd=ImageDraw.Draw(digits)
dd.text((0,-15),'23:59',font=font,fill=255,stroke_width=0)
digits=digits.crop(digits.getbbox()).resize((179*S,54*S),Image.Resampling.LANCZOS)
digits=digits.filter(ImageFilter.GaussianBlur(.8*S)).point(lambda p: max(0,min(255,(p-42)*1.48)))
text_mask=Image.new('L',SIZE)
text_mask.paste(digits,((W-179)*S//2,config.get('time_top',89)*S))
halo=text_mask.filter(ImageFilter.GaussianBlur(6*S)).point(lambda v:v*.61)
wide_halo=text_mask.filter(ImageFilter.GaussianBlur(12*S)).point(lambda v:v*.30)
type_plate=Image.new('RGBA',SIZE)
for rgb,alpha in [((236,115,41),wide_halo),((255,154,62),halo),((255,226,164),text_mask)]:
    layer=Image.new('RGBA',SIZE,(*rgb,0))
    layer.putalpha(alpha)
    type_plate=Image.alpha_composite(type_plate,layer)

rng=Random(81)
sparks=[(rng.uniform(-1,1),rng.random(),rng.uniform(.4,1),rng.uniform(.48,1.04),
         rng.uniform(0,tau),rng.choice((1,2,3))) for _ in range(25)]
bulbs=[(x,y,rng.uniform(0,tau),rng.choice((1,2,3))) for x,y in config['bulbs']]
flicker_field=(ellipse_field(fire_x,fire_y-18,fire_w*2.7,fire_h*1.35)*.6+
               ellipse_field(fire_x+5,fire_y+11,fire_w*2.4,18)*.4)
fx1=max(0,int((fire_x-fire_w*1.65)*S))
fx2=min(SIZE[0],int((fire_x+fire_w*1.65)*S))
fy1=max(0,int((fire_y-fire_h*1.35)*S))
fy2=min(SIZE[1],int((fire_y+5)*S))
FX=xx[fy1:fy2,fx1:fx2]
FY=yy[fy1:fy2,fx1:fx2]
if 'fire_limits' in config:
    edge_left,edge_right=config['fire_limits']
    border=np.clip(np.minimum(FX-edge_left,edge_right-FX)*.62,0,1.0)
else:
    border=1

# Five rising tongues share a luminous base and separate higher in the opening.
licks=[
    (-.59,.66,.40,-.12,3,.6),(.58,.75,.44,.17,4,1.6),
    (-.27,.91,.47,-.15,5,4.2),(.26,.86,.48,.20,4,2.7),
    (.01,1.12,.54,-.04,3,5.1),
]
gradient=np.array([
    (0,0,0),(139,37,8),(213,69,13),(252,118,22),
    (255,168,45),(255,202,79),(255,228,129),(255,244,187),
],np.float32)

def fire_layer(ph):
    density=np.zeros_like(FX)
    for pos,height,width,lean,rate,p in licks:
        a=ph*rate+p
        span=fire_h*height*(1+.10*sin(a)+.045*sin(ph*9+p))
        y=(fire_y-FY)/span
        q=np.clip(y,0,1)
        bend=fire_w*(lean*q+(.25*np.sin(q*7-a)+.079*np.sin(q*13+a*2))*q)
        x=fire_x+fire_w*pos*(1-.30*q)+bend
        belly=fire_w*width*(.96-.79*q)*(.82+.19*np.sin(q*9-a))
        core=np.clip(1-np.abs(FX-x)/np.maximum(.3,belly),0,1)
        end=np.clip((1-y)*12,0,1)
        foot=np.clip((y+.03)*28,0,1)
        wave=.79+.10*np.sin(q*11+a)+.10*np.cos(FX*.22+q*7-a*2)
        stripe=(core**.53)*end*foot*wave*(1-.24*q)
        density=np.maximum(density,stripe)
    heat=np.clip(density*1.30,0,1)
    heat=np.maximum(heat, np.clip((density-.03)*.9,0,1)*
                    np.clip((fire_y-FY)/fire_h+.46,0,.61))
    rgb=np.stack([np.interp(heat,np.linspace(0,1,len(gradient)),gradient[:,i])
                  for i in range(3)],axis=-1)
    alpha=np.clip(density*3.2,0,.97)*border
    arr=np.concatenate([rgb,alpha[...,None]*255],axis=-1).astype('uint8')
    return Image.fromarray(arr,'RGBA')

def add_light(d,x,y,r,color):
    d.ellipse(((x-r)*S,(y-r)*S,(x+r)*S,(y+r)*S),fill=color)

def render(frame):
    t=frame/N
    ph=t*tau
    flicker=.54+.25*sin(5*ph+.4)+.14*sin(9*ph)+.06*sin(13*ph)
    illumination=(flicker_field*(.66+.48*flicker))[...,None]*np.array((47,22,6))
    sampled=background+illumination
    image=Image.fromarray(sampled.clip(0,255).astype('uint8')).convert('RGBA')
    illumination=Image.new('RGBA',SIZE)
    g=ImageDraw.Draw(illumination)
    for x,y,p,rate in bulbs:
        strength=(.5+.5*sin(ph*rate+p))**2
        add_light(g,x,y,1.2+strength*2.0,(255,160,50,round(16+112*strength)))
    image=Image.alpha_composite(image,illumination.filter(ImageFilter.GaussianBlur(2.6*S)))
    flames=fire_layer(ph)
    backdrop=Image.new('RGBA',SIZE)
    backdrop.paste(flames,(fx1,fy1))
    image=Image.alpha_composite(image,backdrop.filter(ImageFilter.GaussianBlur(2.5*S)))
    image.alpha_composite(flames.filter(ImageFilter.GaussianBlur(.26*S)),(fx1,fy1))
    motes=Image.new('RGBA',SIZE)
    d=ImageDraw.Draw(motes)
    for x,start,r,h,p,rate in sparks:
        q=(t*rate+start)%1
        e=sin(pi*q)**.85
        sx=fire_x+x*fire_w*.79+sin(q*6+p)*q*4
        sy=fire_y-5-q*fire_h*(h+.17)
        if 'fire_limits' in config and not edge_left+1<sx<edge_right-1:
            continue
        add_light(d,sx,sy,r*(1-.40*q)*.9,(255,round(178+37*e),80,round(225*e)))
    image=Image.alpha_composite(image,motes.filter(ImageFilter.GaussianBlur(.95*S)))
    image=Image.alpha_composite(image,motes)
    image=Image.alpha_composite(image,type_plate).convert('RGB')
    return Image.composite(image,blank,mask).resize((W,H),Image.Resampling.LANCZOS)

if __name__=='__main__':
    first=render(0)
    first.save(OUT/'christmas-fireside-still.png')
    frames=[first]+[render(i) for i in range(1,N)]
    sheet=Image.new('RGB',(W*4,H*3))
    for j in range(12):
        sheet.paste(frames[j*6],((j%4)*W,(j//4)*H))
    palette=sheet.quantize(colors=256,method=Image.Quantize.MEDIANCUT)
    indexed=[im.quantize(palette=palette,dither=Image.Dither.FLOYDSTEINBERG) for im in frames]
    indexed[0].save(OUT/'christmas-fireside-band-10.gif', save_all=True, append_images=indexed[1:],
                    duration=70, loop=0, optimize=True, disposal=1)
