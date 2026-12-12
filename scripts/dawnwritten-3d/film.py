"""Generate one silent clip per reviewed scene. The Studio adds narration and captions."""

from pathlib import Path
import hashlib, json, subprocess, sys
import stage as g
from stage import (
    box,
    ball,
    limb,
    rod,
    head,
    rider,
    bike,
    mat,
    ease,
    I,
    milk,
    skin,
    navy,
    black,
    yellow,
    green,
    red,
    pi,
    sin,
    cos,
)
import numpy as np

shots = """
stand stadium skyline support stand helmet
family family court campus traffic passenger
ride stand talk passenger dispatch operator
drawing talk helmet route ride office
delivery ride operator phone passenger phone stadium
dispatch food delivery office office route
finance skyline airport kitchen kitchen delivery
traffic fleet stand passenger office kitchen
food delivery finance ride letter office
family letter school food laptop papers laptop
school laptop school laptop court office papers
court steps family table family court papers
court support support court verdict papers
stand route laptop school talk chair
""".split()


def reset():
    g.batches = [[], [], []]


def street_scene(mode, i, u):
    g.batches = [a.copy() for a in g.static]
    t = u * 11 + i
    if mode in ["ride", "delivery", "traffic", "route", "fleet"]:
        x = 13 * u
        for j in range({"traffic": 5, "fleet": 6}.get(mode, 1)):
            m = mat(x - 2.36 * (j // 2), 0, -1.3 * (j % 2))
            bike(m, x)
            rider(m, t + j, turn=0.15 * sin(t * 0.76 + j))
            if mode == "ride":
                rider(m @ mat(-0.53, 0, 0), t, False)
            if mode == "delivery":
                box(m, (-0.54, 1.06, 0), (0.242, 0.202, 0.225), "D99946")
        if i in (33, 50):
            return g.capture([x - 2.2 + u, 1.7, 2.7], [x - 0.4, 1.03, 0], 29, x)
        if i in (36, 43, 83):
            return g.capture([x + 1.3, 5 + u * 3, 3], [x, 0, 0], 44, x)
        side = 1 if i % 2 else -1
        return g.capture(
            [
                x + side * (3 - 5 * u),
                1.1 + u * (3 if mode == "fleet" else 0.65),
                4 + 1.6 * u,
            ],
            [x - 0.35, 1, 0],
            33,
            x,
        )
    if mode == "passenger":
        x = -3 + 4 * u
        rider(mat(x, 0, 0.35), t, False, True, 0.6, ease((u - 0.5) * 5), 8 * pi * u)
        return g.capture([x + 2.1, 1.34, 3.5 - u], [x, 1, 0.35], 36, x)
    if mode in ["stadium", "support"]:
        for k in range(-12, 13):
            a = k * 0.099
            m = mat(10 * sin(a), 0, 6 - 10 * cos(a), a)
            box(m, (0, 3, -2), (0.45, 3, 0.29), milk)
            for y in [2.1, 4.1, 5.9]:
                box(
                    m,
                    (0, y, -1.6),
                    (0.65, 0.16, 0.55),
                    red if mode == "stadium" else navy,
                )
        for k in range(12):
            x = (k % 6 - 2.5) * 1.17
            m = mat(x, 0, -2 + (k // 6) * 1.1, 1.33 + 0.3 * sin(t * 0.5 + k))
            rider(m, t + k, True, True, 0.21 * sin(t + k), 0.52 + 0.3 * sin(t + k), 0)
        if i == 77:
            return g.capture([1.55 - u, 1.39, 1.54], [0.1, 1.25, -1.4], 29)
        if i == 78:
            return g.capture([-2 + u, 4.9, 4.7 - u], [0, 1.0, -1], 47)
        return g.capture([-3 + u * 6, 1.25 + u * 2, 3.5 + u], [0, 1.38, -1], 39)
    bike(I, 0)
    rider(I, t, turn=1.05 + sin(t * 0.52) * 0.83, park=True)
    if mode == "talk":
        rider(mat(-1.04, 0, 0.89, -0.6), t, False, True, -0.26, 0.51 + 0.18 * sin(t), 0)
        return g.capture([1.5 - 2.2 * u, 1.38, 4.2], [-0.43, 1.16, 0.42], 32)
    if mode == "helmet":
        return g.capture([1.35 - u, 1.66, 1.48], [0.04, 1.51, 0], 29)
    if i == 45:
        return g.capture([-1.75 + u, 1.35, 2.4], [0, 1.17, 0], 33)
    if i == 82:
        return g.capture([1 + u, 1.25, 2.8 + u * 3], [0, 1.2, 0], 35)
    return g.capture([3 - 2 * u, 1.27, 4.1 - u], [0, 1.04, 0], 33)


street = {
    "stand",
    "support",
    "route",
    "stadium",
    "passenger",
    "talk",
    "helmet",
    "ride",
    "traffic",
    "delivery",
    "fleet",
}


def generate(out, script, group):
    ff = next(Path("node_modules/@ffmpeg-installer").glob("*/ffmpeg"))
    blocks = json.loads(script.read_text())
    if (
        hashlib.sha256(
            json.dumps(blocks, ensure_ascii=False, separators=(",", ":")).encode()
        ).hexdigest()
        != "054ad8dc48e2d85a9b11354acd19c2beaaaef217eefc2e691024a4fc33ad0c1a"
    ):
        raise ValueError("The storyboard requires the reviewed draft")
    if group not in ("interior", "street"):
        raise ValueError("Invalid group")
    durations = [
        60 * len(s.split()) / sum(len(a.split()) for a in b["scenes"])
        for b in blocks
        for s in b["scenes"]
    ]
    if len(durations) != len(shots):
        raise ValueError("Script changed")
    out.mkdir(parents=True, exist_ok=True)
    for i, mode in enumerate(shots):
        if (mode in street) != (group == "street"):
            continue
        path = out / f"{i}.mp4"
        if path.exists():
            continue
        n = max(50, round(durations[i] * 15))
        partial = path.with_suffix(".tmp.mp4")
        with subprocess.Popen(
            [
                str(ff),
                "-y",
                "-v",
                "error",
                "-f",
                "rawvideo",
                "-s",
                "1280x720",
                "-pix_fmt",
                "rgb24",
                "-r",
                "15",
                "-i",
                "-",
                "-an",
                "-c:v",
                "libx264",
                "-threads",
                "3",
                "-crf",
                "16",
                "-preset",
                "veryfast",
                "-pix_fmt",
                "yuv420p",
                "-movflags",
                "+faststart",
                str(partial),
            ],
            stdin=subprocess.PIPE,
        ) as proc:
            for j in range(n):
                u = j / n
                frame = (street_scene if mode in street else interior)(mode, i, u)
                proc.stdin.write(frame.tobytes())
            proc.stdin.close()
            if proc.wait():
                raise RuntimeError("Encoding failed")
        partial.rename(path)
        print(i, mode, n, flush=True)


wood = "A06442"


def desk(m):
    box(m, (0, 0.75, 0), (0.83, 0.052, 0.45), wood)
    for x in [-0.73, 0.73]:
        for z in [-0.36, 0.36]:
            box(m, (x, 0.37, z), (0.04, 0.37, 0.04), navy)


def seat(m):
    box(m, (0, 0.44, 0), (0.28, 0.04, 0.26), wood)
    box(m, (0, 0.77, -0.24), (0.28, 0.29, 0.04), wood)
    for x in [-0.22, 0.22]:
        for z in [-0.19, 0.19]:
            box(m, (x, 0.22, z), (0.03, 0.22, 0.03), navy)


def employee(m, t, coat, female=True, call=False):
    seat(m)
    ball(m, (0, 0.812, 0), (0.222, 0.35, 0.172), coat)
    rod(m, (0, 0.95, 0), (0, 1.23, 0), 0.089, skin)
    head(m @ mat(0, 1.33, 0.01, 1.57 + 0.28 * sin(t * 0.66)), not female, False, t)
    for k in [-1, 1]:
        limb(m, (0.115 * k, 0.52, 0), (0.15 * k, 0.53, 0.36), 0.085, navy)
        limb(m, (0.15 * k, 0.53, 0.36), (0.15 * k, 0.10, 0.38), 0.072, navy)
        ball(m, (0.15 * k, 0.078, 0.44), (0.085, 0.075, 0.146), black)
        elbow = (0.295 * k, 0.88, 0.22)
        hand = (0.19 * k, 0.87 + 0.04 * cos(t * 4 + k), 0.526)
        if call and k == 1:
            hand = (0.312, 1.28, 0.14)
            limb(m, (0.315, 1.2, 0.16), (0.315, 1.45, 0.04), 0.048, black)
        limb(m, (0.18 * k, 1.013, 0), elbow, 0.067, coat)
        limb(m, elbow, hand, 0.054, coat)
        ball(m, hand, (0.067, 0.067, 0.067), "CF8757")


def computer(m, t):
    box(m, (0, 0.82, 0), (0.30, 0.02, 0.185), black)
    for j in range(4):
        for k in range(10):
            box(
                m,
                (-0.24 + 0.053 * k, 0.845, -0.12 + 0.048 * j),
                (0.021, 0.003, 0.017),
                "667F86",
            )
    display = m @ mat(0, 0.84, -0.18)
    angle = 0.07 + 0.42 * (1 - ease(t / 4))
    display[:3, :3] = display[:3, :3] @ np.array(
        [[1, 0, 0], [0, cos(angle), sin(angle)], [0, -sin(angle), cos(angle)]]
    )
    box(display, (0, 0.20, 0), (0.30, 0.2, 0.018), black)
    box(display, (0, 0.2, 0.02), (0.274, 0.174, 0.003), "90D9D4")
    for j in range(5):
        box(
            display,
            (-0.07, 0.316 - 0.048 * j, 0.026),
            (0.15 - 0.02 * (j % 2), 0.009, 0.003),
            navy,
        )
    box(display, (0.186, 0.145, 0.027), (0.025, 0.042 + 0.028 * sin(t * 2), 0.002), red)


def documents(m, t):
    for j in range(6):
        p = m @ mat(0.014 * j, 0.81 + j * 0.008, 0, j * 0.065)
        box(p, (0, 0, 0), (0.225, 0.004, 0.285), milk)
        if j == 5:
            for k in range(7):
                box(
                    p,
                    (-0.021, 0.006, -0.18 + 0.039 * k),
                    (0.14 - 0.03 * (k % 2), 0.002, 0.005),
                    navy,
                )
            rod(p, (0.12, 0.007, 0.18), (0.12, 0.012, 0.18), 0.046, red)
    rod(m, (-0.38, 0.831, -0.16), (-0.28, 0.831, 0.156), 0.016, black)


def room(mode):
    court = mode in ["court", "steps", "verdict"]
    box(I, (0, -0.07, 0), (10, 0.069, 9), "9B6957" if court else "D4B489")
    box(I, (0, 2, -3.5), (10, 2, 0.1), "885237" if court else "D7C699")
    for x in [-4, -2, 0, 2, 4]:
        box(I, (x, 2, -3.32), (0.78, 1.39, 0.07), wood)
        box(I, (x, 2, -3.22), (0.68, 1.29, 0.03), "9BC6C7" if not court else "582C29")
        for y in [1.42, 2.45]:
            box(I, (x, y, -3.16), (0.7, 0.024, 0.022), wood)
        box(I, (x, 2, -3.16), (0.025, 1.29, 0.02), wood)
        if court:
            box(I, (x + 0.9, 1.95, -2.99), (0.086, 1.95, 0.09), yellow)
    for x in [-2.7, 2.7]:
        rod(I, (x, 0, -1.7), (x, 0.5, -1.7), 0.256, red)
        for k in range(7):
            ball(
                I,
                (x + 0.18 * cos(k * 3), 0.6 + k * 0.112, -1.7 + 0.128 * sin(k * 3)),
                (0.21, 0.25, 0.19),
                green,
            )


def exterior(mode, i, u):
    box(I, (0, -0.1, 0), (30, 0.1, 20), "98AB8B")
    for j in range(-8, 9):
        h = (j * 137 + i * 23) % 11 + 2
        m = mat(j * 1.26, 0, -4 - 1.35 * (j % 3))
        box(
            m, (0, h * 0.5, 0), (0.61, h * 0.5, 0.66), [navy, "547C91", "729199"][j % 3]
        )
        for k in range(h * 2):
            box(
                m,
                (0, 0.3 + 0.5 * k, 0.68),
                (0.49, 0.11, 0.02),
                milk if k % 4 else yellow,
            )
    if mode == "finance":
        for k in range(10):
            y = 0.19 + (0.45 + k * 0.36) * ease(u * 2 - 0.105 * k)
            box(
                I,
                (k * 0.66 - 3, y / 2, 0),
                (0.25, y / 2, 0.32),
                gold if k == 9 else green,
            )
    elif mode in ["campus", "steps"]:
        box(I, (0, 1.95, -1), (5, 1.95, 1.2), red)
        for x in range(-4, 5):
            rod(I, (x, 0.31, 0.55), (x, 3.49, 0.55), 0.155, milk)
        for k in range(4):
            box(I, (0, 0.055 + k * 0.1, 1.2 - k * 0.19), (5, 0.057, 0.68), milk)
            box(I, (0, 3.55 + k * 0.165, 0.32), (5 - k * 0.78, 0.085, 0.6), milk)
        rider(mat(-3 + 6 * u, 0, 2.5), u * 9, False, True, 0, 0, 11 * pi * u)
    elif mode == "airport":
        m = mat(-5 + 9 * u, 1.4 + u * 4, 1)
        ball(m, (0, 0, 0), (1.54, 0.213, 0.215), milk)
        box(m, (-0.09, 0, 0), (0.25, 0.05, 1.44), milk)
        box(m, (-1.18, 0.24, 0), (0.183, 0.26, 0.06), red)
    else:
        for k in range(5):
            m = mat(-7 + 13 * u - k * 2.5, 0, 0.22)
            bike(m, 13 * u)
            rider(m, u * 9 + k)
    return g.capture([4 - 7 * u, 2.25 + u * 2.4, 8.4], [0, 2.05, 0], 38)


gold = "FFBC44"


def interior(mode, i, u):
    reset()
    t = u * 10 + i
    if mode in ["campus", "skyline", "airport", "steps", "finance"]:
        return exterior(mode, i, u)
    room(mode)
    side = -1 if i % 2 else 1
    eye = [side * (2.25 - 2.3 * u), 1.78, 3.18]
    aim = [0, 1.08, 0]
    fov = 33
    if mode in ["court", "verdict"]:
        box(I, (0, 0.68, -1.65), (2.7, 0.68, 0.52), wood)
        for x in [-1.4, 0, 1.4]:
            employee(mat(x, 0.54, -2.35), t + x, black, x != 0)
            documents(mat(x, 0.565, -1.56), t)
        for x in [-1.34, 1.34]:
            desk(mat(x, 0, 0.3))
            employee(mat(x, 0, 0.97, pi), t + x, navy, x > 0)
            documents(mat(x, 0, 0.32), t)
        eye = [side * (3.35 - 3.6 * u), 1.7 + 0.82 * u, 3.65 if i % 3 else 2.6]
        aim = [0, 1.48, -1.43]
        fov = 39
        if mode == "verdict":
            eye = [0.36 + u, 0.84 + 1.6, 0]
            aim = [0, 1.44, -1.56]
            fov = 26
    elif mode in ["school", "chair", "laptop"]:
        box(I, (0, 1.99, -2.89), (2.28, 1.01, 0.06), wood)
        box(I, (0, 1.99, -2.81), (2.2, 0.93, 0.025), "23605B")
        for k in range(4):
            box(
                I,
                (-0.97, 2.55 - 0.245 * k, -2.77),
                (0.74 - 0.075 * k, 0.021, 0.008),
                milk,
            )
        for x in [-2, 0, 2]:
            desk(mat(x, 0, 0))
            seat(mat(x, 0, 0.82, pi))
            if x:
                documents(mat(x, 0, 0), t)
        computer(I, 10 * u)
        if mode != "chair":
            rider(
                mat(-1.43 + 2.55 * u, 0, -1.46, 1.16),
                t,
                False,
                True,
                0.24,
                0.66,
                5 * pi * u,
            )
        if mode == "laptop":
            eye = [side * (0.88 - u), 1.42, 1.34]
            aim = [0, 1, 0]
            fov = 31
        elif mode == "chair":
            eye = [1.45 - u, 1.42, 2.4 + 2 * u]
            aim = [0, 0.92, 0.45]
        else:
            eye = [side * (2.4 - u * 2.6), 1.72, 3.6]
            aim = [0, 1.2, -0.9]
    elif mode in ["family", "table", "food", "kitchen"]:
        desk(I)
        employee(mat(0, 0, -0.67), t, red)
        if mode == "family":
            for k in [-1, 1]:
                employee(mat(k * 1.07, 0, 0, k * pi / 2), t + k, navy, k == 1)
        for x in [-0.49, 0.07, 0.55]:
            rod(I, (x, 0.812, 0.08), (x, 0.843, 0.08), 0.18, milk)
            ball(I, (x, 0.851, 0.08), (0.148, 0.062, 0.148), yellow)
            for k in range(7):
                ball(
                    I,
                    (x + 0.085 * cos(k), 0.906, 0.08 + 0.085 * sin(k)),
                    (0.021, 0.018, 0.023),
                    red if k % 2 else green,
                )
        if mode in ["kitchen", "food"]:
            for k in range(4):
                box(I, (-1.2, 0.12 + 0.22 * k, 0.03), (0.33, 0.103, 0.29), "C48E54")
            for k in range(2):
                box(I, (k * 2.6 - 1.3, 1.1, 0.42), (0.04, 1.1, 0.04), navy)
            for k in range(12):
                box(
                    I,
                    (-1.32 + 0.24 * k, 2.19, 0.24),
                    (0.119, 0.087, 0.61),
                    red if k % 2 else milk,
                )
        if mode in ["food", "table"]:
            eye = [side * (0.63 - u), 1.36, 1.2]
            aim = [0.07, 0.91, 0.08]
            fov = 26
    else:
        desk(I)
        if mode in ["papers", "letter", "drawing"]:
            documents(I, t)
            if mode == "letter":
                box(I, (-0.47, 0.825, 0.06), (0.17, 0.008, 0.114), "E3AD5F")
                for k in [-1, 1]:
                    rod(
                        I,
                        (-0.47, 0.835, 0.085),
                        (-0.47 + k * 0.165, 0.835, -0.043),
                        0.006,
                        wood,
                    )
            eye = [0.75 - u, 1.86, 0.87]
            aim = [-0.08, 0.8, 0]
            fov = 34
        elif mode == "phone":
            box(I, (0, 0.85, 0), (0.17, 0.038, 0.32), black)
            box(I, (0, 0.89, 0), (0.155, 0.01, 0.27), green)
            for j in range(3):
                r = 0.02 + 0.12 * ((u * 3 + j / 3) % 1)
                for k in range(22):
                    a = k * pi / 11
                    b = (k + 1) * pi / 11
                    rod(
                        I,
                        (r * cos(a), 0.91, r * sin(a)),
                        (r * cos(b), 0.91, r * sin(b)),
                        0.004,
                        milk,
                    )
            eye = [u * 0.6 - 0.3, 1.87, 0.44]
            aim = [0, 0.86, 0]
            fov = 38
        else:
            for k in [-1, 0, 1]:
                m = mat(1.82 * k, 0, 0)
                desk(m)
                computer(m @ mat(0, 0, 0, pi), 8)
                employee(
                    m @ mat(0, 0, -0.71),
                    t + k,
                    red if k == 0 else navy,
                    k == 0,
                    mode != "office",
                )
            eye = [
                side * (1.55 - 2.4 * u),
                1.38 + 0.3 * u,
                2.15 if mode == "operator" else 3.4,
            ]
            aim = [0, 1.11, -0.38]
    # Shot-specific coverage for repeated sets.
    if i in (34, 54, 67):
        eye = [-2.9 + u * 1.7, 1.68, 1.38]
        aim = [-1.08, 1.18, -0.62]
        fov = 35
    if i in (26, 35, 47):
        eye = [0.67 - u, 1.48, 1.26]
        aim = [0, 1.28, -0.66]
        fov = 28
    if i in (41, 48, 55, 73):
        eye = [-1.25 + u, 1.33, 1.45]
        aim = [0, 1.21, -0.61]
        fov = 31
    if i in (60, 68, 81):
        eye = [-0.3 + 0.55 * u, 1.27, 0.64]
        aim = [0.06, 0.81, 0]
        fov = 38
    if i in (61, 65):
        eye = [1.3 - u, 1.86, 1.75]
        aim = [0, 0.91, 0]
        fov = 32
    if i in (62, 85):
        eye = [-0.64 + 1.3 * u, 1.25, 1.48]
        aim = [0, 1.16, -0.4]
        fov = 38
    if i in (69, 76):
        eye = [-0.86 + u, 1.8, 1.8]
        aim = [0, 1.63, -2]
        fov = 30
    if i in (74, 79):
        eye = [side * (1.7 - u), 2.17, 1.55]
        aim = [side * 1.24, 1.76, -2]
        fov = 30
    return g.capture(eye, aim, fov)


if __name__ == "__main__":
    generate(Path(sys.argv[1]), Path(sys.argv[2]), sys.argv[3])
