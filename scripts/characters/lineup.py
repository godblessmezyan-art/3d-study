"""Blender background contact sheet for the six licensed sample characters."""
import sys
from math import pi
from pathlib import Path
import bpy
from mathutils import Vector

from importlib.util import spec_from_file_location, module_from_spec

spec = spec_from_file_location("conversion", Path(__file__).with_name("convert.py"))
lab = module_from_spec(spec)
spec.loader.exec_module(lab)

if not bpy.app.background:
    raise RuntimeError("Background Blender only")
suffix = sys.argv[sys.argv.index("--") + 1]
if suffix not in ("55000", "game"):
    raise ValueError("Pass 55000 or game")
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
for i, key in enumerate(lab.SAMPLES):
    path = lab.local_path("exports", f"{key}-{suffix}.glb")
    previous = set(scene.objects)
    existing = set(bpy.data.actions)
    bpy.ops.import_scene.gltf(filepath=str(path), disable_bone_shape=True)
    objects = set(scene.objects) - previous
    for ob in objects:
        if ob.type == 'ARMATURE' and suffix == "game":
            idle = next(a for a in bpy.data.actions if a not in existing and a.name.startswith("Idle"))
            ob.animation_data.action = idle
            ob.animation_data.action_slot = idle.slots[0]
        elif ob.type == 'ARMATURE':
            ob.data.pose_position = 'REST'
        if ob.parent is None:
            ob.location.x += (i - 2.5) * 1.24
            ob.rotation_mode = 'XYZ'
            ob.rotation_euler.z += (pi if suffix == "game" else 0) + (.18 if i < 3 else -.18)
    scene.frame_set(8)
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    floor = min((ob.matrix_world @ Vector(p)).z for ob in objects if ob.type == 'MESH'
                for p in ob.evaluated_get(dg).bound_box)
    for ob in objects:
        if ob.parent is None:
            ob.location.z -= floor


def aim(ob, at):
    ob.rotation_euler = (Vector(at) - ob.location).to_track_quat('-Z', 'Y').to_euler()


bpy.ops.mesh.primitive_plane_add(size=140, location=(0, 0, -0.002))
floor = bpy.context.object
mat = bpy.data.materials.new("Slate")
mat.use_nodes = True
shader = mat.node_tree.nodes.get("Principled BSDF")
shader.inputs['Base Color'].default_value = (0.039, 0.057, 0.083, 1)
shader.inputs['Roughness'].default_value = .71
floor.data.materials.append(mat)
scene.world = bpy.data.worlds.new("Studio")
scene.world.color = (0.32, 0.36, 0.43)
for loc, power, size, tint in [
        ((-3, -3.5, 5.6), 640, 5, (1, .84, .68)),
        ((4, -3, 3), 460, 4, (.76, .85, 1)),
        ((0, 2.5, 4.6), 1000, 5, (.55, .73, 1))]:
    bpy.ops.object.light_add(type='AREA', location=loc)
    lamp = bpy.context.object
    lamp.data.shape = 'RECTANGLE'
    lamp.data.size, lamp.data.size_y, lamp.data.energy, lamp.data.color = size, 2.4, power, tint
    aim(lamp, (loc[0] * .55, 0, 1))

bpy.ops.object.camera_add(location=(0, -12, 2.25))
scene.camera = cam = bpy.context.object
cam.data.type = 'ORTHO'
cam.data.ortho_scale = 7.65
aim(cam, (0, 0, 1.02))
scene.view_settings.view_transform = 'AgX'
scene.view_settings.look = 'AgX - Medium High Contrast'
scene.render.engine = 'CYCLES'
scene.cycles.samples = 10
scene.cycles.use_denoising = True
scene.cycles.max_bounces = 3
scene.render.resolution_x, scene.render.resolution_y = 2700, 880
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = 'PNG'
scene.render.filepath = str(lab.local_path("exports", "lineup-" + suffix + ".png"))
if not scene.camera:
    raise RuntimeError("No camera")
bpy.ops.render.render(write_still=True)
