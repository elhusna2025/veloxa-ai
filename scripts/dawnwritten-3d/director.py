"""Render a reviewed, film-specific 3D storyboard. Run only trusted local Python."""
from collections import Counter
from pathlib import Path
import json
import runpy
import subprocess
import sys

import numpy as np

from audit import audit, digest


def motion(frames):
    # Object transforms before projection. Ignore colors, camera, fixed scenery
    # and absolute position. Each animated primitive keeps its index per shot.
    tracks = Counter()
    for kind, batch in enumerate(zip(*frames)):
        if not batch[0] or len(set(map(len, batch))) != 1:
            continue
        objects = np.array(batch)[:, :, :16].transpose(1, 0, 2)
        for obj in objects:
            delta = obj - obj[0]
            if np.max(np.abs(delta)) > .002:
                tracks[(kind, np.rint(delta * 500).astype('<i4').tobytes())] += 1
    if not tracks:
        raise ValueError("No 3D action detected. Camera movement alone is insufficient.")
    return tracks


def compare(actions, motions):
    for i, action in enumerate(actions):
        if not action.strip():
            raise ValueError(f"Missing action at scene {i+1}")
        for j in range(i):
            common = sum((motions[i] & motions[j]).values())
            if action == actions[j] or common >= .9 * max(sum(motions[i].values()), sum(motions[j].values())):
                raise ValueError(f"Repeated action in scenes {j+1} and {i+1}. Change the choreography.")


def draw(callback, u):
    import stage
    stage.batches = [[], [], []]
    camera = callback(u)
    return camera, stage.batches


def render(path, callback, n, ffmpeg):
    import stage
    tmp = path.with_suffix(".partial")
    cmd = [str(ffmpeg), "-v", "error", "-y", "-f", "rawvideo", "-s", "1280x720",
           "-pix_fmt", "rgb24", "-r", "15", "-i", "-", "-an", "-c:v", "libx264",
           "-threads", "3", "-crf", "16", "-preset", "veryfast", "-pix_fmt", "yuv420p",
           "-movflags", "+faststart", "-f", "mp4", str(tmp)]
    with subprocess.Popen(cmd, stdin=subprocess.PIPE) as proc:
        for i in range(n):
            camera, _ = draw(callback, i / (n-1))
            proc.stdin.write(stage.capture(*camera).tobytes())
        proc.stdin.close()
        if proc.wait():
            raise RuntimeError(f"Failed to encode {path}")
    tmp.replace(path)


def build(root, shots, ffmpeg):
    script = (root / "scenes.json").read_bytes()
    lines = [s for b in json.loads(script) for s in b["scenes"]]
    if not lines or [s[0] for s in shots] != lines:
        raise ValueError("Each approved line needs a matching storyboard entry in order")
    actions = [" ".join(s[1].casefold().split()) for s in shots]
    motions = [motion([draw(fn, u)[1] for u in np.linspace(0, 1, 11)]) for _, _, fn in shots]
    compare(actions, motions)
    folder = root / "pack"
    folder.mkdir(exist_ok=True)
    manifest = root / "review.json"
    if manifest.exists() or any(folder.glob("*.mp4")):
        raise ValueError("Use a fresh output directory to avoid mixing storyboard versions")
    paths = []
    for i, (line, _, callback) in enumerate(shots):
        path = folder / f"{i}.mp4"
        render(path, callback, min(1350, max(50, round(len(line.split()) * 6))), ffmpeg)
        paths.append(path)
        print(f"Rendered {i+1}/{len(lines)}", flush=True)
    audit(root, paths, ffmpeg)
    manifest.write_text(json.dumps({"version": 1, "script": digest(script), "actions": actions,
                                    "clips": [digest(p.read_bytes()) for p in paths]}, indent=2))


if __name__ == "__main__":
    ffmpeg = subprocess.check_output(["node", "-p", "require('@ffmpeg-installer/ffmpeg').path"], text=True).strip()
    build(Path(sys.argv[1]), runpy.run_path(sys.argv[2])["shots"], ffmpeg)
