"""Generate original Dawnwritten opening art. Run from the repo root on macOS.
python3 scripts/dawnwritten-3d/forest_opening.py [--proof]
Uses numpy, opencv-python, Pillow and the project's ffmpeg binary.
"""
import math
import os
import random
import subprocess
import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont

W, H = 1280, 720
dest = Path("src/lib/server/dawnwritten")
fonts = Path("src/lib/server/fonts/inter")
georgia = Path(os.getenv("GEORGIA_DIR", "/System/Library/Fonts/Supplemental"))
Y, X = np.indices((H, W), np.float32)
gold, ivory = "#ffd087", "#fff5db"
cv2.setNumThreads(2)


def ease(u):
    u = min(1, max(0, u))
    return u * u * (3 - 2 * u)


def label(copy, top, size, face, color, delay):
    font = ImageFont.truetype(str(face), size * 2)
    w = int(font.getlength(copy)/2) + 16
    assert w < 570, copy
    im = Image.new('RGBA', (w*2, size*3))
    ImageDraw.Draw(im).text((6, 2), copy, font=font, fill=color, anchor="lt")
    return im.resize((w, size*3//2), Image.Resampling.LANCZOS), top, delay


def type_layers(forest):
    bold = fonts / "Inter-ExtraBold.ttf"
    return [
        label("D A W N W R I T T E N", 104, 20, bold, gold, 0),
        label("The Forest" if forest else "Based on a", 204, 90, georgia/"Georgia.ttf", ivory, 2),
        label("Gate" if forest else "True Story", 303, 106 if forest else 92, georgia/"Georgia Italic.ttf", gold, 7),
        label("KARURA FOREST   /   NAIROBI" if forest else "A  D O C U M E N T A R Y", 470, 21, bold, ivory, 13),
        label("Based on a true story" if forest else "Historical scenes recreated with AI", 538, 27, georgia/"Georgia.ttf", ivory, 18),
        label("AI-assisted 3D reenactment  ·  AI narration" if forest else "AI-generated narration", 587, 20, fonts/"Inter-Medium.ttf", "#e1e4df", 20),
    ]


def titles(image, layers, f):
    draw = ImageDraw.Draw(image)
    x = 89 + round(416 * ease(f/36))
    draw.line((89, 441, x, 441), "#bf9255", 2)
    draw.ellipse((x-4, 437, x+4, 445), gold)
    for im, top, delay in layers:
        a = ease((f-delay)/14)
        image.paste(im, (85, top+round((1-a)*12)), im.getchannel(3).point(lambda n: n*a))


# World units in metres, Y up. Every tree grows from a fixed seed.
def grove(seed, z, xs, base):
    rng = random.Random(seed)
    segments, leaves = [], []
    def branch(x, y, z, length, a, depth):
        dx = math.sin(a)*length
        end = (x+dx, y+math.cos(a)*length, z+length*rng.uniform(-.28,.28))
        segments.append(((x, y, z), end, length*.081, rng.random()))
        if depth > 0:
            for d in (-1, 1):
                branch(*end, length*rng.uniform(.56,.81), a+d*rng.uniform(.27,.98), depth-1)
        else:
            for _ in range(48):
                leaves.append((end[0]+rng.gauss(0,.39), end[1]+rng.gauss(0,.16),
                               end[2]+rng.gauss(0,.24), rng.uniform(.03,.15), rng.random()))
    for x in xs:
        branch(x, 0, z+rng.uniform(-.53,.53), rng.uniform(1.42,2.37), rng.uniform(-.22,.22), 4)
    return segments, np.array(leaves).T, base


woods = [
    grove(53, -10, [-10,-7,-4,-1.2,2.4,6,9], (56,103,100)),
    grove(12, -5, [-6,-3.5,-1.55,2.1,4,6], (24,77,76)),
    grove(6, -2, [-4,-2.36,2.52,4], (8,41,48)),
    grove(24, .78, [-2.82,2.47], (4,21,28))
]
rng = np.random.default_rng(72)
dust = rng.uniform([-5,0,-5,0],[5,4,3.7,1],(510,4)).T
grass = rng.uniform([-4,0,-1],[4,.25,3],(2100,3))
shade = np.clip((X-310)/415, 0, 1)
shade = (shade*shade*(3-2*shade))[:,:,None]
edge = np.clip(1-.6*((Y-335)/430)**2-.15*((X-900)/400)**2,.26,1)[:,:,None]
base = np.array([4,12,22], np.float32)
forest_layers = type_layers(True)


def frame(f):
    t = f/149
    u = .55*ease(t)+.45*t
    yaw = -.28+.37*u
    c, s = math.cos(yaw), math.sin(yaw)
    radius, eye, mid = 7.7-1.97*u, 1.18+.19*u, 344+32*u
    def project(x,y,z):
        k = 985 / (radius-z*c-x*s)
        return 903+k*(x*c-z*s), mid+k*(eye-y), k
    def point(p):
        x,y,_ = project(*p)
        return round(x*2),round(y*2)
    def stroke(a,b,r,col):
        cv2.line(im,point(a),point(b),col,max(1,round(2*r*project(*a)[2])),cv2.LINE_AA)
    def disc(p,r,col):
        cv2.circle(im,point(p),max(1,round(2*r*project(*p)[2])),col,-1,cv2.LINE_AA)
    def panel(coords,col):
        cv2.fillConvexPoly(im,np.array([point(q) for q in coords],np.int32),col,cv2.LINE_AA)

    # Film backlight, with shafts attenuated independently behind each tree line.
    sx,sy,_ = project(.3,4.48,-12)
    beam = np.arctan2(X-sx,Y-sy+224)
    haze = np.exp(-((X-sx)**2+(Y-sy)**2)/93600)
    sky = np.array([12,55,65],np.float32)+haze[:,:,None]*np.array([210,140,56],np.float32)
    im = cv2.resize(sky.astype(np.uint8),(2*W,2*H))
    for level,(segments,leaves,col) in enumerate(woods):
        for a,b,r,light in segments:
            stroke(a,b,r*1.44,col)
            if level>=2:
                x,y,z = a
                d = -1 if x>0 else 1
                stroke((x+d*r*.58,y,z+.034),b,r*.11,(69,83,62))
        x,y,z,r,l = leaves
        px,py,k = project(x+.026*np.sin(z*3+5*t),y+.018*np.sin(x*4+t*5),z)
        mask = (px>360)&(px<1320)&(py>-55)&(py<510)
        tones = [tuple(int(v+delta*h) for v,delta in zip(col,(32,45,12))) for h in (0,.17,.45,.75)]
        for i,j,b,h in zip(px[mask]*2,py[mask]*2,r[mask]*k[mask],l[mask]):
            cv2.ellipse(im,(int(i),int(j)),(max(2,int(2.8*b)),max(1,int(b*1.22))),int(h*140-70),0,360,tones[int(4*h**2)],-1)
        if level == 1:
            im = cv2.GaussianBlur(im,(13,13),4)
        if level == 2:
            shafts = .75+.14*np.cos(beam*37+t)+.09*np.cos(beam*76)+.03*np.sin(beam*141)
            sun = 1.1*np.exp(-((X-sx)**2+(Y-sy)**2)/3300)
            glow = (shafts*haze*.67+sun*.8)[:,:,None]*np.array([255,175,75],np.float32)
            im = cv2.add(im,cv2.resize(np.minimum(glow,255).astype(np.uint8),(2*W,2*H)))
    # The path narrows past the closed fence, towards the vanishing point.
    panel([(-5,0,-12),(5,0,-12),(5,0,4.8),(-5,0,4.8)],(15,40,39))
    panel([(-.42,.004,-12),(.72,.004,-12),(1.45,.004,4.8),(-1.62,.004,4.8)],(45,61,51))
    for x,y,z in grass:
        if abs(x)<1.36:
            stroke((x,.01,z),(x+.085*y,.01,z-.02),.006,(69,76,53))
        else:
            stroke((x,0,z),(x+.07*math.sin(x*13+t),y,z),.012,(44,76,47) if z<1 else (7,31,29))

    # Ground fog deepens with distance. Break the backlight into stripes on the path.
    _,horizon,_ = project(0,0,-12)
    _,feet,_ = project(0,0,0)
    fog = np.exp(-((Y-horizon)/87)**2 - ((X-sx)/245)**2)
    rim = np.clip((Y-feet+20)/90,0,1)
    stripes = np.cos((X-903)/(1+rim*.73)*.17)**6
    reflection = fog* (.84+.16*np.cos(Y*.73)) + rim*(.26+.62*stripes)*np.exp(-((X-905)/162)**2)
    pool = reflection[:,:,None]*np.array([124,91,37],np.float32)
    im = cv2.add(im, cv2.resize(pool.astype(np.uint8),(2*W,2*H)))
    dark,metal,lit=(6,22,27),(118,82,40),(255,193,81)
    for d in (-1,1):
        # Masonry posts with gilded mouldings, caps and finials.
        for y,w,h in [(0,.44,.22),(.22,.34,1.85),(2.07,.4,.12),(2.19,.46,.08)]:
            x = d*1.63
            a,b=x-w/2,x+w/2
            for z in [-w/2,w/2]:
                panel([(a,y,z),(b,y,z),(b,y+h,z),(a,y+h,z)],dark)
            for xx in (a,b):
                panel([(xx,y,-w/2),(xx,y,w/2),(xx,y+h,w/2),(xx,y+h,-w/2)],(21,47,44))
                stroke((xx,y,w/2),(xx,y+h,w/2),.012,lit)
            panel([(a,y+h,-w/2),(b,y+h,-w/2),(b,y+h,w/2),(a,y+h,w/2)],metal)
            stroke((a,y+h,w/2),(b,y+h,w/2),.014,lit)
        disc((x,2.383,0),.115,lit)
        disc((x,2.382,.03),.097,metal)
        x=d*1.86
        for y in (.32,1.44):
            stroke((x,y,-.1),(d*5,y,-.1),.065,dark)
            stroke((x,y+.018,-.06),(d*5,y+.018,-.06),.01,lit)
        for i in range(17):
            x=d*(1.91+i*.16)
            stroke((x,0,-.1),(x,1.57,-.1),.041,dark)
        def arch(x):
            return 1.56+.55*(1+math.cos(abs(x)*math.pi/1.48))*.5
        for i in range(12):
            x = d*(.045+.125*i)
            h=arch(x)
            stroke((x,.09,0),(x,h+.14,0),.037,dark)
            stroke((x-d*.011,.1,.022),(x-d*.011,h+.14,.022),.008,lit)
            panel([(x-.04,h+.1,0),(x,h+.213,0),(x+.04,h+.1,0),(x,h+.05,0)],lit)
            if i<11:
                for y in (.4,h-.165):
                    disc((x+d*.0625,y,0),.058,metal)
                    disc((x+d*.0625,y,.013),.047,dark)
        for offset in (0,-.25,.3,.49):
            for j in range(45):
                x=d*(.032+j*.032)
                x2=x+.032*d
                y,y2=(arch(x)+offset,arch(x2)+offset) if offset<=0 else (offset,offset)
                stroke((x,y,.033),(x2,y2,.033),.059,dark)
            # Trace the continuous rail on top after all joints.
            for j in range(45):
                x=d*(.032+j*.032)
                x2=x+.032*d
                y,y2=(arch(x)+offset,arch(x2)+offset) if offset<=0 else (offset,offset)
                stroke((x,y+.019,.061),(x2,y2+.019,.061),.013,lit)
    # A luminous keyhole at the join between the gates.
    for r,z,col in [(.197,.058,lit),(.175,.085,dark),(.148,.1,metal),(.135,.118,dark)]:
        disc((0,1,z),r,col)
    disc((0,1.031,.275),.044,lit)
    panel([(-.017,1.03,.275),(.017,1.03,.275),(.04,.92,.275),(-.04,.92,.275)],lit)
    rgb=cv2.resize(im,(W,H),interpolation=cv2.INTER_AREA).astype(np.float32)
    x,y,z,l=dust
    px,py,k=project(x+.09*np.sin(t*5+z),y+.39*t,z)
    sparks=np.zeros_like(rgb)
    for i,j,r,m in zip(px,py,k,l):
        if 400<i<1280 and 0<j<720:
            a=(.55+.45*math.sin(m*47+t*9))*m
            cv2.circle(sparks,(round(i),round(j)),max(1,round(r*.007*m)),(398*a,295*a,121*a),-1)
    bloom=np.maximum(rgb-145,0)+sparks
    rgb+=sparks+cv2.GaussianBlur(bloom,(15,15),3)*.79
    rgb+=cv2.resize(cv2.GaussianBlur(cv2.resize(bloom,(320,180)),(25,25),5),(W,H))*.86
    rgb=rgb*edge*shade+base*(1-shade)
    img=Image.fromarray(np.clip(rgb,0,255).astype(np.uint8))
    titles(img,forest_layers,f)
    return img


def main():
    # Transparent lettering and vignette for an episode's own opening footage.
    plate = Image.new("RGBA",(W,H),(4,12,22,0))
    plate.putalpha(Image.fromarray((255-252*shade[:,:,0]).astype(np.uint8)))
    titles(plate,type_layers(False),100)
    plate.save(dest/"title-overlay.png")
    if '--proof' in sys.argv:
        for n in (32,82,133):
            frame(n).save('/tmp/karura-%d.png'%n)
        return
    ff = subprocess.check_output(['node','-p',"require('@ffmpeg-installer/ffmpeg').path"],text=True).strip()
    args = '-v error -y -f rawvideo -pix_fmt rgb24 -s 1280x720 -framerate 25 -i pipe:0 -vf setsar=1,fade=t=in:s=0:n=8,fade=t=out:s=139:n=10 -frames:v 150 -an -c:v libx264 -pix_fmt yuv420p -preset medium -crf 16 -threads 3 -r 25 -g 50 -bf 0 -muxdelay 0 -mpegts_copyts 1 -f mpegts'
    with subprocess.Popen([ff,*args.split(),dest/'karura.mpegts'],stdin=subprocess.PIPE) as enc:
        for n in range(150):
            enc.stdin.write(frame(n).tobytes())
    if enc.returncode:
        raise RuntimeError('Opening encoding failed')


if __name__ == '__main__':
    main()
