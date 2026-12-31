"""Render native Band 10 sprite sequences, clock resources and a matching demo."""
import json
from math import sin, cos, tau, pi
from pathlib import Path
from random import Random

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent
config = json.loads((ROOT / 'placement.json').read_text())
rng = Random(31)
N, MS = 60, 70
S = 3
SIZE = 212, 520
LANCZOS = Image.Resampling.LANCZOS
font = ImageFont.truetype('/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf', 260)
assets = ROOT / 'assets'
assets.mkdir(exist_ok=True)


def save(img, name):
    path = assets / (name + '.png')
    img.convert('RGBA').save(path)
    return path.relative_to(ROOT).as_posix()


def glow(layer, radius, color, gain=1):
    alpha = layer.getchannel('A').filter(ImageFilter.GaussianBlur(radius))
    light = Image.new('RGBA', layer.size, color)
    light.putalpha(alpha.point(lambda v: v * gain))
    return Image.alpha_composite(light, layer)


def ornaments():
    layer = Image.new('RGBA', (212*S, 180*S))
    draw = ImageDraw.Draw(layer)
    for x, y, r in [(52,37,4),(77,51,6),(106,60,12),(135,51,6),(160,37,4)]:
        draw.line((x*S,0,x*S,(y-r)*S), '#bc743c', 2)
        for h in (y-r-6, y-r-12):
            draw.ellipse(((x-1)*S,(h-1)*S,(x+1)*S,(h+1)*S),'#ffd97e')
        points = [(S*(x+r*sin(i*pi/5)*k), S*(y-r*cos(i*pi/5)*k))
                  for i in range(10) for k in [0.46 if i%2 else 1]]
        for i, p in enumerate(points):
            draw.polygon([(x*S,y*S),p,points[i-1]], '#ffdc85' if i%2 else '#ee9634')
    for x,y,r in [(32,60,2),(61,69,1),(94,31,1.5),(120,25,1),(149,68,1.5),(178,55,2)]:
        draw.polygon([(S*(x+r*cos(i*pi/4)*k),S*(y+1.6*r*sin(i*pi/4)*k))
                      for i in range(8) for k in [.25 if i%2 else 1]], '#ffce79')
    return glow(layer, 4*S, '#ff7516', 1.4)


def clock(style, w, h, gap, top, color):
    paths = []
    for i in range(10):
        mask = Image.new('L', (350,350))
        ImageDraw.Draw(mask).text((0,0),str(i),font=font,fill=255)
        mask = mask.crop(mask.getbbox())
        width = round((w-3)*S*min(1,mask.width/126))
        mask = mask.resize((width,h*S),LANCZOS)
        digit = Image.new('RGBA',(w*S,h*S),color)
        alpha = Image.new('L', digit.size)
        alpha.paste(mask, ((w*S-width)//2,0))
        digit.putalpha(alpha)
        paths.append(save(digit.resize((w,h),LANCZOS),style+str(i)))
    dot = Image.new('RGBA',(gap*S,h*S))
    for y in (.32,.72):
        x, cy, r = gap*S/2, y*h*S, gap*S*.27
        ImageDraw.Draw(dot).ellipse((x-r,cy-r,x+r,cy+r),color)
    colon = save(dot.resize((gap,h),LANCZOS),style+'-colon')
    widgets = [dict(id=style+'-colon',type='image',asset=colon,x=106-gap//2,y=top,z=4,allowOverlap=True)]
    for src, dx in zip(['hourHigh','hourLow','minuteHigh','minuteLow'],
                       [-gap//2-2*w,-gap//2-w,gap//2,gap//2+w]):
        widgets.append(dict(id=style+'-'+src, type='number',source=src,digitSet=style,
                            digits=1,x=106+dx,y=top,z=4,leadingZero=True,align='left',allowOverlap=True))
    return dict(digits=paths, minus=save(Image.new("RGBA",(w,h)),style+"-minus")), widgets


def clamp(a):
    return np.clip(a,0,1)


# Only the hearth is updated at full speed. Coordinates refer to the illustration.
box = (12,300,116,404)
x0,y0,x1,y1 = box
Y,X = np.mgrid[y0*S:y1*S,x0*S:x1*S].astype('f')/S
cx,cy,rx,ry = config['fire']
h = cy-Y
u = (X-cx)/rx
# Occlude the flame behind both logs and the tips of the iron grate.
log = np.interp(X,[26,31,35,38,66,70,72,83,86,90,94],
                [375,374,374,383,370,372,376,380,381,374,374])
edge = clamp((log-Y)*1.5)
left,right = config['fire_limits']
edge *= clamp(np.minimum(X-left,right-X)/3)
sparks = [(rng.uniform(-20,21),rng.random(),rng.choice((2,3,4)),rng.uniform(41,68))
          for _ in range(16)]
palette = np.array([[142,20,1],[244,54,1],[255,109,3],[255,167,11],
                    [255,213,50],[255,242,135],[255,254,217]])


def fire(base, t):
    # Advect disturbances upward. Integer temporal frequencies close the loop.
    a = h*.135-5*t
    b = h*.236-8*t
    wind = (3.3*np.sin(a+u)+1.8*np.sin(b-2*u)+2*sin(t*3))*clamp(h/40)
    field = np.full_like(X,-2)
    for i,(dx,height,width,rate) in enumerate([(-19,.58,7,5),(-10,.85,9,4),
            (0,1.05,10,3),(10,.76,8,5),(18,.62,6,4)]):
        phase = i*4.3
        z = h/(ry*height*(1+.14*sin(t*rate+phase)+.09*sin(7*t+2*phase)))
        axis = cx+dx*(1-.38*z)+wind+(2+3*z)*np.sin(a+phase+u)
        d = (X-axis)/width
        heat = 1-z-d*d*.52+.12*np.sin(b+phase+3*u)+.08*np.sin(1.7*a+phase+4*u-t*.5)
        field = np.maximum(field,heat)
    field += .067*np.sin(X*.79+h*.28-9*t+np.sin(b))+.045*np.cos(X*.42-h*.35+11*t)
    alpha = clamp(field*8)*edge
    heat = clamp(field*1.1+.1*np.sin(7*u+a))
    flame = np.stack([np.interp(heat*6,range(7),c) for c in palette.T],-1)
    pulse = .78+.15*sin(t*5)+.1*sin(t*8+.4)+.09*sin(t*3)
    halo = np.exp(-((X-62)/39)**2-((Y-351)/38)**2)*pulse
    halo *= clamp(np.minimum.reduce([X-x0,x1-X,Y-y0,y1-Y])/10)
    rgb = base + (255-base)*halo[...,None]*[.62,.21,.012]
    rgb = rgb*(1-alpha[...,None])+flame*alpha[...,None]
    for dx,start,speed,rise in sparks:
        p = (start+t/tau*speed)%1
        sx = cx+dx+4*sin(9*p+dx)
        sy = cy-rise*p
        spark = np.exp(-((X-sx)/.55)**2-((Y-sy)/1.23)**2)*sin(pi*p)*edge
        rgb += spark[...,None]*[420,260,90]
    return Image.fromarray(np.uint8(np.clip(rgb,0,255))).resize((x1-x0,y1-y0),LANCZOS)


def animation(name, frames, x, y, interval):
    return dict(id=name,type='animation',frames=frames,intervalMs=interval,repeat=0,
                x=x,y=y,z=2,allowOverlap=True)


def render():
    scene = Image.open(ROOT/'background.png').convert('RGBA').resize((212*S,520*S),LANCZOS)
    scene.alpha_composite(ornaments())
    base = np.asarray(scene.convert('RGB').crop(tuple(v*S for v in box)),dtype='f')
    scene = scene.resize(SIZE,LANCZOS)
    face = [dict(id='scene',type='image',asset=save(scene,'scene'),x=0,y=0,z=0,allowOverlap=True)]
    flames = [save(fire(base,tau*i/N),f'fire-{i:02}') for i in range(N)]
    face.append(animation('fire',flames,x0,y0,MS))
    bulbs = [(x,y,rng.random()*tau,rng.choice([1,2,3])) for x,y in config['bulbs']]
    lights = []
    for i in range(15):
        layer = Image.new('RGBA',(212,200))
        for x,y,phase,speed in bulbs:
            v = (.5+.5*sin(phase+tau*i*speed/15))**3
            ImageDraw.Draw(layer).ellipse((x-2,y-191,x+2,y-187),(255,241,150,int(230*v)))
        lights.append(save(glow(layer,3,'#ffb32a',3),'lights-%02d'%i))
    face.append(animation('lights',lights,0,189,4*MS))
    day, time = clock('time',41,53,18,config['time_top'],'#ffe2a5')
    dim, night = clock('dim',26,34,12,243,'#ae8050')
    layout = dict(formatVersion=1,canvas=dict(width=212,height=520,clip='pill'),
                  assets=dict(digitSets=dict(time=day,dim=dim)),
                  normal=dict(background='#000000',widgets=face+time),
                  aod=dict(enabled=True,background='#000000',widgets=night))
    (ROOT/'layout.json').write_text(json.dumps(layout,indent=2)+'\n')
    mask = Image.new('L',SIZE)
    ImageDraw.Draw(mask).rounded_rectangle((0,0,211,519),106,255)
    frames = []
    for i in range(N):
        img = scene.copy()
        for widget in face[1:]:
            path = widget['frames'][i*MS//widget['intervalMs']]
            img.alpha_composite(Image.open(ROOT/path),(widget['x'],widget['y']))
        for widget,n in zip(time,[None,2,3,5,9]):
            path = widget['asset'] if n is None else day['digits'][n]
            img.alpha_composite(Image.open(ROOT/path),(widget['x'],widget['y']))
        frames.append(Image.composite(img.convert('RGB'),Image.new('RGB',SIZE),mask))
    frames[0].save(ROOT/'christmas-fireside-still.png')
    palette_img = frames[0].quantize(256)
    frames = [frame.quantize(palette=palette_img,dither=0) for frame in frames]
    frames[0].save(ROOT/'christmas-fireside-band-10.gif',save_all=True,
                   append_images=frames[1:],duration=MS,loop=0)


if __name__ == '__main__':
    render()
