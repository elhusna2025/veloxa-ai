"""Parametric meshes for the Kopi Sore Blender stage. Y up, camera towards -Z."""

import functools
import numpy as np
from math import sin, cos, pi, sqrt, exp
from scipy.interpolate import CubicSpline
from contextlib import contextmanager

A = np.array


def unit(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-8)


def rx(a):
    return A([[1, 0, 0], [0, cos(a), -sin(a)], [0, sin(a), cos(a)]])


def ry(a):
    return A([[cos(a), 0, sin(a)], [0, 1, 0], [-sin(a), 0, cos(a)]])


def rz(a):
    return A([[cos(a), -sin(a), 0], [sin(a), cos(a), 0], [0, 0, 1]])


eye = np.eye(3)
O = np.zeros(3)
R = eye


@contextmanager
def group(p=(0, 0, 0), r=eye):
    global O, R
    old = O, R
    O = O + R @ p
    R = R @ r
    try:
        yield
    finally:
        O, R = old


@functools.lru_cache(None)
def rgb(c):
    return A(list(bytes.fromhex(c))) / 255


def joint(name, origin=(0, 0, 0), rotation=eye):
    transform = np.eye(4)
    transform[:3, :3] = R @ rotation
    transform[:3, 3] = O + R @ origin
    joints[name] = (off, transform)


def reset():
    global vs, fs, off, joints
    joints = {}
    vs = []
    fs = []
    off = 0


@functools.lru_cache(None)
def indices(w, h):
    n = np.arange(w * (h - 1), dtype="i4").reshape(-1, w)[:, :-1].ravel()
    return n[:, None] + A([[0, 1, w, w, 1, w + 1]], "i4")


def grid(q, n, c, k=0):
    global off
    h, w = q.shape[:2]
    b = np.empty((w * h, 10), "f")
    b[:, :3] = q.reshape(-1, 3) @ R.T + O
    b[:, 3:6] = n.reshape(-1, 3) @ R.T
    b[:, 6:9] = rgb(c) if isinstance(c, str) else c.reshape(-1, 3)
    b[:, 9] = k
    vs.append(b)
    fs.append(indices(w, h) + off)
    off += w * h


def pack():
    return np.concatenate(vs), np.concatenate(fs)


def power(x, e):
    return np.sign(x) * abs(x) ** e


@functools.lru_cache(None)
def sphere(d, e):
    u, v = np.meshgrid(np.linspace(-np.pi, np.pi, d * 2 + 1), np.linspace(-pi / 2, pi / 2, d + 1))
    q = np.stack((np.sin(u) * np.cos(v), np.sin(v), np.cos(u) * np.cos(v)), axis=-1)
    q[abs(q) < 1e-9] = 0
    return power(q, e), power(q, 2 - e)


def ball(p, s, c, k=0, r=eye, e=1, d=11):
    q, n = sphere(d, e)
    grid((q * s) @ r.T + p, unit(n / s) @ r.T, c, k)


def box(p, s, c, k=0, r=eye, e=0.16, d=7):
    ball(p, s, c, k, r, e, d)


def along(v):
    y = unit(A(v))
    x = unit(np.cross(y, [0, 0, 1] if abs(y[2]) < 0.88 else [1, 0, 0]))
    return np.stack([x, y, np.cross(x, y)], axis=1)


def rod(a, b, w, c, k=0, e=0.23, d=6):
    v = A(b) - a
    ball(a + v / 2, (w, np.linalg.norm(v) / 2, w), c, k, along(v), e, d)


def tube(points, w, c, k=0, d=9, steps=16):
    pts = A(points)
    p = np.linspace(0, len(pts) - 1, steps)
    f = CubicSpline(np.arange(len(pts)), pts)
    a = f(p)
    y = unit(f(p, 1))
    x = unit(np.cross(y, [0, 0, 1] if np.max(abs(y[:, 2])) < 0.97 else [0, 1, 0]))
    z = np.cross(x, y)
    t = np.linspace(0, 2 * pi, d + 1)[None, :, None]
    n = np.cos(t) * x[:, None, :] + np.sin(t) * z[:, None, :]
    rad = (
        np.interp(p, np.linspace(0, len(pts) - 1, len(w)), w)[:, None, None]
        if isinstance(w, (list, tuple, np.ndarray))
        else w
    )
    grid(a[:, None, :] + rad * n, n, c, k)


def ring(p, s, w, c, k=0, r=eye):
    t = np.linspace(0, 2 * pi, 49)
    with group(p, r):
        tube(np.stack([s[0] * np.cos(t), s[1] * np.sin(t), t * 0], -1), w, c, k, 9, 54)


def lathe(p, profile, c, k=0, d=48, h=30):
    t = np.linspace(0, len(profile) - 1, h)
    f = CubicSpline(np.arange(len(profile)), profile)
    v = f(t)
    dv = f(t, 1)
    a = np.linspace(0, 2 * pi, d + 1)
    x, z = np.sin(a), np.cos(a)
    q = np.stack([np.outer(v[:, 0], x), np.outer(v[:, 1], x * 0 + 1), np.outer(v[:, 0], z)], axis=-1)
    n = unit(np.stack([np.outer(dv[:, 1], x), np.outer(-dv[:, 0], x * 0 + 1), np.outer(dv[:, 1], z)], -1))
    grid(q + p, n, c, k)
