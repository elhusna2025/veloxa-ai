import numpy as np, moderngl as gl, math, random
from math import sin, cos, pi


from functools import lru_cache

ctx = gl.create_standalone_context()
ctx.enable(gl.DEPTH_TEST)
W, H = 1280, 720
target = ctx.simple_framebuffer((W, H), components=3)
shadow = ctx.depth_texture((2048, 2048))
shadow.compare_func = ""
shadow.repeat_x = shadow.repeat_y = False
sf = ctx.framebuffer(depth_attachment=shadow)
vert = """#version 330
in vec3 xyz,normal,tint;
in mat4 model;
uniform mat4 vp,sun;
out vec3 N,C,P;
out vec4 S;
void main(){
 vec4 w=model*vec4(xyz,1);
 P=w.xyz; N=transpose(inverse(mat3(model)))*normal; C=tint;
 S=sun*w;gl_Position=vp*w;
}"""
frag = """#version 330
in vec3 N,C,P;
in vec4 S;
uniform sampler2D sh;
uniform vec3 eye;
out vec4 outColor;
void main(){
 vec3 q=S.xyz*.5+.5;vec3 n=normalize(N),v=normalize(eye-P),l=normalize(vec3(-.65,1.,-.42));
 float shade=0.;
 for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++)
 shade+=step(q.z-.0015,texture(sh,q.xy+vec2(i,j)/2048.).r)/9.;
 if(max(abs(q.x-.5),abs(q.y-.5))>.495)shade=1.;
 float d=max(dot(n,l),0.);
 vec3 col=pow(C,vec3(2.2))*(vec3(.32,.40,.49)*(.85+.24*n.y)+vec3(1.25,.91,.55)*shade*d+.15*max(dot(n,v),0.));
 col+=vec3(1.,.73,.40)*shade*(.19*pow(max(dot(normalize(v+l),n),0.),38.)+.25*pow(1.-max(dot(n,v),0.),3.)*d);
 col=mix(col,vec3(.90,.71,.48),smoothstep(3.,25.,length(eye-P))*.69);
 outColor=vec4(pow(max(col,vec3(0)),vec3(.4545)),1.);
}"""
prog = ctx.program(vertex_shader=vert, fragment_shader=frag)
shprog = ctx.program(
    vertex_shader=vert,
    fragment_shader="""#version 330
void main(){}""",
)


def mesh(kind):
    out = []

    def quad(a, b, c, d):
        out.extend([a, b, c, a, c, d])

    if kind == 0:
        for i in range(3):
            for k in [-1, 1]:
                n = np.eye(3)[i] * k
                quad(
                    *[
                        list(
                            n + np.eye(3)[(i + 1) % 3] * x + np.eye(3)[(i + 2) % 3] * y
                        )
                        + list(n)
                        for x, y in [(-1, -1), (-1, 1), (1, 1), (1, -1)]
                    ]
                )
    if kind == 1:

        def pt(i, j):
            a = i * pi / 10
            b = j * pi / 12
            return [sin(b) * cos(a), cos(b), sin(b) * sin(a)] * 2

        for i in range(20):
            for j in range(12):
                quad(pt(i, j), pt(i + 1, j), pt(i + 1, j + 1), pt(i, j + 1))
    if kind == 2:
        for i in range(32):
            a, b = i * pi / 16, (i + 1) * pi / 16

            def v(x, h, cap=False):
                return [cos(x), h, sin(x)] + ([0, h, 0] if cap else [cos(x), 0, sin(x)])

            quad(v(a, -1), v(a, 1), v(b, 1), v(b, -1))
            for h in [-1, 1]:
                out.extend([v(a, h, 1), v(b, h, 1), [0, h, 0, 0, h, 0]])
    return ctx.buffer(np.array(out, "f").tobytes())


meshes = [mesh(i) for i in range(3)]
buffers = [ctx.buffer(reserve=76 * 12000) for i in range(3)]


def vao(p, i):
    return ctx.vertex_array(
        p,
        [
            (meshes[i], "3f 3f", "xyz", "normal"),
            (buffers[i], "16f 3f /i", "model", "tint"),
        ],
        skip_errors=True,
    )


vaos = [[vao(p, i) for i in range(3)] for p in [shprog, prog]]


def unit(x):
    return x / np.linalg.norm(x)


def view(eye, aim):
    z = unit(np.subtract(eye, aim))
    x = unit(np.cross([0, 1, 0], z))
    y = np.cross(z, x)
    m = np.eye(4)
    m[:3, :3] = [x, y, z]
    m[:3, 3] = -m[:3, :3] @ eye
    return m


def mat(x=0, y=0, z=0, a=0):
    return np.array(
        [[cos(a), 0, -sin(a), x], [0, 1, 0, y], [sin(a), 0, cos(a), z], [0, 0, 0, 1.0]]
    )


I = mat()


@lru_cache(None)
def color(h):
    return [int(h[i : i + 2], 16) / 255 for i in (0, 2, 4)]


def shape(k, m, p, s, c):
    r = m.copy()
    r[:3, 3] += m[:3, :3] @ p
    r[:3, :3] *= s
    batches[k].append(r.T.flatten().tolist() + color(c))


def ball(m, p, s, c):
    shape(1, m, p, s, c)


def box(m, p, s, c):
    shape(0, m, p, s, c)


@lru_cache(4096)
def rod_matrix(p, q, r):
    d = np.subtract(q, p)
    u = unit(d)
    v = unit(np.cross(u, [0, 0, 1] if abs(u[2]) < 0.9 else [1, 0, 0]))
    a = I.copy()
    a[:3, :3] = np.array([v * r, d * 0.5, np.cross(u, v) * r]).T
    a[:3, 3] = np.add(p, q) * 0.5
    return a


def rod(m, p, q, r, c):
    a = rod_matrix(tuple(p), tuple(q), r)
    batches[2].append((m @ a).T.flatten().tolist() + color(c))


def limb(m, p, q, r, c):
    rod(m, p, q, r, c)
    ball(m, p, [r] * 3, c)
    ball(m, q, [r] * 3, c)


black = "202635"
skin = "C17A4A"
green = "008C72"
yellow = "FFB931"
milk = "FFF0CE"
red = "BE503A"
navy = "23465A"


def street():
    random.seed(42)
    box(I, (20, -0.09, 0), (65, 0.08, 6), "666870")
    for i in range(-4, 10):
        box(I, (i * 3, 0.001, 1.5), (0.85, 0.003, 0.042), "FDE5AC")
        box(I, (i * 3, 0.10, -4), (1.49, 0.1, 2), "C4AA8C")
        for j in range(4):
            box(
                I,
                (i * 3 + j * 0.75, 0.11, -2),
                (0.37, 0.11, 0.06),
                milk if j % 2 else black,
            )
        x = i * 3
        h = random.uniform(3, 5.8)
        c = random.choice(["DE8557", "F3CD8A", "91B8AC", "E7AB7F", "76A49E"])
        box(I, (x, h / 2, -6), (1.48, h / 2, 2), c)
        box(I, (x, 1.25, -3.97), (1.15, 1.1, 0.06), "315766")
        for j in range(9):
            box(
                I,
                (x - 1.12 + j * 0.28, 2.47, -3.55),
                (0.14, 0.09, 0.64),
                red if j % 2 else milk,
            )
        for j in [-1, 1]:
            box(I, (x + j * 0.65, 3.16, -3.98), (0.42, 0.52, 0.08), milk)
            box(I, (x + j * 0.65, 3.16, -3.88), (0.34, 0.45, 0.03), navy)
            box(I, (x + j * 0.65, 3.16, -3.84), (0.025, 0.45, 0.03), milk)
        box(I, (x, h, -6), (1.55, 0.15, 2.18), "994637")
        box(I, (x, random.uniform(2, 7), -12), (1.4, 6, 2), "8C999D")
        if i % 2 == 0:
            rod(I, (x - 1, 0.2, -2.7), (x - 0.95, 3.5, -2.7), 0.11, "775043")
            for j in range(10):
                ball(
                    I,
                    (
                        x - 1 + random.uniform(-1, 1),
                        random.uniform(2.9, 4.5),
                        -2.6 + random.uniform(-0.7, 0.7),
                    ),
                    (0.84, 0.86, 0.78),
                    random.choice(["47816A", "6A9351", "98AC55", "34685E"]),
                )
        if i % 3 == 1:
            rod(I, (x, 0.2, -2.3), (x, 5.9, -2.3), 0.058, black)
            for j in range(3):
                for k in range(8):

                    def cable(f):
                        return (x + 9 * f, 5.7 - j * 0.21 - 0.56 * sin(pi * f), -2.3)

                    rod(I, cable(k / 8), cable((k + 1) / 8), 0.013, black)
        for j in [-1, 1]:
            box(I, (x + j * 0.95, 0.42, -3), (0.18, 0.23, 0.18), "AB6146")
            for k in range(4):
                ball(
                    I,
                    (
                        x + j * 0.95 + 0.12 * cos(k * 2),
                        0.76 + 0.1 * sin(k),
                        -3 + 0.13 * sin(k * 2),
                    ),
                    (0.14, 0.28, 0.14),
                    "508552",
                )


def bike(m, travel):
    for x in [-0.68, 0.68]:
        for r, w, c in [
            (0.315, 0.086, black),
            (0.233, 0.09, "A3B0AF"),
            (0.196, 0.095, "384455"),
            (0.085, 0.104, "C4C4AC"),
        ]:
            rod(m, (x, 0.32, -w), (x, 0.32, w), r, c)
        for j in range(6):
            a = j * pi / 3 - travel / 0.315
            rod(
                m,
                (x, 0.32, 0.1),
                (x + 0.205 * cos(a), 0.32 + 0.205 * sin(a), 0.1),
                0.014,
                "C2C6C1",
            )
    rod(m, (-0.68, 0.33, 0), (0.06, 0.4, 0), 0.08, black)
    ball(m, (-0.38, 0.63, 0), (0.56, 0.20, 0.188), yellow)
    ball(m, (-0.82, 0.69, 0), (0.12, 0.065, 0.145), "FF3A23")
    ball(m, (-0.29, 0.806, 0), (0.56, 0.087, 0.195), black)
    box(m, (0.19, 0.39, 0), (0.3, 0.047, 0.18), black)
    limb(m, (0.42, 0.45, 0), (0.55, 0.94, 0), 0.129, yellow)
    for k in [-1, 1]:
        rod(m, (0.68, 0.32, 0.11 * k), (0.49, 1.08, 0.11 * k), 0.035, "ACB3B3")
        rod(m, (0.48, 1.08, k * 0.25), (0.52, 1.32, k * 0.34), 0.012, black)
        ball(m, (0.52, 1.32, k * 0.34), (0.045, 0.062, 0.098), black)
    rod(m, (0.47, 1.09, -0.35), (0.47, 1.09, 0.35), 0.033, black)
    ball(m, (0.55, 1.04, 0), (0.175, 0.13, 0.17), yellow)
    ball(m, (0.69, 1.04, 0), (0.065, 0.101, 0.122), "FFFFD1")
    rod(m, (-0.81, 0.31, 0.19), (-0.18, 0.31, 0.19), 0.068, "879197")


def head(m, driver, helmet, t):
    hair = "32212A"
    face = skin if driver else "DA9462"
    if helmet:
        ball(m, (-0.046, 0.036, 0), (0.304, 0.313, 0.304), green if driver else yellow)
        ball(m, (0.098, 0.184, 0), (0.26, 0.043, 0.288), green if driver else yellow)
    else:
        ball(m, (-0.08, 0.008, 0), (0.29, 0.30, 0.285), hair)
        ball(m, (-0.33, -0.035, 0), (0.129, 0.135, 0.133), hair)
    ball(m, (0.074, -0.013, 0), (0.222, 0.242, 0.23), face)
    for k in [-1, 1]:
        ball(m, (0.032, -0.054, k * 0.224), (0.052, 0.065, 0.04), face)
        if helmet:
            ball(m, (-0.045, -0.038, k * 0.266), (0.089, 0.114, 0.047), black)
        eye = 0.008 if t % 3.4 < 0.115 else 0.035
        ball(m, (0.277, 0.003, k * 0.088), (0.019, eye, 0.021), hair)
        if eye > 0.01:
            ball(m, (0.294, 0.016, k * 0.09), (0.006, 0.008, 0.007), milk)
        limb(m, (0.266, 0.076, k * 0.05), (0.245, 0.084, k * 0.118), 0.012, hair)
    ball(m, (0.293, -0.052, 0), (0.034, 0.029, 0.033), face)
    if driver:
        ball(m, (0.275, -0.087, 0), (0.025, 0.018, 0.077), hair)
    for k in [-1, 1]:
        rod(m, (0.268, -0.129, 0), (0.256, -0.116, k * 0.052), 0.009, hair)


def rider(m, t, driver=True, walking=False, turn=0, wave=0, phase=0, park=False):
    coat = navy if driver else "CE5942"
    pants = "22303C" if driver else "56364A"
    hip = 0.87 + (0.043 * abs(sin(phase)) if walking else 0)
    lean = 0.084 if driver else 0
    ball(m, (lean * 0.5, hip + 0.216, 0), (0.181, 0.314, 0.211), coat)
    ball(m, (0, hip, 0), (0.167, 0.126, 0.191), pants)
    for k in [-1, 1]:
        a = k * sin(phase)
        if walking:
            ankle = (0.275 * a, 0.094 + 0.132 * max(0, k * cos(phase)), k * 0.105)
            mid = np.array(ankle) - [0, hip, k * 0.105]
            v = np.linalg.norm(mid)
            lift = math.sqrt(max(0, 0.411**2 - v * v / 4))
            knee = (
                ankle[0] / 2 - lift * mid[1] / v,
                (hip + ankle[1]) / 2 + lift * mid[0] / v,
                k * 0.105,
            )
        else:
            ankle = (
                0.187,
                0.08 if park and k == 1 else 0.423,
                k * (0.305 if park else 0.225),
            )
            knee = (0.30 if park else 0.328, 0.605 if park else 0.733, k * 0.218)
        limb(m, (0, hip, k * 0.114), knee, 0.084, pants)
        limb(m, knee, ankle, 0.066, pants)
        ball(m, (ankle[0] + 0.043, ankle[1], ankle[2]), (0.13, 0.066, 0.079), black)
        shoulder = (lean, hip + 0.393, k * 0.181)
        if walking:
            elbow = (-0.095 * a, hip + 0.15, k * 0.235)
            hand = (-0.19 * a + 0.06, hip - 0.053, k * 0.24)
            if k == 1:
                elbow = (elbow[0] + 0.19 * wave, elbow[1] + 0.16 * wave, k * 0.245)
                hand = (
                    hand[0] + 0.22 * wave,
                    hand[1] + 0.607 * wave,
                    0.26 + 0.094 * sin(t * 10) * wave,
                )
        elif driver:
            elbow = (0.225, 1.088, k * 0.29)
            hand = (0.47, 1.102, k * 0.293)
        else:
            elbow = (0.13, 1.043, k * 0.239)
            hand = (0.45, 1.063, k * 0.209)
        limb(m, shoulder, elbow, 0.069, coat)
        limb(m, elbow, hand, 0.057, coat)
        ball(m, hand, (0.068, 0.071, 0.063), skin if driver else "DA9462")
    if not driver:
        limb(m, (0, hip + 0.412, 0.163), (0.04, hip, 0.23), 0.019, "834225")
        box(m, (0.022, hip, 0.244), (0.146, 0.122, 0.055), "C58240")
        box(m, (0.022, hip + 0.045, 0.302), (0.15, 0.06, 0.013), "E4A756")
    rod(m, (lean, hip + 0.38, 0), (lean, hip + 0.57, 0), 0.084, skin)
    head(
        m @ mat(lean, hip + 0.68 + 0.013 * sin(t * 4), 0, turn), driver, not walking, t
    )


def ease(u):
    u = max(0, min(1, u))
    return u * u * (3 - 2 * u)


batches = [[], [], []]
street()
static = [a.copy() for a in batches]


def capture(eye, aim, fov, x=0):
    f = 1 / math.tan(fov * pi / 360)
    vp = np.array(
        [[f * 9 / 16, 0, 0, 0], [0, f, 0, 0], [0, 0, -1.001, -0.1], [0, 0, -1, 0]]
    ) @ view(eye, aim)
    sun = np.diag([0.115, 0.115, -0.04, 1.0]) @ view([x - 6.5, 10, -4.2], [x, 0, 0])
    sun[2, 3] -= 0.51
    for b, buf in zip(batches, buffers):
        buf.write(np.array(b, "f").tobytes())
    for idx, (fb, pr, proj) in enumerate([(sf, shprog, sun), (target, prog, vp)]):
        fb.use()
        fb.clear(0.94, 0.81, 0.63)
        pr["vp"].write(proj.T.astype("f").tobytes())
        if idx:
            pr["sun"].write(sun.T.astype("f").tobytes())
            pr["eye"].value = eye
            shadow.use(0)
        for vao, b in zip(vaos[idx], batches):
            vao.render(instances=len(b))
    im = np.frombuffer(target.read(alignment=1), np.uint8).reshape(H, W, 3)[::-1]
    return im
