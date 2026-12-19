"""Silvermere stone & oak kit. Run in a fresh Blender 5.1 background session.
Metres, +Z up and -Y to the street. GLB exports are Y up. Shared texture
images live in heritage/ and are bound once by the Three.js loader.
"""
import bpy
import json
import sys
from pathlib import Path
from math import cos, sin, pi, tau, sqrt
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[1]
WEB = ROOT / 'apps/web/train'
OUT = WEB / 'mere'
STAGE = ROOT / '.tmp/mere'
STAGE.mkdir(exist_ok=True, parents=True)
if not bpy.app.background:
    raise RuntimeError('Build the kit in a fresh --background --factory-startup session.')
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'
scene.render.engine = 'CYCLES'
scene.cycles.samples = 12
scene.view_settings.view_transform = 'AgX'
bpy.context.preferences.filepaths.save_version = 0

materials = {}
for name, color in dict(Ashlar='edd2a1', Limestone='ffefce', Plaster='e6c995',
                        Oak='633722', Larch='a26939', Brass='ecad46', Slate='216569',
                        Clay='cb572c', Glass='3b3225', Ivy='627834', Iron='393337').items():
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    p = m.node_tree.nodes['Principled BSDF']
    p.inputs['Base Color'].default_value = tuple((x/255)**2.2 for x in bytes.fromhex(color))+(1,)
    p.inputs['Roughness'].default_value = .33 if name in ('Brass','Glass') else .76
    p.inputs['Metallic'].default_value = int(name in ('Brass','Iron'))
    materials[name] = m

sys.path.insert(0, str(ROOT/'scripts'))
from skybound_masonry import (sweep, panel, block, beam, polar, turn, rim, lantern, canopy,
                              span, light, lodge, gallery, barrel, export_kit)

def pavilion(peak=False):
    r,n,h=(4.7,6,5.1) if peak else (6.45,8,6.8)
    for k in range(3):
        turn('Limestone',0,0,[(r+1.5-.45*k,-2 if k==0 else k*.15),
                             (r+1.5-.45*k,.15*(k+1))],n,angle=pi/n)
    rim('Brass',0,0,r*.6,.45,.14,.018,32)
    for i in range(n):
        a=(2*i+1)*pi/n
        x,y,_=polar(0,0,r,a,0)
        turn('Ashlar',x,y,[(.64,.45),(.64,.77),(.49,.92),(.44,1.39),(.34,1.57),
                           (.286,h-.91),(.41,h-.68),(.43,h-.45),(.71,h-.08),(.71,h+.16)],10)
        for t in (1.42,h-1,h-.45):
            turn('Brass',x,y,[(.42,t),(.49,t+.055),(.43,t+.15)],10,True)
        for j in range(6):
            u=j*pi/3
            beam('Limestone',polar(x,y,.32,u,1.65),polar(x,y,.285,u,h-1),.085,fine=True)
        # A real pointed opening with mouldings on both faces.
        b=a+tau/n
        X,Y,_=polar(0,0,r,b,0)
        def along(t,off,z):
            return (x+(X-x)*t+off*cos(a+pi/n),y+(Y-y)*t+off*sin(a+pi/n),z)
        for side in (-1,1):
            path=[]
            for j in range(9):
                f=j/8
                t=.5+side*(.5-.5*f**1.82)
                base=h-2.62+2.28*f
                path.append([along(t,u,v) for u,v in [(-.24,base),(.24,base),(.24,h+.13),(-.24,h+.13)]])
            sweep('Limestone',path)
            for p,q in zip(path,path[1:]):
                beam('Brass',p[1],q[1],.114,fine=True)
        if i%2==0:
            for z in (.62,1.54):
                beam('Limestone',along(.05,0,z),along(.95,0,z),.22,.19)
            for j in range(2,11):
                turn('Ashlar',*along(j/12,0,0)[:2],[(.11,.67),(.075,1.27),(.15,1.49)],6,True)
        if i%2:
            lx,ly,_=along(.5,0,0)
            beam('Brass',(lx,ly,h),(lx,ly,h-1.45),.065,fine=True)
            lantern(lx,ly,h-2.73)
    turn('Oak',0,0,[(r+.54,h),(r+1.09,h+.4),(r+1.14,h+.64)],n,angle=pi/n)
    if peak:
        canopy(0,0,h+.72,r+1.8,6,n)
    else:
        turn('Slate',0,0,[(8.62,7.33),(8.8,7.57),(6.7,8.35),(4.35,10.1),(3.7,10.7)],8,angle=pi/8)
        for j in range(8):
            a=(j*2+1)*pi/8
            for u,v in zip([(8.84,7.6),(6.73,8.4)],[(6.73,8.4),(4.35,10.15)]):
                beam('Brass',polar(0,0,u[0],a,u[1]),polar(0,0,v[0],a,v[1]),.13)
            x,y,_=polar(0,0,3.9,a,0)
            turn('Limestone',x,y,[(.34,10.2),(.2,10.65),(.24,12.4),(.43,12.67)],8)
        rim('Brass',0,0,8.72,7.43,.15,.22,8,False,pi/8)
        turn('Glass',0,0,[(3.56,10.18),(3.56,12.72)],8,angle=pi/8)
        # Leaded clerestory. Smaller timber mullions carry the copper lantern.
        for j in range(8):
            a=tau*j/8
            def end(u,z):
                return (3.34*cos(a)-u*sin(a),3.34*sin(a)+u*cos(a),z)
            for k in (-1,0,1):
                beam('Oak',end(k*.62,10.25),end(k*.62,12.65),.103)
            for q in (-1,1):
                beam('Brass',end(-1.15,11.38+q*.74),end(1.15,11.38-q*.74),.075,fine=True)
            beam('Brass',end(-1.3,11.38),end(1.3,11.38),.08,fine=True)
        canopy(0,0,12.63,5.54,7.55)
        lantern(0,0,3.6,2,False)
        turn('Brass',0,0,[(.075,5.7),(.075,7.4)],6)
    for sign in (-1,1):
        block('Larch',0,sign*(r-1.28),.85,3.4,.62,.13,True)
        for x in (-1.1,1.1):
            block('Oak',x,sign*(r-1.28),.45,.24,.45,.4,True)

def ivy(x,y,h,spread):
    for i in range(8):
        length=h*(.28+.68*(.5+.5*sin(7.32*i)))
        for j in range(12):
            u=x+spread*(i/7-.5)+.13*sin(i+j*1.74)
            v=y-.16-.09*sin(j*2.2+i)
            z=h-j*length/12
            r=.143+.07*cos(i*3.7+j*.54)
            panel('Ivy',[(u-r,z+.04),(u-.57*r,z+r),(u+.37*r,z+.6*r),(u+r,z+r*.22),
                         (u+r*.13,z-r*1.42)],v,v-.046,True)

def tower(x,y,r,h):
    turn('Ashlar',x,y,[(r+.44,-4),(r+.44,.86),(r,1.41),(r,h-1),(r+.26,h-.53),(r+.42,h)],12)
    for z in (4.2,h-.9):
        rim('Limestone',x,y,r-.12,z,.48,.28,12,False)
    for i in range(12):
        a=tau*(i+.5)/12
        u,v,_=polar(x,y,r*.965,a,0)
        for k in (5,h-4.4):
            beam('Glass',(u,v,k),(u,v,k+2.46),.72,.18)
            beam('Brass',polar(x,y,r*.97+.085,a,k),polar(x,y,r*.97+.085,a,k+2.46),.075,fine=True)
    canopy(x,y,h+.14,r+1,r*2.25,12)

def wheel():
    # Blender Y axle, pivot at the journal.
    for y in (-.91,.91):
        for r in (2.96,3.4):
            sweep('Oak',[[(cos(a)*(r+dr),y+dy,sin(a)*(r+dr))
                          for dr,dy in [(0,0),(.21,0),(.21,.19),(0,.19)]]
                         for a in [tau*i/48 for i in range(48)]],loop=True)
        for i in range(12):
            a=tau*i/12
            beam('Larch',(0,y,0),(3.44*cos(a),y,3.44*sin(a)),.23,.27)
    for i in range(32):
        a=i*tau/32
        panel('Larch',[(r*cos(a)-t*sin(a),r*sin(a)+t*cos(a)) for r,t in
                        [(3,-.09),(3.88,.03),(3.88,.16),(3,.05)]],-1,1)
    for radius,lo,hi in [(.42,-1.28,3.05),(.68,-1.37,1.36),(.25,-1.6,1.62)]:
        panel('Iron' if radius!=.68 else 'Oak',[(radius*cos(i*pi/8),radius*sin(i*pi/8)) for i in range(16)],lo,hi)

def build(key):
    if key=='pavilion': pavilion()
    if key=='eyrie': pavilion(True)
    if key=='span': span()
    if key=='wheel': wheel()
    if key=='baker':
        lodge(0,0,9.8,8.1,4.5,3.1,'Clay',False)
        tower(2.88,-2.72,1.78,6.66)
        barrel(-3.3,-4.55,-.13,1.12)
        barrel(-2.24,-4.58,-.1,.85)
        ivy(-4,-4.06,4.18,1.68)
    if key=='croft':
        lodge(0,0,10.6,8.3,4,4.4)
        for s in (-1,1):
            beam('Oak',(s*1.27,-5.36,-.24),(s*1.27,-5.36,2.86),.16)
            beam('Larch',(s*1.27,-5.36,1.81),(s*1.27,-4.32,3.06),.13)
        beam('Oak',(-1.55,-5.36,2.84),(1.55,-5.36,2.84),.17)
        sweep('Clay',[[(a,y,z) for a,dz in [(-1.64,0),(1.64,0),(1.64,.16),(-1.64,.16)]
                      for z in [k+dz]] for y,k in ((-5.8,2.77),(-4.1,3.52))])
    if key=='guilder':
        lodge(0,0,12,9,7.24,5,'Slate')
        gallery(2,-5.38,3.44,6.5,4)
        ivy(-4.9,-4.55,7.24,2.12)
        barrel(-2.95,-5.1,-.11,1)
    if key=='stable':
        lodge(0,0,12.8,7.6,3.76,3.65,'Clay',True,False)
        for x in (-4,0,4):
            block('Oak',x,-3.89,0,3.34,.22,3.13)
            for s in (-1,1):
                beam('Larch',(x+s*1.54,-4.06,.22),(x-s*1.54,-4.06,3.02),.16)
    if key=='inn':
        lodge(0,0,19.6,10.4,7.56,5.58)
        gallery(-1,-6.08,3.42,16,8)
        tower(8.3,-3.68,2.25,11.6)
        # Enamel sign, suspended crest, cider barrels and trestle bench.
        beam('Iron',(-6,-6.62,4.8),(-6,-8.72,4.8),.13)
        beam('Iron',(-6,-6.62,4.24),(-6,-7.44,4.78),.09)
        for x in (-6.59,-5.41):
            beam('Iron',(x,-8.36,4.34),(-6,-8.36,4.87),.076)
        for m,d,y in [('Brass',1,-8.49),('Slate',.81,-8.56)]:
            panel(m,[(-6+d*x,3.53+z*d) for x,z in [(-.85,.88),(.85,.88),(.85,-.33),(0,-1.03),(-.85,-.33)]],y,y+.16)
        panel('Brass',[(-6+(.51 if i%2==0 else .2)*cos(i*pi/8),3.6+(.66 if i%2==0 else .22)*sin(i*pi/8)) for i in range(16)],-8.62,-8.54,True)
        for i in range(3):
            barrel(2.03+i*1.1,-5.81,-.11,.93+i*.094)
        block('Larch',-3,-6.1,.55,3.26,.56,.15,True)
        for x in (-4.21,-1.82):
            block('Oak',x,-6.1,-.2,.28,.49,.78,True)
        ivy(-8.81,-5.27,7.22,2.05)
    if key=='mill':
        lodge(0,0,15.6,10,7.3,5.22,'Slate')
        gallery(-6.1,-5.77,3.5,3.14,3)
        for x in (-4.5,4.5):
            beam('Oak',(x,-4.9,5.12),(x,-6,2.04),.26,.29)
        # Outboard journal on driven piles. Keep clear of the paddle envelope.
        for x in (-2.13,2.13):
            turn('Oak',x,-8.91,[(.22,-4.1),(.2,2.05)],8)
            beam('Larch',(x,-8.91,.48),(0,-8.91,1.81),.19)
        block('Oak',0,-8.91,1.54,4.91,.49,.36)
        block('Iron',0,-8.91,1.81,1.01,.42,.82,cut=.11)
        ivy(6.45,-5.06,6.7,2.23)
    if key=='manor':
        lodge(0,0,26,15,11.24,6.8,'Slate',False)
        lodge(0,6,33,7,7.25,4.6,'Clay',False)
        gallery(0,-8.38,3.7,17,8)
        for s in (-1,1):
            ivy(s*9.31,-7.55,10.85,2.34)
        for h in (3.67,7,10.53):
            block('Limestone',0,-7.58,h,21,.32,.19)
        for s in (-1,1):
            tower(s*13,-5.24,3.52,16 if s<0 else 13)
        tower(6,6.1,3,19)
        for i in range(-2,3):
            u=i*4.4
            panel('Limestone',[(u-1.44,11.26),(u+1.44,11.26),(u+1.44,13.26),(u,15.1),(u-1.44,13.26)],-6.98,-3.21)
            light(u,-6.99,11.66,-1)
            for s in (-1,1):
                beam('Oak',(u,-7.14,15.2),(u+s*1.65,-7.14,13.13),.21)
    if key=='post':
        turn('Ashlar',0,0,[(.36,-.47),(.36,.38),(.19,.63),(.135,1.9),(.29,2.03)],8)
        lantern(0,0,2,1.1,False)
    if key=='rail':
        for x in (-1.5,1.5):
            turn('Oak',x,0,[(.115,-.78),(.115,1.28),(.045,1.4)],6)
        for z in (.4,1.01):
            beam('Larch',(-1.51,0,z),(1.51,0,z),.13,.12)
    if key=='jetty':
        for i in range(26):
            block('Larch' if i%4 else 'Oak',.5*i-6.25,0,-.21,.48,3,.21)
        for y in (-1.35,1.35):
            block('Oak',0,y,-.43,13,.19,.23)
            for x in (-6,-2,2,6):
                turn('Oak',x,y,[(.18,-13),(.18,.46),(.21,.49)],8)
                turn('Iron',x,y,[(.21,.25),(.21,.39)],8,True)


assets=['pavilion','span','manor','mill','wheel','inn','stable','croft','guilder','baker','eyrie','post','rail','jetty']
audit,maps=export_kit(assets,build,materials,STAGE,WEB)
for obj in scene.objects:
    i=assets.index(obj.name[4:].split('_')[0])
    obj.location=((i%4)*46,(i//4)*38,0)
    obj.select_set(False)
scene.world=bpy.data.worlds.new('Diffuse sky')
scene.world.color=(.43,.52,.66)
def rig(name,data,location):
    obj=bpy.data.objects.new(name,data)
    scene.collection.objects.link(obj)
    obj.location=location
    return obj
sun=rig('LGT-gold',bpy.data.lights.new('Sun','SUN'),(0,0,50))
sun.data.energy=3.5
sun.data.angle=.11
sun.rotation_euler=(.63,-.48,-.36)
camera=rig('CAM-pavilion',bpy.data.cameras.new('Portrait'),(29,-39,16))
camera.rotation_euler=(Vector((0,0,10))-camera.location).to_track_quat('-Z','Y').to_euler()
camera.data.lens=59
scene.camera=camera
scene.render.resolution_x=900
scene.render.resolution_y=900
scene.render.resolution_percentage=100
bpy.ops.file.pack_all()
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'assets/Silvermere.blend'))
report={'metricUV':'tangent per face, all front/back/side and caps','PBR':maps,
        'plain':[k for k in materials if k not in maps],'models':audit}
(STAGE/'surface_coverage_report.json').write_text(json.dumps(report,indent=2))
print('Kit triangles:',sum(v['triangles'] for v in audit.values()))
if '--proof' in sys.argv:
    # Inspection contact sheet rendered as six actual views of the hero mesh.
    for ob in scene.objects:
        if ob.type=='MESH' and not ob.name.startswith('GEO-pavilion'):
            ob.hide_render=True
    scene.cycles.samples=5
    scene.render.resolution_x=1080
    scene.render.resolution_y=720
    camera.data.type='ORTHO'
    camera.data.ortho_scale=98
    camera.location=(0,-60,21)
    camera.rotation_euler=(Vector((0,0,0))-camera.location).to_track_quat('-Z','Y').to_euler()
    for i,angle in enumerate((0,45,90,180,225,317)):
        for layer in ('','_fine'):
            ref=bpy.data.objects['GEO-pavilion'+layer]
            ob=ref.copy()
            scene.collection.objects.link(ob)
            ob.hide_render=False
            ob.rotation_euler.z=angle*pi/180
            ob.location=((i%3-1)*31,0,5.3-32.4*(i//3))
            ref.hide_render=True
    scene.render.filepath=str(STAGE/'coverage.png')
    bpy.ops.render.render(write_still=True)
