"""Static glTF 2.0 export of studio.py with linear vertex colors."""

import json, struct
import numpy as np
from studio import verts, tris, here

a = np.concatenate(verts)
indices = np.concatenate(tris).astype("<u4")
assert indices.max() < len(a) and np.isfinite(a).all()
normals = a[:, 3:6].copy()
deg = np.linalg.norm(normals, axis=1) < 0.5
normals[deg] = [0, 1, 0]
views = []
accessors = []
data = bytearray()
for i, arr in enumerate((a[:, :3], normals, np.clip(a[:, 6:9], 0, 1) ** 2.2, indices)):
    arr = arr.astype("<u4" if i == 3 else "<f4")
    views.append(
        dict(
            buffer=0,
            byteOffset=len(data),
            byteLength=arr.nbytes,
            target=34963 if i == 3 else 34962,
        )
    )
    data.extend(arr.tobytes())
    ac = dict(
        bufferView=i,
        componentType=5125 if i == 3 else 5126,
        count=len(arr),
        type="SCALAR" if i == 3 else "VEC3",
    )
    if i == 0:
        ac.update(min=arr.min(0).tolist(), max=arr.max(0).tolist())
    accessors.append(ac)
doc = dict(
    asset=dict(version="2.0", generator="Dawnwritten OpenGL portrait study"),
    scene=0,
    scenes=[dict(nodes=[0])],
    nodes=[dict(mesh=0, name="Studio portrait", scale=[0.115] * 3)],
    meshes=[
        dict(
            primitives=[
                dict(
                    attributes=dict(POSITION=0, NORMAL=1, COLOR_0=2),
                    indices=3,
                    material=0,
                )
            ]
        )
    ],
    materials=[
        dict(
            doubleSided=True,
            pbrMetallicRoughness=dict(roughnessFactor=0.62, metallicFactor=0),
        )
    ],
    buffers=[dict(byteLength=len(data))],
    bufferViews=views,
    accessors=accessors,
)
js = json.dumps(doc, separators=(",", ":"), allow_nan=False).encode()
js += b" " * (-len(js) % 4)
out = here / "Dawnwritten-Studio.glb"
out.write_bytes(
    struct.pack("<4sIII4s", b"glTF", 2, len(js) + len(data) + 28, len(js), b"JSON")
    + js
    + struct.pack("<I4s", len(data), b"BIN\0")
    + data
)
print(out.stat().st_size, len(a), len(indices) // 3)
