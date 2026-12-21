"""Blender 5.1. Run from a background instance. All modules are in metres.
Local -Y faces the visitor. The armillary and the sails have independent pivots.
"""
import bpy
import sys
import random
from pathlib import Path
from math import pi, tau, sin, cos
from mathutils import Vector, Matrix

ROOT = Path(__file__).resolve().parents[1]
STAGE = ROOT/'.tmp/saints'
STAGE.mkdir(parents=True, exist_ok=True)
if str(ROOT/'scripts') not in sys.path:
    sys.path.insert(0, str(ROOT/'scripts'))
from skybound_masonry import (sweep, panel, block, beam, polar, turn,
                              rim, lantern, canopy, barrel, span, export_kit)

palette = dict(Ashlar='9f927c', Limestone='e8ddbe', Slate='143b58', Clay='944323',
               Pale='f2e4c3', Jade='19756a', Azure='126390', Brass='ffc252',
               Iron='433739', Glass='ffca74', Walnut='643623', Oak='a16539',
               Larch='c99252', Moss='54803d', Sage='7c8f42', Honey='f6a227',
               Amber='c57417', Dawn='ffdc61', Silk='ffe6b5', Wine='a22835')
layout = dict(abbey=(-86,47), orrery=(0,47), sphere=(0,47), tree=(86,47),
              temple=(-86,-40), memorial=(0,-40), mill=(86,-40), vanes=(86,-40),
              viaduct=(38,0), waystone=(62,-7))
pivots = dict(sphere=(0,0,22.4), vanes=(0,-5.65,15.8))
sides = (-1,1)


def craft_materials(palette=palette):
    materials={}
    for name, color in palette.items():
        m=bpy.data.materials.new(name)
        p=m.node_tree.nodes['Principled BSDF']
        m.diffuse_color=tuple((v/255)**2.2 for v in bytes.fromhex(color))+(1,)
        p.inputs['Base Color'].default_value=m.diffuse_color
        p.inputs['Metallic'].default_value=1 if name in ('Iron','Brass') else 0
        p.inputs['Roughness'].default_value={'Brass':.29,'Iron':.47,'Glass':.22}.get(name,.82)
        if name=='Glass':
            p.inputs['Emission Color'].default_value=m.diffuse_color
            p.inputs['Emission Strength'].default_value=.8
        materials[name]=m
    return materials


def studio():
    scene=bpy.context.scene
    scene.unit_settings.system='METRIC'
    scene.world=bpy.data.worlds.new('Dawn')
    scene.world.color=(.68,.80,.96)
    sun=bpy.data.objects.new('Winter light',bpy.data.lights.new('Key','SUN'))
    sun.rotation_euler=(.81,.55,-.23)
    sun.data.energy=3.3
    sun.data.angle=.14
    scene.collection.objects.link(sun)
    cam=bpy.data.objects.new('Gallery',bpy.data.cameras.new('Review'))
    cam.location=(70,-410,215)
    cam.rotation_euler=(Vector((0,0,14))-cam.location).to_track_quat('-Z','Y').to_euler()
    cam.data.type='ORTHO'
    cam.data.ortho_scale=274
    scene.camera=cam
    scene.collection.objects.link(cam)
    scene.render.engine='CYCLES'
    scene.cycles.samples=3
    scene.cycles.use_denoising=True
    scene.render.resolution_x=1440
    scene.render.resolution_y=732
    scene.render.resolution_percentage=100
    scene.render.filepath=str(STAGE/'review.png')
    scene.render.image_settings.file_format='PNG'


def bake():
    if not bpy.app.background:
        raise RuntimeError('Use Blender in background mode')
    original=bpy.context.window.scene
    owned=set(bpy.data.user_map())
    scene=bpy.data.scenes.new('圣辉王国 · 六境')
    bpy.context.window.scene=scene
    try:
        materials=craft_materials()
        audit,_=export_kit(list(layout), build, materials, STAGE, ROOT/'apps/web/train')
        for obj in scene.objects:
            key=obj.name[4:].split('_')[0]
            x,y=layout[key]
            obj.location=Vector((x,y,0))+Vector(pivots.get(key,(0,0,0)))
            obj.select_set(False)
        studio()
        bpy.context.view_layer.update()
        for image in set(bpy.data.images)-owned:
            if image.source=='FILE' and image.filepath and not image.packed_file:
                image.pack()
        bpy.data.libraries.write(str(ROOT/'assets/Saintlight.blend'),{scene},compress=True)
        if globals().get('preview',False):
            bpy.ops.render.render(write_still=True,scene=scene.name)
        return {name:row['triangles'] for name,row in audit.items()}
    finally:
        bpy.context.window.scene=original
        bpy.data.batch_remove(ids=list(set(bpy.data.user_map())-owned))


def circle(mat,center,r,width,depth,angle=0,tilt=0,fine=False,n=48):
    rotation=Matrix.Rotation(angle,3,'Z') @ Matrix.Rotation(tilt,3,'X')
    rings=[]
    for i in range(n):
        a=tau*i/n
        rings.append([Vector(center)+rotation@Vector((u*cos(a),v,u*sin(a)))
                      for u,v in [(r,-depth),(r+width,-depth),(r+width,depth),(r,depth)]])
    sweep(mat,rings,fine,True)


def orb(mat,x,y,z,r,fine=False,n=12):
    turn(mat,x,y,[(r*cos(a),z+r*sin(a)) for a in [-1.52,-1.13,-.61,0,.61,1.13,1.52]],n,fine)


def rose(x,y,z,r):
    panel('Azure',[(x+r*cos(i*tau/32),z+r*sin(i*tau/32)) for i in range(32)],y,y+.46)
    circle('Pale',(x,y,z),r,.15*r,.23)
    circle('Brass',(x,y-.07,z),r*.89,.07*r,.16)
    circle('Brass',(x,y-.21,z),r*.27,.055*r,.08)
    for i in range(12):
        a=i*pi/6
        c,s=cos(a),sin(a)
        beam('Brass',(x,y-.13,z),(x+r*c,y-.13,z+r*s),.038*r,fine=True)
        circle('Pale',(x+r*c*.64,y-.13,z+r*s*.64),r*.135,r*.028,.07,fine=True,n=12)
        panel('Glass',[(x+r*(c*u-s*v),z+r*(s*u+c*v))
               for u,v in [(.29,0),(.47,.075),(.67,0),(.47,-.075)]],y-.15,y-.03,True)
    orb('Glass',x,y-.22,z,.18*r)


def pillar(x,y,z,h,r,mat='Limestone',detail=True):
    turn(mat,x,y,[(r*1.46,z),(r*1.46,z+.34),(r,z+.72),(r*.83,z+h-.85),
                  (r*1.42,z+h-.41),(r*1.49,z+h)],10)
    for dh in (.42,h-.74):
        rim('Brass',x,y,r*.88,z+dh,.44*r,.16,10,True)
    if detail:
        for i in range(6):
            a=i*tau/6
            beam('Pale',polar(x,y,.95*r,a,z+.69),polar(x,y,.79*r,a,z+h-.72),r*.19,fine=True)


def ogive(x,y,z,w,h,mat='Azure',fine=False):
    pts=[(x-w,z),(x-w,z+h-w*1.5),(x-.82*w,z+h-.84*w),(x,z+h),
         (x+.82*w,z+h-.84*w),(x+w,z+h-w*1.5),(x+w,z)]
    panel(mat,pts,y-.07,y+.27,fine)
    for (a,b),(c,d) in zip(pts,pts[1:]):
        beam('Pale',(a,y-.18,b),(c,y-.18,d),.24*w,.24*w,fine)
    beam('Brass',(x,y-.14,z),(x,y-.14,z+h),.09*w,fine=True)
    block('Ashlar',x,y,z-.25,w*2.6,.89,.31,fine,cut=.08)
    for u in sides:
        beam('Brass',(x+u*w*.68,y-.13,z+h-w*1.8),(x,y-.13,z+h-w*.96),.081*w,fine=True)
        block('Glass',x+u*w*.48,y-.115,z+.32,.19*w,.062,h-1.7*w,True)


def pennon(x,y,z,h):
    turn('Brass',x,y,[(.16,z),(.13,z+h),(.28,z+h+.22),(.02,z+h+.88)],8)
    beam('Brass',(x-1.42,y,z+h-.31),(x+1.42,y,z+h-.31),.15)
    panel('Jade',[(x-1.18,z+h-.36),(x+1.18,z+h-.36),(x+1.18,z+h-4.51),
                  (x,z+h-5.8),(x-1.18,z+h-4.51)],y-.12,y-.03)
    circle('Brass',(x,y-.16,z+h-2.37),.61,.1,.055,n=16)
    for sign in sides:
        beam('Brass',(x+sign*1.04,y-.17,z+h-.38),(x+sign*1.04,y-.17,z+h-4.54),.071,fine=True)
    panel('Silk',[(x,z+h-.99),(x+.32,z+h-2.3),(x,z+h-4.13),(x-.32,z+h-2.3)],y-.25,y-.2,True)


def abbey():
    # Raised nave, stepped aisles, polygonal apse and open bell towers.
    block('Ashlar',0,0,-4.5,34,27,5,cut=2)
    block('Limestone',0,0,.38,32.9,26.2,.68,cut=1.65)
    block('Limestone',0,0,1,14,24,18.5,cut=.44)
    panel('Limestone',[(-7,19),(0,28),(7,19)],-12,12)
    for s in sides:
        sweep('Slate',[[(s*x,y,z) for x,z in [(0,28.6),(7.98,18.8),(7.74,18.22),(0,27.87)]]
                       for y in (-12.8,12.7)])
        beam('Brass',(s*7.9,-12.76,18.7),(0,-12.76,28.54),.31)
        block('Limestone',s*10.5,1,1,7.8,20,8)
        sweep('Slate',[[(s*x,y,z) for x,z in [(6.8,14.5),(15.23,9.2),(15.23,8.54),(6.8,13.8)]]
                       for y in (-9.5,11.59)])
        for y in (-5,-.6,3.8,8.2):
            block('Ashlar',s*15.22,y,1,1.91,1.54,10.3,cut=.3)
            beam('Limestone',(s*15.2,y,10.4),(s*6.9,y,17.3),1.31,.91)
            beam('Brass',(s*15.2,y,11.1),(s*6.9,y,18),1.17,.12,True)
            canopy(s*15.22,y,11.36,1.54,4.43,6)
            for u in (-.56,.56):
                block('Azure',s*7.02,y+1.91+u,14.5,.23,.76,3.5)
                block('Glass',s*7.17,y+1.91+u,14.9,.13,.16,2.82,True)
                block('Azure',s*14.4,y+1.91+u,2.4,.28,.84,5)
                block('Brass',s*14.56,y+1.91+u,2.4,.08,.1,5,True)
        x=s*10
        block('Limestone',x,-9,.9,6.8,7.8,23.2,cut=.48)
        for u in sides:
            pillar(x+u*2.94,-12.76,1,22.9,.46)
        for h in (5,14.3,23.3):
            block('Ashlar',x,-9,h,7.34,8.3,.67,cut=.51)
            block('Brass',x,-9,h+.48,7.55,8.42,.18,cut=.51)
        ogive(x,-12.98,6.6,1.13,6.45)
        ogive(x,-12.98,15.71,1.42,6.4)
        for i in range(8):
            a=tau*i/8+pi/8
            pillar(*polar(x,-9,2.87,a,23.92),5.38,.34,detail=False)
        turn('Brass',x,-9,[(1.22,25.28),(.92,25.82),(.65,27.5),(.1,29.1)],12)
        canopy(x,-9,29.3,4.34,13.6)
        for u in sides:
            turn('Limestone',x+u*2.8,-12.15,[(.51,23.7),(.4,26.6)],6)
            canopy(x+u*2.8,-12.15,26.5,.69,2.31,6)
        pennon(s*5.4,-13.85,0,10.4)
        for i in range(3):
            lantern(s*(6.8+i*3.1),-13.13,.51,1.25,True)
    beam('Brass',(0,-13,28.6),(0,13,28.6),.38)
    turn('Limestone',0,7,[(7.25,1),(7.24,24),(6.1,27),(6.1,32.8)],12)
    for i in range(12):
        a=i*pi/6
        pillar(*polar(0,7,6.17,a,26.33),6.25,.41,detail=False)
    canopy(0,7,32.6,7.6,18,12)
    for z in (26.08,31.9):
        rim('Brass',0,7,5.9,z,.66,.52,12,False)
    ogive(0,-12.1,1,2.82,8.72,'Walnut')
    for i in range(3):
        for s in sides:
            pillar(s*(3.19+i*.55),-12.44-i*.41,1,5.42,.26)
            beam('Pale',(s*(3.2+i*.56),-12.44-i*.41,6.3),(0,-12.44-i*.41,10+.32*i),.51)
    rose(0,-12.38,15.8,3.85)
    ogive(0,-12.12,21.13,1.18,4.18,'Glass',True)
    for i in range(6):
        block('Ashlar',0,-15.89+i*.5,-.4,9.7,.62,.58+i*.17,cut=.08)


def orrery():
    for mat,profile in [('Ashlar',[(12.6,-3),(12.6,1),(11.4,1.7),(10,4.3)]),
                        ('Limestone',[(10.3,4),(10.3,5.1),(7.6,6.1),(7.2,10.5)]),
                        ('Jade',[(8.44,10.4),(7.6,11.99),(5.53,13.6),(3.21,14.21)])]:
        turn(mat,0,0,profile,20)
    for h,r in [(1.17,12),(4.62,10.1),(10.26,7.02),(13.82,4.03)]:
        rim('Brass',0,0,r,h,.65,.44,20,False)
    for i in range(20):
        a=tau*i/20
        pillar(*polar(0,0,8.3,a,4.88),5.8,.45,detail=False)
        beam('Brass',polar(0,0,8.44,a,10.4),polar(0,0,5.5,a,13.7),.14,fine=True)
        beam('Brass',polar(0,0,5.51,a,13.7),polar(0,0,2.3,a,14.34),.14,fine=True)
        beam('Azure',polar(0,0,7.52,a+.16,5.61),polar(0,0,7.36,a+.16,10.04),1,.3)
        if i%2==0:
            lantern(*polar(0,0,11.45,a,1.55),1.36,True)
    for s in sides:
        x=s*10.2
        turn('Limestone',x,0,[(2.04,0),(1.84,9),(1.43,10),(1.05,21.95),(1.33,22.4)],8)
        for z in (10,20.7,22):
            rim('Brass',x,0,1,z,.51,.36,8,False)
        orb('Glass',x,0,22.83,1.16)
        turn('Brass',x,0,[(.74,23.32),(.07,27)],8)
    block('Ashlar',0,-10.86,-.32,4.44,3.16,4.91,cut=.32)
    ogive(0,-12.52,.21,1.57,4.56,'Walnut')


def sphere():
    for r,a,t in [(9.41,0,0),(8.92,pi/2,.13),(9.82,.2,1.18),(6.92,1,-.85),(5,0,.7)]:
        circle('Brass',(0,0,0),r,.37,.23,a,t,n=64)
    for i in range(48):
        a=tau*i/48
        def tick(r):
            return (r*cos(a),0,r*sin(a))
        beam('Brass',tick(9.52),tick(8.41 if i%4==0 else 8.98),.16,fine=True)
        if i%4==0:
            orb('Glass',*tick(9.59),.33,True,8)
    beam('Brass',(-7.3,0,-7.3),(7.3,0,7.3),.26)
    orb('Glass',0,0,0,2.28,n=24)
    for i in range(12):
        a=i*tau/12
        beam('Brass',(2*cos(a),0,2*sin(a)),(3.8*cos(a),0,3.8*sin(a)),.27)
    for a in (.94,4.5):
        orb('Azure',5*cos(a),-5*sin(a)*sin(.7),5*sin(a)*cos(.7),.72)


def branch(path,radii,mat='Walnut',n=8,fine=False):
    rings=[]
    u=Vector((1,.03,0))
    for i,(p,r) in enumerate(zip(path,radii)):
        axis=(Vector(path[min(i+1,len(path)-1)])-Vector(path[max(i-1,0)])).normalized()
        v=axis.cross(u).normalized()
        u=v.cross(axis).normalized()
        rings.append([Vector(p)+r*(1+.12*sin(17*k+i))*(cos(k*tau/n)*u+sin(k*tau/n)*v)
                      for k in range(n)])
    sweep(mat,rings,fine)


def foliage(rand,center,r,mat,detail=False):
    x,y,z=center
    n=7 if not detail else 5
    offset=rand.random()
    rings=[]
    for j,(h,s) in enumerate([(-.56,.36),(-.12,.98),(.31,.73),(.54,.32)]):
        rings.append([polar(x,y,r*s*rand.uniform(.75,1.21),offset+(i+.19*j)*tau/n,
                            z+r*(h+rand.uniform(-.1,.1))) for i in range(n)])
    sweep(mat,rings,detail)


def tree():
    rand=random.Random(8352)
    trunk=[(0,0,-2),(-.8,.22,2),(.66,1,6),(1.7,.8,11),(-1,-.42,17),
           (-1.41,.14,22),(1.2,-.3,27),(2,1,33),(-1,0,39)]
    radii=[6.1,4.2,2.73,3,2.44,1.96,1.33,.84,.32]
    branch(trunk,radii,n=16)
    for i in range(13):
        a=i*tau/13
        path=[polar(0,0,rand.uniform(7,10),a-.28,-.8),polar(0,0,6,a,.75)]
        for j in range(1,6):
            x,y,z=trunk[j]
            path.append(polar(x,y,radii[j]*.86,a+.23*j,z))
        branch(path,[.31,.93,1.28,1,.79,.5,.28],'Oak' if i%3 else 'Walnut')
        if i%2:
            branch([polar(0,0,13,a,-.42),polar(0,0,7,a+.32,.66),path[2],path[3]],
                   [.14,.33,.43,.22],'Brass',6,True)
    for i in range(21):
        a=i*2.399
        level=3+i//5
        x,y,z=trunk[level]
        size=(23-i*.53)*rand.uniform(.82,1.16)
        h=z+rand.uniform(5,11)
        start=polar(x,y,size*.25,a+.28,z+3.3)
        joint=polar(x,y,size*.56,a+.15,h-2.9)
        tip=polar(x,y,size,a-.16,h+1.4)
        branch([(x,y,z-.6),start,joint,polar(x,y,size*.86,a-.04,h-1.3),tip],
               [1.77,1.38,.94,.53,.18])
        for k in (-1,0,1):
            b=a+k*.4
            end=polar(x,y,size*(1-.19*abs(k)),b,h+rand.uniform(.2,4.8))
            branch([joint,polar(x,y,size*.75,b,h-.15),end],[.74,.44,.13],'Oak')
            r=rand.uniform(3.55,6.6)
            foliage(rand,end,r,rand.choice(['Honey','Amber','Honey']))
            for j in range(7):
                u=j*tau/7
                bud=polar(*end[:2],.78*r,u,end[2]+rand.uniform(-.48,.44)*r)
                foliage(rand,bud,r*rand.uniform(.39,.63),'Dawn' if bud[2]>end[2] else 'Honey')
                for f in range(1):
                    edge=polar(*bud[:2],r*.35,u+f*1.3,bud[2]+rand.uniform(-.19,.19)*r)
                    foliage(rand,edge,rand.uniform(.48,1.23),rand.choice(['Honey','Dawn','Amber']),True)
            if k and i%2==0:
                u,v,w=end
                length=rand.uniform(4,10)
                beam('Brass',end,(u,v,w-length),.062,fine=True)
                lantern(u,v,w-length-1.03,1.12,True)
    for i in range(12):
        a=i*pi/6
        if sin(a)<-.7:
            continue
        x,y,_=polar(0,0,13.25,a,0)
        pillar(x,y,-.5,2.42,.52)
        lantern(x,y,1.91,1.24,False)


def ivy(x,y,h,rng):
    for i in range(5):
        z=h+.12
        u=x+rng.uniform(-1,1)
        for j in range(rng.randint(3,12)):
            v=u+rng.uniform(-.26,.26)
            beam('Moss',(u,y,z),(v,y,z-.64),.09,fine=True)
            foliage(rng,(u,y-.05,z),rng.uniform(.18,.58),rng.choice(['Sage','Moss']),True)
            z-=.59
            u=v


def temple():
    rng=random.Random(438)
    # Individual voussoirs stop at the fracture on the west arch.
    for y,r in [(-8,9.5),(6,8.54)]:
        for side in sides:
            pillar(side*r,y,-2,14.1,1.61,'Ashlar')
            for i in range(10 if y>0 else 3 if side<0 else 4):
                a=i*pi/20
                b=a+pi/20-.005
                panel('Limestone' if i%3 else 'Ashlar',
                      [(side*u*cos(t),12+u*sin(t)) for u,t in
                       [(r-1.39,a),(r+1.38,a),(r+1.38,b),(r-1.39,b)]],y-1.44,y+1.44)
                beam('Brass',(side*(r-1.44)*cos(a),y-1.47,12+(r-1.44)*sin(a)),
                     (side*(r-1.44)*cos(b),y-1.47,12+(r-1.44)*sin(b)),.22,fine=True)
            ivy(side*r,y-1.46,12,rng)
            if y<0:
                ivy(side*r*.92,y-1.55,15,rng)
    for side in sides:
        for i,h in enumerate(([5,9,16,7,3] if side<0 else [11,4,6,13,8])):
            x,y=side*14.1,-12+i*6
            pillar(x,y,-2,h+2,1.35,'Ashlar')
            block('Limestone',x,y,h-.17,3.93,3.6,.67,cut=.27)
            foliage(rng,(x,y,h+.64),2.14,'Moss')
            ivy(x,y-1.89,h+.59,rng)
            for j in range(3):
                block('Ashlar',x+rng.uniform(-3,1),y+rng.uniform(-2,2),-.53,
                      rng.uniform(1,2.3),rng.uniform(.85,2),rng.uniform(.86,1.78),True,.21)
        beam('Ashlar',(side*9,1,.95),(side*4,-4,.82),1.89,2.12)
        turn('Limestone',side*4,9,[(1.28,-1),(1.28,.66),(.6,1),(.4,5.7)],8)
        orb('Glass',side*4,9,5.6,.6)
    circle('Brass',(0,6,15),4.35,.57,.34)
    beam('Brass',(0,6,18.53),(0,6,21.6),.31)
    panel('Jade',[(0,19.56),(1.66,15),(0,10.53),(-1.66,15)],5.52,6.48)
    panel('Glass',[(0,18.33),(.72,15),(0,12),(-.72,15)],5.36,5.61)
    for i in range(3):
        block('Ashlar',0,9,-.5+i*.51,7-i*1.18,5-i*.85,1.03,cut=.4)
    for i in range(9):
        block('Limestone',0,-13+i*2,-.52,4.33,.97,.61,True,.13)


def memorial():
    # Two layered wings rise from a sword. Side aisles stay open between the rows.
    for i in range(4):
        block('Ashlar',0,0,-2+i,13-1.58*i,11-1.54*i,2.12,cut=.73)
    turn('Pale',0,0,[(4.6,3),(3.41,6),(2.61,6.4),(1.76,20),(.07,32)],8,angle=pi/8)
    circle('Brass',(0,-2.31,19.8),6.84,.49,.33,n=64)
    circle('Brass',(0,-2.31,19.8),5.87,.18,.21,fine=True)
    for i in range(32):
        a=i*tau/32
        beam('Brass',(7.02*cos(a),-2.31,19.8+7.02*sin(a)),
             ((7.8+.8*(i%2))*cos(a),-2.31,19.8+(7.8+.8*(i%2))*sin(a)),.23,fine=True)
    for s in sides:
        for i in range(9):
            root=5.4+i*.96
            end=7.8+i*.94
            tip=9.7+1.79*i
            pts=[(1.17*s,root),(5*s,root+.13*i),(s*(end-.87),tip-2.2),
                 (s*end,tip),(s*(end-2.36),tip-1.45),(4.7*s,root+1.2+.19*i),(s*1.17,root+1.41)]
            panel('Brass' if i%3==1 else 'Pale',pts,-1.41+i*.17,-.35+i*.17)
            beam('Brass',(s*5,-1.46+i*.17,root+.14*i),(s*(end-1),-1.46+i*.17,tip-1.16),.133,fine=True)
        for i in range(4):
            for offset in (8,14.25):
                x,y=offset*s,-9.5-i*5.1
                block('Ashlar',x,y,-1,2.61,2.84,1.6,cut=.21)
                block('Limestone',x,y,.52,1.85,1.22,2.41,cut=.19)
                block('Brass',x,y-.63,1.01,.13,.08,1.5,True)
                block('Brass',x,y-.63,1.92,.97,.08,.13,True)
                lantern(x,y,2.93,.86,True)
            if i%2==0:
                pennon(s*5.56,-9.5-i*5.1,0,7.4)
    block('Brass',0,-3.87,4.1,.62,.44,16)
    panel('Brass',[(0,27),(1,17),(0,12),(-1,17)],-4.22,-3.75)
    orb('Glass',0,-4.12,18.8,1.12)
    beam('Brass',(-3.69,-3.9,11.4),(3.69,-3.9,11.4),.64)
    for z in (8,15,22,26):
        beam('Brass',(0,0,z),(0,-3.92,z),.36,fine=True)


def mill():
    turn('Ashlar',0,0,[(5.46,-3),(5.46,1.04),(5.13,1.36),(4.8,5.6)],16)
    turn('Limestone',0,0,[(4.8,5.46),(4.55,6.33),(3.56,18.43)],16)
    for z,r in [(1,5.2),(5.31,4.7),(12,4),(17.44,3.63)]:
        rim('Oak',0,0,r,z,.44,.54,16,False)
        rim('Brass',0,0,r+.38,z+.34,.14,.091,16,True)
    canopy(0,0,18.43,5.06,6.75,12)
    for i in range(16):
        a=i*tau/16
        beam('Walnut',polar(0,0,4.77,a,5.4),polar(0,0,3.58,a,18.23),.24)
        beam('Oak',polar(0,0,4.77,a,5.4),polar(0,0,6.44,a,8.2),.26)
        beam('Oak',polar(0,0,6.44,a,8.13),polar(0,0,6.44,a,9.58),.16,fine=True)
        beam('Walnut',polar(0,0,6.44,a,9.5),polar(0,0,6.44,a+pi/8,9.5),.17)
        if i%2:
            beam('Azure',polar(0,0,4.46,a+.19,9.3),polar(0,0,4.13,a+.19,11.72),1.16,.21)
    rim('Oak',0,0,4.11,8.07,2.58,.34,16,False)
    ogive(0,-5.39,.17,1.3,4.23,'Walnut')
    for i in sides:
        barrel(i*2.12,-5.54,.02,.98)
        lantern(i*2.03,-5.21,2.53,.93,True)
    beam('Walnut',(0,-3,15.8),(0,-6,15.8),1.24)
    orb('Brass',0,-5.94,15.8,.92)


def vanes():
    # Four linen panels with a solid timber lattice, guy wires and dyed hems.
    for j in range(4):
        a=pi*(j*.5+.18)
        def at(u,v,b=0):
            return (u*cos(a)-v*sin(a),b,u*sin(a)+v*cos(a))
        beam('Oak',at(.18,0),at(12.54,0),.43)
        beam('Walnut',at(2.4,-.96),at(12.42,-2.24),.14)
        for k in range(11):
            u=2.43+k*.986
            beam('Oak',at(u,-.7-.13*u,-.04),at(u,.3,-.04),.105,fine=True)
        for u,v,mat in [(2.44,10.72,'Silk'),(10.72,11.29,'Wine'),(11.29,12.29,'Honey')]:
            sweep(mat,[[at(q,p,b) for q,p in [(u,-.12),(u,-.6-u*.125),(v,-.6-v*.125),(v,-.12)]]
                       for b in (.03,.11)])
        beam('Brass',at(1.17,-.03),at(2.45,-1),.08,fine=True)
    circle('Brass',(0,-.22,0),1.29,.24,.13,n=24)


def viaduct():
    span()
    for sign in sides:
        x=sign*5.42
        block('Ashlar',x,0,-65,1.16,5.5,48.6)
        for z in (-16,-31,-46):
            block('Limestone',x,0,z,1.16,6.17,.91)
            block('Brass',x,0,z+.89,1.16,6.22,.16,True)
        for side in sides:
            beam('Limestone',(x,side*2.61,-48),(x,side*2.04,-12),.91,1.14)
            beam('Ashlar',(x,side*2.1,-25),(0,side*2.1,-16),.74)
    block('Limestone',0,0,-16,12,5.38,1.1)


def waystone():
    block('Ashlar',0,0,-1.15,1.48,1.36,1.69,cut=.17)
    pillar(0,0,.52,3.15,.38)
    lantern(0,0,3.63,1.36,False)
    beam('Brass',(-1.32,0,3.27),(1.32,0,3.27),.14)
    for s in sides:
        panel('Jade',[(s*.56,3.2),(s*1.23,3.2),(s*1.23,1.67),(s*.89,1.21),
                      (s*.56,1.67)],-.08,.08)
        for u in sides:
            circle('Brass',(s*.89,u*.09,2.45),.21,.06,.03,fine=True,n=12)
        beam('Brass',(s*.89,0,1.68),(s*.89,0,2.91),.21,.056,True)


def build(key):
    builders={'abbey':abbey,'orrery':orrery,'sphere':sphere,'tree':tree,
              'memorial':memorial,'temple':temple,'mill':mill,'vanes':vanes,
              'viaduct':viaduct,'waystone':waystone}
    builders[key]()


if __name__=='__main__':
    result=bake()
    print(result)
