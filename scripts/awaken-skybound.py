"""Blender 5.x | blender -b -t 6 --python-exit-code 1 -P scripts/awaken-skybound.py
All stations use metres. +Y is forward, +Z up. One skeleton per animal,
two skin layers and a shared vertex palette, without external textures.
"""
import bpy
from mathutils import Vector as V
from math import sin,cos,pi,tau
from pathlib import Path
import random

base=Path(__file__).resolve().parents[1]
out=base/'apps/web/train/ecology/models'
out.mkdir(exist_ok=True,parents=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.render.fps=24
ink='122033'
ivory='fff2ce'
gold='e2a74d'
amber='ffe58b'
sea='45ffec'
fire='ff6624'
metal='496185'
snow='cce7f5'
copper='974930'
stone='57647a'

def paint(name,m,r,e):
    mat=bpy.data.materials.new(name)
    mat.use_nodes=True
    sh=mat.node_tree.nodes.get('Principled BSDF')
    sh.inputs['Roughness'].default_value=r
    sh.inputs['Metallic'].default_value=m
    sh.inputs['Emission Strength'].default_value=e
    sh.inputs['Emission Color'].default_value=(.034,.82,.67,1)
    mat.use_backface_culling=False
    return mat
paints=[paint('Pigment',0,.69,0),paint('Inlay',.48,.31,0),paint('Starlight',.07,.26,1.65)]
def color(c):
    return tuple((int(c[i:i+2],16)/255)**2.2 for i in [0,2,4])+(1.,)

def init(kind):
    global bones,parts,rng,species
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete()
    for a in list(bpy.data.actions):bpy.data.actions.remove(a)
    bones={'Root':((0,0,0),None)}
    parts=[[],[]]
    rng=random.Random(519)
    species=kind

def bone(name,pos,parent='Root'):
    bones[name]=(pos,parent)
    return name

def skin(b,c,rings,fine=0,smooth=True,cap=True):
    vs=[];faces=[];prev=[]
    for ring in rings:
        ids=list(range(len(vs),len(vs)+len(ring)))
        if prev:
            for i in range(len(ring) if cap else len(ring)-1):
                j=(i+1)%len(ring)
                faces.append([prev[i],prev[j],ids[j],ids[i]])
        elif cap:faces.append(ids[::-1])
        prev=ids;vs.extend(ring)
    if cap:faces.append(prev)
    parts[fine].append((vs,faces,b,c,smooth))

def hull(b,c,stations,axis='y',n=14,fine=0,smooth=True,flute=0):
    rings=[]
    for x,y,z,w,h in stations:
        ring=[]
        for i in range(n):
            theta=tau*i/n
            f=1-(i%2)*flute
            u=w*f*cos(theta);v=h*f*sin(theta)
            ring.append((x+u,y+v,z) if axis=='z' else (x+u,y,z-v))
        rings.append(ring)
    skin(b,c,rings,fine,smooth)

def branch(b,c,points,radii,n=8,fine=0,smooth=True,flat=1):
    pts=list(map(V,points))
    rings=[]
    X=V((1,0,0)) if abs((pts[-1]-pts[0]).normalized().x)<.84 else V((0,1,0))
    for i,p in enumerate(pts):
        d=(pts[min(len(pts)-1,i+1)]-pts[max(i-1,0)]).normalized()
        y=d.cross(X).normalized()
        X=y.cross(d).normalized()
        ring=[p+max(.002,radii[i])*(X*cos(tau*j/n)+flat*y*sin(tau*j/n)) for j in range(n)]
        rings.append(ring)
    skin(b,c,rings,fine,smooth)

def thorn(b,c,p,q,w,mid=None,detail=1):
    branch(b,c,[p,mid or V(p).lerp(V(q),.52),q],[w,w*.64,.002],7,detail,False)

def gem(b,c,p,w,h=None,fine=1):
    x,y,z=p
    h=h or w
    hull(b,c,[(x,y-w,z,.002,.002),(x,y,z,w,h),(x,y+w*.77,z,w*.68,h*.65),(x,y+w,z,.002,.002)],'y',8,fine,False)

def ribbon(b,c,path,w):
    branch(b,c,path,[w]*len(path),6,1)

def pack_skin(path):
    """Rigid skin weights are exactly zero or one. Store them as normalized
    unsigned bytes per glTF 2.0, preserving all positions, colours and normals."""
    import json
    import struct
    blob=path.read_bytes()
    size=struct.unpack_from('<I',blob,12)[0]
    doc=json.loads(blob[20:20+size])
    data=memoryview(blob)[28+size:]
    packed=bytearray()
    weights={p['attributes']['WEIGHTS_0'] for m in doc['meshes'] for p in m['primitives']}
    views={}
    for index in weights:
        a=doc['accessors'][index]
        assert a['componentType']==5126 and a['type']=='VEC4' and not a.get('byteOffset')
        views[a['bufferView']]=a
    for i,view in enumerate(doc['bufferViews']):
        start=view.get('byteOffset',0)
        raw=data[start:start+view['byteLength']]
        view['byteOffset']=len(packed)
        if i in views:
            assert not view.get('byteStride') and len(raw)==16*views[i]['count']
            numbers=raw.cast('f')
            assert all(n in (0,1) for n in numbers)
            raw=bytes(255 if n else 0 for n in numbers)
            views[i].update(componentType=5121,normalized=True)
            view['byteLength']=len(raw)
        packed.extend(raw)
        packed.extend(bytes(-len(packed)%4))
    doc['buffers'][0]['byteLength']=len(packed)
    text=json.dumps(doc,separators=(',',':')).encode('utf8')
    text+=b' '*(-len(text)%4)
    header=struct.pack('<4sIII4s',b'glTF',2,len(text)+len(packed)+28,len(text),b'JSON')
    path.write_bytes(header+text+struct.pack('<I4s',len(packed),b'BIN\0')+packed)

def build():
    rig=bpy.data.armatures.new('Anatomy')
    obj=bpy.data.objects.new('RIG-'+species,rig)
    scene.collection.objects.link(obj)
    bpy.context.view_layer.objects.active=obj
    obj.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    for name,(p,parent) in bones.items():
        bone=rig.edit_bones.new(name)
        bone.head=p;bone.tail=V(p)+V((0,0,.27))
        if parent:bone.parent=rig.edit_bones[parent]
    bpy.ops.object.mode_set(mode='OBJECT')
    for name,layer in zip(['body','detail'],parts):
        vs=[];fs=[];batches=[];cols=[];attrs=[]
        for verts,faces,b,c,smooth in layer:
            start=len(vs)
            vs+=verts;fs.extend([[i+start for i in f] for f in faces])
            batches.append((b,list(range(start,len(vs)))))
            cols.extend([color(c)]*len(verts))
            m=2 if c in [sea,fire,amber] else 1 if c in [gold,metal] else 0
            attrs.extend([(m,smooth)]*len(faces))
        mesh=bpy.data.meshes.new('GEO-'+name)
        mesh.from_pydata(vs,[],fs)
        col=mesh.color_attributes.new(name='Pigment',type='BYTE_COLOR',domain='POINT')
        for v,tint in zip(col.data,cols):v.color=tint
        for m in paints:mesh.materials.append(m)
        for face,(m,smooth) in zip(mesh.polygons,attrs):
            face.material_index=m;face.use_smooth=smooth
        mesh.update()
        model=bpy.data.objects.new(mesh.name,mesh)
        scene.collection.objects.link(model)
        groups={k:model.vertex_groups.new(name=k) for k in bones}
        for b,indices in batches:groups[b].add(indices,1,'REPLACE')
        model.modifiers.new('Skin','ARMATURE').object=obj
        model.parent=obj
    obj.animation_data_create()
    for name,duration in [('Idle',72),('Stride',24),('Threat',39),('Strike',18),('Graze',61),('Fall',36)]:
        action=bpy.data.actions.new(name)
        obj.animation_data.action=action
        for i in range(9):
            t=i/8
            a=sin(tau*t);bump=sin(t*pi)
            for b in obj.pose.bones:
                key=b.name
                s=1 if key.endswith('R') else -1
                x=y=z=dz=0
                if key=='Root':
                    dz=(.07 if name=='Stride' else .024)*abs(a)
                    if name=='Strike':x=-.16*bump
                    if name=='Fall':
                        z=1.51*t*t;dz=.19*t
                if key=='Spine':
                    x=.029*a
                    if name=='Threat':x=.19*bump
                    if name=='Strike':x=-.23*bump
                    if name=='Graze':x=-.11*bump
                if key=='Head':
                    x=.08*a;y=.14*sin(tau*t*2)
                    if name=='Graze':x=-.82*bump
                    if name=='Threat':x=.3*bump
                    if name=='Strike':x=-.41*bump
                if key=='Jaw':x=-.48*bump if name in ['Threat','Strike'] else -.04*a
                if key.startswith('Tail'):
                    y=.28*sin(tau*t+int(key[-1]))
                    if species=='whale':x=y*.7;y*=.22
                if key.startswith('Wing'):
                    z=s*(.54*a if name=='Stride' else .18*a)
                    y=s*.12*a
                if key.startswith(('Arm','Leg','Rear')):
                    x=s*(1 if key.startswith('Leg') else -1)*(.48 if name=='Stride' else .05)*a
                    if key.startswith('Arm'):
                        if name=='Threat':x=1.7*bump
                        if name=='Strike':x=1.35*(1-t)**2-.42*bump
                        z=s*.12*bump
                if key.startswith('Knee') and name=='Stride':
                    x=-max(0,s*a)*.54
                b.rotation_mode='XYZ';b.rotation_euler=(x,y,z)
                b.location=(0,dz,0)
                frame=1+round(duration*t)
                b.keyframe_insert('rotation_euler',frame=frame)
                if key=='Root':b.keyframe_insert('location',frame=frame)
        track=obj.animation_data.nla_tracks.new()
        track.name=name;track.strips.new(name,1,action)
        obj.animation_data.action=None
    bpy.ops.export_scene.gltf(filepath=str(out/(species+'.glb')),export_format='GLB',
        export_animation_mode='NLA_TRACKS',export_frame_step=3,export_vertex_color='ACTIVE',
        export_active_vertex_color_when_no_material=True,export_animations=True,export_skins=True)
    pack_skin(out/(species+'.glb'))

def quadruped(kind):
    init(kind)
    deer=kind=='stag'
    fur='a75432' if deer else '749bb7'
    dark='632e27' if deer else '2b4060'
    light='ffcb86' if deer else snow
    spine=bone('Spine',(0,-.44,1))
    head=bone('Head',(0,.89,1.58 if deer else 1.28),spine)
    z=1.8 if deer else 1.36
    hull(spine,fur,[(0,-.98,1,.06,.13),(0,-.81,1,.3,.37),(0,-.55,1.04,.35,.41),
      (0,-.15,1.09,.28,.31),(0,.25,1.03,.36,.44),(0,.57,1.07,.37,.47),
      (0,.77,1.13,.27,.38),(0,.9,1.24,.12,.2)])
    branch(spine,light,[(0,.37,1.04),(0,.62,1.23),(0,.91,z)],[.34,.31,.2],14)
    hull(head,fur,[(0,.72,z,.15,.21),(0,.88,z,.27,.32),(0,1.1,z+.02,.26,.27),
        (0,1.22,z,.18,.17),(0,1.39,z-.035,.14,.118),(0,1.51,z-.05,.09,.076)])
    gem(head,ink,(0,1.49,z-.025),.099,.073,0)
    jaw=bone('Jaw',(0,1.05,z-.136),head)
    branch(jaw,light,[(0,1.02,z-.13),(0,1.25,z-.18),(0,1.45,z-.16)],[.16,.13,.075],9,0,True,.49)
    tail=bone('Tail1',(0,-.67,1.1),spine)
    if deer:thorn(tail,ivory,(0,-.77,1.1),(0,-1.04,1.37),.12,detail=0)
    else:
        branch(tail,fur,[(0,-.73,1.1),(0,-1.17,.9),(.17,-1.49,.64),(.4,-1.86,.76)],[.12,.18,.21,.045],11)
        for i in range(8):
            x=rng.uniform(-.1,.1)
            thorn(tail,light,(x+.16,-1.46,.63),(.5+x,-2.04,.75+x*2),.08)
    for s,S in [(-1,'L'),(1,'R')]:
        gem(head,ink,(.196*s,1.201,z+.066),.066,.05)
        gem(head,amber if deer else sea,(.218*s,1.239,z+.067),.035,.023)
        thorn(head,dark,(.14*s,.9,z+.16),((.54 if deer else .3)*s,.83,z+.52),.129,detail=0)
        thorn(head,light,(.165*s,.991,z+.17),((.49 if deer else .29)*s,.87,z+.48),.077)
        if deer:
            branch(head,gold,[(.14*s,.94,z+.21),(.31*s,.89,z+.54),(.59*s,.72,z+.73),(.72*s,.62,z+1.03)],[.066,.047,.039,.003],8)
            for i in range(4):
                thorn(head,gold,((.24+i*.11)*s,.94-i*.07,z+.44+i*.095),
                  ((.21+i*.17)*s,1-i*.1,z+.83+i*.087),.036)
            for i in range(11):gem(spine,ivory,(s*.319,-.48+i*.049,1.14+.059*sin(i*2)),.028,.023)
        else:
            for i in range(4):thorn(jaw,ivory,(s*.107,1.21+i*.062,z-.127),(s*.117,1.21+i*.062,z-.037),.024)
            for i in range(17):
                y=.73-i*.053
                thorn(spine,[dark,snow,fur][i%3],(s*.18,y,1.34+.19*cos(i*.13)),
                  (s*(.34+.07*cos(i*2)),y-.33,1.48-.037*i),.115)
            for i in range(7):
                thorn(head,light,(s*.178,.97,z+.12-.046*i),(s*.36,.72,z+.08-.06*i),.089)
            for i in range(7):
                thorn(spine,snow,(s*.157,.74,1.27-i*.06),(s*.27,.92,.98-i*.064),.111)
        for rear in [False,True]:
            x=.239*s;y=-.6 if rear else .54
            upper=bone(('Rear' if rear else 'Leg')+S,(x,y,1))
            kneeY=y+(.18 if rear else -.08)
            k=(x,kneeY,.645)
            foot=bone('Knee'+('Back' if rear else '')+S,k,upper)
            branch(upper,fur,[(x,y,1.22),(x,y,1),k],[.13,.174 if rear else .145,.084],10)
            branch(foot,light,[k,(x,y-.124 if rear else y,.39),(x,y,.135)],[.092,.069,.048],9)
            hull(foot,dark if deer else snow,[(x,y,.022,.093,.155),(x,y+.045,.088,.118,.162),(x,y,.19,.066,.089)],'z',9)
            for j in [-1,0,1]:
                thorn(foot,ink,(x+j*.055,y+.126,.083),(x+j*.057,y+.229,.021),.037)

def leviathan(kind):
    init(kind)
    dragon=kind=='dragon'
    c='4d2637' if dragon else '31588a'
    accent='9e3440' if dragon else '55a7bf'
    belly='d89252' if dragon else 'a4e4de'
    eye=fire if dragon else sea
    spine=bone('Spine',(0,-1,1.55))
    head=bone('Head',(0,2,1.82),spine)
    hull(spine,c,[(0,-3,1.6,.31,.37),(0,-2,1.56,.73,.72),(0,-.6,1.52,1,1.12),
        (0,.41,1.59,1.13,1.24),(0,1.52,1.66,.91,.97),(0,2.08,1.75,.62,.7)],n=18)
    hull(head,c,[(0,1.5,1.71,.71,.81),(0,2.33,1.77,.76,.86),(0,2.75,1.82,.83,.75),
        (0,3.26,1.69,.64,.5),(0,3.84,1.61,.54,.39),(0,4.13,1.58,.32,.26)] if dragon else [
        (0,1.43,1.64,.89,1.08),(0,2.4,1.61,1.13,1.21),(0,3.6,1.52,1.17,1.07),(0,4.22,1.53,.91,.78),(0,4.71,1.51,.44,.32)],n=18)
    jaw=bone('Jaw',(0,2.43,1.37),head)
    hull(jaw,belly,[(0,1.89,1.09,.61,.33),(0,2.65,1,.83,.42),(0,3.56,1.1,.67,.27),(0,4.12,1.17,.26,.05)] if dragon else [
        (0,1.66,.97,.97,.52),(0,2.83,.88,1.15,.59),(0,3.93,.97,.98,.49),(0,4.56,1.19,.62,.27),(0,4.73,1.34,.12,.08)])
    for i in range(12):
        y=1.86-i*.376;z=2.62-.091*max(0,i-4)
        thorn(spine,accent if i%2 else gold,(0,y,z-.21),(0,y-.49,z+(.62 if dragon else .25)),.22,detail=0)
        if dragon:gem(spine,fire,(0,y,z+.1),.102,.082)
    prev=spine
    for i in range(3):
        y=-2.42-i*1.52
        prev=bone('Tail'+str(i),(0,y,1.53),prev)
        branch(prev,c,[(0,y,1.54),(0,y-.83,1.52),(0,y-1.67,1.71)],[.56-i*.146,.47-i*.15,.4-i*.15],12)
        for j in range(4):
            thorn(prev,accent,(0,y-j*.39,1.81-i*.074),(0,y-j*.39-.38,2.29-i*.12),.116)
    for s,S in [(-1,'L'),(1,'R')]:
        w=bone('Wing'+S,(s*.8,.6,1.88),spine)
        if dragon:
            # Brass nose ridges, eyes, scales and breathing vents.
            gem(head,ink,(s*.601,3.159,1.987),.234,.182,0)
            gem(head,fire,(s*.619,3.314,1.999),.128,.084,0)
            gem(head,ink,(s*.291,4.007,1.773),.094,.057)
            ribbon(head,gold,[(s*.11,4.146,1.715),(s*.355,3.859,1.902),(s*.342,3.316,2.093),(s*.51,3.032,2.325),(s*.45,2.77,2.492)],.043)
            for j in range(7):
                thorn(head,accent,(s*.207,3.899-.204*j,1.931+.10*j),
                 (s*.578,3.633-.19*j,2.006+.085*j),.091)
            for j in range(9):
                y=1.1-j*.267
                gem(spine,accent,(s*.874,y,2.069+.156*sin(j*.46)),.179,.258)
                thorn(spine,copper,(s*.886,y,2.159+.136*sin(j*.45)),(s*1.19,y-.421,2.449+.136*sin(j*.45)),.117)
            gem(head,fire,(s*.766,3.068,2.02),.092,.069,0)
            thorn(head,accent,(s*.52,3.14,2.09),(s*1.23,2,2.38),.17)
            for i in range(3):
                thorn(head,gold if not i else copper,(s*.54,2.54,2.26-i*.25),(s*(1.4+.23*i),.92,3.63-i*.76),.223,
                    (s*1.02,1.8,2.61-i*.38),0)
            for i in range(9):
                y=3.98-i*.122
                thorn(head,ivory,(s*(.375+i*.031),y,1.42),(s*(.4+i*.031),y,1.11+.12*(i%2)),.068)
            arm=[(.61*s,.53,1.82),(2.08*s,.15,2.69),(3.84*s,1.85,4.05)]
            branch(w,accent,arm,[.39,.23,.145],10)
            thorn(w,gold,arm[-1],(4*s,2.22,4.62),.15)
            ribs=[]
            for i,(x,y,z) in enumerate([(6.5,.6,3.66),(6.06,-1,2.61),(5,-2.32,2.08),(3.36,-3.01,1.72),(1.18,-2.42,1.7),(.76,.1,2.1)]):
                tip=V((x*s,y,z));start=V(arm[-1])
                rib=[start,start.lerp(tip,.37)+V((.17*s,0,.19)),start.lerp(tip,.78)+V((.13*s,0,.1)),tip]
                branch(w,gold if i==0 else c,rib,[.137,.096,.052,.013],8)
                ribs.append(rib)
                ribbon(w,fire,[pt+V((0,0,-.06)) for pt in rib[:3]],.021)
                if i:
                    # Pleated membrane with scalloped trailing edge.
                    left=ribs[i-1]
                    for j in range(5):
                        def row(u):
                            return [p.lerp(q,u)+V((0,sin(pi*u)*k*.114,-sin(pi*u)*.137)) for k,(p,q) in enumerate(zip(left,rib))]
                        r=row(j/5);t=row((j+1)/5)
                        skin(w,'a52936' if j in [1,2,3] else '782337',[r,t],0,True,False)
            for i in [-1,1]:
                leg=bone(('Leg' if i>0 else 'Rear')+S,(s*.72,i*.89,1.48))
                branch(leg,c,[(s*.72,i*.89,1.51),(s*1.18,i*1.17,.81),(s*1.16,i*1.23,.19)],[.43,.29,.16],10)
                for j in [-1,0,1]:
                    thorn(leg,ivory,(s*1.16,i*1.23,.19),(s*1.16+.25*j,i*1.23+.56,.03),.145,detail=0)
        else:
            gem(head,ink,(s*1.043,3.889,1.678),.177,.142,0)
            gem(head,eye,(s*1.111,3.976,1.689),.095,.072,0)
            ribbon(head,gold,[(s*1.16,3.664,1.973),(s*.989,4.077,1.878),(s*.751,4.411,1.794),(s*.11,4.78,1.635)],.039)
            for j in range(9):
                a=j*.39
                gem(head,eye,(s*(.461+.46*sin(a)),4.6-.47*sin(a),1.93+.153*cos(a)),.036,.034)
            gem(head,gold,(s*.06,4.71,1.717),.065,.122)
            branch(w,accent,[(s*.71,.7,1.44),(s*2.04,.15,1.05),(s*3.41,-.92,.92),(s*4.9,-2.78,1.57)],[.46,.82,.49,.002],13,0,True,.26)
            for j in range(4):
                ribbon(w,sea,[(s*1.15,.81-j*.23,1.38),(s*2.44,.38-j*.37,1.17),(s*4.63,-2.51,1.52)],.018)
            branch(prev,accent,[(0,-6.71,1.65),(s*1.04,-7.44,1.76),(s*2.24,-8.26,2.08)],[.18,.66,.008],11,0,True,.21)
            for j in range(6):
                x=s*(.12+j*.165)
                ribbon(jaw,ivory,[(x,2.18,.44+.013*j*j),(x,3.03,.27+.013*j*j),(x*.9,4,.49+.016*j*j),(x*.55,4.56,.99+.012*j*j)],.033)
            for i in range(32):
                t=i*.61
                gem(spine,sea,(s*(1.04-.073*abs(i*.1-1.4)),1.32-i*.097,1.73+.42*sin(t)),.028+.022*(i%3))
            for i in range(3):
                ribbon(head,gold,[(s*.93,4.08,1.44),(s*1.27,3.37,1.23),(s*(1.47+i*.23),1.94,.41),(s*(2+i*.3),.75,-.04+i*.25)],.026)

def sentinel(kind):
    init(kind)
    rock=kind=='titan';tree=kind=='elder'
    base=stone if rock else '764936' if tree else '37566e'
    edge='99afb2' if rock else 'b27e4a' if tree else 'aec8d7'
    glow=fire if rock else sea
    chest=bone('Spine',(0,0,1.26))
    head=bone('Head',(0,.09,2.22),chest)
    def plate(b,c,p,w,d,h,detail=0):
        x,y,z=p
        hull(b,c,[(x,y,z-h,w*.61,d*.6),(x,y,z-h*.67,w*.89,d*.91),
            (x+.04,y,z+h*.51,w,d),(x,y,z+h*.89,w*.83,d*.87),(x,y,z+h,w*.45,d*.38)],
            'z',9 if rock else 12,detail,False,.11 if rock else .03)
    def leaf(b,p,d,L):
        x,y,z=p
        for j in range(7):
            a=tau*j/7;v=V((cos(a),sin(a),rng.uniform(-.7,.6)))
            branch(b,['2a8463','83ba61','acd763','104d45'][j%4],[p,V(p)+v*d*.48+V((0,0,.13)),V(p)+v*d],[.014,L,.003],5,1,False,.32)
    hull(chest,base,[(0,0,1.08,.28,.226),(0,0,1.48,.32,.241),(0,0,1.77,.46,.31),
        (0,0,2.01,.59,.356),(0,0,2.21,.49,.313),(0,0,2.35,.218,.202)],'z',14,0,False,.085)
    for j in range(4):
        plate(chest,[ink,edge,base,gold][j],(0,.02,1.29+j*.096),.36+j*.021,.267,.062,1)
    plate(head,base,(0,.11,2.49),.263,.247,.319)
    plate(head,ink,(0,.294,2.49),.23,.104,.156)
    if not (rock or tree):
        plate(head,gold,(0,.132,2.641),.29,.27,.069)
        branch(head,'9f2343',[(0,.26,2.77),(0,.17,3.08),(0,-.31,3.19),(0,-.64,2.91),(0,-.74,2.38)],[.067,.133,.176,.114,.015],12)
        thorn(head,gold,(0,.39,2.65),(0,.414,2.35),.056)
    if rock:
        plate(chest,ink,(0,.305,1.93),.29,.099,.32)
        gem(chest,glow,(0,.426,1.96),.136,.24,0)
    if tree:
        for j in range(17):
            a=tau*j/17
            branch(chest,[base,edge,'4d342a'][j%3],[(cos(a)*.27,sin(a)*.22,1.18),(cos(a+.31)*.41,sin(a+.31)*.26,1.67),(cos(a+.52)*.51,sin(a+.52)*.32,2.21)],[.036,.075,.03],7,1)
        for j in range(9):
            x=.051*(j-4)
            thorn(head,edge,(x,.304,2.398),(x*.41,.431,1.87+abs(x)*1.4),.051)
    for s,S in [(-1,'L'),(1,'R')]:
        gem(head,glow,(s*.123,.39,2.534),.079,.033,0)
        thorn(head,edge,(s*.23,.282,2.63),(s*.014,.417,2.549),.089)
        if tree:
            for i in range(5):
                a=V((s*.16,-.06,2.63))
                mid=V((s*(.25+.19*i),-.19+.14*sin(i*4),3.14-i*.089))
                tip=mid+V((s*.254,.2*cos(i),.73-i*.095))
                branch(head,base,[a,mid,tip],[.11,.076,.017],8)
                leaf(head,tip,.54,.172)
                for j in range(2):
                    fork=mid.lerp(tip,.51)+V((s*(.28-j*.5),.28*cos(i),.153))
                    thorn(head,edge,mid,fork,.053)
                    leaf(head,fork,.4,.117)
        elif rock:
            thorn(head,edge,(s*.18,.033,2.61),(s*.496,-.11,3.05),.127,(s*.398,.045,2.714),0)
        else:
            thorn(head,gold,(s*.196,.28,2.516),(s*.196,.351,2.26),.08)
        # Ridged cuirass, split skirt and tassets.
        for j in range(3):
            plate(chest,base if j%2 else edge,(s*(.211+j*.058),.189,1.827+j*.134),.247,.18,.134)
            if not tree:ribbon(chest,glow if rock else gold,[(s*.05,.414,1.747+j*.134),(s*.23,.391,1.798+j*.134),(s*.431,.29,1.87+j*.134)],.016)
        if not (tree or rock):
            hull(chest,'932239',[(s*.19,.241,.653,.156,.042),(s*.14,.251,1.14,.13,.063),(s*.121,.245,1.35,.124,.045)],'z',8)
            ribbon(chest,gold,[(s*.326,.27,.64),(s*.064,.287,.64),(s*.054,.284,1.29)],.014)
            gem(chest,sea,(0,.399,2.12),.082,.123)
        leg=bone('Leg'+S,(s*.225,0,1.24))
        knee=bone('Knee'+S,(s*.262,.067,.69),leg)
        plate(leg,base,(s*.23,0,1.02),.226,.19,.379)
        plate(knee,base,(s*.266,.016,.449),.185,.157,.352)
        plate(knee,edge,(s*.264,.186,.696),.165,.072,.184)
        plate(knee,base,(s*.264,.129,.139),.219,.316,.138)
        shoulder=s*(.712 if rock else .609)
        arm=bone('Arm'+S,(shoulder,0,2.11),chest)
        plate(arm,ink,(shoulder,0,1.866),.184,.193,.3)
        plate(arm,base,(shoulder,.035,2.1),.387 if rock else .284,.316,.33 if rock else .227)
        x=shoulder*1.19
        plate(arm,base,(x,.127,1.496),.319 if rock else .176,.228,.332)
        plate(arm,edge,(x,.226,1.199),.273 if rock else .14,.161,.187)
        for j in range(4):
            xx=x+(j-1.5)*(.113 if rock else .059)
            branch(arm,base,[(xx,.32,1.25),(xx,.37,1.09),(xx,.29,.98 if not tree else .63)],[.07,.064,.031],7,1)
        if rock:
            for j in range(6):
                a=tau*j/6
                thorn(arm,[edge,base][j%2],(shoulder+.218*cos(a),.218*sin(a),2.218),
                    (shoulder*1.36+.36*cos(a),.37*sin(a),2.601+.154*sin(7*a)),.127,detail=0)
            for b,X,Y,Z in [(arm,x,.377,1.46),(knee,s*.294,.19,.31),(arm,shoulder,.36,2.04)]:
                ribbon(b,fire,[(X-.119,Y-.04,Z+.12),(X,Y,Z+.033),(X-.047,Y,Z-.022),(X+.064,Y-.03,Z-.163)],.019)
                for j in range(10):
                    plate(b,'455163' if j%2 else edge,(X+rng.uniform(-.169,.169),Y-.08,Z+rng.uniform(-.17,.171)),.071,.053,.053,1)
        elif tree:
            leaf(arm,(shoulder,.01,2.26),.631,.158)
            for j in range(6):
                a=tau*j/6
                branch(knee,edge,[(s*.26,0,.47),(s*.33,.05,.18),(s*.31+.36*cos(a),.55*sin(a),.032)],[.099,.086,.008],7)
                ribbon(arm,'57944d',[(x+.225*cos(a+k*.71),.104+.206*sin(a+k*.71),1.84-k*.13) for k in range(8)],.026)
            for j in range(5):gem(arm,sea,(x+.154*cos(j*1.57),.28,1.27+.139*j),.031)
        else:
            for b,X,Y,Z,r,d in [(knee,s*.266,.016,.25,.193,.177),(arm,x,.137,1.36,.19,.239),(arm,shoulder,.02,2.047,.303,.34)]:
                plate(b,gold,(X,Y,Z),r,d,.052,1)
            if s<0:
                # Kite shield with a domed boss, gilded chevron and sun rays.
                x=-.529
                hull(arm,gold,[(x,.53,.49,.014,.02),(x,.528,.94,.329,.109),(x,.53,1.753,.47,.144),(x,.54,1.969,.014,.027)],'z',12)
                hull(arm,'143641',[(x,.575,.61,.017,.024),(x,.589,.969,.291,.111),(x,.566,1.725,.408,.145),(x,.59,1.914,.02,.027)],'z',12)
                gem(arm,gold,(x,.708,1.39),.171,.216)
                gem(arm,sea,(x,.844,1.39),.088,.134)
                for j in range(12):
                    a=tau*j/12
                    thorn(arm,gold,(x+.117*sin(a),.72,1.39+.161*cos(a)),(x+.304*sin(a),.712,1.39+.432*cos(a)),.033)
            else:
                branch(arm,ink,[(x,.39,.852),(x,.39,1.503)],[.043,.044])
                branch(arm,gold,[(x-.256,.39,1.462),(x,.39,1.395),(x+.256,.39,1.462)],[.021,.054,.021])
                hull(arm,edge,[(x,.39,1.435,.092,.037),(x,.39,1.645,.118,.039),(x,.39,2.444,.073,.021),(x,.39,2.81,.002,.002)],'z',4,0,False)
                ribbon(arm,gold,[(x,.434,1.463),(x,.426,1.895),(x,.412,2.365)],.016)
    scale=1.48 if rock else .99 if tree else .836
    for layer in parts:
        for vs,*_ in layer:vs[:]=[V(p)*scale for p in vs]
    for k,(p,parent) in bones.items():bones[k]=(V(p)*scale,parent)

for kind in ['titan','elder','guard','wolf','stag','whale','dragon']:
    (quadruped if kind in ['wolf','stag'] else leviathan if kind in ['dragon','whale'] else sentinel)(kind)
    build()

# Optional orthographic contact sheet from the exported GLBs.
import sys
if '--gallery' in sys.argv:
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete()
    for k,x,z,scale,turn in [('dragon',-4.4,1.61,.64,-.63),('whale',4.1,1.96,.61,-.87),
      ('titan',-4,-3.1,.82,.47),('elder',-.79,-3.1,.91,-.42),('guard',1.55,-3.1,1,.26),
      ('wolf',3.66,-3.1,.94,-.86),('stag',5.86,-3.1,.98,-.92)]:
        bpy.ops.import_scene.gltf(filepath=str(out/(k+'.glb')))
        for o in bpy.context.selected_objects:
            if not o.parent:
                pivot=bpy.data.objects.new('Pose',None)
                scene.collection.objects.link(pivot)
                o.parent=pivot
                pivot.location=(x,0,z)
                pivot.scale*=scale
                pivot.rotation_euler.z=turn
    bpy.ops.object.camera_add(location=(0,25,5.5))
    scene.camera=bpy.context.object
    scene.camera.rotation_euler=(-scene.camera.location).to_track_quat('-Z','Y').to_euler()
    scene.camera.data.type='ORTHO'
    scene.camera.data.ortho_scale=17.3
    for pos,power,col in [((-3,8,8),2110,(1,.89,.72)),((6,7,.6),770,(.58,.83,1)),((0,-5,8),2070,(.54,.78,1))]:
        bpy.ops.object.light_add(type='AREA',location=pos)
        lamp=bpy.context.object
        lamp.data.energy=power
        lamp.data.size=7
        lamp.data.color=col
        lamp.rotation_euler=(-V(pos)).to_track_quat('-Z','Y').to_euler()
    scene.world=bpy.data.worlds.new('Midnight')
    scene.world.color=(.014,.029,.046)
    scene.render.engine='CYCLES'
    scene.cycles.samples=5
    scene.render.resolution_x=1512
    scene.render.resolution_y=880
    scene.render.resolution_percentage=100
    scene.render.filepath=str(base/'.shots/fauna.png')
    bpy.ops.render.render(write_still=True)
