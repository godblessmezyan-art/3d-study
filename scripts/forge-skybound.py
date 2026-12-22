"""Blender 5.3 background build. Each grip origin sits in the palm, +Z points to tip."""
import bpy
import bmesh
from math import sin, cos, tau, pi
from mathutils import Vector
from pathlib import Path

root = Path(__file__).resolve().parents[1]
out = root / 'apps/web/train/combat/regalia.glb'
bpy.ops.wm.read_factory_settings(use_empty=True)
palette = []
def alloy(name, color, metal, rough, glow=0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get("Principled BSDF")
    rgba = (*[int(color[i:i+2], 16)**2.2/255**2.2 for i in range(0, 6, 2)], 1)
    mat.diffuse_color = rgba
    for key, value in [('Base Color', rgba), ('Metallic', metal), ('Roughness', rough),
                       ('Emission Color', rgba), ('Emission Strength', glow)]:
        shader.inputs[key].default_value = value
    palette.append(mat)
    return len(palette)-1

silver = alloy('Moon steel', 'c0e5ff', .53, .26)
edge = alloy('Honed silver', 'f0fbff', .32, .21, .12)
blue = alloy('Tempered steel', '31557a', .48, .29)
gold = alloy('Sun gold', 'f2b54b', .47, .29, .07)
light = alloy('Electrum', 'ffe695', .38, .27, .15)
ink = alloy('Sea enamel', '0a3d49', .32, .24)
jade = alloy('Luminous beryl', '32f7d8', .19, .16, .68)
hide = alloy('Cordovan', '612639', .05, .66)
ruby = alloy('Dawn spinel', 'ff6949', .26, .19, .43)

verts, faces, mats = [], [], []
def face(indices, mat):
    faces.append(indices)
    mats.append(mat)

def loft(rings, materials):
    """Cross-sections may start or end at a true point."""
    prev = None
    for ring in rings:
        curr = list(range(len(verts),len(verts)+len(ring)))
        verts.extend(ring)
        if prev is None and len(curr)>1:
            face(curr[::-1],materials[0])
        if prev:
            n=max(len(prev),len(curr))
            for i in range(n):
                j=(i+1)%n
                idx=[prev[i%len(prev)],prev[j%len(prev)],curr[j%len(curr)],curr[i%len(curr)]]
                face(list(dict.fromkeys(idx)),materials[i%len(materials)])
        prev=curr
    if len(curr)>1:
        face(curr,materials[0])

def finish(key, bevel=.0014):
    mesh=bpy.data.meshes.new('GEO-'+key)
    mesh.from_pydata(verts,[],faces)
    for mat in palette:
        mesh.materials.append(mat)
    for p,m in zip(mesh.polygons,mats):
        p.material_index=m
    bm=bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
    assert all(e.is_manifold for e in bm.edges),key
    bm.to_mesh(mesh)
    bm.free()
    mesh.update()
    obj=bpy.data.objects.new(mesh.name,mesh)
    bpy.context.collection.objects.link(obj)
    mod=obj.modifiers.new("Goldsmith's chamfer", 'BEVEL')
    mod.width=bevel
    mod.segments=2
    mod.limit_method='ANGLE'
    mod.angle_limit=.84
    mod.use_clamp_overlap=True
    mod.harden_normals=True
    print(key,len(verts),len(faces))
    verts.clear()
    faces.clear()
    mats.clear()
    return obj

def turned(profile, mat, x=0, y=0, n=12):
    loft([[(x+r*cos(i*tau/n),y+r*sin(i*tau/n),z) for i in range(n if r else 1)]
          for z,r in profile],[mat])

def cord(path, r, mat, n=6):
    rings=[]
    for k,p in enumerate(path):
        tangent=Vector(path[min(k+1,len(path)-1)])-Vector(path[max(k-1,0)])
        x=tangent.cross(Vector((0,1,0)) if abs(tangent.normalized().y)<.96 else Vector((1,0,0))).normalized()
        y=tangent.normalized().cross(x)
        rings.append([tuple(Vector(p)+r*(cos(i*tau/n)*x+sin(i*tau/n)*y)) for i in range(n)])
    loft(rings,[mat])

def bezel(x,y,z,w,h,d,mat,n=8,rot=0):
    def loop(q,v):
        return [(x+q*w*sin(i*tau/n+rot),y+d*v,z+q*h*cos(i*tau/n+rot)) for i in range(n if q else 1)]
    loft([loop(0,-1),loop(.72,-.68),loop(1,-.19),loop(1,.19),loop(.72,.68),loop(0,1)],[mat])

def feather(path, mat=gold, y=0, thick=.015):
    loft([[(x-w,y,z),(x,y-thick,z),(x+w,y,z),(x,y+thick,z)] if w else [(x,y,z)]
          for x,z,w in path],[mat,light if mat==gold else mat,mat,mat])

def grip(length=.24):
    h=length/2
    turned([(-h-.012,.027),(-h,.034),(0,.029),(h,.034),(h+.008,.028)],hide)
    for k in [-1,1]:
        turned([(k*h-.018,.035),(k*h-.011,.041),(k*h+.011,.041),(k*h+.018,.034)],gold)
    for j in range(2):
        path=[]
        for i in range(97):
            a=i*pi/6+j*pi
            z=length*(i/96-.5)
            r=.029+.005*abs(z)/h
            path.append((r*cos(a),r*sin(a),z))
        cord(path,.0027,light if j else ink,5)

def wings(z,scale,gem):
    for s in (-1,1):
        for k in range(3):
            path=[(.014,0,.02),(.067,.004,.038),(.122,.03,.029),(.165,.068,.015),(.196,.12,0)]
            feather([(s*(x-.034*k*i/4)*scale,z+(v-.035*k)*scale,w*scale)
                     for i,(x,v,w) in enumerate(path)],gold,0,.028)
            for side in (-1,1):
                cord([(s*(x-.034*k*i/4)*scale,side*.025,z+(v-.035*k)*scale)
                      for i,(x,v,w) in enumerate(path[:-1])],.004,ink)
    bezel(0,0,z,.078*scale,.103*scale,.046,gold,4)
    bezel(0,0,z,.062*scale,.082*scale,.055,ink,4)
    bezel(0,0,z,.038*scale,.053*scale,.066,gem,6)

def blade(z,length,w,sweep,gem):
    # Mirror-ground bevels and a sunken fuller. Narrow inlay follows blade curvature.
    rings=[]
    sections=[(0,.65),(.09,1.1),(.17,.83),(.22,.94),(.71,.78),(.89,.54),(1,0)]
    for t,scale in sections:
        x=sweep*t*t
        cross=[(-1,0),(-.69,-.76),(-.22,-1),(0,-.69),(.22,-1),(.69,-.76),(1,0),
               (.69,.76),(.22,1),(0,.69),(-.22,1),(-.69,.76)]
        rings.append([(x+u*w*scale,v*.021*(1-t*.53),z+length*t) for u,v in cross] if scale else [(x,0,z+length)])
    loft(rings,[edge,silver,blue,blue,silver,edge]*2)
    for s in [-1,1]:
        cord([(sweep*t*t,.016*s*(1-t*.53),z+t*length) for t,_ in sections[:-1]],.0033,gem)
        for t in [.14,.22,.29,.35]:
            bezel(sweep*t*t,s*.021,z+t*length,w*(.35-.45*t),length*.028,.004,light,4)

for key,h,length,width,sweep,gem in [('sword',.142,1.06,.068,0,jade),('great',.216,1.41,.116,0,ruby),
                                    ('dual',.116,.65,.059,.137,jade)]:
    grip(h*2)
    blade(h-.018,length,width,sweep,gem)
    wings(h,1.35 if key=='great' else .73 if key=='dual' else 1,gem)
    turned([(-h-.105,0),(-h-.067,.043),(-h-.05,.047),(-h-.01,.028)],gold,n=8)
    bezel(0,0,-h-.058,.028,.033,.052,gem,6)
    finish(key)

# A dished heater shield, rolled double rim, boss and radial relief.
outline=[(0,.513),(.19,.452),(.39,.395),(.376,.166),(.34,-.071),(.269,-.265),
         (.151,-.411),(0,-.54),(-.151,-.411),(-.269,-.265),(-.34,-.071),(-.376,.166),
         (-.39,.395),(-.19,.452)]
def plate(q,y):
    return [(q*x,y,q*z) for x,z in outline] if q else [(0,y,0)]
loft([plate(0,-.204),plate(.5,-.184),plate(1,-.113),plate(1,-.072),plate(.5,-.126),plate(0,-.14)],[ink])
for scale,r,mat in [(1,.023,gold),(.925,.007,light),(.82,.012,gold)]:
    p=plate(scale,-.115-.14*(1-scale))
    cord(p+[p[0]],r,mat,8)
for x,z in outline:
    bezel(.875*x,-.141,.875*z,.014,.014,.012,light)
for k in range(16):
    a=k*pi/8
    end=(.315 if k%4==0 else .26 if k%2==0 else .194)
    feather([(r*sin(a),r*cos(a),w) for r,w in [(.058,.01),(.122,.03),(end,0)]],
            light if k%2 else gold,-.202,.018) if abs(cos(a))>.12 else None
    if abs(cos(a))<=.12:
        bezel(.18*sin(a),-.202,0,.143,.029,.012,gold,4)
bezel(0,-.21,0,.135,.135,.051,gold,16)
bezel(0,-.237,0,.101,.101,.061,blue)
bezel(0,-.26,0,.062,.083,.052,jade,6)
cord([(0,-.14,-.165),(0,0,-.112),(0,0,.112),(0,-.14,.165)],.027,hide)
finish('shield')

for key,h,head in [('spear',.91,1.14),('staff',.78,.84)]:
    turned([(-h,.013),(-h+.075,.028),(0,.026),(head-.18,.029),(head,.041)],ink)
    grip(.33)
    for z in [-h+.082,-.48,.47,head-.14,head-.063,head]:
        turned([(z-.025,.027),(z-.016,.042),(z+.013,.042),(z+.026,.029)],gold)
    turned([(-h-.1,0),(-h+.061,.033),(-h+.094,.025)],silver)
    for side in [-1,1]:
        cord([(.029*cos(i*.29+side*pi/2),.029*sin(i*.29+side*pi/2),.22+i*(head-.24)/50) for i in range(51)],.004,gold)
    if key=='spear':
        blade(head,.556,.081,0,jade)
        wings(head,.83,jade)
    else:
        for side in (-1,1):
            feather([(side*x,head+z,w) for x,z,w in [(0,-.03,.024),(.116,.063,.041),(.171,.18,.028),(.15,.304,.025),(.077,.42,0)]],gold,0,.033)
            cord([(side*.13*cos(a*.11),0,head+.209+.13*sin(a*.11)) for a in range(-14,15)],.009,light)
            bezel(side*.162,0,head+.199,.033,.048,.044,ruby)
        bezel(0,0,head+.212,.076,.158,.075,jade,7)
        wings(head,.69,ruby)
    finish(key)

grip(.232)
for s in (-1,1):
    profile=[(0,.1,.033),(.052,.203,.045),(.097,.3,.034),(.098,.44,.031),
             (.022,.612,.024),(-.119,.81,.017),(-.103,.94,.008)]
    feather([(x,s*z,w) for x,z,w in profile],ink,0,.027)
    for side in [-1,1]:
        cord([(x+side*w,0,s*z) for x,z,w in profile],.008,gold)
        feather([(x+side*w*.35,s*z,w*.48) for x,z,w in profile[:4]],gold,-.022,.009)
    bezel(.053,0,s*.215,.031,.054,.038,jade)
    bezel(-.116,0,s*.815,.02,.044,.026,light)
    feather([(-.118,.79*s,.016),(-.132,.856*s,.023),(-.1,.968*s,0)],gold)
cord([(-.116,0,-.819),(-.116,0,.819)],.0028,light)
finish('bow')

scene=bpy.context.scene
bpy.ops.export_scene.gltf(filepath=str(out),export_format='GLB',export_apply=True,export_yup=True,
                          export_animations=False,export_cameras=False,export_lights=False)
print("Exported",out,out.stat().st_size)

# Gallery is separate from the in-game transforms.
for k,x,z in [('great',-2.24,-.57),('sword',-1.51,-.51),('dual',-1.02,-.32),('shield',-.32,.06),
              ('spear',.4,-.32),('staff',1.09,-.21),('bow',1.94,.03)]:
    bpy.data.objects['GEO-'+k].location=(x,0,z)
bpy.ops.object.camera_add(location=(0,-9,.06),rotation=(pi/2,0,0))
scene.camera=bpy.context.object
scene.camera.data.type='ORTHO'
scene.camera.data.ortho_scale=5.28
for pos,power,col in [((-3,-4,3),380,(1,.89,.72)),((2,-3,.6),195,(.58,.83,1)),((0,2,4),420,(.4,.78,1))]:
    bpy.ops.object.light_add(type='AREA',location=pos)
    lamp=bpy.context.object
    lamp.data.energy=power
    lamp.data.size=4
    lamp.data.color=col
    lamp.rotation_euler=(-Vector(pos)).to_track_quat('-Z','Y').to_euler()
scene.world=bpy.data.worlds.new('Midnight')
scene.world.color=(.011,.021,.033)
scene.render.engine='CYCLES'
scene.cycles.samples=6
scene.render.resolution_x=1450
scene.render.resolution_y=824
scene.render.resolution_percentage=100
scene.render.filepath=str(root/'.shots/regalia.png')
bpy.ops.render.render(write_still=True)
