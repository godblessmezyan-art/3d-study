"""Run only in an isolated Blender process. Every output stays outside the checkout."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import struct
import sys
from tempfile import TemporaryDirectory

import bpy
import numpy as np

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
LAB = ROOT.parent / "character-lab"
SAMPLES = json.loads((HERE / "sources.json").read_text(encoding="utf8"))


def digest(path):
    with path.open("rb") as src:
        return hashlib.file_digest(src, "sha256").hexdigest()


def local_path(folder, name):
    base = LAB / folder
    path = base / name
    if path.resolve() != path or not path.resolve().is_relative_to(base) or path.resolve().is_relative_to(ROOT):
        raise ValueError(f"Lab path must not be redirected: {path}")
    return path


def check_source(key):
    if not re.fullmatch(r"[a-z0-9][a-z0-9-]{0,63}", key):
        raise ValueError("Invalid asset ID")
    if key in SAMPLES:
        meta = SAMPLES[key]
    else:
        meta = json.loads(local_path("inbox", key + ".json").read_text(encoding="utf-8-sig"))
    if meta.get("conversionAllowed") is not True or not all(
        isinstance(meta.get(k), str) and meta[k].strip().lower() not in ("", "unknown", "pending", "未确认", "未知")
        for k in ("author", "source", "license", "evidence")
    ):
        raise ValueError(f"{key}: missing provenance or conversion permission")
    ext = meta.get("format", "glb")
    if ext not in ("glb", "gltf", "fbx", "blend"):
        raise ValueError("Expected an authorized GLB, glTF, FBX or Blender source")
    src = local_path("inbox", f"{key}.{ext}")
    if digest(src) != meta["sha256"].lower():
        raise ValueError(f"{key}: source hash mismatch")
    return src, meta


def inspect(path):
    with path.open("rb") as f:
        magic, version, size, length, tag = struct.unpack("<4s4I", f.read(20))
        if (magic, version, size, tag) != (b"glTF", 2, path.stat().st_size, 0x4E4F534A):
            raise ValueError("Invalid GLB header")
        g = json.loads(f.read(length))
        textures = []
        for img in g.get("images", []):
            if "bufferView" in img:
                view = g["bufferViews"][img["bufferView"]]
                f.seek(28 + length + view.get("byteOffset", 0))
                textures.append(hashlib.sha256(f.read(view["byteLength"])).hexdigest())
    if any("uri" in item for k in ("images", "buffers") for item in g.get(k, [])):
        raise ValueError("Expected self-contained GLB")
    prims = [p for m in g["meshes"] for p in m["primitives"]]
    return dict(bytes=size, sha256=digest(path), meshes=len(g["meshes"]), primitives=len(prims),
                triangles=sum(g["accessors"][p.get("indices", p["attributes"]["POSITION"])]["count"] // 3
                              for p in prims if p.get("mode", 4) == 4),
                skins=[len(s["joints"]) for s in g.get("skins", [])],
                materials=len(g.get("materials", [])), images=len(g.get("images", [])),
                animations=[a.get("name", "") for a in g.get("animations", [])],
                morphTargets=sum(len(p.get("targets", [])) for p in prims),
                imageHashes=sorted(textures),
                weightSets=max(sum(a.startswith("WEIGHTS_") for a in p["attributes"]) for p in prims))


def fix_tangents(path):
    """Supply a perpendicular unit tangent where a collapsed UV has no direction."""
    data = bytearray(path.read_bytes())
    size = struct.unpack_from("<I", data, 12)[0]
    doc = json.loads(data[20:20 + size])

    def vectors(index, width):
        accessor = doc["accessors"][index]
        view = doc["bufferViews"][accessor["bufferView"]]
        if accessor["componentType"] != 5126 or "byteStride" in view or "sparse" in accessor:
            raise ValueError("Expected tightly packed float vectors")
        offset = 28 + size + view.get("byteOffset", 0) + accessor.get("byteOffset", 0)
        return np.frombuffer(data, "<f4", width * accessor["count"], offset).reshape((-1, width))

    fixed = 0
    for mesh in doc["meshes"]:
        for prim in mesh["primitives"]:
            attr = prim["attributes"]
            if "TANGENT" not in attr:
                continue
            tangents = vectors(attr["TANGENT"], 4)
            bad = np.linalg.norm(tangents[:, :3], axis=1) < 1e-6
            if not bad.any():
                continue
            normals = vectors(attr["NORMAL"], 3)[bad]
            axes = np.eye(3)[np.argmin(abs(normals), axis=1)]
            result = np.cross(axes, normals)
            tangents[bad, :3] = result / np.linalg.norm(result, axis=1)[:, None]
            fixed += int(bad.sum())
    if fixed:
        path.write_bytes(data)
    return fixed


def restore_maps(meta):
    """Reconnect only the explicitly identified, licensed PBR sidecars."""
    for material, maps in meta.get("maps", {}).items():
        tree = bpy.data.materials[material].node_tree
        shader, = [n for n in tree.nodes if n.type == 'BSDF_PRINCIPLED']
        for role, spec in maps.items():
            path = local_path("inbox", spec["file"])
            if digest(path) != spec["sha256"]:
                raise ValueError(f"Texture hash mismatch: {path.name}")
            tex = tree.nodes.new("ShaderNodeTexImage")
            tex.image = bpy.data.images.load(str(path), check_existing=False)
            color = tex.outputs["Color"]
            if role == "baseColor":
                tree.links.new(color, shader.inputs["Base Color"])
                continue
            tex.image.colorspace_settings.name = "Non-Color"
            if role == "metallicRoughness":
                rgb = tree.nodes.new("ShaderNodeSeparateColor")
                tree.links.new(color, rgb.inputs[0])
                tree.links.new(rgb.outputs[1], shader.inputs["Roughness"])
                tree.links.new(rgb.outputs[2], shader.inputs["Metallic"])
            elif role == "normal":
                normal = tree.nodes.new("ShaderNodeNormalMap")
                tree.links.new(color, normal.inputs["Color"])
                tree.links.new(normal.outputs[0], shader.inputs["Normal"])
            else:
                raise ValueError(f"Unsupported texture role: {role}")


def convert(key, budget):
    src, meta = check_source(key)
    original = inspect(src) if src.suffix == ".glb" else None
    bpy.ops.wm.read_factory_settings(use_empty=True)
    if src.suffix == ".blend":
        bpy.ops.wm.open_mainfile(filepath=str(src), load_ui=False, use_scripts=False)
    elif src.suffix == ".fbx":
        bpy.ops.import_scene.fbx(filepath=str(src), use_anim=True, use_image_search=False)
    else:
        bpy.ops.import_scene.gltf(filepath=str(src), disable_bone_shape=True,
                                  import_pack_images=True, merge_vertices=bool(budget))
    restore_maps(meta)
    scene = bpy.context.scene
    meshes = [o for o in scene.objects if o.type == "MESH"]
    images = {i.name: list(i.size) for i in bpy.data.images if i.source == "FILE" and i.users}
    if not meshes or any(min(size) <= 0 for size in images.values()):
        raise ValueError(f"No mesh or missing texture: {images}")
    before = sum(len(o.data.loop_triangles) for o in meshes)
    # Do not apply armatures or bake a deformed pose into the rest mesh.
    if budget and before > budget:
        for obj in meshes:
            if obj.data.shape_keys or obj.data.users > 1 or any(m.type != "ARMATURE" for m in obj.modifiers):
                raise ValueError(f"Cannot safely decimate {obj.name}. Export without --triangles.")
            bpy.context.view_layer.objects.active = obj
            mod = obj.modifiers.new("Character LOD", 'DECIMATE')
            mod.ratio = budget / before
            mod.use_collapse_triangulate = True
            obj.modifiers.move(len(obj.modifiers) - 1, 0)
            bpy.ops.object.modifier_apply(modifier=mod.name)
    label = f"{key}-{budget}" if budget else key
    target = local_path("exports", label + ".glb")
    report = local_path("exports", label + ".json")
    target.parent.mkdir(exist_ok=True, parents=True)
    with TemporaryDirectory(dir=target.parent) as tmp:
        stage = Path(tmp) / target.name
        bpy.ops.export_scene.gltf(
            filepath=str(stage), export_format="GLB", use_active_scene=True,
            export_yup=True, export_apply=False, export_materials="EXPORT",
            export_image_format="AUTO", export_skins=True, export_all_influences=not budget,
            export_animations=True, export_animation_mode="ACTIONS", export_force_sampling=False,
            export_morph=True, export_morph_animation=True, export_extras=False,
            export_cameras=False, export_lights=False, export_texcoords=True, export_normals=True,
            export_tangents=all(o.data.uv_layers for o in meshes))
        fixed = fix_tangents(stage)
        after = inspect(stage)
        if original:
            for field in ("images", "materials", "morphTargets"):
                if after[field] < original[field]:
                    raise ValueError(f"{key}: lost {field}")
            if sorted(after["skins"]) != sorted(original["skins"]) or (
                    sorted(after["animations"]) != sorted(original["animations"])):
                raise ValueError(f"{key}: changed skeleton or clips: {after}")
        if key in SAMPLES and original["imageHashes"] != after["imageHashes"]:
            raise ValueError("Unexpected texture conversion")
        if any(o.type == "ARMATURE" for o in scene.objects) and not after["skins"]:
            raise ValueError("Lost skin")
        if bpy.data.actions and not after["animations"]:
            raise ValueError("No animation exported. Check active actions / NLA tracks.")
        audit = dict(id=key, source=meta, blender=bpy.app.version_string, input=original,
                     inputTriangles=before, textures=images, actions=[a.name for a in bpy.data.actions],
                     output=after, repairedTangents=fixed, status="experiment")
        stage.replace(target)
        report.write_text(json.dumps(audit, ensure_ascii=False, indent=2) + "\n", encoding="utf8")
    print(key, after)


if __name__ == "__main__":
    if not bpy.app.background or bpy.context.preferences.filepaths.use_scripts_auto_execute:
        raise RuntimeError("Require blender --background --factory-startup --disable-autoexec")
    parser = argparse.ArgumentParser()
    parser.add_argument("ids", nargs="+")
    parser.add_argument("--triangles", type=int, default=0)
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:])
    if args.triangles < 0:
        parser.error("Expected a positive triangle budget or zero for full detail")
    for asset in (SAMPLES if args.ids == ["all"] else args.ids):
        convert(asset, args.triangles)
