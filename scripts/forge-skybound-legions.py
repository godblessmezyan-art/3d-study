"""Blender 5, metres, Y forward. One mesh per prototype, palette baked into COLOR_0."""
import bpy, bmesh, math
from pathlib import Path
from mathutils import Vector
from math import sin,cos,pi

bpy.ops.wm.read_factory_settings(use_empty=True)
out=Path(__file__).resolve().parents[1]/'apps/web/train/war/legions.glb'
gold,edge,steel,dark,cloth,skin,leather,light,stone,wood,white=range(11)
palette=['d8993a','ffdf88','a6b9c9','253048','ff00ff','995e45','55342d','73ffff','86919d','684130','eee8ca']
def rgb(hex):
    return tuple((int(hex[i:i+2],16)/255)**2.2 for i in (0,2,4))+(1,)
def build(name,scale=1):
    mesh=bpy.data.meshes.new('GEO-'+name)
    mesh.from_pydata([tuple(v*scale) for v in verts],[],faces)
    bm=bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
    bm.to_mesh(mesh)
    bm.free()
    color=mesh.color_attributes.new(name='Color',type='BYTE_COLOR',domain='POINT')
    for c,k in zip(color.data,colors): c.color=rgb(palette[k])
    obj=bpy.data.objects.new('GEO-'+name,mesh)
    bpy.context.collection.objects.link(obj)
    mesh.update()
    print(name,len(verts),len(faces))
    verts.clear();faces.clear();colors.clear()
verts=[]; faces=[]; colors=[]
def poly(points,loops,k):
    n=len(verts)
    verts.extend(Vector(p)+origin for p in points)
    colors.extend([k]*len(points))
    faces.extend(tuple(n+i for i in f) for f in loops)
def lathe(p,rows,k,n=10,rot=None):
    pts=[];fs=[]
    for j,(z,x,y) in enumerate(rows):
        for i in range(n):
            a=(i+.5)*2*pi/n
            v=Vector((x*sin(a),y*cos(a),z))
            pts.append(Vector(p)+(rot@v if rot else v))
            if j:
                t=j*n+i;u=j*n+(i+1)%n
                fs.append((t-n,u-n,u,t))
    fs.extend([list(reversed(range(n))),list(range(len(pts)-n,len(pts)))])
    poly(pts,fs,k)
def bead(p,r,k,n=10):
    x,y,z=r
    lathe(p,[(z*sin(t),x*cos(t),y*cos(t)) for t in (-1.42,-.78,0,.78,1.42)],k,n)
def rod(a,b,r,k,n=8,r2=None):
    v=Vector(b)-Vector(a)
    t=r if r2 is None else r2
    lathe(a,[(0,r,r),(v.length,t,t)],k,n,v.to_track_quat('Z','Y'))
def box(p,r,k):
    x,y,z=r
    lathe(p,[(-z,x*1.414,y*1.414),(z,x*1.414,y*1.414)],k,4)
def jewel(p,r,k):bead(p,(r,.43*r,r*1.5),k,5)
origin=Vector((0,0,0))
def horse():
    bead((0,0,1.01),(.34,.79,.33),leather,14)
    for x in [-.21,.21]:
        for y in [-.49,.45]:
            s=1 if y>0 else -1
            rod((x,y,1.1),(x,y-s*.1,.44),.137,leather,9,.072)
            rod((x,y-s*.1,.52),(x,y+.05,.08),.072,skin,9,.055)
            bead((x,y+.08,.07),(.084,.13,.084),dark)
            bead((x,y,1.08),(.18,.23,.23),cloth)
            bead((x,y,1),(.19,.24,.04),gold)
    rod((0,-.63,1.12),(0,-.96,.35),.05,dark,10,.14)
    rod((0,.43,1.06),(0,.81,1.69),.245,leather,12,.14)
    rod((0,.25,1.22),(0,.66,1.73),.123,dark)
    rod((0,.75,1.67),(0,1.16,1.37),.18,skin,10,.108)
    rod((0,.97,1.53),(0,1.035,1.48),.157,gold)
    for i in (-1,1):
        rod((i*.11,.78,1.68),(i*.14,.76,1.92),.063,leather,6,.004)
        bead((i*.151,.888,1.615),(.038,.035,.035),dark)
        rod((i*.111,1.03,1.46),(i*.31,.12,1.46),.012,leather)
    bead((0,.811,1.749),(.225,.22,.104),steel)
    jewel((0,1,1.74),.053,gold)
for name in ['soldier','knight','mage','archer','golem','cavalry']:
    mount=name=='cavalry'
    giant=name=='golem'
    wizard=name=='mage'
    bow=name=='archer'
    if mount:
        horse()
        origin.z=.42
    for i in (-1,1):
        x=i*(.37 if mount else .126)
        rod((i*.125,0,.94),(x,.104,.49),.114,dark,10,.094)
        rod((x,.104,.55),(x,0,.135),.105,steel,10,.072)
        bead((x,.067,.105),(.099,.174,.105),leather)
        bead((x,.157,.112),(.105,.1,.094),dark)
        bead((x,.135,.513),(.107,.087,.116),gold)
        for z in [.19,.39]:rod((x,.03,z),(x,.033,z+.034),.098,gold)
    lathe((0,0,0),[(.16 if wizard else .73,.36 if wizard else .306,.21),(.96,.232,.175),(1.29,.29,.18)],cloth,16)
    lathe((0,0,0),[(.16 if wizard else .73,.36 if wizard else .31,.215),(.21 if wizard else .76,.35 if wizard else .302,.21)],gold,16)
    for j in range(3):
        z=1.03+j*.102
        lathe((0,0,z),[(0,.215+j*.024,.17),(.105,.255+j*.024,.187),(.14,.255+j*.024,.178)],dark if giant else steel,12)
        lathe((0,0,z),[(0,.222+j*.024,.176),(.019,.234+j*.024,.181)],gold,12)
    bead((0,0,1.354),(.317,.199,.196),dark if giant or bow else steel,14)
    for i in (-1,1):
        rod((i*.24,.123,1.454),(0,.202,1.285),.025,edge)
    jewel((0,.21,1.311),.082,gold)
    jewel((0,.246,1.316),.049,light)
    bead((0,0,1),(.245,.193,.083),leather)
    box((0,.191,1),(.085,.026,.059),gold)
    for i in (-1,1):
        x=i*.329
        rod((x,0,1.4),(i*.392,.09,1.106),.096,dark)
        rod((i*.392,.09,1.115),(i*.415,.332,1.167),.094,steel)
        bead((i*.415,.342,1.168),(.089,.094,.098),leather)
        for j in range(3):
            bead((x+i*(2-j)*.023,0,1.311+j*.062),(.171,.19,.099),[dark,gold,cloth][j],10)
        if giant:rod((x,0,1.45),(i*.58,0,1.73),.111,edge,5,.008)
        rod((x,.167,1.465),(x,.174,1.381),.026,edge)
    # Fluted helm, eye slit, cheek guards, gorget and swept crest.
    bead((0,0,1.528),(.216,.198,.079),gold)
    bead((0,0,1.701),(.183,.174,.223),cloth if wizard or bow else steel,16)
    bead((0,.078,1.689),(.166,.127,.134),dark,14)
    for i in [-1,1]:
        rod((i*.024,.202,1.701),(i*.116,.171,1.717),.011,light,6)
        rod((i*.145,.12,1.757),(i*.097,.152,1.57),.046,gold,6,.024)
    rod((0,.202,1.779),(0,.22,1.61),.022,gold,6,.012)
    bead((0,0,1.773),(.198,.211,.033),gold,16)
    if wizard:
        rod((0,0,1.77),(0,0,1.804),.324,cloth,16)
        rod((0,0,1.788),(0,-.145,2.23),.205,cloth,16,.013)
    elif not bow:
        for j in range(5):
            rod((0,-j*.03,1.877),(0,.062-j*.096,2.137-j*j*.012),.044,cloth,7,.027)
        jewel((0,.19,1.819),.047,edge)
    # Mantle, folded into five panels and trimmed along both sides.
    for j in range(6):
        x=(j-2.5)*.097
        rod((x*.77,-.14,1.474),(x*1.34,-.335-.052*(j%2),.58+abs(x)*.47),.056,gold if j in (0,5) else cloth,7,.086)
    if name in ('soldier','cavalry','mage'):
        rod((-.423,.34,.138),(-.423,.34,2.12),.026,wood)
        for z in [.15,.78,1.28,2.08]:rod((-.423,.34,z),(-.423,.34,z+.05),.042,gold)
        if wizard:
            jewel((-.423,.34,2.23),.09,light)
            for i in [-1,1]:rod((-.423,.34,2.062),(-.423+i*.154,.34,2.35),.041,gold,6,.01)
        else: rod((-.423,.34,2.116),(-.423,.34,2.52),.077,steel,5,.001)
    if bow:
        for i in [-1,1]:
            rod((-.42,.34,1.18),(-.42,.3,1.18+i*.37),.029,gold)
            rod((-.42,.3,1.18+i*.37),(-.42,.14,1.18+i*.65),.03,wood,7,.012)
            rod((-.42,.14,1.18+i*.65),(-.42,.14,1.18),.006,white,4)
            for j in range(4):rod((.19,-.223,1),(.27+j*.038,-.242,1.82),.012,wood)
        rod((.19,-.218,.94),(.29,-.22,1.601),.096,leather)
    if name=='knight':
        rod((-.42,.34,.895),(-.42,.34,1.32),.033,leather)
        rod((-.612,.34,1.302),(-.224,.34,1.302),.032,gold)
        lathe((-.42,.34,1.309),[(0,.081,.029),(.712,.064,.023),(.934,.001,.001)],white,4)
        rod((-.42,.367,1.324),(-.42,.367,2.04),.009,gold)
    if giant:
        for i in (-1,1):bead((i*.422,.31,1.068),(.183,.214,.21),dark,7)
    if name in ('soldier','knight','cavalry'):
        for y,k,r in [(.41,gold,1),(.448,cloth,.88)]:
            lathe((.41,y,1.15),[(-.48*r,.022,.034),(-.21*r,.241*r,.045),(.27*r,.271*r,.06),(.35*r,.03,.06)],k,8)
        for i in [-1,1]:rod((.42,.509,1.096),(.42+i*.161,.509,1.31),.018,edge)
        jewel((.42,.507,1.161),.061,gold)
    origin.z=0
    build(name,1.45 if giant else 1)
# A mast and subdivided swallowtail with piping. The runtime bends it in the wind.
rod((0,0,-.4),(0,0,5.1),.063,wood)
for z in [.15,2.91,4.93]:rod((0,0,z),(0,0,z+.1),.107,gold)
rod((0,0,5.02),(0,0,5.49),.142,edge,6,.001)
for j in range(18):
    x=j*.135
    for a,b,k in [(0,.045,gold),(.045,.955,cloth),(.955,1,gold)]:
        def v(t,u):return (t-.41*max(0,t-1.36)*(1-abs(2*u-1)),0,3.17+1.73*u)
        poly([v(x,a),v(x,b),v(x+.135,b),v(x+.135,a)],[(0,1,2,3)],k)
build('standard')
for kind in ['tower','camp','port','fort','barracks']:
    h={'tower':8,'camp':2.1,'port':6,'fort':5,'barracks':3.6}[kind]
    for i in range(8):
        x,y=1.77*sin(i*pi/4),1.77*cos(i*pi/4)
        rod((x,y,-2),(x,y,h),.182,wood,7)
        rod((x,y,h-.38),(x,y,h),.223,gold)
        if kind=='fort':box((x,y,h+.12),(.35,.35,.62),stone)
        jewel((x*1.15,y*1.15,h-.76),.144,light)
    if kind!='camp':
        rod((0,0,-3),(0,0,h),1.74,stone,8)
        for z in [0,h*.36,h*.93]:rod((0,0,z),(0,0,z+.26),1.89,dark,8)
        for i in range(8):
            x,y=1.75*sin(i*pi/4),1.75*cos(i*pi/4)
            rod((x,y,h*.51),(x,y,h*.75),.082,light,6)
    rod((0,0,h),(0,0,h+1.92),2.42,cloth,8,.12)
    rod((0,0,h),(0,0,h+.13),2.47,gold,8,2.29)
    rod((0,0,h+1.86),(0,0,h+2.82),.183,edge,7,.004)
    if kind=='port':
        for i in range(16):
            x,y=3.2*sin(i*pi/8),3.2*cos(i*pi/8)
            rod((0,0,h*.65),(x,y,h+2),.062,gold)
            bead((x,y,h+2),(.19,.19,.42),light)
    build(kind)
# Reconnaissance cutter, swept blades, twin nacelles and a luminous keel.
bead((0,0,0),(1.16,4.59,.81),dark,16)
bead((0,0,.42),(1.01,4.18,.51),cloth,16)
bead((0,.72,.84),(.716,1.62,.47),light)
for i in [-1,1]:
    for j in range(4):
        rod((0,2-j,0),(i*(4.42-j*.72),-1.38-j*.74,.62),.54,cloth if j%2 else gold,6,.052)
    rod((i*1.94,-3,0),(i*1.94,1.33,0),.497,steel,10,.17)
    rod((i*1.94,-3.32,0),(i*1.94,-2.92,0),.41,light)
    rod((i*.68,2.72,0),(i*.68,4.96,0),.17,gold,8,.066)
build('cutter')
bpy.ops.export_scene.gltf(filepath=str(out),export_format='GLB',export_vertex_color='ACTIVE',export_materials='NONE',export_all_vertex_colors=True,export_yup=True)
print(out,out.stat().st_size)
