"""Enterable ground floors, in metres. Run in a clean headless Blender session.
Use the same footprints, elevations, UV density and material names as the LOD kits.
The door has its own pivot at the left jamb. -Y faces the street.
"""
import bpy
import runpy
import sys
from math import pi, tau, sin, cos
from pathlib import Path
from random import Random

ROOT = Path(__file__).resolve().parents[1]
STAGE = ROOT/'.tmp/rooms'
STAGE.mkdir(exist_ok=True, parents=True)
if not bpy.app.background:
    raise RuntimeError('Use --background --factory-startup')
bpy.ops.wm.read_factory_settings(use_empty=True)
sys.path.insert(0, str(ROOT/'scripts'))
from skybound_masonry import (block, beam, rim, turn, panel, polar, barrel, lantern,
                              roadside_inn, export_kit)
east = runpy.run_path(str(ROOT/'scripts/bake-skybound-marches.py'))
circle = east['circle']
palette = dict(east['palette'], Oak='633822', Larch='996139', Walnut='392127',
               Plaster='e6c995', Ink='193556', Garnet='701f2a', Velour='973326',
               Chestnut='79482d', Russet='885232', Celadon='35594c', Cider='bd712d')
rng = Random(407)
sides = (-1, 1)


def sun(x,y,z,r):
    panel('Brass', [(x+r*(1 if i%2==0 else .39)*cos(i*pi/8),
                     z+r*(1 if i%2==0 else .39)*sin(i*pi/8)) for i in range(16)], y-.026,y+.026)
    circle('Brass',(x,y,z),r*.66,.027,.018,n=24)


def door():
    block('Walnut',1,0,.13,2,.115,2.64)
    for i in range(9):
        block('Oak' if i%3 else 'Larch',(i+.5)*2/9,0,.15,.212,.132,2.60)
    for s in sides:
        for x in (.10,1.90):
            block('Walnut',x,s*.074,.13,.18,.055,2.64,cut=.025)
        for z in (.4,2.35):
            block('Iron',1,s*.103,z,1.94,.048,.145,cut=.02)
            for i in range(7):
                block('Brass',.15+i*.283,s*.127,z+.04,.045,.033,.045,cut=.01)
        sun(1,s*.099,1.79,.47)
        block('Iron',1.68,s*.104,1,.16,.09,.31,cut=.04)
        circle('Brass',(1.68,s*.157,1.05),.093,.033,.025,n=12)


def shell(w,d,h,inn):
    # Beam seats, braces, wooden lining and inset leaded lights.
    for j in range(2*round(d)):
        block(rng.choice(('Chestnut','Russet')) if inn else 'Limestone',0,
              (j+.5)*d/(2*round(d))-d/2,.071,w-.3,d/(2*round(d))-.008,.059)
    for s in sides:
        block('Walnut',s*(w/2-.32),0,.12,.11,d-.54,.37)
        u=d/2-.32
        for a in sides:
            x=(w/4+.55)*a
            block('Oak',x,s*u,.12,w/2-1.12,.1,.47)
            block('Brass',x,s*u,.57,w/2-1.11,.13,.041)
            if s<0:
                block('Oak',a*1.1,-d/2+.12,.08,.2,.55,2.74,cut=.045)
        for x in ([-7.9,-5.3,-2.65,2.65,5.3,7.9] if inn else [-3.26,3.26]):
            block('Walnut',x,s*(u-.018),.78,1.3,.13,1.71)
            block('Glass',x,s*(u-.09),.91,1.06,.025,1.44)
            for a in sides:
                for k in range(3):
                    for j in range(4):
                        z=.91+.36*j
                        beam('Brass',(x-.53+.353*(k+int(a<0)),s*(u-.11),z),
                             (x-.53+.353*(k+int(a>0)),s*(u-.11),z+.36),.024)
            block('Larch',x,s*(u-.146),.8,1.42,.26,.12,cut=.046)
            block('Oak',x,s*(u-.146),.88,.06,.08,1.54)
        lantern(s*1.43,-d/2-.32,1.58,.69)
        beam('Iron',(s*1.43,-d/2-.32,2.34),(s*1.43,-d/2,2.49),.05)
    block('Oak',0,-d/2+.1,2.77,2.6,.59,.17,cut=.06)
    block('Brass',0,-d/2+.1,2.82,2.5,.62,.04)
    block('Limestone',0,-d/2-.18,.001,2.4,.77,.122,cut=.1)
    for i in range(-round(w/5),round(w/5)+1):
        x=i*2.21
        block('Oak',x,0,h-.32,.21,d-.29,.29)
        for s in sides:
            if i==0:
                continue
            block('Oak',x,s*(d/2-.36),.11,.22,.23,h-.21)
            beam('Oak',(x,s*(d/2-.35),h-1.01),(x,s*(d/2-1.25),h-.24),.14)
    for j in range(-2,3):
        block('Larch',0,j*1.65,h-.18,w-.29,.12,.12)


def rug(x,y,w,d,cloth):
    block(cloth,x,y,.13,w,d,.011,cut=.06)
    for s in sides:
        for f in (.055,.165):
            block('Honey',x+s*(w/2-f),y,.141,.028,d-.09,.009)
            block('Honey',x,y+s*(d/2-f),.141,w-.09,.027,.009)
    for j in range(-2,3):
        for a in range(4):
            def point(t):
                return (x+w*.19*cos(t*pi/2),y+j*d*.16+d*.075*sin(t*pi/2),.151)
            beam('Amber',point(a),point(a+1),.031,.007)
    for i in range(int(w/.064)):
        for s in sides:
            block('Silk',x-w/2+.03+i*.064,y+s*(d/2+.025),.132,.032,.075,.007)


def candle(x,y,z):
    turn('Brass',x,y,[(.11,z),(.12,z+.036),(.044,z+.08),(.069,z+.153)],8)
    turn('Silk',x,y,[(.043,z+.143),(.048,z+.34)],8)
    turn('Glass',x,y,[(.009,z+.34),(.036,z+.38),(.002,z+.5)],7)


def chandelier(x,y,z,top,r):
    beam('Iron',(x,y,z+.14),(x,y,top),.055)
    rim('Iron',x,y,r,z,.085,.13,16)
    rim('Brass',x,y,r-.014,z+.028,.11,.042,16)
    for i in range(8):
        a=i*tau/8
        u,v,_=polar(x,y,r+.04,a,z)
        candle(u,v,z+.13)
        if i%2==0:
            beam('Brass',(u,v,z+.16),(x,y,top-.18),.033)
            beam('Iron',(u,v,z+.02),(x,y,z+.14),.047)
    lantern(x,y,z-.17,.44)


def board(x,y):
    # Notices mounted on a freestanding trestle.
    block('Walnut',x,y,.85,2.25,.14,1.52,cut=.05)
    for s in sides:
        block('Larch',x+s*1.08,y,.124,.11,.21,2.34,cut=.028)
        block('Oak',x+s*1.08,y,.128,.36,.77,.12,cut=.04)
        block('Brass',x,y,1.59+s*.724,2.27,.18,.054)
    for i in range(5):
        u=x+(i-2)*.39
        z=1.26+.18*cos(i*4)
        block('Silk' if i%2 else 'Pale',u,y-.091,z,.346,.029,.75)
        for j in range(9):
            w=rng.uniform(.125,.26)
            block('Oak',u-.13+w/2,y-.11,z+.59-j*.047,w,.01,.008)
        block('Brass',u,y-.117,z+.67,.039,.04,.041)
        circle('Garnet',(u+.075,y-.121,z+.11),.012,.041,.012,n=8)


def bottle(x,y,z):
    m=rng.choice(('Celadon','Garnet','Ink','Ivy'))
    k=rng.uniform(.71,1.25)
    turn(m,x,y,[(r,z+h*k) for r,h in [(.074,0),(.085,.045),(.082,.238),
                                      (.034,.29),(.032,.373),(.044,.395)]],9)
    rim('Silk',x,y,.076,z+k*.107,.008,.09,9)
    block('Garnet',x,y-.085,z+k*.13,.049,.012,.042,cut=.006)
    turn('Oak',x,y,[(.027,z+k*.394),(.027,z+k*.421)],8)


def tankard(x,y,z):
    turn('Oak',x,y,[(.104,z),(.11,z+.18),(.096,z+.241)],10)
    for h in (.02,.175,.222):
        rim('Brass',x,y,.099,z+h,.015,.018,10)
    circle('Brass',(x+.127,y,z+.127),.057,.021,.02,n=12)
    turn('Cider',x,y,[(.096,z+.24),(.089,z+.247)],10)


def cabinet(x,y,w,books):
    block('Walnut',x,y,.13,w,.42,2.42,cut=.07)
    for s in sides:
        block('Oak',x+s*(w/2-.034),y-.27,.13,.125,.41,2.46,cut=.036)
    for j in range(5):
        z=.22+j*.565
        block('Larch',x,y-.25,z,w+.18,.55,.08,cut=.03)
        if j==4:
            continue
        u=x-w/2+.21
        while u<x+w/2-.24:
            if books:
                h=rng.uniform(.29,.475)
                m=rng.choice(('Garnet','Ink','Oak','Jade'))
                block(m,u,y-.341,z+.08,.114,.31,h,cut=.013)
                for k in (.15,h-.01):
                    block('Brass',u,y-.5,z+k,.11,.015,.022)
                u+=.132
            elif j==0 or j==2 and u>x+.25:
                tankard(u,y-.35,z+.08)
                u+=.374
            elif j==3 and abs(u-x)<1:
                barrel(u+.086,y-.32,z+.08,.38)
                u+=.45
            else:
                bottle(u,y-.37,z+.08)
                u+=rng.uniform(.19,.36)


def desk(x,y,w):
    block('Walnut',x,y,.13,w,.79,1.02,cut=.07)
    for i in range(9):
        u=x+(i-4)*(w-.18)/9
        block('Oak',u,y-.398,.24,(w-.31)/9,.07,.79,cut=.029)
        if abs(i-4)>1:
            block('Walnut',u,y-.435,.311,(w-1.25)/9,.019,.612,cut=.009)
            block('Chestnut',u,y-.451,.354,(w-1.76)/9,.018,.526,cut=.008)
            for s in sides:
                block('Brass',u,y-.462,.59+s*.166,.056,.02,.056,cut=.01)
    for z in (.14,1.01):
        block('Brass',x,y,z,w+.05,.91,.062,cut=.042)
    block('Larch',x,y,1.1,w+.24,1.04,.133,cut=.092)
    sun(x,y-.46,.64,.344)
    for s in sides:
        candle(x+s*(w/2-.23),y,1.233)


def hearth():
    block('Limestone',0,4.12,.13,3.35,1.63,.2,cut=.15)
    block('Walnut',0,4.51,.33,2.4,.53,1.77)
    for s in sides:
        for i in range(5):
            block('Limestone',s*1.19,4.15,.325+i*.288,.48,.99,.279,cut=.062)
        for i in range(8):
            a=i*pi/16
            b=(i+.965)*pi/16
            panel('Limestone',[(s*r*cos(t),1.49+r*.55*sin(t)) for r,t in
                  [(1,a),(1.423,a),(1.423,b),(1,b)]],3.64,4.48)
        candle(s*1.29,3.87,2.422)
    block('Ashlar',0,4.31,2.195,2.73,1.08,.85)
    block('Oak',0,4.07,2.258,3.21,1.19,.164,cut=.07)
    sun(0,3.734,2.636,.237)
    for i in range(7):
        beam('Iron',((i-3)*.27,3.572,.33),((i-3)*.27,3.489,.663),.044)
    block('Iron',0,3.494,.57,1.92,.078,.054)
    for i in range(6):
        beam('Walnut',(-.88,3.76+.09*i,.39),(.81,4.24-.083*i,.44+.053*i),.136)
    for i in range(19):
        block('Glass',rng.uniform(-.7,.7),rng.uniform(3.61,4.12),.336,.072,.065,.073,cut=.02)


def inn():
    roadside_inn(True)
    shell(19.6,10.4,3.1,True)
    rug(0,-.78,2.42,7.25,'Garnet')
    hearth()
    desk(4.8,1.34,5.12)
    tankard(4.08,1.14,1.233)
    tankard(3.62,1.23,1.233)
    turn('Silk',5.29,1.24,[(.145,1.233),(.23,1.272),(.21,1.298)],16)
    for i in range(3):
        east['oval']('Cider',5.17+.119*i,1.25,1.321,.077,.146,.081,n=8)
    cabinet(4.9,4.63,4.45,False)
    board(3.53,-3.34)
    for i in range(3):
        barrel(8.45,1.18+i*1.27,.13,1.06)
        bottle(5.64+.31*i,1.29,1.233)
    for x in (-4.26,4.75):
        chandelier(x,-.04,2.29,2.98,.71)
    # Slatted oak bed, deep mattress and folded cover.
    x=-7.18
    block('Oak',x,3.21,.13,2,2.91,.44,cut=.1)
    block('Silk',x,3.21,.57,1.91,2.85,.26,cut=.12)
    block('Velour',x,2.83,.69,1.95,2.17,.19,cut=.08)
    block('Honey',x,2.24,.88,1.95,.13,.02)
    for s in sides:
        east['oval']('Pale',x+s*.411,4.255,.885,.453,.294,.166)
        block('Honey',x,2.24+s*.137,.88,1.95,.018,.012)
        for j in range(6):
            block('Honey',x+s*(.11+j*.145),2.24,.903,.052,.063,.006,cut=.02)
        for a in sides:
            u,v=x+a,3.21+s*1.4
            turn('Oak',u,v,[(.063,1.1),(.063,2.41),(.13,2.51),(.09,2.62)],10)
            rim('Brass',u,v,.064,2.434,.037,.036,10)
            for j in range(5):
                f=.059*j
                path=[(u-a*f,v,.44),(u-a*f*.42,v,1.36),(u-a*f*1.52,v,2.39)]
                for p,q in zip(path,path[1:]):
                    beam('Garnet' if j%2 else 'Velour',p,q,.063,.092)
            block('Brass',u-a*.057,v,1.3,.293,.16,.065,cut=.031)
        block('Oak',x,3.21+s*1.4,2.374,2.21,.16,.165,cut=.043)
        block('Oak',x+s,3.21,2.374,.16,2.92,.165,cut=.043)
        block('Honey',x,3.21+s*1.4,2.403,2.23,.17,.032)
    for s in sides:
        for a in sides:
            turn('Oak',x+a,3.21+s*1.4,[(.11,.13),(.11,1.04),(.15,1.11),(.025,1.24)],8)
    barrel(-5.39,3.72,.13,.68)
    lantern(-5.39,3.72,.94,.46)
    for x,y in [(-4.26,-.35),(-7.39,-2.76)]:
        turn('Oak',x,y,[(.64,.13),(.69,.2),(.24,.37),(.16,.91),(.61,.99)],10)
        turn('Larch',x,y,[(1,.95),(1.05,1.03),(1.01,1.11)],16)
        candle(x,y,1.11)
        for i in range(4):
            u,v,_=polar(x,y,1.35,i*pi/2,.13)
            turn('Oak',u,v,[(.3,.13),(.12,.28),(.126,.52),(.37,.58),(.37,.68)],9)
            u,v,_=polar(x,y,.72,i*pi/2,1.11)
            turn('Silk',u,v,[(.113,1.11),(.224,1.159),(.21,1.179)],12)
        bottle(x+.41,y+.36,1.11)


def hall():
    east['guild'](True)
    shell(10.8,8,4.19,False)
    rug(0,-1.36,3.24,4.56,'Ink')
    chandelier(0,-.48,2.91,4.07,1.06)
    desk(.05,1.51,4.02)
    board(-3.61,1.61)
    for s in sides:
        cabinet(s*3.55,3.47,2.42,True)
        turn('Limestone',s*4.21,-.22,[(.43,.13),(.43,.42),(.29,.61),(.23,3.46),
                                      (.38,3.63),(.47,3.74),(.47,4.17)],10)
        for z in (.48,3.52,3.68):
            rim('Brass',s*4.21,-.22,.293,z,.122,.064,10)
        for i in range(2):
            barrel(s*(3.18+i*1.037),-2.64,.13,.91)
        for j in range(3):
            block(['Jade','Garnet','Ink'][j],s*1.204,1.41,1.233+j*.083,.45,.33,.082,cut=.04)
            block('Silk',s*1.204,1.404,1.249+j*.083,.435,.339,.041)
    # The guild standard and the open account ledger.
    panel('Ink',[(-1.26,3.87),(1.26,3.87),(1.26,1.52),(0,.73),(-1.26,1.52)],3.33,3.56)
    for s in sides:
        beam('Honey',(s*1.15,3.31,3.87),(s*1.15,3.31,1.59),.046)
        beam('Honey',(s*1.15,3.31,1.59),(0,3.31,.86),.046)
        for j in range(3):
            sun(s*.96,3.284,3.636-.19*j,.067)
        for j in range(6):
            a=.4+j*.27
            beam('Honey',(s*.91*sin(a),3.274,2.59-.91*cos(a)),
                 (s*1.036*sin(a-.091),3.274,2.59-1.036*cos(a-.091)),.043)
        block('Silk',s*.218,1.36,1.234,.414,.557,.071,cut=.02)
        for k in range(7):
            block('Ink',s*.218,1.18+.06*k,1.306,.31,.013,.003)
    sun(0,3.26,2.81,.77)
    circle('Honey',(0,3.27,2.81),.812,.021,.024,n=32)
    turn('Ink',.73,1.36,[(.12,1.233),(.13,1.34),(.077,1.391),(.081,1.429)],10)
    for i in range(12):
        z=1.487+.037*i
        x=.76+.017*i
        for s in sides:
            beam('Silk',(x,1.36,z),(x+.03+s*.083*sin(i*pi/12),1.36,z+.09),.036)
    beam('Brass',(.73,1.36,1.33),(.984,1.36,2),.018)


scene=bpy.context.scene
scene.unit_settings.system='METRIC'
scene.view_settings.view_transform='AgX'
scene.render.engine='CYCLES'
materials=east['common']['craft_materials'](palette)
layouts={'inn':(-12,0),'hall':(9,0),'door':(2,-9)}
audit,_=export_kit(list(layouts),lambda k:globals()[k](),materials,STAGE,ROOT/'apps/web/train')
for obj in scene.objects:
    obj.location=(*layouts[obj.name[4:].split('_')[0]],0)
    obj.select_set(False)
east['common']['studio']()
scene.camera.data.ortho_scale=52
bpy.ops.file.pack_all()
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'assets/Hearths.blend'),compress=True)
print({k:v['triangles'] for k,v in audit.items()})
