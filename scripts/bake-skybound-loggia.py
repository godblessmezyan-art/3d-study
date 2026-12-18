"""Blender 5.3.1 recipe. Millimetric masonry, in metres, +X street front.

blender -b --factory-startup --python scripts/bake-skybound-loggia.py
Append -- loggia.blend [loggia.png] for editable source and a studio preview.
"""
import base64
from math import cos, sin, pi, tau, sqrt
import json
from pathlib import Path
import struct
import sys

import bpy
import bmesh
from mathutils import Vector
from mathutils.bvhtree import BVHTree

dest = Path(__file__).resolve().parents[1] / 'apps/web/train/heritage/loggia-mesh.js'
bpy.ops.wm.read_factory_settings(use_empty=True)
cream, shell, honey, plaster = 0xf4e4c6, 0xe0caa6, 0xe3b078, 0xd59766
gold, teal, oak, iron, glass = 0xd99a41, 0x2c665e, 0x5f3727, 0x3c3540, 0x285069
shadow, brick = 0x9d785b, 0x973e29
vertices, faces, pigments, groups = [], [], [], []
facades = [(x, z, q) for x, q in [(3.05, 0), (-3.05, 2)] for z in [0, 4.2, -4.2]]
returns = [(0, 6.3, -1), (0, -6.3, 1)]
piers = [(x, z, 0) for x in [3.05, -3.05] for z in [-2.1, 2.1, -6.3, 6.3]]


def solid(rings, pigment):
    """Loft polygonal profiles into closed solids. Rings share vertices."""
    start = len(vertices)
    size = len(rings[0])
    faces.append(tuple(range(start, start+size)))
    for i, ring in enumerate(rings):
        for x, y, z in ring:
            vertices.append((x, -z, y))
            pigments.append(pigment)
        if i:
            a = start+i*size
            for k in range(size):
                u, v = a+k, a+(k+1) % size
                faces.append((u-size, u, v, v-size))
    faces.append(tuple(reversed(range(a, a+size))))


def slab(x, depth, outline, pigment):
    solid([[(x+d, y, z) for z, y in outline] for d in (-depth/2, depth/2)], pigment)


def box(x, y, z, depth, height, width, pigment):
    slab(x, depth, [(z+u*width/2, y+v*height/2)
                    for u,v in [(-1,-1), (1,-1), (1,1), (-1,1)]], pigment)


def turned(x, z, section, pigment, n=12):
    solid([[(x+r*cos(tau*i/n), y, z+r*sin(tau*i/n)) for i in range(n)]
           for y, r in section], pigment)


def finish(name, copies):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    assert not mesh.validate(), name
    bm = bmesh.new()
    bm.from_mesh(mesh)
    assert all(edge.is_manifold for edge in bm.edges)
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    bm.to_mesh(mesh)
    bm.free()
    mesh.update()
    linked = []
    for i, (x, z, q) in enumerate(copies):
        obj = bpy.data.objects.new(f'GEO-{name}-{i+1}', mesh)
        obj.location = (x, -z, 0)
        obj.rotation_euler.z = q*pi/2
        bpy.context.collection.objects.link(obj)
        linked.append(obj)
    groups.append((mesh, linked, copies, pigments.copy()))
    vertices.clear()
    faces.clear()
    pigments.clear()


# Tuscan order with a stepped plinth, torus and scotia, entasis and an
# echinus. The base is also the collision footprint in the street plan.
for y, r, h, color in [(.16,.45,.38,shadow), (.37,.43,.09,cream),
                       (.59,.39,.39,shell), (.8,.42,.09,cream),
                       (3.71,.405,.14,shell), (3.82,.45,.1,cream)]:
    box(0,y,0,r*2,h,r*2,color)
turned(0,0,[(.83,.35),(.87,.39),(.93,.39),(.98,.3),(1.03,.28),
            (1.05,.33),(1.1,.33),(1.15,.28)],cream)
turned(0,0,[(1.14,.27),(1.96,.269),(3.37,.232),(3.41,.28)],shell,16)
turned(0,0,[(3.34,.265),(3.4,.28),(3.47,.26),(3.56,.32),(3.6,.37),(3.66,.37)],cream)
finish('Portico-column',piers)


def arcade(half, rise, n):
    # The return arch is wider with a lower spring-to-span ratio. Each
    # cut voussoir runs through the entire depth, visible from beneath.
    radius = half-.37
    y = 3.856
    def point(a, t=0):
        return ((radius+t)*cos(a), y+(rise+t)*sin(a))
    for j in (-1,1):
        box(0,5.06,j*(half-.175),.58,2.42,.35,shadow)
    opening = [point(pi*i/n) for i in range(n+1)]
    slab(0,.54,opening+[(-radius,6.27),(radius,6.27)],honey)
    for i in range(n):
        key = i == n//2
        a,b = pi*i/n+.003,pi*(i+1)/n-.003
        rim = .49 if key else .31
        slab(0,.91 if key else .745,
             [point(a,-.08 if key else -.025),point(a,rim),point(b,rim),point(b,-.08 if key else -.025)],
             cream if key or i%2 else shell)
        slab(.38,.115,[point(a,.225),point(a,.296),point(b,.296),point(b,.225)],cream)
    for j in [-1,1]:
        # Solar medallions cut into the spandrels.
        u = j*(half-.39)
        for x,r,tint in [(.29,.296,shell),(.34,.243,teal),(.374,.138,gold)]:
            slab(x,.065,[(u+r*sin(i*pi/5),5.66+r*cos(i*pi/5)) for i in range(10)],tint)
    box(.23,6.09,0,.39,.13,half*2,shell)


arcade(2.1,1.81,15)
finish('Round-arch',facades)
arcade(3.05,1.87,17)
finish('Segmental-arch',returns)

# Upper level. Recess the fanlights behind two concentric mouldings.
# Real stone mullions, projecting sill, fixed shutters and iron balcony.
def piano_nobile():
    y, r = 9.54, .91
    for sign in [-1,1]:
        box(.313,8.14,sign*1.013,.24,2.87,.215,cream)
        box(.36,y,sign*1.014,.29,.136,.35,shell)
        box(.267,8.09,sign*1.46,.136,2.62,.58,teal)
        for j in range(8):
            box(.342,6.941+j*.321,sign*1.46,.052,.05,.58,0x204841)
        for j in range(3):
            box(.303,8.14,sign*(.105+j*.269),.104,2.72,.038,oak)
    for j in range(5):
        box(.305,6.86+j*.665,0,.121,.069,1.86,oak)
    box(.229,8.14,0,.127,2.88,1.82,glass)
    box(.31,8.14,0,.163,2.85,.122,oak)
    def polar(a,rad):
        return (rad*cos(a),y+rad*sin(a))
    slab(.24,.1,[polar(i*pi/12,r+.036) for i in range(13)],0x37647b)
    for i in range(12):
        a,b = i*pi/12,(i+1)*pi/12
        slab(.32,.2,[polar(a,r),polar(a,r+.21),polar(b,r+.21),polar(b,r)],shell if i%2 else cream)
        if i%2==0 and i:
            slab(.345,.05,[polar(a-.021,.21),polar(a-.021,r),polar(a+.021,r),polar(a+.021,.21)],gold)
    slab(.36,.127,[polar(i*pi/8,.25) for i in range(9)],gold)
    slab(.421,.142,[(-.097,10.391),(.097,10.391),(.166,10.823),(-.166,10.823)],cream)
    box(.328,10.98,0,.36,.119,2.81,cream)
    slab(.235,.233,[(-1.4,11.032),(1.4,11.032),(0,11.562)],shell)
    slab(.336,.11,[(-.957,11.082),(.957,11.082),(0,11.427)],brick)
    for sign in [-1,1]:
        slab(.324,.38,[(0,11.61),(0,11.505),(sign*1.5,11.023),(sign*1.5,11.126)],cream)
    box(.373,6.73,0,1.169,.183,2.694,cream)
    for j in [-1,1]:
        box(.5,7.778,j*1.238,.852,.071,.085,iron)
        box(.889,7.293,j*1.238,.136,1.092,.136,shell)
        box(.889,7.86,j*1.238,.16,.122,.16,gold)
    for j in range(-5,6):
        box(.877,7.302,j*.209,.046,.956,.046,iron)
    for h in [7.02,7.63,7.78]:
        box(.881,h,0,.088,.06,2.513,gold if h==7.78 else iron)


piano_nobile()
finish('Merchant-balcony',facades+returns)

for sign in [-1,1]:
    # Flank rustication and moulded corner pilasters.
    for j in range(9):
        box(.197,6.914+j*.556,sign*2.2,.256,.551,1.11 if j%2 else 1.25,cream if j%2 else shell)
finish('Return-quoin',returns)

box(0,9.24,0,.602,5.302,.66,cream)
for height,width in [(6.845,.79),(7.053,.69),(11.28,.7),(11.45,.794),(11.705,.895)]:
    box(0,height,0,width,.16,width,shell)
finish('Upper-pilaster',piers)

for y,d,h,w,col in [(6.226,6.91,.275,13.37,cream),(6.414,6.858,.196,13.22,shadow),
                    (6.602,7.108,.231,13.55,cream),(9.225,6.435,5.098,12.955,plaster),
                    (11.744,6.871,.201,13.34,cream),(11.942,7.078,.21,13.565,shadow),
                    (12.214,7.208,.363,13.66,cream),(12.359,7.522,.096,13.851,shell)]:
    box(0,y,0,d,h,w,col)
finish('Ochre-hall',[(0,0,0)])

# Coffer beams bridge the two arcades. Decorative field and central boss
# are geometrically recessed under each bay instead of a painted ceiling.
box(0,6.054,0,5.661,.167,4.2,oak)
for j in (-1,1):
    box(0,5.908,j*1.937,5.71,.235,.167,honey)
    box(j*2.531,5.923,0,.177,.185,4.19,honey)
    box(0,5.924,j*1.49,4.393,.176,.087,gold)
    box(j*2.161,5.924,0,.081,.176,3.0,gold)
box(0,5.94,0,4.299,.132,2.947,teal)
turned(0,0,[(5.779,.448),(5.898,.59)],brick)
turned(0,0,[(5.67,.121),(5.781,.327)],gold)
finish('Painted-soffit',[(0,z,0) for z in [0,4.2,-4.2]])

# Trace deterministic ambient visibility on the linked assembly. A module
# shares the bake of its first copy, never the time-dependent sun shadow.
bpy.context.view_layer.update()
points, triangles = [], []
for mesh, linked, _, _ in groups:
    mesh.calc_loop_triangles()
    assert all(t.area > 0 for t in mesh.loop_triangles)
    for obj in linked:
        start = len(points)
        points.extend(obj.matrix_world @ v.co for v in mesh.vertices)
        triangles.extend(tuple(start+i for i in t.vertices) for t in mesh.loop_triangles)
tree = BVHTree.FromPolygons(points, triangles, all_triangles=True)
samples = []
for i in range(48):
    z = (i+.5)/24-1
    a = i*2.399963
    samples.append(Vector((cos(a)*sqrt(1-z*z),sin(a)*sqrt(1-z*z),z)))


def visibility(p, n):
    total = 0
    for ray in samples:
        factor = n.dot(ray)
        if factor > 0:
            distance = tree.ray_cast(p,ray,1.833)[3]
            if distance is not None:
                total += factor*(1-distance/1.833)
    return max(.61,1-total*.038)


modules = []
for mesh, linked, copies, palette in groups:
    basis = linked[0].matrix_world
    layer = mesh.color_attributes.new(name='Fresco',type='BYTE_COLOR',domain='CORNER')
    buf = bytearray(struct.pack('<H',len(mesh.loops)))
    for face in mesh.polygons:
        n = basis.to_3x3() @ face.normal
        for k in face.loop_indices:
            i = mesh.loops[k].vertex_index
            v = mesh.vertices[i].co
            p = basis @ v.lerp(face.center,.025) + n*.009
            light = visibility(p,n)
            rgb = [round(((palette[i] >> bit)&255)*light) for bit in (16,8,0)]
            layer.data[k].color_srgb = (*[c/255 for c in rgb],1)
            buf.extend(struct.pack('<hhhBBB',round(v.x*2000),round(v.z*2000),round(-v.y*2000),*rgb))
    for t in mesh.loop_triangles:
        buf.extend(struct.pack('<HHH',*t.loops))
    modules.append((copies,base64.b64encode(buf).decode('ascii')))
    print(mesh.name,len(copies)*len(mesh.loop_triangles))
with dest.open('w',encoding='utf8',newline='\n') as output:
    output.write('// Generated in Blender by scripts/bake-skybound-loggia.py\n')
    output.write('export const modules='+json.dumps(modules,separators=(',',':'))+';\n')
print('Loggia',len(triangles),'triangles',dest.stat().st_size,'bytes')

args = sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
if args:
    bpy.ops.wm.save_as_mainfile(filepath=str(Path(args[0]).resolve()))
if len(args)>1:
    scene = bpy.context.scene
    scene.render.engine = 'BLENDER_WORKBENCH'
    scene.display.shading.color_type = 'VERTEX'
    scene.display.shading.light = 'STUDIO'
    scene.display.shading.show_cavity = True
    scene.render.resolution_x, scene.render.resolution_y = 1200,960
    bpy.ops.object.camera_add(location=(21,-12,8))
    camera = bpy.context.object
    camera.name = 'Loggia-preview'
    scene.camera = camera
    camera.data.lens = 39
    camera.rotation_euler = (Vector((0,0,6.2))-camera.location).to_track_quat('-Z','Y').to_euler()
    scene.render.filepath = str(Path(args[1]).resolve())
    bpy.ops.render.render(write_still=True)
