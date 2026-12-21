"""Movement relative to a prop or a planted-foot walk, with Y up and Z forward."""
from dataclasses import dataclass
from math import cos, exp, isfinite, pi, sin, sqrt

import numpy as np


def release_response(seconds, decay=5., frequency=2.9):
    """Unit displacement released from rest, with an underdamped recoil."""
    if not all(map(isfinite, (seconds, decay, frequency))) or min(decay, frequency) <= 0:
        raise ValueError("Expected finite time and positive decay and frequency")
    t = max(0., seconds)
    w = 2*pi*frequency
    return exp(-decay*t) * (cos(w*t) + decay/w*sin(w*t))


def free_drop(seconds, distance, gravity):
    """Downward travel in scene units, capped at first contact."""
    if not all(map(isfinite, (seconds, distance, gravity))) or distance < 0 or gravity <= 0:
        raise ValueError("Invalid drop parameters")
    return min(distance, .5*gravity*max(0., seconds)**2)


@dataclass(frozen=True)
class Carry:
    torso_roll: float
    torso_yaw: float
    lean: float
    offset: tuple
    pitch: float
    roll: float


def carry(cycles, leg_length, load=1.):
    """Apply to a moving pelvis. Load 0..1 is effort, not weight in kg.

    Drive the shoulders and both grips from the same phase. The payload lags
    the torso and cancels some vertical pelvic bob through the elbows.
    """
    if not all(map(isfinite, (cycles, leg_length, load))) or leg_length <= 0 or not 0 <= load <= 1:
        raise ValueError("Expected finite phase, positive length, effort in [0, 1]")
    a = 2*pi*cycles
    lag = .32+.19*load
    scale = leg_length
    offset = (scale*.018*sin(a-lag),
              scale*(.035*cos(2*a)-.023*cos(2*a-lag)-.036*load),
              scale*(.018*sin(2*a-lag)-.029*load))
    return Carry(.048*sin(a+.34), (.11-.044*load)*cos(a),
                 .039+.079*load+.022*cos(2*a+.5),
                 offset, .031*sin(2*a-lag), .057*sin(a-lag))


def rim_fingers(radius, wire, closure):
    """Four finger polylines over a horizontal round rim on the +X side.

    Y=0 is the rim center. Each finger follows the curvature of the rim.
    Mirror the resulting points across X for the opposite hand.
    """
    if not all(map(isfinite, (radius, wire, closure))) or not 0 <= closure <= 1 or not 0 < wire < radius/3:
        raise ValueError("Expected 0 < wire < radius/3 and closure in [0, 1]")
    result = []
    for index, length in enumerate([1., 1.09, 1., .82]):
        angle = (index-1.5)*1.62*wire/radius
        radial = np.array([cos(angle), 0., sin(angle)])
        # From knuckle to fingertip, curl the last two joints inside the lip.
        flat = np.array([[2., .8], [.9, 2.6], [-1., 3.3], [-2.4, 3.5]])
        wrapped = np.array([[2., .8], [.3, 2.], [-1.65, 1.38], [-2.1, -.39]])
        path = flat + closure*(wrapped-flat)
        path[1:] = path[0] + length*(path[1:]-path[0])
        result.append((radius+wire*path[:, :1])*radial + wire*path[:, 1:]*[0, 1, 0])
    return np.array(result)


def pinch_fingers(closure):
    """Return five (joints, radius, nail normal) tuples for a pinch.

    Place the object at the origin between thumb (+Z) and index (-Z).
    The wrist sits at (+.477, -.049, -.107) in the same local frame.
    """
    if not 0 <= closure <= 1:
        raise ValueError("Expected closure in [0, 1]")
    fingers = []

    def finger(start, end, radius, normal):
        path = np.array(start)*(1-closure) + np.array(end)*closure
        fingers.append((path, radius, normal))

    finger([[.248, .046, -.125], [.124, .101, -.153], [.013, .097, -.173], [-.083, .071, -.144]],
           [[.248, .046, -.125], [.125, .066, -.126], [.018, .042, -.121], [-.049, .018, -.079]],
           .047, [0, .3, -1])
    for i in range(3):
        h = -.021-.075*i
        base = [.222+.018*i, h, -.111]
        finger([base, [.114+.021*i, h-.004, -.092], [.043+.021*i, h-.011, -.033],
                [.012+.036*i, h-.032, .022]],
               [base, [.112+.02*i, h-.01, -.049], [.114+.024*i, h-.017, .038],
                [.18+.02*i, h-.032, .066]],
               [.044, .043, .037][i], [0, 0, 1])
    finger([[.38, -.021, -.043], [.281, .03, .068], [.177, .079, .168], [.088, .111, .194]],
           [[.38, -.021, -.043], [.274, .006, .034], [.154, .027, .096], [.037, .01, .091]],
           .061, [0, .25, 1])
    return tuple(fingers)
