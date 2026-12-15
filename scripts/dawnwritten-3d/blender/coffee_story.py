"""Build the same pose and object contacts supplied by the studio storyboard."""

from coffee_mesh import (
    np,
    A,
    sin,
    cos,
    sqrt,
    pi,
    rx,
    ry,
    rz,
    group,
    ball,
    box,
    along,
    rod,
    tube,
    ring,
    joint,
)
from coffee_cast import head, costume, fore, mug, cream, brass, ease

tones = {"brown": "995336", "bronze": "c27a52", "peach": "f2aa77"}
clothes = {
    "teal": ("fff0cd", "9d3022"),
    "blue": ("ffaf25", "245780"),
    "copper": ("ff9b53", "8c362b"),
    "plum": ("e6a0a7", "733852"),
}


def point(v):
    return (A(v) - [180, 194, 0]) * [1 / 78, -1 / 78, 1 / 78]


def prop(name, location):
    with group(point(location)):
        if name == "cup":
            with group((0, -0.24, 0), ry(-0.17)):
                mug()
                for i in range(5):
                    for s in (-1, 1):
                        ball(
                            (0.056 * s, 0.459, 0.047 * i - 0.1),
                            (0.022, 0.006, 0.065 + 0.022 * sin(0.79 * i)),
                            "ffe1a4",
                            2,
                            ry(-s * 1.12),
                            d=8,
                        )
        elif name == "flower":
            rod((0, -0.47, 0), (0, 0.28, 0), 0.029, "3a7651")
            ball((-0.123, -0.063, 0), (0.199, 0.073, 0.037), "3c8f51", 0, rz(-0.42))
            for j in range(11):
                a = j * 2 * pi / 11
                ball((0.164 * sin(a), 0.329 + 0.164 * cos(a), 0), (0.085, 0.133, 0.056), cream, 4, rz(-a))
            ball((0, 0.329, 0.054), (0.124, 0.124, 0.053), "ffae22", 2)
        else:
            book = name == "book"
            gift = name == "box"
            a, b = (0.38, 0.5) if book else (0.565, 0.377)
            depth = 0.266 if gift else 0.071
            box((0, 0, 0), (a, b, depth), "175e65" if book else "efc06d" if gift else cream, e=0.125, d=14)
            if name == "letter":
                for s in [-1, 1]:
                    rod(
                        (s * a * 0.97, b * 0.77, depth + 0.011), (0, -0.056, depth + 0.014), 0.012, "c59a68"
                    )
                ball((0, -0.071, depth + 0.025), (0.094, 0.094, 0.027), "ae3626", 2)
            else:
                box((0, 0, depth + 0.012), (0.048, b, 0.012), "b73724", 4)
                box((0, 0, depth + 0.017), (a, 0.038, 0.014), "d93c20", 4)
                for s in [-1, 1]:
                    ring((s * 0.101, 0.035, depth + 0.041), (0.103, 0.054), 0.018, brass, 2, rz(0.39 * s))


def actor(identity, pose, t, listener):
    m = identity["hair"] in ["short", "curls"]
    tone = tones[identity["skin"]]
    shirt, apron = clothes[identity["outfit"]]
    with group(point(pose["center"]), ry(pose["yaw"]) @ rz(-pose["roll"]) @ rx(pose["pitch"])):
        joint("Head")
        head(
            m,
            t,
            pose["blink"],
            pose["gaze"] * 0.787,
            -pose["focus"] * 0.181,
            pose["brow"] / 78,
            pose["arch"] * 0.3,
            pose["smile"],
            pose["surprise"],
            pose["squint"] * 2.44,
            dict(identity, tone=tone),
        )
        for s in [-1, 1]:
            travel = max(0, min(1, pose["tear"] * 1.7 - (0.39 if s > 0 else 0.08)))
            y = -0.205 - 0.504 * travel
            ball(
                (s * 0.395, y, 0.025 + (0.902 if m else 0.86) * sqrt(max(0.01, 1 - 0.2 - y * y))),
                (0.039 * travel + 0.0001, 0.061 * travel + 0.0001, 0.043 * travel + 0.0001),
                "a1dde3",
                2,
            )
    chest = point(pose["chest"])
    with group(chest, ry(pose["swivel"]) @ rz(-pose["slope"])):
        costume(m, tone, shirt, apron)
        for s in [-1, 1]:
            box((s * 0.411, -5.74, -0.089), (0.408, 2.446, 0.434), "242637", 4, e=0.61)
    for arm in pose["arms"]:
        s = arm["side"]
        suffix = "R" if s < 0 else "L"
        sh, el, hand = map(point, [arm["shoulder"], arm["elbow"], arm["hand"]])
        if listener:
            el[2] = max(0.29, el[2])
        rot = along(el - sh)
        joint("Sleeve." + suffix, sh, rot)
        ball((el + sh) / 2, (0.205, np.linalg.norm(el - sh) * 0.657, 0.205), tone, 1, rot)
        with group(sh, rot):
            box((0, 0.228, 0), (0.307, 0.50, 0.30), shirt, 4, e=0.59, d=16)
            box((0, 0.649, 0), (0.294, 0.07, 0.299), "ffe4a3", 4, e=0.43, d=14)
        joint("Forearm." + suffix, el, along(hand - el))
        fore(el, hand, 0.193, tone)
        joint("Hand." + suffix, hand)
        if arm["grip"]:
            with group(hand):
                ball((0, 0, 0), (0.159, 0.175, 0.134), tone, 1)
                for j in range(4):
                    y = 0.097 - 0.065 * j
                    end = (-s * (0.161 - 0.017 * abs(j - 1)), y + 0.004, 0.15)
                    tube(
                        [[0.074 * s, y, 0.02], [0, y + 0.019, 0.129], end],
                        [0.047, 0.047, 0.035],
                        tone,
                        1,
                        d=7,
                        steps=8,
                    )
                    ball(end, (0.035, 0.035, 0.037), tone, 1, d=6)
                ball((s * 0.031, 0.124, -0.05), (0.061, 0.14, 0.071), tone, 1, rz(s * 0.32))
        else:
            wave = pose["wave"]
            angle = (0.17 + 0.38 * sin(6.43 * t) * wave) if not listener else (-0.41 if s < 0 else 0.61)
            opening = wave if not listener else pose["palm"] if s < 0 else pose["handToChest"]
            with group(hand, rz(angle) @ rx((1 - opening) * 1.21)):
                ball((0, 0.07, 0), (0.172, 0.203, 0.093), tone, 1)
                for j in range(4):
                    x = (j - 1.5) * 0.081
                    tip = (
                        x * (1 + 0.35 * opening),
                        0.32 + 0.128 * opening - 0.037 * abs(j - 1),
                        0.146 * (1 - opening),
                    )
                    tube(
                        [[x, 0.196, 0], [x, 0.288, 0.014], tip],
                        [0.047, 0.043, 0.033],
                        tone,
                        1,
                        d=7,
                        steps=8,
                    )
                    ball(tip, (0.033, 0.036, 0.033), tone, 1, d=7)
                ball((-s * 0.164, 0.117, 0.041), (0.072, 0.129, 0.071), tone, 1, rz(0.51 * s))


def camera_params(shot, frame, p):
    t = frame / 60
    obj = point(p)
    pair = shot["actor"] == "both"
    cam = shot["camera"]
    u = ease(0.05, 5.95, t)
    if cam == "detail":
        target = obj + [0, 0.126, 0]
        width = 2.159 - 0.28 * u
    elif pair and shot["action"] == "offer" and cam != "wide" and 131 <= frame < 248:
        target = A([1.075, -0.371, 0.07])
        width = 2.97 - 0.21 * u
    elif pair:
        target = A([0, -1.044, 0])
        width = (6.29 if cam == "wide" else 5.69) - 0.32 * u
    else:
        target = A(
            [0.106 * (-1 if shot["actor"] == "partner" else 1), -0.333 if cam == "portrait" else -1.057, 0]
        )
        width = {"portrait": 3.32, "wide": 5.704, "medium": 4.419}[cam] - 0.251 * u
    eye = target + [0.518 * (u - 0.47), 0.23 + 0.41 * (cam == "detail"), 8.59]
    return eye, target, width
