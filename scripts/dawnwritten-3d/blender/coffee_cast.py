"""Kopi Sore characters, costumes and a directed phone conversation for local previews."""

from coffee_mesh import (
    np,
    A,
    sin,
    cos,
    exp,
    pi,
    unit,
    rx,
    ry,
    rz,
    group,
    grid,
    ball,
    box,
    along,
    rod,
    tube,
    ring,
    lathe,
    sphere,
    rgb,
    joint,
)


def sat(x):
    return min(1, max(0, x))


def ease(a, b, t):
    f = sat((t - a) / (b - a))
    return f**3 * (10 + f * (-15 + 6 * f))


def bump(t, a, w):
    return exp(-(((t - a) / w) ** 2))


voices = None


def speech(t, m):
    if voices is None:
        return (0.0, 0.0, 0.0)
    return voices[int(m), min(len(voices[0]) - 1, round(60 * t))]


dark = "291820"
hair = "301d23"
jet = "20161e"
brass = "f1aa49"
cream = "fff1d6"
green = "0b635e"
wine = "a43729"
blue = "255074"


def head(m, t, blink, gx, gy, brow, tilt, smile, shock, squint, look=None):
    hair = "aba4a4" if look and look["hair"] == "silver" else "301d23"
    jet = "867b80" if look and look["hair"] == "silver" else "20161e"

    skin = "c07a50" if m else "f2aa77"
    jaw = speech(t, m)[0]
    a = 0.998 if m else 0.89
    b = 1.015 + 0.027 * jaw
    z = 0.902 if m else 0.86
    if look:
        skin = look["tone"]

    def width(y):
        return a * (
            1 + (0.045 if m else 0.12) * y - 0.037 * y * y + 0.042 * np.exp(-(((y + 0.28) / 0.22) ** 2))
        )

    def depth(x, y):
        return z * np.sqrt(np.maximum(0.00001, 1 - (x / width(y)) ** 2 - (y / b) ** 2)) + 0.035 * np.exp(
            -(((y + 0.47) / 0.3) ** 2)
        )

    q, n = sphere(54, 1)
    x, y, f = q.transpose(2, 0, 1).copy()
    y *= b
    x *= width(y)
    q = np.stack([x, y, f * z + 0.035 * np.exp(-(((y + 0.47) / 0.3) ** 2))], -1)
    N = unit(np.cross(np.gradient(q, 1, axis=1), np.gradient(q, 1, axis=0)))
    col = np.ones_like(q) * rgb(skin)
    for s in [-1, 1]:

        def blush(cx, cy, u, v, tint):
            col[:] += (
                np.exp(-(((x - cx * s) / u) ** 2) - ((y - cy) / v) ** 2)[:, :, None]
                * A(tint)[None, None, :]
                * (f > 0)[:, :, None]
            )

        blush(0.52, -0.24, 0.255, 0.15, [0.054, -0.115, -0.071])
        blush(0.345, 0.076, 0.28, 0.22, [-0.135, -0.145, -0.1])
        blush(0.0, -0.514, 0.247, 0.088, [-0.049, -0.074, -0.042])
    grid(q, N, col, 1)
    for s in [-1, 1]:
        ball((s * a * 0.972, -0.119, -0.02), (0.172, 0.237, 0.145), skin, 1, rz(-s * 0.23))
        ball((s * a * 1.004, -0.112, 0.072), (0.097, 0.148, 0.058), "ac5139", 1, rz(-s * 0.32))
        ball((s * a * 0.982, -0.16, 0.119), (0.071, 0.091, 0.036), skin, 1)
        if not m:
            ball((s * a * 1.015, -0.307, 0.054), (0.058, 0.058, 0.048), brass, 2)
            ring(
                (s * a * 1.015 + 0.018 * sin(6 * t + 0.4 * s), -0.415, 0.049),
                (0.089, 0.103),
                0.016,
                "ffd570",
                2,
                ry(s * 0.41 + 0.176 * sin(t * 5.3)),
            )
        else:
            for j in range(4):
                ball(
                    (s * (0.4 + 0.068 * j), -0.54 + j * 0.024, depth(0.4 + 0.068 * j, -0.54 + j * 0.024)),
                    (0.01, 0.015, 0.009),
                    "824732",
                )
    # eyes
    both = blink
    for s in [-1, 1]:
        blink = both

        cx = s * (0.36 if m else 0.35)
        cy = 0.012
        w = 0.235 if m else 0.257
        h = (0.155 if m else 0.182) * (1 - blink) * (1 - 0.36 * squint + 0.10 * shock) + 0.002

        def ey(x):
            return cy + 0.014 * s * x / w - 0.036 * blink * (1 - (x / w) ** 2)

        def front(x, y):
            return (
                depth(cx + x, y)
                + 0.008
                + 0.075 * np.maximum(0, 1 - (x / w) ** 2 - ((y - ey(x)) / (0.19 if not m else 0.16)) ** 2)
            )

        u, v = np.meshgrid(np.linspace(-0.998, 0.998, 80), np.linspace(-1, 1, 51))
        xx = w * u
        yy = ey(xx) + h * v * (1 - u * u) ** 0.68 * (1 + 0.105 * v)
        zz = front(xx, yy)
        q = np.stack([cx + xx, yy, zz], -1)
        N = unit(np.cross(np.gradient(q, axis=1), np.gradient(q, axis=0)))
        eyeC = (
            np.ones_like(q) * rgb("fff9eb") * (1 - 0.19 * np.clip(v, 0, 1) ** 3 - 0.06 * u * u)[:, :, None]
        )
        px = 0.082 * gx - 0.023 * s
        py = 0.059 * gy + 0.012

        def circ(dx, dy, r, c, shade=0):
            dist = np.hypot(xx - px - dx, yy - cy - py - dy) / r
            f = np.clip((1 - dist) * r / 0.009, 0, 1)[:, :, None]
            eyeC[:] = eyeC * (1 - f) + f * (rgb(c) + shade * (-yy[:, :, None] + 0.025) * 3)

        ir = (0.122 if m else 0.143) * (1 + 0.055 * shock)
        circ(0, 0, ir, "26121a")
        circ(0, 0, ir * 0.91, "75402c", 0.47)
        circ(0, 0.01, ir * 0.688, "170f19")
        circ(-0.036, 0.054, 0.032, "ffffff")
        circ(0.049, -0.039, 0.013, "ffdfb2")
        circ(-0.071, 0.023, 0.009, "ffdbb9")
        rad = np.hypot(xx - px, yy - cy - py)
        patt = 0.5 + 0.5 * np.sin(np.arctan2(yy - cy - py, xx - px) * 46 + np.sin(rad * 221))
        eyeC += (
            ((rad < ir * 0.88) & (rad > ir * 0.71))[:, :, None]
            * patt[:, :, None]
            * A([0.103, 0.062, 0.012])
        )
        grid(q, N, eyeC, 7)
        for top in [1, -1]:
            tx = np.linspace(-0.998, 0.998, 21) * w
            ty = ey(tx) + top * h * (1 - (tx / w) ** 2) ** 0.68 * (1 + 0.105 * top)
            pts = np.stack([cx + tx, ty, front(tx, ty) + 0.004], -1)
            if top == 1:
                tube(pts, [0.004, 0.016, 0.022 if not m else 0.016, 0.016, 0.005], jet, steps=26)
                if not m:
                    p = pts[-2 if s == 1 else 1]
                    tube(
                        [p, p + [s * 0.04, 0.0, -0.016], p + [s * 0.082, 0.048, -0.05]],
                        [0.022, 0.013, 0.001],
                        jet,
                    )
            else:
                tube(pts, [0.002, 0.011, 0.012, 0.01, 0.002], "aa553d" if m else "a74b39", steps=26)
        hh = 0.306 + brow + 0.032 * tilt * s
        x0 = np.array([0.129, 0.245, 0.403, 0.535, 0.605]) * s
        y0 = hh + np.array([tilt * 0.054 + 0.004, 0.043, 0.062, 0.022, -0.04 - tilt * 0.048])
        tube(
            np.stack([x0, y0, depth(x0, y0) + 0.018], -1),
            [0.026, 0.055, 0.058, 0.043, 0.003] if m else [0.012, 0.035, 0.038, 0.026, 0.001],
            hair,
            3,
        )
        if not m:
            for dx, dy in [
                (0.49, -0.243),
                (0.533, -0.29),
                (0.58, -0.23),
                (0.636, -0.26),
                (0.419, -0.199),
                (0.605, -0.325),
            ]:
                ball((s * dx, dy, depth(dx, dy)), (0.011, 0.01, 0.009), "b65938", 0, d=5)
    # nose
    ball((0, -0.114, z - 0.008), (0.106 if m else 0.08, 0.207, 0.102), skin, 1, rx(-0.21), d=19)
    ball(
        (0, -0.193, z + 0.043),
        (0.171 if m else 0.101, 0.119 if m else 0.078, 0.141 if m else 0.093),
        "cd794e" if m else "f09a74",
        1,
        d=19,
    )
    for s in [-1, 1]:
        ball(
            (s * (0.092 if m else 0.056), -0.248 if m else -0.23, z + 0.13 if m else z + 0.096),
            (0.031 if m else 0.018, 0.016, 0.022),
            "7f3c29" if m else "ae523f",
        )
    # Soft cheek creases follow the corners of a grin.
    for side in [-1, 1]:
        x = side * (0.285 + 0.035 * smile)
        y = -0.502 + 0.09 * smile
        ball(
            (x, y, depth(x, y) - 0.004),
            (0.013, 0.006 + 0.008 * smile, 0.006),
            "a9614b" if m else "d28b66",
            1,
            d=6,
        )
    # mouth surface
    op, rd, gr = speech(t, m)
    op = max(op, 0.24 * shock)
    rd = max(rd, shock * 0.53)
    w = (0.213 if m else 0.198) + 0.063 * smile + 0.048 * gr - 0.086 * rd
    h = 0.006 + 0.107 * op
    u, v = np.meshgrid(np.linspace(-1, 1, 53), np.linspace(-1, 1, 30))

    def mouth(x, v):
        yy = (
            -0.49
            + 0.075 * smile * x * x
            - 0.042 * op
            + (h * v) * np.maximum(0.0, 1 - x * x) ** (0.54 + 0.26 * (1 - rd))
        )
        return np.stack([w * x, yy, depth(w * x, yy) + 0.009], -1)

    q = mouth(u, v)
    cl = np.ones_like(q) * rgb("421420")
    tongue = np.clip((-v - 0.28 - 0.95 * u * u) * 8, 0, 1)[:, :, None] * ease(0.10, 0.37, op)
    teeth = (
        np.clip((v - 0.46 - 0.35 * u * u) * 12, 0, 1)[:, :, None]
        * ease(0.10, 0.36, op)
        * (1 - ease(0.38, 0.88, rd))
    )
    cl = cl * (1 - tongue) + tongue * rgb("e26369")
    cl = cl * (1 - teeth) + teeth * rgb("fff5df")
    grid(q, unit(q), cl)
    for sign in [1, -1]:
        x = np.linspace(-1, 1, 18)
        p = mouth(x, sign)
        p[:, 2] += 0.001
        tube(
            p,
            [0.005, 0.014, 0.02 if sign < 0 else 0.015, 0.014, 0.005],
            "79362a" if m else ("d45c50" if sign < 0 else "9e3433"),
            d=8,
            steps=24,
        )
    if m:
        for s in [-1, 1]:
            tube(
                [
                    [s * 0.01, -0.334, 0.887],
                    [s * 0.10, -0.344, 0.874],
                    [s * 0.21, -0.351, 0.849],
                    [s * 0.321, -0.40, 0.78],
                    [s * 0.387, -0.35, 0.739],
                ],
                [0.054, 0.08, 0.064, 0.037, 0.001],
                hair,
                3,
                d=14,
            )
        ball((0, -0.766, 0.617), (0.125, 0.094, 0.058), hair, 3, rx(0.53))
        for s in (-1, 1):
            ball((s * 0.832, 0.238, 0.12), (0.155, 0.41, 0.359), jet, 3, rz(0.055 * s))
        if look and look["hair"] == "curls":
            ball((0, 0.521, -0.177), (1.054, 0.685, 0.923), hair, 3, d=26)
            for i in range(17):
                u = 2 * pi * i / 17
                ball(
                    (0.893 * sin(u), 0.579 + 0.088 * cos(7 * u), 0.774 * cos(u)),
                    (0.228, 0.235, 0.21),
                    hair,
                    3,
                    d=12,
                )
        else:
            # cap
            ball((0, 0.681, -0.046), (1.021, 0.589, 1.006), green, 4, e=0.89, d=28)
            ring((0, 0.573, -0.045), (0.998, 0.986), 0.038, "074541", 4, rx(pi / 2))
            ball((0, 0.61, 0.794), (0.89, 0.069, 0.628), "0a514e", 4, rx(0.015), e=0.81, d=23)
            ball((0, 1.268, -0.066), (0.099, 0.062, 0.099), brass, 4)
            for ang in (-0.81, 0.81, 0):
                with group((0, 0.68, -0.046), ry(ang)):
                    tube(
                        [
                            [0, -0.12, 0.995],
                            [0, 0.13, 0.995],
                            [0, 0.357, 0.84],
                            [0, 0.547, 0.473],
                            [0, 0.59, 0],
                        ],
                        0.01,
                        "1f8076",
                        4,
                    )
            ball((0, 0.887, 0.904), (0.205, 0.167, 0.038), "f7cb78", 4, rx(-0.29))
            with group((0, 0.887, 0.948), rx(-0.29) @ rz(-0.54)):
                ball((0, 0, 0), (0.082, 0.124, 0.013), "582b1d")
                tube(
                    [[0, -0.107, 0.013], [0.017, -0.046, 0.013], [-0.016, 0.061, 0.013], [0, 0.105, 0.014]],
                    0.008,
                    "ffde84",
                )
    else:
        # glasses
        for s in (-1, 1):
            with group((s * 0.369, -0.006, 0.916), ry(s * 0.25)):
                ring((0, 0, 0), (0.332, 0.298), 0.025, "552736", 2)
                ring((0, 0, 0.014), (0.329, 0.296), 0.009, "b95632", 2)
                ball((s * 0.332, 0, 0.01), (0.038, 0.042, 0.027), brass, 2)
            tube(
                [[s * 0.681, 0.01, 0.838], [s * 0.821, 0.011, 0.579], [s * 0.96, 0.08, -0.004]],
                0.018,
                "47202b",
                2,
            )
            with group((s * 0.369, -0.006, 0.916), ry(s * 0.25)):
                for ang0, ang1 in [(0.30, 0.92), (1.72, 2.08), (3.58, 4.09)]:
                    line = np.linspace(ang0, ang1, 12)
                    tube(
                        np.stack([0.326 * np.cos(line), 0.291 * np.sin(line), 0.022 + 0 * line], -1),
                        [0.001, 0.005, 0.003, 0.001],
                        "ffd9aa",
                        5,
                        6,
                        13,
                    )
        tube([[-0.063, 0.023, 1.003], [0, 0.051, 1.011], [0.063, 0.023, 1.003]], 0.018, "5c2530", 2)
        # bun
        ball((0, 0.325, -0.334), (0.982, 0.982, 0.815), jet, 3, d=28)
        with group((-0.16, 1.222, -0.38), rz(0.1 + sin(t * 5) * 0.042)):
            ball((0, 0.153, 0), (0.565, 0.476, 0.55), hair, 3, d=20)
            ring((0, -0.079, 0), (0.49, 0.47), 0.083, "c33228", 4, rx(pi / 2))
            for j in range(9):
                f = 2 * pi * j / 9
                ball(
                    (0.325 * sin(f), 0.20, 0.305 * cos(f)),
                    (0.214, 0.43, 0.224),
                    ["342027", "27151d", "432527"][j % 3],
                    3,
                    ry(f) @ rz(0.34),
                    d=14,
                )
        for s in [-1, 1]:
            ball((s * 0.713, 0.432, -0.004), (0.258, 0.544, 0.592), hair, 3, rz(s * 0.27), d=20)
            tube(
                [
                    [s * 0.76, 0.47, 0.455],
                    [s * 0.82, 0.172, 0.327],
                    [s * 0.794, -0.067, 0.4],
                    [s * 0.873, -0.353, 0.263],
                ],
                [0.081, 0.065, 0.043, 0.002],
                hair,
                3,
            )
        for j in range(8):
            f = j / 7
            path = [
                [0.386, 0.82 + 0.17 * f, 0.29],
                [0.156, 0.745 + 0.29 * f, 0.61],
                [-0.221, 0.633 + 0.31 * f, 0.728 - 0.16 * f],
                [-0.609, 0.527 + 0.176 * f, 0.525],
                [-0.846, 0.158, 0.253],
            ]
            tube(
                path,
                [0.07, 0.122, 0.117, 0.117, 0.024],
                ["2c1820", "381f24", "3c2122", "301a20"][j % 4],
                3,
                d=15,
                steps=25,
            )
        for j in range(23):
            f = (j + 0.4) / 22
            path = [
                [0.34, 0.86 + 0.17 * f, 0.324],
                [0.156, 0.761 + 0.28 * f, 0.706],
                [0.021, 0.693 + 0.323 * f, 0.807 - 0.105 * f],
                [-0.249, 0.626 + 0.326 * f, 0.839 - 0.169 * f],
                [-0.601, 0.509 + 0.201 * f, 0.631],
                [-0.86, 0.159, 0.29],
            ]
            tube(
                path,
                [0, 0.004, 0.005, 0.0045, 0.004, 0.0001],
                ["714039", "43241f", "562e24"][j % 3],
                3,
                d=5,
                steps=28,
            )
        for j in range(5):
            u = j * 0.02
            tube(
                [
                    [-0.23, 0.72 + u, 0.749],
                    [-0.432, 0.612 + u, 0.707],
                    [-0.726, 0.453 + u, 0.541],
                    [-0.843, 0.139 + u, 0.332],
                    [-0.874, 0.047 + u, 0.299],
                ],
                [0, 0.009, 0.014, 0.008, 0],
                "391e20",
                3,
                d=6,
            )
        tube(
            [[0.18, 0.932, 0.37], [0.47, 0.747, 0.566], [0.676, 0.571, 0.458], [0.824, 0.238, 0.29]],
            [0.15, 0.208, 0.16, 0.059],
            hair,
            3,
            d=15,
        )
        tube(
            [[0.25, 0.774, 0.643], [0.098, 0.602, 0.772], [-0.144, 0.475, 0.79], [-0.32, 0.421, 0.73]],
            [0.057, 0.046, 0.027, 0.001],
            "432326",
            3,
        )


def mug():
    lathe(
        (0, 0, 0),
        [
            (0.001, 0.012),
            (0.204, 0.015),
            (0.24, 0.041),
            (0.275, 0.16),
            (0.287, 0.38),
            (0.29, 0.473),
            (0.284, 0.489),
            (0.26, 0.487),
            (0.251, 0.425),
            (0.23, 0.23),
            (0.001, 0.15),
        ],
        "ffefd0",
        2,
        d=72,
        h=44,
    )
    ring((0, 0.475, 0), (0.286, 0.286), 0.018, green, 2, rx(pi / 2))
    ring((0, 0.093, 0), (0.262, 0.262), 0.009, green, 2, rx(pi / 2))
    ball((0, 0.443, 0), (0.258, 0.012, 0.258), "452018", 2, d=25)
    ring((0, 0.445, 0), (0.246, 0.246), 0.007, "bf7342", 0, rx(pi / 2))
    for j in range(11):
        a = j * 0.176
        r = 0.009 + 0.005 * sin(j * 4.57)
        ball((0.221 * sin(a), 0.451, 0.226 * cos(a)), (r, r * 0.61, r), "dc9551", 2, d=5)
    tube(
        [[-0.246, 0.385, 0], [-0.411, 0.41, 0], [-0.467, 0.311, 0], [-0.416, 0.173, 0], [-0.236, 0.139, 0]],
        0.042,
        cream,
        2,
        14,
        27,
    )
    with group((0.028, 0.284, 0.285), ry(0.1) @ rz(-0.56)):
        ball((0, 0, 0), (0.071, 0.105, 0.012), green)
        tube(
            [[0, -0.094, 0.01], [0.014, -0.044, 0.013], [-0.014, 0.037, 0.013], [0, 0.09, 0.01]],
            0.007,
            cream,
        )


def phone():
    box((0, 0, 0), (0.249, 0.452, 0.052), "ce3c2d", 2, e=0.19, d=13)
    box((0, 0, -0.047), (0.233, 0.429, 0.018), "252138", 2, e=0.16, d=11)
    box((0.106, 0.304, 0.056), (0.105, 0.105, 0.014), "f47150", 2, e=0.27)
    for x, y in [(0.065, 0.345), (0.146, 0.265)]:
        ball((x, y, 0.073), (0.049, 0.049, 0.013), "302734", 2)
        ball((x, y, 0.083), (0.032, 0.032, 0.01), "152134", 2)
        ball((x - 0.01, y + 0.01, 0.09), (0.01, 0.01, 0.008), "add8fa", 5)
    ball((0.147, 0.35, 0.075), (0.022, 0.022, 0.011), cream)
    # daisy grip
    for j in range(8):
        a = j * pi / 4
        ball((0.082 * sin(a), 0.004 + 0.082 * cos(a), 0.058), (0.034, 0.057, 0.015), cream, 2, rz(-a))
    ball((0, 0.004, 0.068), (0.058, 0.058, 0.019), "ffb30f", 2)


def fore(a, b, w, c):
    v = A(b) - a
    d = np.linalg.norm(v)
    with group(a, along(v)):
        lathe(
            (0, 0, 0),
            [
                (0.01, -0.105),
                (w * 0.74, -0.069),
                (w, 0),
                (w * 0.99, d * 0.28),
                (w * 0.76, d * 0.83),
                (w * 0.725, d),
                (w * 0.47, d + 0.053),
                (0.001, d + 0.081),
            ],
            c,
            1,
            d=23,
            h=18,
        )


def body(m, t, pair=False):
    skin = "c07a50" if m else "f2aa77"
    shirt = "fff0cd" if m else "ffaf25"
    apron = "9d3022" if m else "245780"
    op, rd, gr = speech(t, m)
    breath = 0.025 * sin(t * 2.47) + 0.014 * bump(t, 10.221, 0.28)
    if m:
        down = (1 - ease(2.22, 2.71, t)) if not pair else 0.56 * bump(t, 10.92, 0.35)
        gaze = (1 - ease(2.25, 2.39, t)) if not pair else 0.81 * bump(t, 10.77, 0.317)
        turn = (
            -0.265
            + 0.144 * down
            + 0.082 * bump(t, 9.10, 0.26)
            - 0.08 * bump(t, 12.54, 0.5)
            + 0.083 * ease(13.1, 13.65, t)
        )
        pitch = (
            0.025
            + 0.243 * down
            + 0.094 * bump(t, 2.985, 0.19)
            - 0.067 * bump(t, 3.43, 0.25)
            - 0.092 * bump(t, 9.14, 0.32)
            + 0.098 * bump(t, 9.73, 0.25)
            - 0.073 * bump(t, 12.16, 0.27)
            + 0.086 * bump(t, 12.785, 0.23)
            + 0.114 * bump(t, 13.674, 0.215)
        )
        roll = -0.06 * bump(t, 2.82, 0.35) + 0.101 * bump(t, 9.23, 0.45) - 0.080 * bump(t, 13.83, 0.45)
        lean = -0.06 + 0.104 * down + 0.057 * bump(t, 9.31, 0.54) - 0.094 * bump(t, 13.62, 0.7)
        brow = 0.055 * bump(t, 2.62, 0.36) + 0.038 * bump(t, 9.15, 0.4) + 0.035 * bump(t, 13.43, 0.44)
        smile = 0.29 - 0.22 * bump(t, 9.5, 0.62) + 0.49 * ease(12.78, 14.02, t)
        gx = -0.43 + 0.21 * gaze + 0.212 * bump(t, 9.029, 0.155) - 0.107 * ease(13.17, 13.39, t)
        gy = 0.038 - 0.86 * gaze + 0.11 * bump(t, 9.11, 0.31) - 0.116 * bump(t, 13.49, 0.38)
        shock = 0
        tilt = 0.81 * bump(t, 9.26, 0.42) - 0.36 * bump(t, 13.55, 0.44)
        squint = 0.378 * bump(t, 12.92, 0.43) + 0.205 * bump(t, 3.4, 0.21)
        blinks = [0.62, 10.773, 2.315, 3.59, 9.477, 13.022]
    else:
        down = (
            1
            - ease(0.044, 0.556, t)
            + 0.72 * bump(t, 5.84, 0.38)
            + 0.62 * bump(t, 6.84, 0.355)
            + 0.83 * bump(t, 10.736, 0.286)
            + ease(14.474, 15.046, t)
        )
        gaze = (
            1
            - ease(0.058, 0.193, t)
            + 0.817 * bump(t, 5.696, 0.261)
            + 0.82 * bump(t, 6.782, 0.267)
            + 0.96 * bump(t, 10.645, 0.237)
            + ease(14.45, 14.697, t)
        )
        turn = (
            0.246
            - 0.33 * down
            + 0.131 * bump(t, 1.38, 0.604)
            - 0.063 * bump(t, 4.65, 0.41)
            + 0.057 * bump(t, 8.33, 0.48)
            - 0.129 * ease(13.92, 14.39, t)
            + 0.13 * bump(t, 11.529, 0.39)
        )
        pitch = (
            -0.071
            + 0.297 * down
            - 0.043 * bump(t, 0.524, 0.22)
            + 0.069 * bump(t, 1.02, 0.32)
            - 0.07 * bump(t, 1.884, 0.31)
            - 0.112 * bump(t, 4.08, 0.221)
            + 0.157 * bump(t, 4.65, 0.151)
            + 0.082 * bump(t, 5.077, 0.164)
            + 0.069 * bump(t, 7.394, 0.26)
            - 0.083 * bump(t, 8.328, 0.399)
            - 0.14 * bump(t, 10.356, 0.25)
            + 0.086 * bump(t, 11.346, 0.24)
            - 0.115 * bump(t, 14.368, 0.265)
        )
        roll = (
            0.113 * bump(t, 1.815, 0.536)
            - 0.13 * bump(t, 4.064, 0.41)
            + 0.043 * bump(t, 4.663, 0.284)
            - 0.122 * bump(t, 8.3, 0.46)
            + 0.121 * bump(t, 11.419, 0.554)
            - 0.098 * bump(t, 14.45, 0.306)
        )
        lean = (
            -0.078
            + 0.087 * down
            + 0.08 * bump(t, 4.83, 0.499)
            - 0.089 * bump(t, 8.352, 0.493)
            + 0.125 * bump(t, 10.338, 0.34)
            - 0.07 * bump(t, 11.41, 0.47)
        )
        brow = (
            0.049 * bump(t, 1.94, 0.52)
            + 0.071 * bump(t, 4.128, 0.33)
            + 0.052 * bump(t, 8.38, 0.381)
            - 0.044 * bump(t, 11.27, 0.38)
            + 0.068 * bump(t, 14.34, 0.276)
        )
        smile = (
            0.43
            + 0.27 * bump(t, 1.034, 0.56)
            + 0.394 * bump(t, 4.82, 0.52)
            + 0.361 * bump(t, 7.263, 0.48)
            - 0.93 * ease(8.34, 10.29, t)
            + 0.47 * ease(13.61, 14.37, t)
            - 0.26 * ease(14.57, 15, t)
        )
        shock = 0.413 * bump(t, 4.02, 0.222) + 0.636 * bump(t, 10.332, 0.227) + 0.84 * bump(t, 14.34, 0.281)
        tilt = 0.62 * bump(t, 1.8, 0.467) - 0.87 * bump(t, 11.29, 0.45) + 0.504 * bump(t, 14.619, 0.44)
        gx = (
            0.423
            - 1.018 * gaze
            - 0.37 * ease(13.76, 14.26, t) * (1 - 0.94 * gaze)
            - 0.11 * bump(t, 1.321, 0.173)
            + 0.12 * bump(t, 7.43, 0.23)
        )
        gy = 0.088 - 1.152 * gaze + 0.108 * bump(t, 4.11, 0.22)
        squint = 0.213 * bump(t, 4.8, 0.34) + 0.583 * bump(t, 11.369, 0.325) + 0.335 * ease(14.618, 15, t)
        blinks = [0.209, 1.181, 4.568, 5.728, 7.09, 8.139, 10.699, 11.608, 14.58]
    blink = max(ease(i - 0.076, i, t) * (1 - ease(i + 0.013, i + 0.122, t)) for i in blinks)
    yc = breath + 0.009 * sin(4.16 * t) - 0.06 * max(pitch, 0) + (0.035 if m else 0.023)
    if pair:
        if m:
            gx = -0.83 + 0.42 * gaze
            turn = -0.332 + 0.142 * down + 0.088 * bump(t, 0.064, 0.44)
            smile = 0.35 + 0.3 * bump(t, 11.35, 0.482) + 0.12 * bump(t, 0.76, 0.45)
            pitch += 0.085 + 0.043 * bump(t, 10.7, 0.32)
            tilt = 0.58 * bump(t, 0.45, 0.32) + 0.84 * bump(t, 11.32, 0.36)
            brow += 0.056 * bump(t, 11.25, 0.37)
        else:
            turn = 0.344 - 0.44 * down + 0.065 * bump(t, 11.269, 0.34)
            gx = 0.84 - 1.346 * gaze
            pitch -= 0.061
    # Overlap small changes of posture with the end of each spoken phrase.
    accent = bump(t, 3.17, 0.24) if m else bump(t, 1.96, 0.26) + bump(t, 4.93, 0.25)
    lean += (-0.071 if m else 0.067) * accent
    pitch += 0.061 * accent - 0.056 * (bump(t, 2.7, 0.17) if m else bump(t, 1.77, 0.19))
    roll += 0.053 * sin(t * 3.6 + 0.35 * m) + 0.043 * accent
    brow += 0.032 * accent
    yc += 0.02 * sin(3.1 * t) - 0.031 * accent
    smile += 0.12 * accent
    tilt += 0.067 * sin(3.319 * t)
    with group(
        (
            lean,
            yc,
            0.107
            + 0.168 * bump(t, 8.351, 0.55)
            + 0.118 * bump(t, 13.45, 0.7)
            - 0.098 * bump(t, 10.272, 0.38),
        ),
        ry(turn) @ rz(roll) @ rx(pitch),
    ):
        joint("Head")
        head(m, t, blink, gx, gy, brow, tilt, smile, shock, squint)
    with group((lean * 0.55, breath, 0.039), rz(-lean * 0.2)):
        costume(m, skin, shirt, apron)
    # arms
    for s in [-1, 1]:
        joint("Arm.L" if s > 0 else "Arm.R", (s * 0.83, -1.54, 0))
        sh = A([(1.011 if m else 0.818) * s + lean * 0.56, -1.544 + breath, 0])
        if not m and s < 0:
            lift = (
                0.237
                + 0.56 * (1 - ease(0.36, 1.55, t))
                + 0.193 * bump(t, 1.776, 0.47)
                + 0.48 * bump(t, 7.959, 0.705)
                + 0.176 * bump(t, 11.28, 0.39)
                + 0.787 * ease(14.361, 15.034, t)
            )
            el = A([-1.106 + lean * 0.5, -2.35 + 0.23 * lift, 0.45])
            p = A(
                [
                    -0.862 - 0.043 * sin(t * 1.93) + 0.108 * lift,
                    -1.927 + 0.714 * lift,
                    1.18 + 0.061 * sin(2 * t),
                ]
            )
            rot = ry(-0.24 - 0.145 * lift) @ rz(0.102 + 0.177 * lift + 0.029 * sin(t * 3.4)) @ rx(-0.232)
            wrist = p + rot @ [-0.128, -0.344, -0.035]
            with group(p, rot):
                phone()
                ball((-0.214, -0.221, -0.071), (0.137, 0.22, 0.104), skin, 1, rz(0.17))
                for j in range(4):
                    y = -0.006 - j * 0.092
                    l = 0.114 + 0.032 * abs(j - 1)
                    tube(
                        [
                            [-0.225, y, -0.091],
                            [-0.273, y, 0.004],
                            [-0.215, y + 0.021, 0.085],
                            [-l, y + 0.037, 0.095],
                        ],
                        [0.043, 0.048, 0.045, 0.039],
                        skin,
                        1,
                    )
                    ball((-l, y + 0.037, 0.095), (0.041, 0.038, 0.038), skin, 1)
                    ball((-l - 0.007, y + 0.04, 0.126), (0.029, 0.024, 0.01), "ffcead", 1)
                tube(
                    [[-0.26, -0.143, -0.078], [-0.193, 0.009, -0.155], [-0.051, 0.096, -0.104]],
                    [0.067, 0.061, 0.054],
                    skin,
                    1,
                )
        elif not m:
            one = ease(4.471, 5.074, t) * (1 - ease(5.397, 6.051, t))
            what = ease(10.335, 10.991, t) * (1 - ease(11.489, 11.982, t))
            el = A([1.112 + lean * 0.5, -2.37 + 0.249 * one, 0.411])
            wrist = A(
                [
                    0.866 + 0.149 * one + 0.094 * bump(t, 4.806, 0.209) + 0.112 * what,
                    -2.487 + 1.155 * one + 0.69 * what + 0.065 * bump(t, 5.023, 0.123),
                    1.044 + 0.161 * what + 0.136 * bump(t, 4.861, 0.243),
                ]
            )
            if pair:
                wrist += A([-0.265 + 0.159 * what, -0.045 * (1 - what), -0.251 + 0.083 * what])
                el += A([-0.141, 0.041, -0.057])
            with group(
                wrist,
                ry(-0.432) @ rz(-0.094 + 0.202 * one - 0.93 * what) @ rx(0.55 - 1.79 * what - 0.524 * one),
            ):
                ball((0, 0.141, 0), (0.172, 0.23, 0.089), skin, 1)
                for j in range(4):
                    x = -0.102 + 0.073 * j
                    ext = ease(0.28, 0.949, one) if j == 0 else 0
                    l = 0.18 + 0.211 * ext + 0.105 * what - 0.031 * abs(j - 1)
                    z = 0.153 * (1 - ext) * (1 - what)
                    tube(
                        [
                            [x, 0.215, 0],
                            [x, 0.281 + l * 0.37, 0.022],
                            [x + 0.02 * (j - 1), 0.236 + l, z],
                            [x + 0.027 * (j - 1), 0.235 + l - 0.082 * z / 0.153, z * 1.21],
                        ],
                        [0.048, 0.047, 0.043, 0.036],
                        skin,
                        1,
                    )
                    ball(
                        (x + 0.027 * (j - 1), 0.235 + l - 0.082 * z / 0.153, z * 1.21),
                        (0.036, 0.041, 0.036),
                        skin,
                        1,
                    )
                tube(
                    [[-0.106, 0.101, 0.016], [-0.192, 0.186, 0.078], [-0.135 - 0.071 * what, 0.303, 0.139]],
                    [0.073, 0.061, 0.048],
                    skin,
                    1,
                )
                ball((-0.135 - 0.071 * what, 0.303, 0.139), (0.05, 0.051, 0.049), skin, 1)
        else:
            nod = (
                0.448 * bump(t, 3.141, 0.34)
                + 0.32 * bump(t, 9.55, 0.45)
                + (0.18 if s > 0 else 1.0) * bump(t, 13.46, 0.427)
            )
            el = A([1.284 * s, -2.33, 0.40])
            point = (ease(11.961, 12.516, t) * (1 - ease(13.586, 14.101, t))) if s == 1 else 0
            wrist = A(
                [
                    s * (0.901 + 0.045 * sin(1.958 * t) - 0.24 * nod),
                    -2.412 + 0.306 * nod,
                    1.151 + 0.169 * nod,
                ]
            )
            wrist += A([0.088 * point, (1.016 + 0.101 * bump(t, 13.43, 0.16)) * point, 0.024 * point])
            if pair and s == -1:
                wrist += A([0.298, -0.088, -0.404])
                el += A([0.276, 0, -0.07])
            with group(
                wrist,
                ry(-s * 0.34)
                @ rz((0.03 + 0.144 * sin(9.56 * t)) * point)
                @ rx(1.662 - 0.644 * nod - 1.582 * point),
            ):
                ball((0, 0.171, 0), (0.202, 0.227, 0.133), skin, 1)
                for j in range(4):
                    x = -0.135 + 0.092 * j
                    dy = 0.454 - 0.032 * abs(j - 1)
                    ext = point if j == 0 else 0
                    ball(
                        (x, 0.34 + 0.131 * ext, 0.026 + 0.052 * point * (j > 0)),
                        (0.063, dy - 0.279 + 0.139 * ext, 0.081 - 0.017 * ext),
                        skin,
                        1,
                        rx(0.193 - 0.12 * ext),
                    )
                    if j > 0:
                        ball((x, 0.321, 0.068 + 0.101 * point), (0.052, 0.067, 0.052), skin, 1, d=7)
                ball(
                    (-s * (0.188 - 0.125 * point), 0.18, -0.063 + 0.225 * point),
                    (0.092, 0.164, 0.091),
                    skin,
                    1,
                    rz(0.533 * s),
                )
        joint("Forearm.L" if s > 0 else "Forearm.R", el, along(wrist - el))
        fore(el, wrist, 0.201 if m else 0.158, skin)
        if not m:
            with group(wrist, along(wrist - el)):
                ring((0, -0.08, 0), (0.129, 0.129), 0.021, brass, 2, rx(pi / 2))
        v = el - sh
        rot = along(v)
        joint("Sleeve.L" if s > 0 else "Sleeve.R", sh, rot)
        ball(
            (el + sh) / 2,
            (0.238 if m else 0.187, np.linalg.norm(v) * 0.692, 0.238 if m else 0.187),
            skin,
            1,
            rot,
        )
        with group(sh, rot):
            box(
                (0, 0.227, 0), (0.351 if m else 0.274, 0.453, 0.344 if m else 0.287), shirt, 4, e=0.56, d=18
            )
            box(
                (0, 0.602, 0),
                (0.319 if m else 0.258, 0.084, 0.32 if m else 0.262),
                "ecd5a9" if m else "ffda71",
                4,
                e=0.42,
                d=13,
            )


def costume(m, skin, shirt, apron):
    joint("Spine")
    ball((0, -1.018, -0.015), (0.321 if m else 0.262, 0.598, 0.314), skin, 1)
    bw = 1.082 if m else 0.843
    box((0, -2.44, -0.105), (bw, 1.223, 0.565 if m else 0.472), shirt, 4, e=0.53, d=26)
    ball((0, -1.34, -0.025), (0.392, 0.115, 0.335), shirt, 4)
    ring((0, -1.269, -0.028), (0.342, 0.358), 0.036, "cda97f" if m else "ffce53", 4, rx(1.298))
    fz = 0.487 if m else 0.385
    box((0, -2.656, fz - 0.095), (0.749 if m else 0.61, 0.878, 0.148), apron, 4, e=0.19, d=19)
    for s in (-1, 1):
        with group((s * 0.482, -1.55, 0.416 if m else 0.329), rz(-s * 0.146) @ rx(-0.383)):
            box((0, 0, 0), (0.099, 0.385, 0.055), apron, 4, e=0.32, d=14)
            for j in (-1, 1):
                rod((j * 0.074, -0.33, 0.055), (j * 0.074, 0.31, 0.055), 0.004, "efa555", 4)
        ball((s * 0.458, -1.862, fz + 0.107), (0.054, 0.054, 0.021), brass, 2)
        ball((s * 0.458, -1.862, fz + 0.126), (0.017, 0.017, 0.008), "ab6427", 2)
    box((0, -2.357, fz + 0.057), (0.36, 0.277, 0.02), apron, 4, e=0.17)
    rod((-0.331, -2.139, fz + 0.088), (0.331, -2.139, fz + 0.088), 0.006, "ebac68", 4)
    box((0.192, -2.155, fz + 0.086), (0.09, 0.046, 0.007), "d2823d", 4)
    # seams and embroidery
    for s in (-1, 1):
        for j in range(7):
            y = -1.921 - 0.068 * j
            x = (0.658 if m else 0.531) * s
            rod((x, y, fz + 0.049), (x, y - 0.035, fz + 0.049), 0.0047, "ecbd75", 4)
        for j in range(4):
            with group((s * 0.482, -1.55, 0.416 if m else 0.329), rz(-s * 0.146) @ rx(-0.383)):
                y = -0.22 + j * 0.117
                rod((0.073, y, 0.057), (0.073, y + 0.047, 0.057), 0.005, "ffc671", 4)
    with group((-0.195, -1.959, fz + 0.073), rz(0.16)):
        if not m:
            for j in range(8):
                a = j * pi / 4
                ball((0.069 * sin(a), 0.069 * cos(a), 0), (0.029, 0.052, 0.014), "fff3c9", 4, rz(-a), d=7)
            ball((0, 0, 0.017), (0.049, 0.049, 0.016), "ffab24", 2)
        else:
            with group((0.188, 0, 0), rz(-0.646)):
                ball((0, 0, 0), (0.081, 0.126, 0.02), "eab578", 4)
                tube(
                    [[0, -0.111, 0.017], [0.021, -0.042, 0.019], [-0.021, 0.057, 0.021], [0, 0.113, 0.017]],
                    0.012,
                    "7c3020",
                )
