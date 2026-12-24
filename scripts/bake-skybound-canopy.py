"""Draw the Skybound spray atlas. Pass the Blender meadow bake as argv[1]."""
import sys
from math import sin, cos, pi, hypot
from pathlib import Path
from random import Random

import numpy as np
from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parents[1] / 'apps/web/train/wildlife/canopy.webp'
rng = Random(4007)
uni = rng.uniform
N = 512
atlas = Image.new('RGBA', (3*N, 2*N))
scale = 2


def color(level, tint=(1, 1, 1)):
    return tuple(max(0, min(255, int(level * c))) for c in tint)


def stroke(x, y, x1, y1, r, tone):
    draw.line((x*scale, y*scale, x1*scale, y1*scale), tone, max(1, round(r*scale)))


def blade(x, y, u, v, w, tone, tint=(1, 1, 1), bow=0):
    # Two faces separated by a thin vein catch light independently.
    d = hypot(u, v) or 1
    ex, ey = -v/d, u/d
    def point(t, side=0):
        b = (side*w + bow) * sin(t*pi)
        return (scale*(x+u*t+ex*b), scale*(y+v*t+ey*b))
    for s in [-1, 1]:
        draw.polygon([point(0), point(.32, s), point(.61, s), point(1), point(.5)],
                     color(tone*(1+s*.105), tint))


def canopy(fine):
    hubs = []
    # Off-centre branching with raised branch tips and sunlit upper tufts.
    for i in range(34 if not fine else 45):
        a = i * 2.39996
        d = 193 * (1-i/49)**.5
        x, y = 256+cos(a)*d*.95, 222+sin(a)*d*.913
        k = uni(.65,1.17)
        hubs.append((x, y, k, uni(-24,24)))
        stroke(256, 495, 253, 332, 6, (86,62,48))
        stroke(253, 332, x, y, 2.8, (105,82,64))
    for x, y, k, bias in sorted(hubs, key=lambda p: -p[1]):
        for i in range(9):
            a = i*2.4 + uni(-.5,.5)
            r = uni(33,72)*k
            cx, cy = x + cos(a)*r, y + sin(a)*r*.88
            stroke(x, y, cx, cy, 1, (143,117,89))
            for j in range(9 if fine else 6):
                f = uni(.25,1.07)
                theta = a + uni(-1.2,1.2) + .24
                size = uni(12,23)*k*(.76 if fine else 1)
                tone = 161+bias+uni(-31,52)-sin(a)*28 + f*24
                blade(x+(cx-x)*f, y+(cy-y)*f, size*cos(theta), size*sin(theta),
                      size*(.19 if fine else .345), tone, (1.0,1.0,uni(.86,1)), uni(-3, 3))


def needles(x, y, a, length, w, value):
    stroke(x,y,x+length*cos(a),y+length*sin(a), w*.12, (120,96,74))
    for i in range(round(length*1.6)):
        d = uni(0,length)
        th = a+uni(-1.3,1.3)
        h = w*uni(.28,1.31)*(1-.59*(d/length)**4)
        blade(x+cos(a)*d,y+sin(a)*d,h*cos(th),h*sin(th),uni(.75,2.5),
              value+uni(-38,39)+38*d/length)


def spruce():
    stroke(256,490,256,31,8,(100,74,56))
    for i in range(22):
        f = i/22
        for side in [-1,1]:
            a = -pi/2 + side*(1.2-f*.51+uni(-.15,.15))
            y = 466-418*f+uni(-8,8)
            r = 212*(1-.75*f)*uni(.72,1.15)
            value = uni(120,169)+f*50
            needles(256, y, a,r,33,value)
            for j in range(6):
                q = (j+1)/7
                needles(256+cos(a)*r*q,y+sin(a)*r*q,a+uni(-.78,.78),
                        r*(1-q)*.57,uni(16,27),value+21)


def meadow(flowers):
    for i in range(136):
        x, y = uni(74,438), uni(438,516)
        h = uni(100,399)*(1-abs(x-256)*.001)
        tint = rng.choice([(.77,.84,.38),(.53,.65,.28),(.83,.75,.35),(.63,.71,.36)])
        blade(x, y,uni(-91,91),-h,uni(2,6),uni(159,252),tint,uni(-35,35))
    for i in range(38 if flowers else 20):
        x, y, dx = uni(103,409), uni(60,346), uni(-59,59)
        stroke(x, y, x+dx, 483, 1.8, (97,117,52))
        if flowers:
            tint = rng.choice([(1,.94,.78), (1,.71,.25), (1,.97,.96), (.69,.59,.99)])
            for j in range(7):
                a = j*2*pi/7
                blade(x,y,17*cos(a),13*sin(a),6,uni(215,275),tint)
            stroke(x-4,y,x+5,y,7,(219,138,39))
        else:
            for j in range(21):
                blade(x, y+j*2, (-1)**j*uni(1,6), -uni(9,16), 2.5, uni(174,251), (1,.87,.49))


def bark():
    # Tiled longitudinal fissures, with finer speckle in the ridges.
    y, x = np.indices((N,N))
    noise = np.random.default_rng(1040)
    def layer(w, h):
        raw = (noise.random((h,w))*255).astype('uint8')
        return np.asarray(Image.fromarray(raw).resize((N,N),Image.Resampling.BICUBIC))/255.
    u = (x+21*layer(14,4)+5*layer(73,23)).astype(int)%N
    f = layer(56,8)[y,u]+layer(174,42)[y,u]*.45
    texture = (86+116*f+29*layer(268,80)+38*layer(511,512)-44*(f<.67)).clip(30,255).astype('uint8')
    return Image.fromarray(texture).convert('RGBA')


for index, painter in enumerate([lambda: canopy(False), lambda: canopy(True), spruce, bark,
                                 lambda: meadow(False), lambda: meadow(True)]):
    slot = Image.new('RGBA', (N*scale,N*scale))
    draw = ImageDraw.Draw(slot)
    tile = painter()
    if index == 4 and len(sys.argv) > 1:
        # Run painter first to keep the seed for the neighbouring flowers.
        slot = Image.open(sys.argv[1]).convert('RGBA')
    if tile is None:
        slot = slot.resize((484,484), Image.Resampling.LANCZOS)
        tile = Image.new('RGBA', (N,N))
        tile.paste(slot,(14,14))
        # Extend opaque colour slightly under the cutout edges to avoid black fringes.
        rgba = np.array(tile)
        rgba[rgba[:,:,3] < 18,:3] = (168,168,151)
        tile = Image.fromarray(rgba)
    atlas.paste(tile, (index%3*N,index//3*N))
atlas.save(OUT, quality=86, method=6, exact=True)
