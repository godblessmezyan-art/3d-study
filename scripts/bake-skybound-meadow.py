"""Bake a Poly Haven Grass Medium 01 cutout for cell 4 of the canopy atlas.
Blender -b --factory-startup --disable-autoexec -P scripts/bake-skybound-meadow.py -- <inputs>
"""
import bpy
from math import pi
from pathlib import Path
import sys

folder = Path(sys.argv[sys.argv.index('--') + 1]).resolve()
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.samples = 48
scene.cycles.use_denoising = False
scene.cycles.transparent_max_bounces = 32
scene.render.film_transparent = True
scene.render.resolution_x = scene.render.resolution_y = 512
scene.render.resolution_percentage = 100
scene.view_settings.view_transform = 'Standard'
scene.render.filepath = str(folder / 'meadow.png')

# Preserve original UVs and blade geometry. Only transfer albedo, leaving
# wind and sun direction to the game instead of baking the studio light.
mat = bpy.data.materials.new('Meadow transfer')
mat.use_nodes = True
nodes = mat.node_tree.nodes
nodes.clear()
link = mat.node_tree.links.new
output = nodes.new('ShaderNodeOutputMaterial')
mix = nodes.new('ShaderNodeMixShader')
emit = nodes.new('ShaderNodeEmission')
emit.inputs['Strength'].default_value = 2.8
diffuse = nodes.new('ShaderNodeTexImage')
diffuse.image = bpy.data.images.load(str(folder / 'grass_medium_01_Diffuse.jpg'))
mask = nodes.new('ShaderNodeTexImage')
mask.image = bpy.data.images.load(str(folder / 'grass_medium_01_Alpha.png'))
mask.image.colorspace_settings.name = 'Non-Color'
link(diffuse.outputs[0], emit.inputs[0])
link(mask.outputs[0], mix.inputs[0])
link(nodes.new('ShaderNodeBsdfTransparent').outputs[0], mix.inputs[1])
link(emit.outputs[0], mix.inputs[2])
link(mix.outputs[0], output.inputs[0])
layout = [('large_a', -.048, .04, 1., .95), ('large_b', .041, .05, 3., .96),
          ('mid_a', -.047, 0., 1., 1.23), ('mid_b', .049, -.04, .44, 1.26),
          ('tall_a', .032, .01, 2., .79), ('tall_c', -.06, .01, 1., .94)]
with bpy.data.libraries.load(str(folder / 'grass_medium_01_blend.blend')) as (_, dst):
    dst.objects = ['grass_medium_01_geonodes_' + row[0] + '_LOD0' for row in layout]
for obj, (name, x, y, yaw, scale) in zip(dst.objects, layout):
    scene.collection.objects.link(obj)
    obj.name = 'GEO-' + name
    obj.hide_render = False
    obj.location = (x,y,0)
    obj.rotation_euler = (0,0,yaw)
    # The game's grass cards have a wider aspect than the atlas cell.
    obj.scale = (scale, scale, scale * 1.52)
    obj.data.materials.clear()
    obj.data.materials.append(mat)
camera = bpy.data.cameras.new('Blade elevation')
camera.type = 'ORTHO'
camera.ortho_scale = .47
scene.camera = bpy.data.objects.new('Meadow orthographic', camera)
scene.collection.objects.link(scene.camera)
scene.camera.location = (-.022,-1,.212)
scene.camera.rotation_euler = (pi/2,0,0)
bpy.ops.render.render(write_still=True)

