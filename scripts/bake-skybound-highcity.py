"""Blender background bake. Run prepare-skybound-highcity.mjs first."""
from pathlib import Path
from mathutils import Matrix, Vector
import bpy, bmesh, json, subprocess, sys
import numpy as np

cache = Path('.tmp/regalia').resolve()
bell = '--bell' in sys.argv
out = Path('apps/web/train/bell' if bell else 'apps/web/train/heritage/highcity')
out.mkdir(exist_ok=True)
assets = json.loads(Path('docs/bell-sources.json' if bell else 'docs/highcity-sources.json').read_text())['assets']
palette = dict(stone='c1b9ac', dressed='f5e7c7', dark='362d28', wood='674439',
               glow='ffb94b', iron='926536', lead='396079', slate='274d69',
               oak='906247', plank='aa7d57', daub='efd9ac', granite_ashlar='cbb399',
               granite_dressed='efe0b6', country_road='ac9477', granite_ashlar_damp='96897a')
# Mid / skyline triangle budgets. Foreground meshes retain the original faces.
budgets = dict(citadel=(9600,4200), duomo=(9000,3600), palace=(7200,2100),
               choir=(7000,1950), abbey=(6000,1400), spire=(3000,650), basilica=(7000,1950),
               aerostat=(3900,850), village=(7500,3900),
               chateau=(11200,5600), rotunda=(7500,2000), sanctum=(7000,2450),
               minster=(7400,2600), senate=(8200,3460), clock=(3200,890),
               court=(6400,1700), dome=(5600,1700), bailey=(6100,1800), transept=(7400,2400))
def load_asset(key, url, level=0):
    keep = set(bpy.context.scene.objects)
    kit = 'tevy.dev' in url
    suffix = '-'+str(level) if level else ''
    src = cache / (key+suffix+'.gltf' if kit else url.split('/')[-1]+'.glb')
    bpy.ops.import_scene.gltf(filepath=str(src))
    bpy.ops.object.select_all(action='DESELECT')
    for obj in list(bpy.context.scene.objects):
        if obj in keep or obj.type != 'MESH' or (key=='gate' and not obj.name.startswith('body_')):
            continue
        obj.data.transform(obj.matrix_world)
        obj.parent = None
        obj.matrix_world = Matrix.Identity(4)
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj
    if len(bpy.context.selected_objects)>1:
        bpy.ops.object.join()
    for other in list(bpy.context.scene.objects):
        if other not in keep and not other.select_get():
            bpy.data.objects.remove(other,do_unlink=True)
    obj = bpy.context.object
    mesh = obj.data
    # One palette and one draw per level for the multi-material fortifications.
    if kit:
        while mesh.color_attributes:
            mesh.color_attributes.remove(mesh.color_attributes[0])
        col = mesh.color_attributes.new('Stone', 'BYTE_COLOR', 'CORNER')
        for face in mesh.polygons:
            name = mesh.materials[face.material_index].name.split('.')[0]
            rgb = tuple(c/255 for c in bytes.fromhex(palette[name]))
            for i in face.loop_indices:
                col.data[i].color_srgb = (*rgb,1)
        mesh.materials.clear()
        mesh.materials.append(bpy.data.materials.new('Ivory'))
        while mesh.uv_layers:
            mesh.uv_layers.remove(mesh.uv_layers[0])
    else:
        # Use the source UV unwrap. Keep the detailed normal maps of the large
        # monuments, remove unused metal maps and correct metallic stone.
        mat = mesh.materials[0]
        nodes = mat.node_tree.nodes
        shader = next(n for n in nodes if n.type=='BSDF_PRINCIPLED')
        cap = 2048 if key in ('citadel','duomo','choir','palace','basilica','chateau','senate') else 1024 if key in budgets else 768
        if bell:
            cap = 1536 if key in ('gables','tavern','tudor') else 1024
        for attr in ('Metallic','Roughness') + (() if cap>1024 else ('Normal',)):
            for link in list(shader.inputs[attr].links):
                mat.node_tree.links.remove(link)
        shader.inputs['Metallic'].default_value = 0.
        shader.inputs['Roughness'].default_value = .76
        for n in nodes:
            if n.type=='TEX_IMAGE' and n.image:
                im = n.image
                limit = cap if im.colorspace_settings.name=='sRGB' else 1024
                if im.size[0]>limit:
                    im.scale(limit,limit)
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.remove_doubles(bm,verts=list(bm.verts),dist=0.000003)
    bmesh.ops.dissolve_degenerate(bm,edges=list(bm.edges),dist=0.000001)
    bmesh.ops.delete(bm,geom=[v for v in bm.verts if not v.link_faces],context='VERTS')
    if not kit:
        bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
    bm.to_mesh(mesh)
    bm.free()
    mesh.validate()
    mesh.update()
    return obj

def bake(key, url):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    obj = load_asset(key,url)
    mesh = obj.data
    pts = np.empty(len(mesh.vertices)*3,dtype='f')
    mesh.vertices.foreach_get('co',pts)
    pts = pts.reshape((-1,3))
    low,high = pts.min(axis=0),pts.max(axis=0)
    size = high-low
    # Normalise to a unit footprint, Y up in glTF, front towards +Z.
    center = (high+low)*.5
    center[2] = low[2]
    norm = (pts-center)/size
    print('survey',key,len(mesh.polygons),size.tolist(),np.percentile(norm[:,2],[1,5,95,99]))
    normalize = Matrix.Diagonal((*list(1/size),1)) @ Matrix.Translation(-Vector(center))
    mesh.transform(normalize)
    # Project the lower courses into lateral strips. JS keeps the same
    # collision proxies available to the relay without a GLB decoder.
    proxies = []
    if key not in ('bridge','aerostat'):
        for i in range(5):
            x = i*.2-.5
            if key=='gate' and i==2:
                continue
            band = norm[(norm[:,0]>=x-.002)&(norm[:,0]<=x+.202)&(norm[:,2]<.32)]
            if len(band):
                z0,z1 = np.percentile(-band[:,1],[1,99])
                proxies.append([round(x+.1,3),round(float((z1+z0)/2),3),.1,round(float((z1-z0)/2),3)])
    obj.name = mesh.name = 'GEO-'+key+'-0'
    original = len(mesh.polygons)
    for level,n in enumerate(budgets.get(key,(2400,426)),1):
        if 'tevy.dev' in url:
            # Preserve the artist's reduced battlements and open arches.
            variant = load_asset(key,url,level)
            variant.data.transform(normalize)
            variant.name = variant.data.name = 'GEO-'+key+'-'+str(level)
            variant.data.materials[0] = mesh.materials[0]
            continue
        dup = obj.copy()
        dup.data = mesh.copy()
        bpy.context.collection.objects.link(dup)
        dup.name = dup.data.name = 'GEO-'+key+'-'+str(level)
        bpy.context.view_layer.objects.active = dup
        mod = dup.modifiers.new('Distance','DECIMATE')
        mod.ratio = min(1,n/original)
        mod.use_collapse_triangulate = True
        bpy.ops.object.modifier_apply(modifier=mod.name)
        dup.data.validate()
    bpy.ops.export_scene.gltf(filepath=str(cache/(key+'.glb')),export_format='GLB',
        export_yup=True,export_image_format='JPEG',export_jpeg_quality=85,
        export_vertex_color='ACTIVE',export_normals=True,export_animations=False)
    subprocess.run(['node',cache/'node_modules/gltfpack/cli.js','-i',cache/(key+'.glb'),
                    '-o',out/(key+'.glb'),'-kn','-cc','-vpf','-vtf'],check=True)
    return proxies

bounds = {k:bake(k,v['page']) for k,v in assets.items()}
(out/'footprints.js').write_text('// Generated by scripts/bake-skybound-highcity.py · local X,Z,half-width,half-depth\nexport const footprints='+json.dumps(bounds,indent=None,separators=(',',':')).replace(']],"',']],\n"')+';\n', encoding='utf8')
