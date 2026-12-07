"""Run in Blender with the source .blend open, passing the models folder after --."""
import sys
from collections import defaultdict
from pathlib import Path

import bpy

output = Path(sys.argv[sys.argv.index("--") + 1]).resolve()
output.mkdir(parents=True, exist_ok=True)
excluded = {"Plane.016", "Cube.016", "Plane.012", "Plane.035"}
excluded.update(f"Cube.{i:03d}" for i in range(7, 15))
palette = {
    "concrete": "738585", "concrete_box": "657984", "concrete_oil": "465b61",
    "concrete_pole": "697983", "concreteleaks": "535f66", "metal": "677d86",
    "metal railing": "db9c44", "metal_pole": "435d68", "metal_red": "cc7732",
    "pad": "31434a", "crate": "7a5040", "Oilbarrels": "465a61",
    "glass": "2c525d", "lamps": "ffd08b", "Material.002": "243e4c",
}
materials = {}

def surface(name):
    color = palette.get(name, "939e9b")
    if color not in materials:
        material = bpy.data.materials.new(f"Rig steel {color}")
        rgb = [int(color[i:i+2], 16) / 255 for i in (0, 2, 4)]
        material.diffuse_color = (*[c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4 for c in rgb], 1)
        if material.node_tree is None:
            material.use_nodes = True
        bsdf = material.node_tree.nodes.get("Principled BSDF")
        bsdf.inputs["Base Color"].default_value = material.diffuse_color
        bsdf.inputs["Roughness"].default_value = .72
        bsdf.inputs["Metallic"].default_value = .12
        materials[color] = material
    return materials[color]

source = list(bpy.context.scene.objects)
buckets = defaultdict(lambda: ([], [], {}))
tower_curves = {f"Plane.{i:03d}" for i in range(1, 10)} | {"Plane.013", "Plane.015", "Plane.033"}
for obj in source:
    if obj.type == "CURVE" and obj.name in tower_curves:
        obj.data = obj.data.copy()
        obj.data.bevel_depth *= .49
        obj.data.bevel_resolution = 0
bpy.context.view_layer.update()
depsgraph = bpy.context.evaluated_depsgraph_get()
for obj in source:
    if obj.type not in {"MESH", "CURVE"} or obj.hide_render or obj.name in excluded:
        continue
    if obj.type == "MESH" and obj.name.startswith("Cylinder."):
        index = int(obj.name.split(".")[-1])
        if 24 <= index <= 83:
            center = obj.matrix_world @ obj.data.vertices[0].co
            if center.y < -.80:
                continue
    evaluated = obj.evaluated_get(depsgraph)
    mesh = evaluated.to_mesh()
    mesh.calc_loop_triangles()
    for face in mesh.loop_triangles:
        slot = mesh.materials[face.material_index] if face.material_index < len(mesh.materials) else None
        name = slot.name if slot else ""
        if name == "ice":
            continue
        if obj.name == "Cube.004":
            name = "pad"
        if obj.name == "Plane.014":
            name = "concrete_oil"
        if obj.name in {"Plane.007", "Plane.008", "Plane.009", "Plane.003", "Plane.002", "Plane.001",
                        "Plane.004", "Plane.005", "Plane.006", "Plane.013", "Cylinder.009"}:
            name = "metal_red"
        material = surface(name)
        vertices, faces, cache = buckets[material]
        triangle = []
        for index in face.vertices:
            key = (obj.name, index)
            if key not in cache:
                cache[key] = len(vertices)
                vertices.append(tuple(evaluated.matrix_world @ mesh.vertices[index].co))
            triangle.append(cache[key])
        faces.append(triangle)
    evaluated.to_mesh_clear()

bpy.ops.object.select_all(action="DESELECT")
objects = []
for material, (vertices, faces, _) in buckets.items():
    mesh = bpy.data.meshes.new(material.name)
    mesh.from_pydata(vertices, [], faces)
    mesh.materials.append(material)
    mesh.update()
    obj = bpy.data.objects.new(material.name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.select_set(True)
    objects.append(obj)

def export(name):
    bpy.ops.export_scene.gltf(filepath=str(output / name), use_selection=True, export_texcoords=False,
                             export_normals=True, export_apply=True, export_materials="EXPORT", export_animations=False)

print("SOURCE TRIANGLES", sum(len(o.data.polygons) for o in objects))
for obj in objects:
    if len(obj.data.polygons) > 1000 and not obj.name.endswith("cc7732"):
        reduce = obj.modifiers.new("Near detail budget", "DECIMATE")
        reduce.ratio = .48
export("rig.glb")
for obj in objects:
    if len(obj.data.polygons) > 500 and not obj.name.endswith("cc7732"):
        if obj.modifiers:
            obj.modifiers[0].ratio = .14
        else:
            obj.modifiers.new("Distance detail budget", "DECIMATE").ratio = .30
export("rig-far.glb")
