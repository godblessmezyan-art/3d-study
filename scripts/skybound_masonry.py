"""Shared metric sweeps, house joinery and two-level Blender kit export.
Build one kit at a time in a new background process. Geometry stays in the
module's local frame until export. Texture images are linked only afterwards.
"""
import bpy
import bmesh
from collections import Counter
from math import cos, sin, pi, tau
from mathutils import Vector

batches = []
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

def lodge(x,y,w,d,h,pitch,roof='Clay',timber=True,doors=True,interior=False):
    if interior:
        # Real 28 cm reveals and a clear two-metre doorway on the street.
        block('Ashlar',x,y,-4,w,d,4.07,cut=.12)
        block('Ashlar',x,y+d/2-.14,.07,w,.28,h*.41-.07)
        for s in (-1,1):
            block('Ashlar',x+s*(w/2-.14),y,.07,.28,d-.56,h*.41-.07)
            block('Ashlar',x+s*(w/4+.5),y-d/2+.14,.07,w/2-1,.28,h*.41-.07)
        block('Ashlar',x,y-d/2+.14,2.77,2,.28,h*.41-2.77)
    else:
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
                    if door and ((s>0 and w<10) or interior):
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

def roadside_inn(interior=False):
    lodge(0,0,19.6,10.4,7.56,5.58,interior=interior)
    gallery(0 if interior else -1,-6.08,3.42,16,7 if interior else 8)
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

def export_kit(assets, build, materials, stage, web, packs=None):
    scene = bpy.context.scene
    audit={}
    collections=[]
    for layer in ('Structure','Carving'):
        col=bpy.data.collections.new(layer)
        scene.collection.children.link(col)
        collections.append(col)
    for key in assets:
        batches[:]=[([],[],[]),([],[],[])]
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
    for file,keys in (packs or {'raw':assets}).items():
        for col in collections:
            for obj in col.objects:
                obj.select_set(obj.name[4:].split('_')[0] in keys)
        bpy.ops.export_scene.gltf(filepath=str(stage/(file+'.glb')),export_format='GLB',
            use_selection=True,use_active_scene=True,export_yup=True,export_texcoords=True,export_normals=True,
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
            tex.image=bpy.data.images.load(str(web/'heritage'/f'{texture}_{channel}_1k.jpg'),check_existing=True)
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
    return audit, maps
