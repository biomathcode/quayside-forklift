"""Run in Blender. Arguments after -- are prepared Pete, Idle FBX, Walking FBX, output GLB."""
import re
import sys

import bpy
from mathutils import Vector

pete_path, idle_path, walk_path, output = sys.argv[sys.argv.index("--") + 1:]
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = 24
bpy.ops.import_scene.gltf(filepath=pete_path)
target_objects = set(scene.objects)
target = next(obj for obj in target_objects if obj.type == "ARMATURE")
target.animation_data_clear()
target.animation_data_create()

def joint_name(bone):
    return re.sub(r"_\d+$", "", bone.name.split(":")[-1])

def rest_direction(rig):
    joints = {joint_name(bone): bone for bone in rig.data.bones}
    direction = rig.matrix_world.to_3x3() @ (joints["LeftArm"].head_local - joints["RightArm"].head_local)
    direction.z = 0
    return direction.normalized()

for label, path in [("Idle", idle_path), ("Walk", walk_path)]:
    previous_objects = set(scene.objects)
    bpy.ops.import_scene.fbx(filepath=path)
    added = set(scene.objects) - previous_objects
    source = next(obj for obj in added if obj.type == "ARMATURE")
    source_action = source.animation_data.action
    first, last = (int(frame) for frame in source_action.frame_range)
    alignment = rest_direction(source).rotation_difference(rest_direction(target))
    source_bones = {joint_name(bone): bone for bone in source.pose.bones}
    pairs = []
    for bone in target.pose.bones:
        other = source_bones.get(joint_name(bone))
        if other is None or bone.name.endswith("End"):
            continue
        source_rest = (source.matrix_world @ other.bone.matrix_local).to_quaternion()
        target_rest = (target.matrix_world @ bone.bone.matrix_local).to_quaternion()
        basis = target_rest.inverted() @ alignment @ source_rest
        pairs.append((bone, other, basis))
    source_hips = source_bones["Hips"]
    target_hips = next(bone for bone, other, basis in pairs if other == source_hips)
    unit_scale = (target.matrix_world @ target_hips.bone.head_local).z / (source.matrix_world @ source_hips.bone.head_local).z
    target_hip_local = (target.matrix_world @ target_hips.bone.matrix_local).to_3x3().inverted()
    action = bpy.data.actions.new(label)
    target.animation_data.action = action
    previous_rotations = {}
    scene.frame_set(first)
    hip_zero = (source.matrix_world @ source_hips.head).z
    for i, frame in enumerate(range(first, last + 1)):
        scene.frame_set(frame)
        for bone, other, basis in pairs:
            rotation = basis @ other.matrix_basis.to_quaternion() @ basis.inverted()
            if bone.name in previous_rotations and previous_rotations[bone.name].dot(rotation) < 0:
                rotation.negate()
            previous_rotations[bone.name] = rotation.copy()
            bone.rotation_mode = "QUATERNION"
            bone.rotation_quaternion = rotation
            bone.keyframe_insert(data_path="rotation_quaternion", frame=i + 1)
        vertical = ((source.matrix_world @ source_hips.head).z - hip_zero) * unit_scale
        target_hips.location = target_hip_local @ Vector((0, 0, vertical))
        target_hips.keyframe_insert(data_path="location", frame=i + 1)
    target.animation_data.action = None
    track = target.animation_data.nla_tracks.new()
    track.name = label
    track.strips.new(label, 1, action)
    track.mute = True
    for obj in added:
        bpy.data.objects.remove(obj, do_unlink=True)

for track in target.animation_data.nla_tracks:
    track.mute = False
bpy.ops.object.select_all(action="DESELECT")
for obj in target_objects:
    obj.select_set(True)
bpy.ops.export_scene.gltf(filepath=output, use_selection=True, export_animation_mode="NLA_TRACKS",
                         export_frame_range=False, export_force_sampling=True, export_reset_pose_bones=True)
