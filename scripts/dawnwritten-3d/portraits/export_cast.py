"""Pack the studio GLB's head surfaces for the CPU renderer, without an OpenGL dependency."""
import json
from pathlib import Path
import struct
import sys
import numpy as np

source = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("output/dawnwritten/portraits/Dawnwritten-Studio.glb")
glb = source.read_bytes()
length = struct.unpack_from("<I", glb, 12)[0]
model = json.loads(glb[20:20 + length])
assert model["asset"]["generator"] == "Dawnwritten OpenGL portrait study"


def array(i, dtype):
    view = model["bufferViews"][i]
    return np.frombuffer(glb, dtype, view["byteLength"] // 4, 28 + length + view["byteOffset"])


pos, norm, rgb = [array(i, "<f4").reshape(-1, 3) for i in range(3)]
pos = np.nan_to_num(pos)
norm = np.nan_to_num(norm)
rgb = np.clip(rgb, 0, 1) ** (1 / 2.2)
faces = array(3, "<u4").reshape(-1, 6)
# studio.mesh emits a rectangular surface with shared vertices, two triangles per cell.
starts = np.r_[0, np.where(np.diff(faces[:, 0]) > 2)[0] + 1, len(faces)]
out = bytearray()
for i, (start, end) in enumerate(zip(starts, starts[1:])):
    grid = faces[start:end]
    width = int(grid[0, 2] - grid[0, 0])
    height = len(grid) // (width - 1) + 1
    offset = int(grid[0, 0])
    assert grid.max() + 1 == offset + width * height
    if (width, height) == (150, 110):  # Neck and jacket are articulated separately.
        break
    kind = 0
    cols, rows = 12, 9
    if i == 0:
        cols, rows = 90, 57
    elif width == 130 and height == 84:
        kind, cols, rows = 1, 36, 18  # blink
    elif width == 130:
        kind, cols, rows = 2, 24, 5  # lips
    elif width == 56 or i > 33:
        kind, cols, rows = 3, 17, 19  # hair
    elif width == 16:
        kind, cols, rows = 4, 7, 18  # brows, lashes
    elif (i - 1) % 15 >= 2:
        kind = 5  # earrings
    ids = offset + np.rint(np.linspace(0, height-1, rows)).astype(int)[:, None] * width + np.rint(np.linspace(0, width-1, cols)).astype(int)
    out.extend(struct.pack("BBB", kind, cols, rows))
    for j in ids.flat:
        out.extend(struct.pack("<hhhbbbBBB", *np.rint(pos[j] * 16000).astype(int),
                              *np.rint(norm[j] * 127).astype(int), *np.rint(rgb[j] * 255).astype(int)))
assert i == 62, i
Path("src/lib/server/dawnwritten/studio-head.bin").write_bytes(out)
