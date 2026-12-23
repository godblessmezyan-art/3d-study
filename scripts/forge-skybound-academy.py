"""Blender 5, factory-startup. Batched architectural meshes, +Y north."""
import bpy, bmesh, math, random, json
from math import sin,cos,pi,tau
from mathutils import Vector, Matrix
from pathlib import Path
root=Path(__file__).resolve().parents[1]
bpy.ops.wm.read_factory_settings(use_empty=True)
random.seed(31)
# Author in east, south, up coordinates. Convert and orient faces on export.
palette={
 'Pearl':('eedbb5',0), 'Stone':('af927c',0),'Chalk':('ffedcf',0),'Shadow':('524357',0),
 'Navy':('193353',.23),'Enamel':('186478',.35),'Brass':('dfa249',.65),
 'Gold':('ffda77',.48,.3),'Wood':('733e37',0),'Oak':('412037',0),
 'Velvet':('923344',0),'Turquoise':('47eddc',.1,1.5),'Glass':('438bb8',.25,.65),
 'Indigo':('544195',.2,.5),'Amber':('ffab43',0,1.6),'Ink':('252544',0)}
parts={}
def batch(mat):
    return parts.setdefault(mat,([],[],[]))
def add(mat,points,faces,smooth=False):
    v,f,flags=batch(mat)
    i=len(v)
    v.extend((x,-y,z) for x,y,z in points)
    f.extend(tuple(i+j for j in face) for face in faces)
    flags.extend([smooth]*len(faces))
def bar(mat,a,b,w,h=None):
    a,b=Vector(a),Vector(b)
    d=(b-a).normalized()
    r=d.cross(Vector((0,0,1)) if abs(d.z)<.99 else Vector((0,1,0))).normalized()*w/2
    t=d.cross(r.normalized())*(h or w)/2
    add(mat,[v+u*r+k*t for v in (a,b) for u,k in ((1,1),(1,-1),(-1,-1),(-1,1))],
        [(0,1,2,3),(7,6,5,4)]+[(i,i+4,4+(i+1)%4,(i+1)%4) for i in range(4)])
def box(mat,x,y,z,w,l,h):
    bar(mat,(x-w/2,y,z),(x+w/2,y,z),l,h)
def lathe(mat,x,y,profile,n=16):
    pts=[];f=[];last=None
    for z,r in profile:
        ring=[len(pts)+i for i in range(n if r else 1)]
        pts.extend((x+r*cos(tau*i/n),y+r*sin(tau*i/n),z) for i in range(len(ring)))
        if last:
            for i in range(n):
                face=[last[(i-1)%len(last)],last[i%len(last)],ring[i%len(ring)],ring[(i-1)%len(ring)]]
                f.append(tuple(dict.fromkeys(face)))
        elif len(ring)>1:f.append(list(reversed(ring)))
        last=ring
    if len(last)>1:f.append(last)
    add(mat,pts,f,n>=16)
def cone(mat,x,y,z,h,r,s=0,n=16):
    lathe(mat,x,y,[(z,r),(z+h,s)],n)
def arc(mat,x,y,z,r,w,axis='z',a=0,b=tau,n=32):
    def point(t):
        p,q=r*cos(t),r*sin(t)
        return (x+p,y+q,z) if axis=='z' else (x+p,y,z+q) if axis=='y' else (x,y+p,z+q)
    for i in range(n):bar(mat,point(a+(b-a)*i/n),point(a+(b-a)*(i+1)/n),w)
def column(x,y,start,h,r):
    lathe('Pearl',x,y,[(start,r*1.52),(start+.37,r*1.38),(start+.51,r),(start+h-.81,r*.77),
        (start+h-.39,r*1.4),(start+h,r*1.5)],12)
    for v in [.4,.72,h-.85,h-.38]:cone('Brass',x,y,start+v,.1,r*1.26,r*1.26,12)
def spire(x,y,z,r,h):
    lathe('Navy',x,y,[(z,r),(z+.11*h,r*.95),(z+.4*h,.45*r),(z+.79*h,.16*r),(z+h,0)],12)
    for i in range(8):
        a=tau*i/8
        bar('Brass',(x+r*cos(a),y+r*sin(a),z),(x,y,z+h),.085)
    for t,s in [(0,1.04),(.12,.95),(.4,.49),(.8,.17)]:cone('Gold',x,y,z+h*t,.11,r*s,r*s)
    lathe('Amber',x,y,[(z+h-.52,0),(z+h,.31),(z+h+.94,0)],6)
def window(x,y,z,w,h,side=False):
    # Recessed lancet, lead mullions and a gilded rose.
    def pt(u,v,d=0):return (x+d,y+u,z+v) if side else (x+u,y+d,z+v)
    def beam(mat,u,v,u2,v2,width=.105,d=0):bar(mat,pt(u,v,d),pt(u2,v2,d),width)
    r=w/2
    for i in range(5):
        a=(i-2)*w/5
        hi=h-abs(a)*.94
        beam(['Glass','Indigo','Turquoise','Indigo','Glass'][i],a,0,a,hi,w/5)
    for sign in [-1,1]:
        beam('Brass',sign*r,-.1,sign*r,h-r,.18)
        beam('Gold',sign*r,h-r,0,h+.15,.17)
        beam('Gold',sign*r*.37,0,sign*r*.37,h-r,.063)
    beam('Chalk',-r-.2,0,r+.2,0,.24)
    arc('Gold',x,y,z+h-r-.45,r*.49,.085,'x' if side else 'y',n=12)
def sigil(x,y,r,mat='Gold'):
    for k in [1,.91,.57]:arc(mat,x,y,.071,r*k,.06,n=40)
    for i in range(8):
        t=i*pi/4
        bar(mat,(x+.86*r*cos(t),y+.86*r*sin(t),.07),(x+.86*r*cos(t+pi/2),y+.86*r*sin(t+pi/2),.07),.05)
        cone('Turquoise',x+r*cos(t),y+r*sin(t),.052,.046,.135,.1,6)
# Harbour and buildings
box('Shadow',0,15,-11.14,63.96,83.96,22)
box('Stone',0,15,-.43,64.4,84.4,.74)
for i in range(-16,16):
    for j in range(-13,29):
        box('Pearl' if (i+j)%2 else 'Chalk',i*2+1,j*2,-.074,1.986,1.986,.14)
for y in [-26.8,56.8]:box('Stone',0,y,.58,64,.46,1.2)
for side in [-1,1]:
    box('Brass',side*31.8,15,.41,.34,84,.8)
    box('Stone',side*31.8,15,.97,.5,84,.34)
    for y in range(-26,57,6):
        box('Pearl',side*31.8,y,.82,.75,.75,1.7)
        cone('Gold',side*31.8,y,1.63,.64,.41,0,6)
    # The cloisters flank the landing strip and frame a clear approach.
    for j in range(2):
        u=side*(20+8*j)
        box('Stone',u,37.5,.15,2,30,.35)
        for i in range(6):
            v=25+5*i
            column(u,v,.23,4.91,.395)
            if i<5:
                arc('Pearl',u,v+2.5,4.7,2.5,.53,'x',0,pi,10)
                arc('Brass',u,v+2.5,4.7,2.21,.087,'x',0,pi,10)
            else:
                spire(u,v,7.45,1.65,4.62)
            if i in [0,2,4]:
                box('Velvet',u,v,3.47,.91,1.42,3.25)
                for h in [2.04,4.88]:box('Gold',u,v,h,.94,1.47,.087)
                for k in [-1,1]:arc('Gold',u+k*.47,v,3.57,.49,.075,'x',n=10)
        box('Enamel',u,37.5,7.48,1.46,26.8,.64)
        box('Brass',u,37.5,7.84,1.58,26.92,.15)
    for j in range(3):
        u,v=side*(9+j*2.9),24
        box('Brass',u,v,.032,1.6,1.6,.05)
        box('Stone',u,v,.4,1.34,1.34,.74)
        cone('Gold',u,v,.77,.26,.72,.86,8)
        lathe('Turquoise',u,v,[(1.07,0),(1.83,.49),(3.43-.34*j,0)],6)
    for y in [-18,18]:
        box('Pearl',side*13.48,y,4.9,21.05,.62,9.8)
        for z,w in [(.4,1.1),(1,.83),(8.87,.88),(9.7,1.1)]:
            box('Stone' if z<9 else 'Brass',side*13.5,y,z,21,w,.28)
        for dx in [5,9,13,17,21]:
            for off in [-.45,.45]:window(side*dx,y+off,1.6,2.18,6)
            column(side*(dx+1.94),y+math.copysign(.63,y),0,9.55,.35)
    for u in [-24,24]:
        box('Pearl',u,side*9,4.9,.62,18,9.8)
        for j in [2,6,10,14]:
            for off in [-.45,.45]:window(u+off,side*j,1.6,2.35,6,True)
    # Cross walls separate the four wings, with a 4.5 metre arcade.
    box('Stone',side*15.5,0,4.83,17,.5,9.7)
    for y in [-9,9]:
        for k in [-1,1]:
            box('Pearl',side*7,y+k*5.63,5,.56,6.75,10)
            column(side*7,y+k*2.46,0,5,.32)
        arc('Brass',side*7,y,5,2.25,.38,'x',0,pi,20)
        box('Pearl',side*7,y,8.69,.56,4.5,3)
        sigil(15*side,y,2.86,'Turquoise' if side>0 else 'Brass')
    # Slate pitched roofs over each wing with gold standing seams.
    for off in [-1,1]:
        for k in range(12):
            y=off*(k+.5)*1.57
            z=15.65-abs(y)*.29
            bar('Enamel' if k%3 else 'Navy',(side*6.7,y,z),(side*24.6,y,z),1.62,.58)
        for u in [7,10,14,18,22,24]:
            bar('Brass',(side*u,0,16.1),(side*u,off*19,10.55),.14)
    box('Oak',side*15.5,0,9.8,18,37,.38)
    for j in range(-16,17,4):box('Brass',side*15.5,j,9.55,17,.17,.32)
    for j in [-4,4]:column(side*5,j,0,14,.56)
    for y in [-18,18]:
        u=side*24
        cone('Stone',u,y,0,13,2.84,2.34,12)
        for k in range(8):
            a=k*tau/8
            column(u+2.36*cos(a),y+2.36*sin(a),12.3,4.4,.23)
            cone('Amber',u+2.1*cos(a),y+2.1*sin(a),13.5,1.7,.18,.18,6)
        for h in [1,9.4,12.5,16.5]:cone('Brass',u,y,h,.44,3.05,2.87,12)
        spire(u,y,16.9,3.54,10)
# South arch and north apse
box('Pearl',0,-18,5,6.1,.64,10)
box('Pearl',0,18,12.4,6.1,.72,5.3)
for x in [-3.36,3.36]:
    column(x,18.48,0,6.6,.46)
    column(x,17.53,0,6.6,.46)
    for y in [-18,18]:spire(x,y,14.8,1.07,5.5)
for y in [-18,18]:
    box('Stone',0,y,12.25,13.7,.57,5.25)
    for off in [-.48,.48]:
        for r in [1.65,1.46,.69]:arc('Gold',0,y+off,12.28,r,.12,'y')
        for k in range(12):
            a=k*tau/12
            bar('Turquoise',(0,y+off,12.28),(1.48*cos(a),y+off,12.28+1.48*sin(a)),.15)
        if y>0:
            for r,m in [(3.14,'Brass'),(3.56,'Pearl'),(3.84,'Gold')]:arc(m,0,y+off,6.57,r,.34,'y',0,pi)
for side in [-1,1]:
    box('Enamel',5.24*side,18.44,11.97,2.27,.14,4.59)
    for k in [-1,1]:
        bar('Gold',(5.24*side+k,18.56,14.14),(5.24*side,18.56,10.14),.088)
    arc('Gold',5.24*side,18.57,12.86,.62,.086,'y',n=12)
    for y in [-9,9]:
        for dx in [-1,1]:
            box('Oak',7*side+.39*dx,y,8.19,.13,7.68,1.82)
            for k in [-1,1]:box('Gold',7*side+.472*dx,y,8.19+k*.83,.14,7.63,.1)
            arc('Gold',7*side+.498*dx,y,8.19,.55,.077,'x',n=12)
            for k in [-1,1]:
                bar('Turquoise',(7*side+.5*dx,y+1.68*k,8.19),(7*side+.5*dx,y+3.22*k,8.19),.064)
    for y in [-15,0,15]:box('Brass',6.65*side,y,1.15,.13,5,.15)
for y in range(-16,17,4):
    arc('Brass',0,y,8.5,6.6,.23,'y',0,pi,20)
box('Navy',0,0,14.96,14.4,37,.56)
for y in range(-18,19,3):box('Gold',0,y,14.6,14,.1,.2)
for x in [-7,7]:
    box('Stone',x,0,12.3,.5,36,5)
    for y in range(-15,16,5):window(x-math.copysign(.42,x),y,10.5,2.4,3.9,True)
for x in [-2.7,2.7]:
    box('Brass',x,2,.016,.11,46,.025)
    for y in [21,25]:
        column(x*1.65,y,0,2,.32)
        lathe('Turquoise',x*1.65,y,[(1.94,0),(2.63,.48),(3.64,0)],6)
box('Velvet',0,5,.009,5.32,36,.02)
sigil(0,0,4.6);sigil(0,-11,3.3,'Turquoise');sigil(0,25,3.6)
# Central observatory and celestial crown
cone('Navy',0,0,14.9,3,7.7,7.7,24)
for i in range(24):
    a=tau*i/24
    column(7.6*cos(a),7.6*sin(a),15,3.6,.21)
    lathe('Glass',7.7*cos(a+.13),7.7*sin(a+.13),[(15.4,.3),(17.4,.3),(18,0)],6)
for h in [15,18,18.4]:cone('Gold',0,0,h,.28,8.13,8.13,24)
lathe('Enamel',0,0,[(18.5,8),(20,7.86),(22,7.31),(24,6.25),(26,4),(27.5,1.9)],32)
for i in range(16):
    a=tau*i/16
    def rib(r,z):return (r*cos(a),r*sin(a),z)
    for (r,z),(s,h) in zip([(8,18.5),(7.91,20),(7.4,22),(6.34,24),(4.1,26)],[(7.91,20),(7.4,22),(6.34,24),(4.1,26),(1.9,27.5)]):
        bar('Brass',rib(r,z),rib(s,h),.17)
spire(0,0,27.3,2.3,7)
arc('Gold',0,0,33,2.8,.19,'y')
# Armillary, portal, training effigies and hanging censers
for axis in ['x','y','z']:arc('Gold',0,0,7,2.24,.086,axis)
lathe('Turquoise',0,0,[(5.6,0),(6.7,.91),(8.46,0)],8)
for r in [1.75,2.04,2.28]:arc('Turquoise' if r<2 else 'Brass',0,-14,2.45,r,.14,'y')
for x in [-15,15]:
    for y in [-9,9]:
        for j in [-1,1]:
            u=x+j*3.6
            column(u,y,0,1,.36)
            lathe('Amber',u,y,[(1.05,0),(1.65,.37),(2.37,0)],6)
            bar('Brass',(u,y,9.7),(u,y,6),.05)
            cone('Gold',u,y,5.6,.6,.56,.16,8)
            cone('Amber',u,y,5,.56,.22,.44,8)
# Library: bound volumes with foil bands and alternating shelves.
for k in range(6):
    x=-21.5+k*2.53
    box('Oak',x,-16.99,2.52,2.5,1.23,5)
    for j in range(6):
        z=.12+j*.8
        box('Wood',x,-16.3,z,2.47,.59,.125)
        for i in range(10):
            u=x-1.08+i*.24
            h=random.uniform(.48,.71)
            box(random.choice(['Navy','Velvet','Wood','Enamel','Ink']),u,-16.13,z+h*.5+.07,.212,.37,h)
            box('Brass',u,-15.93,z+.2,.18,.04,.05)
# Study desks, open illuminated books, alchemical glassware and wands.
for sign in [-1,1]:
    for v in [-1,1]:
        u=sign*22.65
        box('Wood',u,v*9,1.08,1.48,10,.22)
        for j in [5,8,10,13]:column(u,j*v,0,1.04,.21)
        for j in [5,7,9,11,13]:
            y=j*v
            if v>0:
                bar('Oak',(u,y,1.17),(u+.08,y,3.45),.087)
                for z in [1.5,2.51,3.1]:cone('Brass',u+.06,y,z,.12,.085,.085,8)
                arc('Gold',u+.08,y,3.33,.31,.052,'x',n=12)
                lathe('Turquoise',u+.08,y,[(3.09,0),(3.31,.14),(3.59,0)],6)
            elif sign>0:
                lathe('Glass',u,y,[(1.2,.26),(1.55,.38),(1.85,.1),(2.12,.11)],12)
                cone('Amber',u,y,2.1,.12,.16,.12,8)
            else:
                box('Velvet',u,y,1.23,.82,1.18,.09)
                for d in [-1,1]:
                    box('Chalk',u,y+d*.27,1.32,.76,.51,.14)
                    for i in range(6):box('Wood',u-.25+i*.082,y+d*.27,1.398,.022,.36,.013)
# A robed tutor with mantle, braid, hat, hands and an astrolabe staff.
lathe('Indigo',-3,10,[(.03,.47),(.3,.4),(1,.23),(1.38,.31),(1.5,.14)],12)
cone('Gold',-3,10,.08,.055,.47,.46)
cone('Velvet',-3,10,1.05,.1,.265,.275)
lathe('Pearl',-3,10,[(1.42,.1),(1.53,.166),(1.7,.19),(1.84,.11)],16)
lathe('Wood',-3,9.87,[(.85,0),(1.56,.19),(1.82,.18)],12)
for d in [-1,1]:
    cone('Ink',-3+.065*d,10.167,1.613,.037,.018,.018,6)
    bar('Indigo',(-3+.21*d,10,1.37),(-3+.46*d,10.17,1.02),.19)
    cone('Pearl',-3+.46*d,10.17,.95,.14,.08,.08,8)
cone('Navy',-3,10,1.75,.064,.43,.42)
cone('Indigo',-3,10,1.79,.63,.26)
bar('Brass',(-2.52,10.17,0),(-2.52,10.17,2.02),.052)
arc('Gold',-2.52,10.17,2.13,.19,.03,'y',n=14)
cone('Turquoise',-2.52,10.17,2,.27,.099,0,6)
# Recalculate closed components together, keep flat stone faces sharp.
for name,(verts,faces,flags) in parts.items():
    mesh=bpy.data.meshes.new('GEO-'+name)
    mesh.from_pydata(verts,[],faces)
    bm=bmesh.new();bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
    bm.to_mesh(mesh);bm.free()
    for poly,smooth in zip(mesh.polygons,flags):poly.use_smooth=smooth and len(poly.vertices)<=4
    obj=bpy.data.objects.new('GEO-'+name,mesh)
    bpy.context.collection.objects.link(obj)
    mat=bpy.data.materials.new(name);mat.use_nodes=True
    spec=palette[name]
    col=[(int(spec[0][i:i+2],16)/255)**2.2 for i in (0,2,4)]+[1]
    bsdf=mat.node_tree.nodes.get('Principled BSDF')
    for k,v in [('Base Color',col),('Metallic',spec[1]),('Roughness',.47),('Emission Color',col),
                ('Emission Strength',spec[2] if len(spec)>2 else .065)]:
        bsdf.inputs[k].default_value=v
    mesh.materials.append(mat)
dest=root/'apps/web/train/magic/academy.glb'
bpy.ops.export_scene.gltf(filepath=str(dest),export_format='GLB',export_cameras=False,export_lights=False)
print(json.dumps({'bytes':dest.stat().st_size,'meshes':len(parts),'vertices':sum(len(m[0]) for m in parts.values())}))
