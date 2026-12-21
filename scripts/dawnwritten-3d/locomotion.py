"""Foot placement for private 3D storyboards. Local +Y is up, +Z is forward."""
from dataclasses import dataclass
from math import cos, floor, isfinite, pi, sin, sqrt

import numpy as np


@dataclass(frozen=True)
class Leg:
    hip: np.ndarray
    knee: np.ndarray
    ankle: np.ndarray
    planted: bool


@dataclass(frozen=True)
class Walk:
    pelvis: np.ndarray
    legs: tuple
    swing: float


def joint(start, end, length, pole):
    """Mid-joint of two equal bones with a preferred direction of bend."""
    axis = np.subtract(end, start, dtype=float)
    span = np.linalg.norm(axis)
    if length <= 0 or span < 1e-8 or span > 2 * length + 1e-8:
        raise ValueError("Target outside joint range")
    axis /= span
    bend = pole - axis * np.dot(axis, pole)
    norm = np.linalg.norm(bend)
    if norm < 1e-8:
        raise ValueError("Bend direction is parallel to the limb")
    return (np.add(start, end) / 2
            + bend * sqrt(max(0, length**2 - (span / 2)**2)) / norm)


def walk(cycles, *, leg_length=1.0, stride=1.0):
    """Pose at a fractional number of strides, including forward travel.

    Stride is the distance between two contacts of the same foot. The origin
    is on the ankle plane. Apply one rigid transform to the whole pose to
    place the walk in the scene. The first leg is on the negative X side.
    """
    if leg_length <= 0 or not 0 < stride <= 1.3 * leg_length:
        raise ValueError("Expected positive leg length and a walking stride")

    phase = 2 * pi * cycles
    swing = cos(phase)
    pelvis = np.array([
        -0.038 * leg_length * sin(phase),
        leg_length * (0.926 - 0.035 * cos(2 * phase)),
        cycles * stride,
    ])
    legs = []
    for side in (-1, 1):
        step = (cycles + (0.5 if side > 0 else 0)) % 1
        u = max(0, (step - 0.56) / 0.44)
        travel = u * u * (3 - 2 * u)
        ankle = np.array([
            side * 0.114 * leg_length,
            0.098 * leg_length * sin(u * pi)**2,
            stride * (cycles - step + 0.28 + travel),
        ])
        hip = pelvis + [side * 0.133 * leg_length, 0, -side * 0.025 * stride * swing]
        knee = joint(hip, ankle, leg_length / 2, [side * 0.06, 0, 1])
        legs.append(Leg(hip, knee, ankle, step <= 0.56))
    return Walk(pelvis, tuple(legs), swing)


@dataclass(frozen=True)
class Cadence:
    """Piecewise linear stride rate. Share this clock between animation and sound."""

    keys: tuple  # (time in seconds, full strides per second)
    phase: float = 0.0

    def __post_init__(self):
        if not isfinite(self.phase):
            raise ValueError("Expected a finite phase")
        if not self.keys or self.keys[0][0] != 0:
            raise ValueError("Start the cadence at time zero")
        previous = -1.0
        for t, rate in self.keys:
            if not (previous < t < float("inf") and 0 <= rate < float("inf")):
                raise ValueError("Expected increasing times and non-negative rates")
            previous = t

    def cycles(self, seconds):
        """Integrate the rate so easing and pauses never teleport a planted foot."""
        if not 0 <= seconds < float("inf"):
            raise ValueError("Expected a finite non-negative time")
        total = self.phase
        t0, r0 = self.keys[0]
        for t1, r1 in self.keys[1:]:
            if seconds <= t1:
                dt = seconds - t0
                return total + dt * (r0 + .5 * (r1 - r0) * dt / (t1 - t0))
            total += .5 * (r0 + r1) * (t1 - t0)
            t0, r0 = t1, r1
        return total + (seconds - t0) * r0

    def contacts(self, seconds):
        """Yield (time, leg index) for landings after zero through seconds."""
        stop = floor(2 * self.cycles(seconds))
        lo = 0.
        for i in range(floor(2 * self.phase) + 1, stop + 1):
            hi = seconds
            for _ in range(42):
                mid = (lo + hi) / 2
                if self.cycles(mid) < i / 2:
                    lo = mid
                else:
                    hi = mid
            yield hi, i % 2
            lo = hi
