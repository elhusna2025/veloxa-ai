"""Joint paths and tapered finger surfaces for close-up character animation."""

from math import cos, sin

import numpy as np


def finger_joints(length, curl, splay=0.0):
    """Return knuckle, two hinge joints and tip in a +Y hand, bending toward +Z.

    Curl is the middle joint angle in radians. Splay is a rotation around +Z.
    The pad extends slightly beyond the last point of the skeleton.
    """
    if not np.isfinite([length, curl, splay]).all() or length <= 0:
        raise ValueError("Expected a positive length and finite angles")
    angles = np.array([.63, 1.63, 2.29]) * curl
    lengths = length * np.array([.46, .305, .235])
    straight = lengths * np.cos(angles)
    bones = np.column_stack((-sin(splay) * straight,
                             cos(splay) * straight, lengths * np.sin(angles)))
    return np.vstack((np.zeros(3), bones.cumsum(axis=0)))


def nail_normal(curl, splay=0.0):
    """Outward direction for finger_joints, including curls beyond 90 degrees."""
    angle = 2.29 * curl
    return np.array([-sin(splay) * sin(angle), cos(splay) * sin(angle), -cos(angle)])


def finger_surface(joints, radius, nail_direction=(0, 0, -1), segments=14):
    """Sweep a continuous finger along four joint positions.

    Return a closed ring grid, the nail frame (across, along, outward, center)
    and one shade multiplier per ring. Nail direction refers to the last bone.
    """
    p = np.asarray(joints, dtype=float)
    if p.shape != (4, 3) or not np.isfinite(p).all():
        raise ValueError("Expected four finite 3D points")
    d = np.diff(p, axis=0)
    lengths = np.linalg.norm(d, axis=1)
    nail_direction = np.asarray(nail_direction, dtype=float)
    if nail_direction.shape != (3,) or not np.isfinite(nail_direction).all():
        raise ValueError("Expected a finite 3D nail direction")
    if min(lengths) < 1e-8 or not 0 < radius < np.inf or not isinstance(segments, int) or segments < 5:
        raise ValueError("Invalid bone length, radius or segment count")
    d /= lengths[:, None]

    def unit(v):
        norm = np.linalg.norm(v, axis=-1, keepdims=True)
        if not np.isfinite(norm).all() or norm.min() < 1.e-7:
            raise ValueError("Degenerate finger frame")
        return v / norm

    # Round each hinge without shortening the distal bone or twisting the nail.
    rows = [p[0] - .57 * radius * d[0], p[0], p[0] + .35 * (p[1] - p[0])]
    for i in (1, 2):
        width = min(.72 * radius, .28 * min(lengths[i-1:i+1]))
        a, b = p[i] - width * d[i-1], p[i] + width * d[i]
        rows.extend((1-u)**2 * a + 2*u*(1-u)*p[i] + u*u*b
                    for u in (0, .22, .5, .78, 1))
    rows.extend(p[3] + radius * v * d[2] for v in (-.04, .29, .52, .61))
    centers = np.array(rows)
    axis = unit(np.gradient(centers, axis=0))
    side = unit(np.cross(d[-1], nail_direction))
    across = np.empty_like(axis)
    for i in reversed(range(len(axis))):
        side = side - np.dot(side, axis[i]) * axis[i]
        across[i] = side
    across = unit(across)
    outward = np.cross(across, axis)
    angle = np.linspace(0, 2*np.pi, segments+1)[None, :, None]
    profile = np.array([.84, 1.09, 1., .956, .994, 1., .968, .90,
                        .818, .848, .871, .829, .78, .73, .614, .361, .018])
    rings = (np.cos(angle)*across[:, None] + .91*np.sin(angle)*outward[:, None])
    mesh = centers[:, None] + radius * profile[:, None, None] * rings
    frame = np.eye(4)
    frame[:3, :3] = np.column_stack((across[-1], axis[-1], outward[-1]))
    frame[:3, 3] = p[3] - .23*lengths[2]*d[2] + .65*radius*outward[-1]
    shades = np.ones(len(profile))
    shades[[4, 6, 9, 11]] = [.95, .925, .95, .924]
    return mesh, frame, shades
