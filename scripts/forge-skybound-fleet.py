"""Blender --background --factory-startup --python scripts/forge-skybound-fleet.py
Build local, metre-scale GLBs. Model coordinates are the same Y-up, -Z-forward
frame used by vehicle/flight.js. Bake bevels and combine by material at export.
"""
import bpy
import bmesh
import json
import math
from mathutils import Vector
from pathlib import Path

out = Path(__file__).resolve().parents[1] / 'apps/web/train/vehicle/models'
out.mkdir(exist_ok=True)
pi, cos, sin = math.pi, math.cos, math.sin
def vec(p):
    x, y, z = p
    return Vector((x, -z, y))

def material(name, hexcode, metal=.45, rough=.32, glow=0):
    m = bpy.data.materials.new('PBR-'+name)
    m.use_nodes = True
    bs = m.node_tree.nodes.get('Principled BSDF')
    color = [pow(int(hexcode[i:i+2],16)/255,2.2) for i in (0,2,4)] + [1]
    bs.inputs['Base Color'].default_value = color
    bs.inputs['Roughness'].default_value = rough
    bs.inputs['Metallic'].default_value = metal
    if glow:
        bs.inputs['Emission Color'].default_value = color
        bs.inputs['Emission Strength'].default_value = glow
    return m

gold = material('hammered-brass','e5a94f',.74,.29)
dark = material('blued-steel','23344a',.63)
cream = material('ivory','f9e7be',.23)
wood = material('walnut','88452b',.12,.5)
cloth = material('wine','9b2637',.03,.72)
glass = material('glazed-celadon','138b9c',.48,.16,.15)
ember = material('lantern','ffb453',0,.35,2.7)
wing = material('membrane','92354c',.2,.42)
batches = {}

def emit(name, verts, faces, mat, bevel=0, smooth=False):
    bm = bmesh.new()
    v = [bm.verts.new(vec(p)) for p in verts]
    for f in faces:
        bm.faces.new([v[i] for i in f])
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    if bevel:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel,
                        segments=2, affect='EDGES', clamp_overlap=True)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    if smooth:
        for face in mesh.polygons:
            face.use_smooth = True
    key = (part, mat)
    if key not in batches:
        batches[key] = bmesh.new()
    batches[key].from_mesh(mesh)
    bpy.data.meshes.remove(mesh)

def rings(name, loops, mat, smooth=False, bevel=0, close=False):
    n = len(loops[0])
    h = len(loops)
    faces = [] if close else [list(range(n)), list(range((h-1)*n,h*n))]
    for j in range(h if close else h-1):
        for i in range(n):
            a,b = j*n, ((j+1)%h)*n
            k = (i+1)%n
            faces.append([a+i,a+k,b+k,b+i])
    emit(name, sum(loops, []), faces, mat, bevel, smooth)

def box(x,y,z,w,h,l,m,b=.025):
    rings('panel', [[(x+i*w/2,y+j*h/2,z+k*l/2) for i,j in [(-1,-1),(1,-1),(1,1),(-1,1)]]
                    for k in (-1,1)], m, bevel=min(b,min(w,h,l)*.23))

def rod(p,q,r,m,end=None,n=12):
    a,b=Vector(p),Vector(q)
    d=(b-a).normalized()
    u=d.cross(Vector((0,1,0) if abs(d[1])<.9 else (1,0,0))).normalized()
    v=d.cross(u)
    rings('shaft',[[point+radius*(u*cos(i*2*pi/n)+v*sin(i*2*pi/n)) for i in range(n)]
                   for point,radius in ((a,r),(b,end if end is not None else r))],m,True)

def hoop(x,y,z,r,t,m,horizontal=False,n=32):
    loops=[]
    for i in range(n):
        a=2*pi*i/n
        loop=[]
        for k in range(6):
            b=k*pi/3
            w=(r+t*cos(b))
            j,l=w*sin(a),t*sin(b)
            loop.append((x+w*cos(a),y+(l if horizontal else j),z+(j if horizontal else l)))
        loops.append(loop)
    rings('ring',loops,m,True,close=True)

def loft(x,profiles,m,n=16):
    # station, vertical centre, half-beam, half-depth
    rings('shell',[[(x+w*cos((i+.5)*2*pi/n),y+h*sin((i+.5)*2*pi/n),z)
                     for i in range(n)] for z,y,w,h in profiles],m,True)

def vane(points,thick,m):
    rings('foil',[[(x,y+j*thick,z) for x,y,z in points] for j in (-.5,.5)],m,bevel=thick*.22)

def turbine(x,y,z,r):
    loft(x,[(z-4*r,y,.2*r,.2*r),(z-2*r,y,r,r),(z-.35*r,y,r,r),(z,y,.83*r,.83*r)],dark)
    for i in range(5):
        hoop(x,y,z-i*r*.47,r*(.82 if i==0 else 1),r*.075,light if i in (0,3) else gold)
    for k in range(10):
        a=k*pi/5
        rod((x+.2*r*cos(a),y+.2*r*sin(a),z+.03),(x+.8*r*cos(a+.55),y+.8*r*sin(a+.55),z+.03),.06*r,gold)
    rod((x,y,z),(x,y,z+.19*r),.52*r,light,.23*r)

def cannon(x,y,z,r):
    rod((x,y,z),(x,y,z-6*r),r,dark,.75*r)
    for i in (1,3.8,5.7):
        hoop(x,y,z-i*r,r*.94,r*.16,gold,n=16)
    rod((x,y,z-6*r),(x,y,z-6.15*r),r*.56,light)

def skiff():
    loft(0,[(-6,0,.045,.06),(-3.2,.2,.94,.53),(-.4,.24,1.23,.79),(2.8,.25,.88,.65),(3.3,.24,.55,.49)],body)
    loft(0,[(-2.4,.7,.15,.1),(-1,.88,.65,.47),(.52,.91,.72,.58),(1.65,.6,.35,.3)],glass)
    for side in (-1,1):
        for i in range(3):
            s=side
            vane([(.6*s,.3,-2+i),((5.1-.35*i)*s,.55,1.15+i*1.12),
                  ((4.72-.5*i)*s,.4,1.74+i*1.12),(.61*s,.09,.28+i)],.23,body if i!=1 else cream)
            rod((.6*s,.41,-2+i),((5.1-.35*i)*s,.67,1.15+i*1.12),.068,gold,.021)
        vane([(s,.32,1.3),(s*1.45,2.6,3.6),(s*1.56,2.7,4.2),(s*1.35,.41,3.1)],.17,body)
        turbine(1.35*s,.39,3.42,.68)
        cannon(s*2.55,.42,.86,.36)
        rod((.09*s,.09,-5.9),(.88*s,.63,-1.55),.05,gold,.11)
    turbine(0,.16,3.54,.53)
    for i in range(3):
        rod((-.64,1.06,i*.56-.74),(0,1.46,i*.56-.74),.044,gold)
        rod((.64,1.06,i*.56-.74),(0,1.46,i*.56-.74),.044,gold)

def cabin():
    global part
    part = 'Interior'
    box(0,-.15,0,6.5,.3,16.8,wood)
    box(0,.009,0,1.81,.018,16.6,cloth,0)
    for s in (-1,1):
        box(.84*s,.025,0,.032,.014,16.6,gold,0)
        for j in range(6):
            box((1+j*.37)*s,.011,0,.018,.015,16.4,dark,0)
        box(s*3.16,1.49,0,.21,3,16.55,body)
        for z in (-3,3.5):
            box(2.14*s,1.5,z,2,3,.19,wood)
            box(1.15*s,1.4,z,.1,2.8,.28,gold)
            box(1.15*s,2.18,z,.13,.61,.32,light)
        for z in (-8,-5.8,-3,0,3.5,5.8,8):
            box(s*3,1.5,z,.22,3,.23,gold)
            box(s*2.9,2.23,z,.11,.49,.24,ember)
            rod((s*3,2.13,z),(s*2.27,2.91,z),.09,gold)
            box(s*1.5,2.91,z,3,.14,.2,dark)
        # Side workstations, trim strips and floating dials
        for z in ([-4.7,6.15] if s<0 else [-4.7]):
            box(s*2.75,.48,z,.68,.96,1.65,dark)
            box(s*2.7,.97,z,.78,.08,1.75,gold)
            box(s*2.73,1.43,z,.14,.76,1.45,glass)
            for i in range(6):
                box(s*2.63,1.36,z-.53+i*.21,.04,.16+.18*sin(i)**2,.096,light)
                rod((s*2.54,1,z-.53+i*.21),(s*2.54,1.08,z-.53+i*.21),.052,ember,n=8)
        # Daybeds, cushions, end tables
        box(s*2.39,.22,.28,1.18,.44,3.65,wood)
        box(s*2.39,.52,.28,1.15,.21,3.57,cream,.09)
        box(s*2.39,.66,.81,1.16,.14,2.24,body,.045)
        box(s*2.39,.73,-1.01,.94,.23,.59,cream,.1)
        box(s*2.4,1.37,.47,1.22,.105,3.59,gold)
        box(s*2.39,1.5,.47,1.13,.2,3.54,cream)
        box(s*2.39,1.65,.94,1.14,.14,2.32,body)
        for k in (-1.44,2.29):
            rod((s*1.83,0,k),(s*1.83,1.66,k),.045,gold)
    for z in (-3,3.5):
        box(0,2.69,z,2.26,.59,.27,dark)
        box(0,2.56,z,1.61,.042,.29,light)
    box(0,1.5,8.29,6.3,3,.18,body)
    box(0,.46,-8.3,6.3,.92,.18,body)
    box(0,2.77,-8.3,6.3,.46,.18,body)
    for x in (-3,-1.64,1.64,3):
        box(x,1.7,-8.3,.09,1.7,.12,gold)
    box(0,.77,-8.05,2.3,.38,.53,dark)
    hoop(0,1.07,-7.84,.32,.045,gold)
    for i in range(5):
        a=i*2*pi/5
        rod((0,1.07,-7.84),(.42*sin(a),1.07+.42*cos(a),-7.84),.024,wood)
    rod((1.97,.08,6.2),(1.97,2.95,6.2),.43,light)
    for i in range(7):
        hoop(1.97,.26+i*.4,6.2,.56,.077,gold,True)
    part='Hull'

def big(kind):
    loft(0,[(-14,-.45,.08,.1),(-10,-1,2.68,1.12),(-7,-1.35,3.83,1.57),
            (5,-1.58,3.97,1.82),(9,-1.37,3.1,1.37),(11,-.77,1.1,.69)],body)
    box(0,3.13,0,6.51,.3,16.95,body)
    box(0,3.3,0,5.97,.1,16.16,dark)
    cabin()
    # Aft gallery and the gilded solar crest seen in the chase camera.
    for y in (.12,1.06,2.32,3.06):
        box(0,y,8.46,6.68,.13,.29,gold)
    for i in range(-4,5):
        box(.69*i,1.69,8.46,.58,1.09,.13,glass)
        box(.69*i,1.67,8.54,.46,.77,.05,light)
        box(.69*i,1.67,8.6,.055,1.03,.07,gold)
    for s in (-1,1):
        box(s*2.18,3.39,0,.08,.09,16.5,gold)
        for i in range(10):
            z=-7.2+1.6*i
            box(s*2.68,3.4,z,.69,.09,1.33,body)
            rod((s*1.93,3.41,z),(.17*s,3.41,z-.9),.032,gold,n=6)
        for x in (1.42,2.8):
            rod((s*x,.21,8.54),(s*x,3.13,8.54),.115,gold)
        for i in range(3):
            rod((s*.54,1.67,8.74),(s*(3.46-.35*i),2.95-i*.46,8.68),.13,gold,.03)
        for y in (0,3.1):
            box(3.27*s,y,0,.2,.17,17,gold)
        for i in range(10):
            z=-7.4+i*1.62
            box(3.29*s,1.63,z,.12,1.39,1.06,gold)
            box(3.36*s,1.63,z,.08,1.21,.94,glass)
            box(3.41*s,1.63,z,.04,.08,.94,light)
            rod((3.49*s,.05,z),(1.72*s,-2.69,z*.78),.076,gold)
        rod((0,-.4,-14),(3.3*s,.19,-8.45),.115,gold)
        for j in range(4):
            vane([(3*s,.35,-6+j*2),(s*(8.8-.3*j),.8,-1.85+j*2.64),
                  (s*(8.57-.33*j),.55,-.68+j*2.64),(3*s,.32,-1.75+j*2)],.44,cream if j%2 else body)
            rod((3*s,.59,-6+j*2),(s*(8.8-.3*j),1.03,-1.85+j*2.64),.116,gold,.049)
        turbine(4.8*s,.36,9.9,1.43)
        cannon(3.91*s,.58,-4.4,.86)
        cannon(6.02*s,.65,-1.7,.51)
        vane([(s*3,1,6),(s*5.8,5.2,9),(s*5.9,5.3,10),(s*4,1,9)],.36,body)
    rod((0,1.71,8.51),(0,1.71,8.9),1.03,dark)
    for r in (.48,.93,1.06):
        hoop(0,1.71,8.92,r,.051,gold if r!=.48 else light)
    for i in range(8):
        a=i*pi/4
        rod((0,1.71,9),(.93*cos(a),1.71+.93*sin(a),9),.135,gold,.009,n=6)
    for z in (-5.8,4.5):
        rod((0,3.23,z),(0,3.83,z),1.56,gold,1.38,n=24)
        for x in (-.53,.53):
            cannon(x,4.09,z,.49)
    turbine(0,-.75,11,1.25)
    if kind=='shade':
        loft(0,[(-14,7.6,.06,.05),(-10,7.6,3.86,2.15),(-5,7.6,5,3.25),
                (5,7.6,5,3.25),(10,7.6,3.86,2.15),(14,7.6,.06,.05)],body,24)
        for a in range(12):
            x,y=cos(a*pi/6),sin(a*pi/6)
            points=[(x*r,7.6+y*h,z) for z,r,h in [(-14,.1,.1),(-10,3.9,2.2),(-5,5,3.3),(5,5,3.3),(10,3.9,2.2),(14,.1,.1)]]
            for p,q in zip(points,points[1:]):
                rod(p,q,.075,light if a%3==0 else gold,n=6)
        for z in (-5,5):
            for s in (-1,1):
                rod((s*3,2,z),(s*4.9,7.6,z),.12,gold)
    elif kind=='sail':
        for z,h in ((-3,10),(4,7)):
            rod((0,3.25,z),(0,3.5+h,z),.16,wood,.05)
            for j in range(3):
                y=3.5+h*j/3
                w=5-j*1.22
                rod((-w,y,z),(w,y,z),.088,gold)
                for s in (-1,1):
                    vane([(0,y,z),(s*w,y,z),(s*(w-1.48),y+h*.32,z),(0,y+h*.32,z-1.2)],.09,cream if j%2==0 else light)
    else:
        for i in range(3):
            hoop(0,5,.42*i,2.77-i*.37,.136,light if i==1 else gold)

def disc():
    rod((0,-1,0),(0,.07,0),1.6,body,4.75,48)
    rod((0,.06,0),(0,.77,0),4.75,gold,1.59,48)
    for i in range(24):
        a=pi*i/12
        x,z=cos(a),sin(a)
        rod((x*1.62,.78,z*1.62),(x*4.55,.16,z*4.55),.095,dark,.24)
        rod((x*4.5,.26,z*4.5),(x*4.88,.26,z*4.88),.106,light)
    for r in (1.6,2.72,4.88,5.43):
        hoop(0,.07,0,r,.094,light if r!=4.88 else gold,True,56)
    loft(0,[(-1.6,.79,.1,.2),(0,.83,1.63,1.22),(1.6,.79,.1,.2)],glass)

def dragon():
    global part
    loft(0,[(-9,1,.65,.33),(-7,1,1.24,.87),(-6,1,.85,.74),(-3,.1,1,.81),
            (0,.4,1.64,1.68),(3,.19,1.3,1),(7,.15,.47,.51),(13,1,.05,.1)],body)
    for j in range(14):
        z=j-5
        y=1.22+.79*cos(z*.4)
        rod((0,y-.67,z),(0,y+1.15,z+1),.5,gold,.015)
    for s in (-1,1):
        rod((s*.66,1.6,-7),(s*1.54,3.1,-4),.4,gold,.023)
        rod((s*.82,1.27,-7.61),(s*1.21,1.44,-7.5),.18,light)
        for z in (-1.7,2.4):
            rod((s*.67,.18,z),(s*1.65,-1.8,z+1.8),.57,body,.25)
            for j in range(3):
                rod((s*1.65,-1.8,z+1.8),(s*(1.42+j*.24),-2.42,z+1.1),.14,gold,.012)
        part='WingL' if s<0 else 'WingR'
        wrist=(s*4.5,2.75,-2.15)
        rod((0,.17,0),wrist,.67,body,.4)
        pts=[(s*1.2,.3,-1.86),(s*11,2.5,-5),(s*10.5,1.45,1.21),(s*8,.86,4.42),(s*3,.73,6),(s*.53,.33,1)]
        for p,q in zip(pts,pts[1:]):
            rod(wrist,q,.24,body,.018)
            vane([wrist,p,q],.12,wing)
        part='Hull'

palette={'skiff':('147688','46f6ff'),'warship':('f1dbac','ffc335'),'shade':('402756','c68aff'),
         'sail':('137062','71ffc4'),'ring':('214a52','57ffec'),'dragon':('4c263b','ff581e')}
for kind,(base,accent) in palette.items():
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete(use_global=False)
    batches.clear()
    body=material(kind,base,.43,.29)
    light=material(kind+'-rune',accent,0,.24,3)
    part='Hull'
    if kind=='skiff': skiff()
    elif kind=='ring': disc()
    elif kind=='dragon': dragon()
    else: big(kind)
    faces=0
    for (name,m),bm in batches.items():
        mesh=bpy.data.meshes.new(name)
        bm.to_mesh(mesh)
        bm.free()
        mesh.materials.append(m)
        obj=bpy.data.objects.new('GEO-'+name+'-'+m.name,mesh)
        bpy.context.collection.objects.link(obj)
        faces+=len(mesh.polygons)
    bpy.ops.export_scene.gltf(filepath=str(out/(kind+'.glb')), export_format='GLB',export_yup=True)
    print(json.dumps({'vehicle':kind,'faces':faces,'materials':len(batches)}))
