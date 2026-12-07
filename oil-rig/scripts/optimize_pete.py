"""Resize embedded textures while preserving the skin, mesh data and animation channels."""
import json
import struct
import subprocess
import sys
import tempfile
from pathlib import Path

def align(data, fill=b"\0"):
    return data + fill * (-len(data) % 4)

source, target = map(Path, sys.argv[1:])
data = source.read_bytes()
json_size = struct.unpack_from("<I", data, 12)[0]
gltf = json.loads(data[20:20 + json_size])
original = data[28 + json_size:]
legacy = "KHR_materials_pbrSpecularGlossiness"
for material in gltf["materials"]:
    spec = material["extensions"].pop(legacy)
    material["pbrMetallicRoughness"] = {
        "baseColorTexture": spec["diffuseTexture"], "baseColorFactor": spec["diffuseFactor"],
        "metallicFactor": 0, "roughnessFactor": 1 - spec["glossinessFactor"],
    }
for key in ("extensionsUsed", "extensionsRequired"):
    gltf[key] = [name for name in gltf.get(key, []) if name != legacy]
images = {image["bufferView"]: (index, image) for index, image in enumerate(gltf["images"])}
packed = bytearray()
with tempfile.TemporaryDirectory() as temp:
    input_image = Path(temp) / "source.png"
    for index, view in enumerate(gltf["bufferViews"]):
        start = view.get("byteOffset", 0)
        block = original[start:start + view["byteLength"]]
        if index in images:
            image_index, image = images[index]
            input_image.write_bytes(block)
            suffix = ".png" if image_index == 3 else ".jpg"
            output_image = Path(temp) / ("resized" + suffix)
            edge = 768 if image_index == 0 else 512
            subprocess.run(["magick", str(input_image), "-resize", f"{edge}x{edge}>",
                            "-strip", "-quality", "87", str(output_image)], check=True)
            image["mimeType"] = "image/png" if suffix == ".png" else "image/jpeg"
            block = output_image.read_bytes()
        view["byteOffset"] = len(packed)
        view["byteLength"] = len(block)
        packed.extend(align(block))
gltf["buffers"][0]["byteLength"] = len(packed)
header = align(json.dumps(gltf, separators=(",", ":")).encode(), b" ")
target.write_bytes(struct.pack("<4sII", b"glTF", 2, 28 + len(header) + len(packed)) +
                   struct.pack("<I4s", len(header), b"JSON") + header +
                   struct.pack("<I4s", len(packed), b"BIN\0") + packed)
