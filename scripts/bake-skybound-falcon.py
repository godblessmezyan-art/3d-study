"""Build the Sunfalcon and bake its joint-local, indexed meshes for Three.

blender --background --factory-startup --python scripts/bake-skybound-falcon.py
Append -- model.blend for an editable source file, optionally followed by
a PNG path for a studio preview. No Blender dependency at runtime.
"""
import base64
from math import cos, sin, tau, pi, sqrt
from pathlib import Path
import struct
import sys
import bpy
import bmesh
from mathutils import Vector

DEST = Path(__file__).resolve().parents[1] / 'apps/web/train/wildlife/sunfalcon.js'
V = Vector
ivory, bronze, ink, honey, copper = 0xffefc5, 0xa44c20, 0x1e2637, 0xffbd4a, 0xe88429
teal, deep, white = 0x237f8a, 0x14365a, 0xf1ffff
bpy.ops.wm.read_factory_settings(use_empty=True)
verts, tints, faces = [], [], []
meshes = {}


def rgb(tint, value=1):
    return tuple(min(255,round(((tint >> i)&255)*value)) for i in (16,8,0))


def vertex(p, tint, value=1):
    verts.append((p[0],-p[2],p[1]))
    tints.append(rgb(tint,value))
    return len(verts)-1


def fuselage(rows, segments=18, z=0):
    """Loft the body, head and beak along X. Adjacent rings share vertices."""
    old = []
    for x, y, height, width, top, belly in rows:
        ring = []
        for i in range(segments):
            a = tau*i/segments
            p = (x, y+height*cos(a), z+width*sin(a))
            ring.append(vertex(p,top if cos(a)>-.27 else belly,.91+.12*cos(a)))
        if old:
            for i in range(segments):
                faces.append((old[i-1],old[i],ring[i],ring[i-1]))
        else:
            faces.append(tuple(reversed(ring)))
        old=ring
    faces.append(tuple(ring))


def plume(start, end, width, tint, tip, camber=.1, bank=0, swept=.04):
    """A raised rachis divides two curved asymmetric vanes."""
    base = V(start)
    axis = V(end)-base
    across = V((-axis.z,0,axis.x)).normalized()
    up = across.cross(axis).normalized()
    lateral = across*cos(bank)+up*sin(bank)
    old = []
    for k,(f,w) in enumerate([(0,.24),(.32,.75),(.59,1),(.81,.83),(.94,.49),(1,.043)]):
        center = base + axis*f + up*(sin(f*pi)*camber) + lateral*(swept*f*f)
        row = []
        for angle in [-1,0,1]:
            p = center + lateral*(angle*width*w)
            if not angle:
                p += up*(width*w*.23)
            row.append(vertex(p,tip if k>=4 else tint,[.82,1.13,.94][angle+1]))
        if old:
            for j in [0,1]:
                faces.append((old[j],old[j+1],row[j+1],row[j]))
        old = row


def bake(name, offset=(0,0,0)):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts,[],faces)
    mesh.validate()
    mesh.update()
    attr = mesh.color_attributes.new(name='Plumage',type='BYTE_COLOR',domain='POINT')
    for i,tint in enumerate(tints):
        attr.data[i].color_srgb=(*[c/255 for c in tint],1)
    for face in mesh.polygons:
        face.use_smooth=True
    obj=bpy.data.objects.new(name,mesh)
    obj.location=(offset[0],-offset[2],offset[1])
    bpy.context.collection.objects.link(obj)
    # Quantise into 9 bytes per point. Maintain local joint coordinates
    # to avoid shifting the pivot when an artist revises a wing.
    mesh.calc_loop_triangles()
    packed=bytearray(struct.pack('<H',len(mesh.vertices)))
    for v in mesh.vertices:
        x,z,y=v.co
        packed.extend(struct.pack('<hhhBBB',round(x*4096),round(y*4096),round(-z*4096),*tints[v.index]))
    for tri in mesh.loop_triangles:
        assert tri.area>0
        packed.extend(struct.pack('<HHH',*tri.vertices))
    meshes[name]=base64.b64encode(packed).decode('ascii')
    print(name,len(verts),'vertices',len(mesh.loop_triangles),'triangles')
    verts.clear()
    faces.clear()
    tints.clear()
    return obj


# Body and mantle overlap the tail hinge. The hooked bill and swept crest
# make the head readable even when silhouetted over sunlit water.
fuselage([
    (-1.84,.11,.11,.13,deep,bronze),(-1.42,.09,.21,.21,deep,bronze),
    (-1.03,.025,.29,.26,teal,honey),(-.49,-.008,.411,.391,teal,honey),
    (.17,.005,.52,.471,bronze,ivory),(.55,.014,.578,.49,copper,ivory),
    (.99,.061,.551,.432,copper,ivory),(1.31,.147,.407,.323,honey,ivory),
    (1.53,.283,.307,.253,honey,ivory),(1.75,.387,.304,.273,honey,ivory),
    (1.93,.435,.284,.251,ivory,honey),(2.12,.437,.217,.219,ivory,honey),
    (2.27,.383,.111,.135,ivory,honey),(2.31,.372,.065,.072,bronze,honey)])
fuselage([(2.14,.388,.148,.181,honey,bronze),(2.34,.37,.122,.144,copper,bronze),
          (2.516,.322,.088,.083,bronze,ink),(2.59,.254,.063,.046,ink,ink),
          (2.61,.139,.007,.009,ink,ink)],12)
for side in [-1,1]:
    for r,shade,d in [(.088,ink,.233),(.049,honey,.258),(.033,ink,.278),(.012,white,.296)]:
        fuselage([(2.041+r*sin(a),.468+(.015 if shade==white else 0),
                   cos(a)*r,cos(a)*r*.47,shade,shade) for a in [-1.46,-.9,0,.9,1.46]],10,d*side)
    for i in range(5):
        f=i/4
        plume((2.12,.562,.117*side),(1.14-.73*f,.45+.63*f,.349*side),
              .086,copper if i%2 else honey,ivory,.11,side*1.13)
    for i in range(9):
        f=i/8
        plume((1.55,.371-.142*f,side*.204),(.71+.43*f,.39-.75*f,side*.481),
              .088,ivory if i%2 else honey,copper,.032,side*1.1)
bake('mantle')

# One reflected wing asset. The proximal rows form the cambered arm.
# Primaries fan out beyond the wrist, secondaries overlap inboard.
for i in range(13):
    f=i/12
    plume((.35+.51*f,.016,1.58+.68*f),
          (-2.24+2.65*f,-.59+.916*f-.116*sin(f*9),3.29+2.88*sin(f*pi*.54)),
          .238-.1*f,deep if i%2 else teal,honey if i%3 else ivory,.57,.05,.21)
for i in range(14):
    f=i/13
    plume((.37+.43*f,0,.047+2.12*f),(-1.95+.38*f,-.13-.181*f, .25+2.96*f),
          .221,teal if i%2 else deep,ivory if i%3 else honey,.255,.11)
for layer in range(3):
    for i in range(15-layer):
        f=i/(14-layer)
        z=f*2.86
        root=.42+.41*sin(f*2.4)
        plume((root,.09+.047*layer,z),(-1.45+.54*layer+.66*f,.057+.09*layer,z+.28+f*(1.21-.32*layer)),
              .236,[copper,honey,ivory][layer], [honey,bronze,honey][layer],.36-.071*layer,.1)
wing=bake('wing',(.398,.098,.296))
left=wing.copy()
left.scale.y=-1
left.location.y*=-1
bpy.context.collection.objects.link(left)

for i in range(-6,7):
    f=abs(i/6)
    plume((0,.024,.083*i/6),(-2.63+.69*f,.11-.29*f,i*.191),.187,deep if i%2 else teal,
          ivory if i%3 else honey,.18,.12*i/6)
for i in range(-2,3):
    f=abs(i/2)
    plume((0,.092,.049*i),(-4.82+.64*f,-.44+.67*f,i*.53),.157,
          honey if i%2 else copper,ivory,.52,i*.08,i*.086)
bake('train',(-1.41,.065,0))

with DEST.open('w',encoding='utf8',newline='\n') as file:
    file.write('// Generated by scripts/bake-skybound-falcon.py in Blender.\n')
    for name,data in meshes.items():
        file.write(f"export const {name}='{data}';\n")

args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
if args:
    bpy.ops.wm.save_as_mainfile(filepath=str(Path(args[0]).resolve()))
if len(args)>1:
    scene=bpy.context.scene
    scene.render.engine='BLENDER_WORKBENCH'
    scene.display.shading.color_type='VERTEX'
    scene.display.shading.light='STUDIO'
    scene.display.shading.show_cavity=True
    scene.render.resolution_x=1024
    scene.render.resolution_y=768
    bpy.ops.object.camera_add(location=(7,-6,10))
    scene.camera=bpy.context.object
    scene.camera.rotation_euler=(V((-1.,0.,0.))-scene.camera.location).to_track_quat('-Z','Y').to_euler()
    scene.camera.data.type='ORTHO'
    scene.camera.data.ortho_scale=13.7
    scene.render.filepath=str(Path(args[1]).resolve())
    bpy.ops.render.render(write_still=True)
