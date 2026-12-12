"""Compare ordered clips inside one film, without uploading frames or audio."""
import hashlib
import json
from pathlib import Path
import subprocess
import sys

import numpy as np


def digest(data):
    return hashlib.sha256(data).hexdigest()


def fingerprint(path, ffmpeg):
    # Sample across normalized time, so changing the playback speed won't hide a cut.
    raw = subprocess.check_output([
        str(ffmpeg), "-v", "error", "-xerror", "-threads", "2", "-i", str(path),
        "-an", "-vf", "scale=32:18:flags=area,format=gray", "-vsync", "0",
        "-f", "rawvideo", "-"
    ])
    frames = np.frombuffer(raw, np.uint8).reshape(-1, 576)
    if not 2 <= len(frames) <= 1350:
        raise ValueError(f"Invalid clip length: {path}")
    samples = frames[np.rint(np.linspace(0, len(frames)-1, 11)).astype(int)].astype(float)
    centered = samples - samples.mean(axis=1, keepdims=True)
    return centered / np.maximum(1, np.linalg.norm(centered, axis=1, keepdims=True))


def repeats(samples):
    hits = []
    for i, current in enumerate(samples):
        for j, previous in enumerate(samples[:i]):
            # Require sustained similarity, not a common opening or closing frame.
            score = max(np.mean(np.sum(current * order, axis=1) >= .965)
                        for order in (previous, previous[::-1]))
            if score >= .8:
                hits.append((j+1, i+1))
    return hits


def audit(folder, paths, ffmpeg):
    samples = [fingerprint(path, ffmpeg) for path in paths]
    hits = repeats(samples)
    report = {"clips": len(paths), "similarScenes": hits}
    (folder / "visual-review.json").write_text(json.dumps(report, indent=2))
    if hits:
        raise ValueError(f"Similar shots (1-based): {hits[:15]}. Restage the action before attaching.")
    return report


if __name__ == "__main__":
    root = Path(sys.argv[1])
    clips = sorted((root / "pack").glob("[0-9]*.mp4"), key=lambda p: int(p.stem))
    if not clips or [p.stem for p in clips] != list(map(str, range(len(clips)))):
        raise ValueError("Missing clips")
    print(audit(root, clips, sys.argv[2]))
