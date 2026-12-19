"""Silvermere stone & oak kit. Run in a fresh Blender 5.1 background session.
Metres, +Z up and -Y to the street. GLB exports are Y up. Shared texture
images live in heritage/ and are bound once by the Three.js loader.
"""
import bpy
import bmesh
import json
import sys
from collections import Counter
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

# Every part is swept along a profile. Retain caps, reveals, intrados and
# side faces in the editable mesh, even for the low-detail silhouette.
def sweep(mat, rings, fine=False, loop=False):
    verts, faces, ids = batches[bool(fine)]
    start = len(verts)
    n, h = len(rings[0]), len(rings)
    verts.extend(v for ring in rings for v in ring)
    if not loop:
        faces.extend([tuple(range(start+n-1,start-1,-1)),tuple(range(start+(h-1)*n,start+h*n))])
        ids.extend([mat,mat])
    for i in range(h if loop else h-1):
        a, b = start+i*n, start+((i+1)%h)*n
        for j in range(n):
            k = (j+1)%n
            faces.append((a+j,a+k,b+k,b+j))
            ids.append(mat)

def panel(mat, outline, a, b, fine=False):
    sweep(mat,[[(x,y,z) for x,z in outline] for y in (a,b)],fine)

def block(mat,x,y,z,w,d,h,fine=False,cut=0):
    a,b=w/2,d/2
    corners=[(-a,-b),(a,-b),(a,b),(-a,b)]
    if cut:
        r=min(cut,a*.8,b*.8)
        corners=[(-a+r,-b),(a-r,-b),(a,-b+r),(a,b-r),(a-r,b),(-a+r,b),(-a,b-r),(-a,-b+r)]
    sweep(mat,[[(x+i,y+j,k) for i,j in corners] for k in (z,z+h)],fine)

def beam(mat,a,b,w,d=None,fine=False):
    a,b=Vector(a),Vector(b)
    axis=(b-a).normalized()
    u=axis.orthogonal().normalized() if abs(axis.z)>.999 else Vector((-axis.y,axis.x,0)).normalized()
    v=axis.cross(u)
    sweep(mat,[[p+u*i*w/2+v*j*(d or w)/2 for i,j in ((1,1),(-1,1),(-1,-1),(1,-1))] for p in (a,b)],fine)

def polar(x,y,r,a,h):
    return (x+r*cos(a),y+r*sin(a),h)

def turn(mat,x,y,rz,n=12,fine=False,angle=0):
    sweep(mat,[[polar(x,y,r,angle+i*tau/n,z) for i in range(n)] for r,z in rz],fine)

def rim(mat,x,y,r,z,w,h,n=16,fine=True,angle=0):
    sweep(mat,[[polar(x,y,r+dr,angle+i*tau/n,z+dz) for dr,dz in ((0,0),(w,0),(w,h),(0,h))]
              for i in range(n)],fine,True)

def lantern(x,y,z,s=1,fine=True):
    for m,profile in [('Iron',[(.27,0),(.35,.1),(.27,.18)]),('Glass',[(.24,.16),(.3,.72)]),
                      ('Brass',[(.38,.71),(.39,.79),(.1,1.05),(.045,1.24)])]:
        turn(m,x,y,[(r*s,z+h*s) for r,h in profile],6,fine)
    for a in range(0,6,2):
        beam('Iron',polar(x,y,.24*s,a*pi/3,z+.16*s),polar(x,y,.3*s,a*pi/3,z+.73*s),s*.044,fine=fine)

def canopy(x,y,z,r,h,n=8,mat='Slate'):
    # Curved bell roof and proud seams following each hip.
    profile=[(1,-.048),(1.015,.015),(.81,.081),(.55,.218),(.32,.431),(.16,.67),(.046,1)]
    turn(mat,x,y,[(u*r,z+v*h) for u,v in profile],n,angle=pi/n)
    rim('Brass',x,y,.984*r,z-.031*h,.048*r,.063*h,n,False,pi/n)
    for i in range(n):
        a=(2*i+1)*pi/n
        path=[polar(x,y,u*r,a,z+v*h+.035) for u,v in profile[1:]]
        for v,w in zip(path,path[1:]):
            beam('Brass',v,w,.098,fine=True)
        if r>4:
            turn('Brass',*path[0][:2],[(.15,z),(.14,z+.44),(.22,z+.51),(.022,z+1.28)],6,True)
    turn('Brass',x,y,[(.09*r,z+h-.15),(.042*r,z+h+.25),(.058*r,z+h+.51),(.015,z+h+r*.46)],8)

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

def span():
    # 12 m repeat. Two half piers keep the ends flush with either bank.
    for sign in (-1,1):
        block('Ashlar',sign*5.42,0,-17,1.16,4.75,13.43)
        block('Limestone',sign*5.39,0,-4.07,1.22,5,.5)
    def ring(t,d=0):
        return ((4.85+d)*cos(t),-3.62+(2.91+d)*sin(t))
    sweep('Ashlar',[[(x,-2.35,z),(x,2.35,z),(x,2.35,-.29),(x,-2.35,-.29)]
                    for x,z in (ring(pi*i/24) for i in range(25))])
    block('Limestone',0,0,-.33,12,5,.33)
    for s in (-1,1):
        for j in range(23):
            a,b=pi*(j+.022)/23,pi*(j+.978)/23
            d=.54 if j==11 else .37
            panel('Limestone',[ring(a,-.07),ring(b,-.07),ring(b,d),ring(a,d)],2.34*s,2.53*s,True)
        block('Ashlar',0,s*2.27,0,12,.42,.39)
        block('Limestone',0,s*2.27,1,12,.49,.18)
        for i in range(16):
            turn('Ashlar',-5.625+.75*i,s*2.27,[(.165,.37),(.084,.79),(.195,1.03)],6,True)
        turn('Limestone',-5.43,s*2.27,[(.48,0),(.4,1.35),(.53,1.46),(.39,1.54)],8)
        lantern(-5.43,s*2.27,1.54,1.23,False)
        turn('Ashlar',-5.43,s*2.37,[(.78,-16),(.75,-3.9),(.56,-3.4),(.27,-2.42)],6)


def light(x,y,z,s,door=False):
    # Recessed glazing, rounded hood, stone sill, transom & leaded panes.
    w,h=(.84,1.88) if door else (.55,1.21)
    outline=[(x-w,z),(x+w,z)]+[(x+w*cos(pi*i/8),z+h+w*sin(pi*i/8)) for i in range(9)]
    panel('Oak' if door else 'Glass',outline,y,y+s*.115)
    block('Limestone',x,y+.12*s,z-.135,2*w+.36,.33,.16,True,.045)
    for a in (-1,1):
        block('Oak',x+a*w,y+.12*s,z,.09,.15,h+.025,True)
    for p,q in zip(outline[2:],outline[3:]):
        beam('Larch',(p[0],y+.135*s,p[1]),(q[0],y+.135*s,q[1]),.092,fine=True)
    if door:
        for a in (-1,1):
            block('Iron',x,y+.128*s,z+h*.48+a*.61,1.61,.06,.13,True)
        lantern(x+1.14,y+.33*s,z+1.66,.74)
    else:
        block('Larch',x,y+.135*s,z,.065,.09,h+w,True)
        block('Larch',x,y+.135*s,z+h*.78,2*w,.09,.074,True)

def lodge(x,y,w,d,h,pitch,roof='Clay',timber=True,doors=True):
    block('Ashlar',x,y,-4,w,d,4+h*.41,cut=.12)
    block('Plaster',x,y,h*.41,w,d,h*.59,cut=.09)
    # Keep the undercroft below BOTH planes of the bellcast tiled slope.
    sweep('Plaster',[[(u,y-d/2,h),(u,y+d/2,h),(u,y+d*.34,h+.24*pitch-.08),
                      (u,y,h+pitch-.02),(u,y-d*.34,h+.24*pitch-.08)] for u in (x-w/2,x+w/2)])
    block('Oak' if timber else 'Limestone',x,y,h*.41-.1,w+.24,d+.24,.24)
    block('Oak',x,y,h-.14,w+.41,d+.41,.27)
    for s in (-1,1):
        edge=y+s*d/2
        for i in (-1,1):
            block('Oak' if timber else 'Limestone',x+i*(w/2-.08),edge,.06,.31,.34,h+.04)
        if doors:
            for row in range(max(1,round(h/3.62))):
                count=2*int(w/5)+1
                step=(w-1)/count
                for j in range(count):
                    door=row==0 and j==count//2
                    if door and s>0 and w<10:
                        continue
                    px=x+step*(j-(count-1)*.5)
                    light(px,edge,row*3.44+(.12 if door else .84),s,door)
                    if timber and row and j<count-1:
                        block('Oak',px+step*.5,edge,row*3.44,.14,.21,3.16,True)
        if timber:
            for a in (-1,1):
                beam('Oak',(x+a*(w/2-.2),edge,h*.43),(x+a*(w/2-1.9),edge,h-.1),.19,.22)
        # Closed folded tile eaves and individual carved verge boards.
        path=[(edge+s*.92,h-.46),(edge-s*d*.16,h+.24*pitch),(y,h+pitch+.19)]
        sweep(roof,[[(x+i*(w/2+.79),v,k+off) for i,off in [(-1,-.19),(1,-.19),(1,.07),(-1,.07)]]
                    for v,k in path])
        for sign in (-1,1):
            u=x+sign*(w/2+.79)
            for (v,k),(V,K) in zip(path,path[1:]):
                beam('Oak',(u,v,k-.13),(u,V,K-.13),.19,.31)
            if timber:
                beam('Oak',(x+sign*w/2,edge,h),(x+sign*w/2,y,h+pitch*.71),.19,.21,True)
        for i in range(1,int(w)+1):
            px=x-w/2-.42+i
            beam('Oak',(px,edge,h-.82),(px,edge+.87*s,h-.52),.13,.16,True)
        u=x+s*w/2
        block('Oak',u,y,h-.08,.19,d,.22)
        block('Oak',u,y,h,.18,.17,pitch-.13)
        for a in (-1,1):
            # Verge moulding, notched king post and tusk struts.
            beam('Oak',(u,y+a*d*.35,h+.05),(u,y+a*d*.35,h+pitch*.235),.15)
            beam('Oak',(u,y,h+.04),(u,y+a*d*.218,h+pitch*.474),.16)
            beam('Larch',(u,y+a*d*.21,h+.02),(u,y+a*d*.21,h+pitch*.45),.12,fine=True)
            block('Oak',u,y+a*d*.365,h*.41,.19,.21,h*.59)
            block('Larch',u,y+a*d*.36,h*.41-.13,.21,d*.25,.23)
        for k in range(1,round(h/3.62)):
            block('Oak',u,y,k*3.44-.065,.24,d,.16)
        if doors:
            for i in (-1,1):
                block('Glass',u,y+i*.51,h+.36,.16,.62,pitch*.25)
                block('Larch',u+.09*s,y+i*.51,h+.36,.055,.058,pitch*.25,True)
            block('Larch',u,y,h+.28,.37,1.93,.11,True)
        for a in (-1,1):
            if doors:
                for row in range(max(1,round(h/3.62))):
                    v=y+a*d*.208
                    block('Glass',u,v,.85+row*3.44,.11,1.06,1.65)
                    block('Larch',u+.055*s,v,.85+row*3.44,.115,.067,1.66,True)
                    block('Limestone',u,v,.73+row*3.44,.38,1.27,.14,True)
                    block('Larch',u+.055*s,v,1.88+row*3.44,.118,1.07,.07,True)
                    for side in (-1,1):
                        block('Oak',u,v+.77*side,.84+row*3.44,.15,.42,1.66,True)
                        for m in (1,2):
                            block('Iron',u+.09*s,v+.77*side,.81+row*3.44+m*.55,.052,.41,.064,True)
                    # Cantilevered flower boxes on the lake-facing gables.
                    if row==0 and timber:
                        block('Larch',u+.16*s,v,.54,.41,1.38,.27,True,.05)
                        for l in range(7):
                            y0=v+l*.17-.52
                            turn('Ivy',u+.31*s,y0,[(.071,.77),(.16,.89),(.13,.98+.08*sin(l))],5,True)
                            turn('Brass' if l%3 else 'Clay',u+.31*s,y0,[(.11,.91),(.08,1.03+.08*sin(l))],5,True)
    beam('Oak',(x-w/2-.97,y,h+pitch+.22),(x+w/2+.97,y,h+pitch+.22),.33,.3)
    if doors:
        u=x-w*.31
        block('Ashlar',u,y+.85,h+.5,1.04,1.25,pitch+1.25,cut=.064)
        block('Limestone',u,y+.85,h+pitch+1.62,1.29,1.47,.32)
        for a in (-1,1):
            turn('Clay',u,y+.85+a*.28,[(.24,h+pitch+1.93),(.17,h+pitch+2.55),(.26,h+pitch+2.67)],8,True)

def gallery(x,y,z,w,posts):
    block('Oak',x,y,z,w,1.86,.19)
    for i in range(posts+1):
        u=x+w*(i/posts-.5)
        block('Oak',u,y-.66,-.61,.22,.25,z+1.9)
        beam('Larch',(u,y-.7,z-.93),(u,y+.3,z),.17,.17,True)
        if i<posts:
            beam('Larch',(u,y-.7,z+.2),(u+w/posts,y-.7,z+1.14),.11,.14,True)
    block('Larch',x,y-.69,z+1.18,w+.25,.21,.15)
    for k in range(posts*5):
        block('Oak',x+w*((k+.5)/(posts*5)-.5),y-.66,z+.18,.07,.1,.98,True)

def barrel(x,y,z,s):
    turn('Larch',x,y,[(r*s,z+h*s) for r,h in [(.42,0),(.52,.58),(.43,1.18)]],12,True)
    for h,r in ((.1,.449),(.48,.518),(.92,.48),(1.1,.45)):
        rim('Iron',x,y,r*s-.026,z+h*s,.054,.068,12,True)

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
audit={}
collections=[]
for layer in ('Structure','Carving'):
    col=bpy.data.collections.new(layer)
    scene.collection.children.link(col)
    collections.append(col)
for key in assets:
    batches=[([],[],[]),([],[],[])]
    build(key)
    for level,(verts,faces,ids) in enumerate(batches):
        if not verts:
            continue
        name='GEO-'+key+('_fine' if level else '')
        mesh=bpy.data.meshes.new(name)
        mesh.from_pydata(verts,[],faces)
        names=list(dict.fromkeys(ids))
        for mat in names:
            mesh.materials.append(materials[mat])
        mesh.polygons.foreach_set('material_index',[names.index(i) for i in ids])
        if mesh.validate():
            raise ValueError(name+' invalid mesh')
        bm=bmesh.new()
        bm.from_mesh(mesh)
        bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
        if any(not e.is_manifold for e in bm.edges):
            raise ValueError(name+' open surface')
        bm.to_mesh(mesh)
        bm.free()
        mesh.update()
        uv=mesh.uv_layers.new(name='Masonry')
        counts=Counter()
        # Horizontal tangents for walls, downhill V for both slopes. Metric
        # projection on each face keeps soffits and rear faces fully shaded.
        for poly in mesh.polygons:
            n=poly.normal
            counts['front' if n.y<-.7 else 'back' if n.y>.7 else 'side_and_caps']+=1
            if poly.area<.0000001:
                raise ValueError((name,poly.index,poly.area))
            u=(Vector((1,0,0)) if abs(n.z)>.99999 else Vector((-n.y,n.x,0)).normalized())
            v=n.cross(u)
            scale=2.38 if names[poly.material_index] in ('Slate','Clay') else 3.25
            for l in poly.loop_indices:
                co=mesh.vertices[mesh.loops[l].vertex_index].co
                uv.data[l].uv=(co.dot(u)/scale,co.dot(v)/scale)
        obj=bpy.data.objects.new(name,mesh)
        collections[level].objects.link(obj)
        mesh.calc_loop_triangles()
        audit[name]=dict(counts,materials=names,triangles=len(mesh.loop_triangles))
        obj.select_set(True)

# Export before arranging the modelling gallery. Keep each pivot at the
# survey origin, including the waterwheel's journal.
bpy.ops.export_scene.gltf(filepath=str(STAGE/'raw.glb'),export_format='GLB',
    use_selection=True,export_yup=True,export_texcoords=True,export_normals=True,
    export_animations=False,export_cameras=False,export_lights=False)
maps={'Ashlar':'medieval_blocks_05','Limestone':'stone_wall_02','Clay':'clay_roof_tiles','Slate':'clay_roof_tiles'}
for name,texture in maps.items():
    m=materials[name]
    nodes=m.node_tree.nodes
    p=nodes['Principled BSDF']
    def link(a,s,b,t):
        m.node_tree.links.new(a.outputs[s],b.inputs[t])
    for k,channel in enumerate(('diff','nor_gl','arm')):
        tex=nodes.new('ShaderNodeTexImage')
        tex.location=(-830,-k*325)
        tex.image=bpy.data.images.load(str(WEB/'heritage'/f'{texture}_{channel}_1k.jpg'),check_existing=True)
        if channel!='diff':
            tex.image.colorspace_settings.name='Non-Color'
        if k==0:
            if name=='Slate':
                mix=nodes.new('ShaderNodeMixRGB')
                mix.location=(-380,220)
                mix.blend_type='MULTIPLY'
                mix.inputs[0].default_value=1
                mix.inputs[2].default_value=(.12,.82,1,1)
                link(tex,0,mix,1)
                link(mix,0,p,'Base Color')
            else:
                link(tex,0,p,'Base Color')
        elif k==1:
            bump=nodes.new('ShaderNodeNormalMap')
            bump.location=(-360,-320)
            link(tex,0,bump,'Color')
            link(bump,0,p,'Normal')
        else:
            sep=nodes.new('ShaderNodeSeparateColor')
            sep.location=(-360,-600)
            link(tex,0,sep,0)
            link(sep,1,p,'Roughness')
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
