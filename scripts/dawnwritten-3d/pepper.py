"""Parametric plant surfaces. +Y is up. Each surface is a grid of 3D points.

The last axis of the grid follows a cross-section. Attach a pepper to the
stem at its origin so the same surface can travel from branch to fingers.
"""
import numpy as np


def _grid(height, width):
    if height < 3 or width < 3:
        raise ValueError("A surface needs at least three samples on each axis")
    return np.meshgrid(np.linspace(0, 1, width), np.linspace(0, 1, height))


def pepper(curve=.21, rings=12, sides=10):
    """A slightly asymmetric, tapered fruit one unit long, growing down."""
    if not np.isfinite(curve) or sides < 3:
        raise ValueError("Expected finite curvature and at least three sides")
    u, t = _grid(rings, sides + 1)
    theta = 2 * np.pi * u
    radius = .165 * np.sin(np.pi * t)**.38 * (1.12 - .87*t)
    radius *= 1 + .05*np.cos(3*theta + t*3)
    radius[(t == 0) | (t == 1)] = 0
    return np.stack((curve*t**2 + radius*np.cos(theta), -t,
                     radius*np.sin(theta) + .04*np.sin(t*np.pi)), axis=-1)


def leaf(width=.23, droop=.38, rows=8, cols=5):
    """Pointed leaf with a raised midrib, arch and turned-down tip, along +X."""
    if width <= 0 or not np.isfinite([width, droop]).all():
        raise ValueError("Expected positive width and finite droop")
    u, t = _grid(rows, cols)
    side = 2*u - 1
    profile = np.sin(np.pi*t)**.82 * (1.16 - .36*t)
    profile[(t == 0) | (t == 1)] = 0
    y = .14*np.sin(t*np.pi) - droop*t**2
    y -= width*profile*(.38*np.abs(side) + .26*side*t)
    return np.stack((t, y, side*width*profile), axis=-1)
