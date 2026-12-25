"""Blender 5.3, see docs/revival.md for source packs. Never load add-ons or scripts from assets."""
import bpy as b
from pathlib import Path
import sys, math
from mathutils import Vector
import numpy as np

src=Path('.tmp/revival').resolve()
dst=Path('apps/web/train/ecology/models').resolve()

def load(name):
    file=src/(name+('.gltf' if name in ('goblin','ghost') else '.glb'))
    b.ops.import_scene.gltf(filepath=str(file))
    return [o for o in b.context.selected_objects if o.type=='MESH']

def paint(o,tone=1):
    mesh=o.data
    if not mesh.materials:return
    rgb=[]
    for m in mesh.materials:
        shader=next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
        c=shader.inputs['Base Color'].default_value
        rgb.append([min(1,x*tone) for x in c[:3]]+[1])
    col=mesh.color_attributes.new(name='Coat',type='BYTE_COLOR',domain='CORNER')
    for face in mesh.polygons:
        for k in face.loop_indices:col.data[k].color=rgb[face.material_index]
    mesh.materials.clear()
    mesh.materials.append(b.data.materials.get('Patina') or b.data.materials.new('Patina'))
    mesh.materials[0].diffuse_color=(1,1,1,1)
    mesh.materials[0].roughness=.79

def export(name,anim=False):
    b.ops.export_scene.gltf(filepath=str(dst/(name+'.glb')),export_format='GLB',
        export_animations=anim,export_animation_mode='NLA_TRACKS',export_force_sampling=True,
        export_frame_step=2,export_optimize_animation_size=True,export_vertex_color='ACTIVE',
        export_yup=True,export_texcoords=anim,export_skins=anim,export_morph=False)
    print('asset',name,(dst/(name+'.glb')).stat().st_size)

def box(objects):
    dg=b.context.evaluated_depsgraph_get()
    dots=[o.matrix_world@Vector(v) for item in objects for o in [item.evaluated_get(dg)] for v in o.bound_box]
    return [Vector(map(op,zip(*dots))) for op in (min,max)]

def animate():
    for name,height in dict(Deer=1.52,Fox=.68,Cow=1.51,Horse=1.93,Donkey=1.55,ShibaInu=.65,Cat=.39,
            Frog=.18,Spider=.93,Warrior=1.92,Rogue_Hooded=1.83,Knight=1.96,ghost=1.9,goblin=1.28).items():
        b.ops.wm.read_factory_settings(use_empty=True)
        objects=load(name)
        arm=next(o for o in b.context.scene.objects if o.type=='ARMATURE')
        tracks=arm.animation_data.nla_tracks
        arm.animation_data.action=None
        aliases={'Idle':'Idle','Walk':'Stride','Walking':'Stride','Walking_A':'Stride','Death':'Fall',
            'Death_A':'Fall','Eating':'Graze','Gallop':'Run','Attack':'Strike','1H_Melee_Attack_Chop':'Strike',
            'Block':'Threat','Hit_A':'Hit','HitRecieve':'Hit','HitReact':'Hit','1H_Ranged_Shoot':'Shoot',
            '1H_Ranged_Aiming':'Aim','Flying_Idle':'Idle','Fast_Flying':'Stride','Punch':'Strike','Jump':'Jump'}
        for t in list(tracks):
            key=t.name.split('|')[-1].removeprefix(name+'_')
            if key not in aliases:b.data.objects[arm.name].animation_data.nla_tracks.remove(t)
            else:
                t.name=aliases[key];t.mute=t.name!='Idle'
        b.context.scene.frame_set(1)
        lo,hi=box(objects)
        print('bounds',name,lo,hi,[t.name for t in tracks])
        scale=height/(hi.z-lo.z)
        pivot=b.data.objects.new('GEO-reference',None)
        b.context.collection.objects.link(pivot)
        for obj in list(b.context.scene.objects):
            if not obj.parent and obj!=pivot:obj.parent=pivot
        # Most glTF characters face +Z, the train simulation faces -Z.
        pivot.rotation_euler.z=math.pi
        pivot.scale*=scale
        pivot.location.z=-lo.z*scale
        for o in objects:
            o.name='GEO-'+o.name
            if name not in ('Warrior','Knight','Rogue_Hooded','goblin','Cat'):paint(o,.87)
        export(name.lower(),True)

def props():
    b.ops.wm.read_factory_settings(use_empty=True)
    for name,size in dict(Skull=.32,Bone=.45,Bonfire=1.38,Tent=4.3,Cart=3.8,Barrel=.82,Crate=.75,
                          Sword=1.14,Shield_Heater=.91,Helmet1=.44,Banner=3.6,Fish1=.73,Koi=.59).items():
        o=load(name)[0]
        mesh=o.data
        mesh.transform(o.matrix_world)
        o.parent=None
        o.matrix_world.identity()
        # Reset transformations after removing the import rig.
        arr=np.array([v.co[:] for v in mesh.vertices])
        low=Vector(arr.min(axis=0));high=Vector(arr.max(axis=0))
        mid=(low+high)/2
        print('object',name,low,high)
        if name not in ('Fish1','Koi','Sword','Shield_Heater','Bone'):mid.z=low.z
        for v in mesh.vertices:
            v.co=(v.co-mid)*(size/max(high-low))
            if name=='Banner' and v.co.z<1.55:v.co.z+=.29*math.sin(v.co.x*22)+.17*math.cos(v.co.x*37)
            if name=='Sword' and v.co.z>.12:v.co.z=.12+v.co.x*.45
            if name=='Shield_Heater' and v.co.x>.21 and v.co.z>0:v.co.x*=.48
        o.modifiers.clear()
        o.name='GEO-'+name
        paint(o,.68)
        for other in list(b.context.scene.objects):
            if not other.name.startswith('GEO-'):b.data.objects.remove(other,do_unlink=True)
    export('relics')

if __name__=='__main__':
    if 'fauna' not in sys.argv:
        props()
        animate()


# Bake the albedo onto the simplified topology. Retain gradients across
# UV islands by sampling each corner before discarding the UVs.
def fauna():
    import struct
    b.ops.wm.read_factory_settings(use_empty=True)
    animals={'rabbit':'low-poly-rabbit','chicken':'low-poly-chicken','bear':'low-poly-bear',
             'lion':'low-poly-lion','duck':'duck-lite','otter':'river-otter-lite','goat':'goat-lite',
             'hedgehog':'hedgehog-lite','turtle':'sea-turtle-lite','squirrel':'squirrel-lite','boar':'wild-boar-lite',
             'owl':'snowy-owl-lite'}
    for name,file in animals.items():
        path=src/(file+'.glb')
        if not path.exists() or path.stat().st_size!=struct.unpack_from('<I',path.read_bytes(),8)[0]:
            raise ValueError('Missing or incomplete '+file)
        o=load(file)[0]
        o.name='GEO-'+name
        b.context.view_layer.objects.active=o
        o.data.transform(o.matrix_world)
        o.parent=None
        o.matrix_world.identity()
        mesh=o.data
        target=2100 if name in ['goat','bear','lion','boar'] else 1100
        mod=o.modifiers.new('Field silhouette','DECIMATE')
        mod.ratio=min(1,target/len(mesh.polygons))
        b.ops.object.modifier_apply(modifier=mod.name)
        pos=np.array([v.co[:] for v in mesh.vertices])
        low=pos.min(axis=0); high=pos.max(axis=0)
        print('shape',name,len(mesh.polygons),low.round(2),high.round(2),
            [round(float(pos[pos[:,1]<low[1]*.73,2].mean()),3),round(float(pos[pos[:,1]>high[1]*.73,2].mean()),3)],flush=True)
        img=next(n.image for n in mesh.materials[0].node_tree.nodes if n.type=='TEX_IMAGE' and n.image)
        w,h=img.size
        pix=np.zeros(w*h*4,dtype=np.float32)
        img.pixels.foreach_get(pix)
        pix=pix.reshape(h,w,4)
        col=mesh.color_attributes.new(name='Coat',type='BYTE_COLOR',domain='CORNER')
        for k,u in enumerate(mesh.uv_layers.active.data):
            x,y=u.uv
            col.data[k].color_srgb=(*pix[int(y*h)%h,int(x*w)%w,:3],1)
        mesh.materials.clear()
        mesh.materials.append(b.data.materials.get('Fur') or b.data.materials.new('Fur'))
        mesh.materials[0].diffuse_color=(1,1,1,1)
        mesh.materials[0].roughness=.82
        for other in list(b.context.scene.objects):
            if not other.name.startswith('GEO-'):b.data.objects.remove(other,do_unlink=True)
    export('fauna')

if __name__=='__main__' and 'fauna' in sys.argv:fauna()
