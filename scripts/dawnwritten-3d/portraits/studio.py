"""Dawnwritten stylized 3D studio test. A still, fictional adult host.
PYTHONPATH=scripts/dawnwritten-3d python3 scripts/dawnwritten-3d/portraits/studio.py
Dependencies: moderngl, numpy, Pillow. No external art or 2D face layers."""

from pathlib import Path
from math import pi
import stage as g
import numpy as np
from numpy import exp, sin, cos, sqrt, abs, clip
from PIL import Image

here = Path("output/dawnwritten/portraits")
here.mkdir(parents=True, exist_ok=True)
ctx = g.ctx


def vec(*args):
    return np.stack(np.broadcast_arrays(*args), axis=-1)


def color(s):
    return np.array(list(bytes.fromhex(s))) / 255.0


def unit(a):
    return a / np.maximum(np.linalg.norm(a, axis=-1, keepdims=True), 1.0e-9)


def grid(n=60, m=32):
    return np.meshgrid(np.linspace(0, 1, n), np.linspace(0, 1, m))


def mix(a, b, t):
    return a + (b - a) * np.asarray(t)[..., None]


verts = []
tris = []
count = 0


def mesh(P, col, mat=0):
    global count
    N = unit(np.cross(np.gradient(P, axis=1), np.gradient(P, axis=0)))
    col = color(col) if isinstance(col, str) else col
    verts.append(
        np.concatenate(
            [P, N, np.broadcast_to(col, P.shape), np.full(P.shape[:2] + (1,), mat)], -1
        ).reshape(-1, 10)
    )
    h, w = P.shape[:2]
    a = np.arange(w * h).reshape(h, w)[:-1, :-1] + count
    tris.append(np.stack([a, a + 1, a + w, a + w, a + 1, a + 1 + w], -1).reshape(-1))
    count += h * w


def oval(o, s, c, mat=0, ang=0):
    u, v = grid(64, 44)
    a = pi * 2 * u
    b = pi * (v - 0.5)
    x, y, z = np.moveaxis(s * vec(cos(b) * sin(a), sin(b), cos(b) * cos(a)), -1, 0)
    mesh(vec(x * cos(ang) - y * sin(ang), x * sin(ang) + y * cos(ang), z) + o, c, mat)


def sweep(p, r, c, mat=1, depth=1, hair=False):
    p = np.array(p)
    d = unit(np.gradient(p, axis=0))
    a = unit(np.cross(d, [0, 0, 1]))
    b = np.cross(d, a)
    q = np.linspace(0, 2 * pi, 56 if hair else 16)[None, :, None]
    t = np.linspace(0, 1, len(p))[:, None, None]
    ribs = (
        (1 + 0.029 * cos(12 * q + 3 * t) + 0.007 * sin(27 * q - 2 * t)) if hair else 1
    )
    P = p[:, None, :] + np.broadcast_to(r, (len(p),))[:, None, None] * ribs * (
        a[:, None] * cos(q) + b[:, None] * sin(q) * depth
    )
    C = color(c) if isinstance(c, str) else c
    if hair:
        C = C * (0.94 + 0.052 * cos(12 * q + 3 * t) + 0.022 * sin(27 * q - 2 * t))
    mesh(P, C, mat)


def curl(points, w, h, c):
    t = np.linspace(0, 1, 64)
    v = 1 - t
    p = vec(v**3, 3 * t * v * v, 3 * t * t * v, t**3) @ points
    sweep(p, w * (0.008 + sin(pi * t) ** 0.57) * (1.19 - 0.48 * t), c, 2, h / w, True)


skin = "F5B090"


def G(x, y, a, b, s, t):
    return exp(-(((x - a) / s) ** 2) - ((y - b) / t) ** 2)


def width(y):
    return (
        0.837
        * sqrt(clip(1 - y * y, 0, 1))
        * (1 + 0.045 * y - 0.125 * clip((-y - 0.38) / 0.55, 0, 1))
    )


def dz(x, y):
    ax = abs(x)
    return (
        0.097 * G(ax, y, 0.46, -0.29, 0.254, 0.18)
        - 0.085 * G(ax, y, 0.346, -0.03, 0.242, 0.161)
        + 0.047 * G(ax, y, 0.345, 0.17, 0.26, 0.13)
        + 0.112 * G(x, y, 0, -0.09, 0.11, 0.285)
        + 0.166 * G(x, y, 0, -0.245, 0.133, 0.108)
        + 0.054 * G(ax, y, 0.111, -0.275, 0.064, 0.062)
        + 0.077 * G(x, y, 0, -0.474, 0.37, 0.211)
        + 0.128 * G(x, y, 0, -0.784, 0.329, 0.16)
        - 0.013 * G(ax, y, 0.26, -0.437, 0.065, 0.063)
        + 0.023 * G(x, y, 0, -0.543, 0.231, 0.037)
    )


def z(x, y):
    return 0.789 * sqrt(clip(1 - y * y, 0, 1)) * sqrt(
        clip(1 - (x / width(y)) ** 2, 0, 1)
    ) + dz(x, y)


u, v = grid(420, 250)
a = (u - 0.5) * 2 * pi
y = sin((v - 0.5) * pi)
x = width(y) * sin(a)
P = vec(
    x,
    y,
    0.789 * cos(a) * sqrt(clip(1 - y * y, 0, 1)) + dz(x, y) * clip(cos(a) * 5, 0, 1),
)
C = mix(
    color(skin),
    color("F47367"),
    0.62 * G(abs(x), y, 0.485, -0.274, 0.222, 0.136)
    + 0.57 * G(x, y, 0, -0.265, 0.145, 0.096),
)
C = mix(
    C,
    color("97423E"),
    0.57 * G(abs(x), y, 0.34, 0.045, 0.237, 0.178)
    + 0.63 * G(abs(x), y, 0.094, -0.306, 0.037, 0.015)
    + 0.36 * G(abs(x), y, 0.275, -0.439, 0.042, 0.039),
)
C *= 1 - 0.23 * clip((y - 0.39) * 4, 0, 1)[..., None]
mesh(P, C)
t = np.linspace(0, 1, 64)
for k in [-1, 1]:
    oval((k * 0.81, -0.177, -0.032), (0.155, 0.214, 0.101), "EA9375", 0, -k * 0.27)
    oval((k * 0.856, -0.174, 0.056), (0.083, 0.135, 0.033), "D87866", 0, -k * 0.3)
    oval((k * 0.826, -0.337, 0.079), (0.056, 0.057, 0.05), "FFEAC3", 3)
    oval((k * 0.826, -0.398, 0.082), (0.017, 0.036, 0.021), "C99051", 3)
    oval((k * 0.826, -0.446, 0.082), (0.032, 0.045, 0.03), "FFF5DF", 3)

    # Curved sclera, colored iris, lash line, lower lid and arched brow.
    def eyepos(u, v):
        x = k * (0.347 + 0.201 * u)
        y = -0.048 + 0.017 * u + v
        return vec(
            x,
            y,
            z(x, y) + 0.007 + 0.122 * clip(1 - u * u - (v / 0.18) ** 2, 0, 1) ** 1.17,
        )

    u, v = grid(130, 84)
    u = 2 * u - 1
    r = sqrt(clip(1 - u * u, 0, 1))
    V = (v * 0.225 - 0.095) * r
    P = eyepos(u, V)
    X = P[:, :, 0] - 0.352 * k - 0.012
    Y = V - 0.021
    R = sqrt(X * X + Y * Y) / 0.112
    angle = np.arctan2(X, Y)
    col = mix(
        color("293434"),
        color("849662"),
        clip(0.52 - Y * 6 + 0.082 * cos(38 * angle) + 0.09 * sin(19 * angle), 0, 1),
    )
    col = mix(col, color("251F2C"), clip((R - 0.77) * 4.6, 0, 1))
    col = mix(col, color("1D1520"), clip((0.67 - R) * 23, 0, 1))
    col = mix(col, color("FFF6E8"), clip((R - 0.96) * 20, 0, 1))
    col *= 0.72 + 0.28 * sin(v * pi)[..., None] ** 0.33
    col = mix(
        col,
        color("FFFFFF"),
        clip((0.00048 - (X - 0.034) ** 2 - (Y - 0.039) ** 2) * 9000, 0, 1),
    )
    col = mix(
        col,
        color("FFFFFF"),
        clip((0.00009 - (X + 0.042) ** 2 - (Y + 0.037) ** 2) * 26000, 0, 0.88),
    )
    mesh(P, col, 4)
    u = t * 2 - 1
    h = sqrt(clip(1 - u * u, 0, 1))
    sweep(
        eyepos(u, 0.13 * h), (0.004 + 0.012 * sin(t * pi) ** 0.6 + 0.009 * t), "3C2028"
    )
    sweep(eyepos(u, -0.095 * h), 0.003 + 0.009 * sin(t * pi), "E5987D", 0)
    x = k * (0.347 + 0.19 * u)
    y = 0.024 + 0.033 * u + 0.124 * h
    sweep(vec(x, y, z(x, y) + 0.002), 0.001 + 0.004 * sin(pi * t), "BC6A57")
    for j in range(3):
        q = 0.76 + j * 0.092
        p = eyepos(q, 0.13 * sqrt(1 - q * q))
        sweep(
            p + vec(k * 0.083 * t, 0.042 * t * t, -0.046 * t),
            0.011 * (1 - t) + 0.0001,
            "40212C",
        )
    x = k * (0.132 + 0.447 * t)
    y = 0.208 + 0.073 * sin(pi * t) - 0.038 * t + 0.027 * (1 - t) ** 5
    sweep(
        vec(x, y, z(x, y) + 0.012),
        0.003 + 0.035 * sin(pi * t) ** 0.47 * (1.36 - 0.95 * t),
        "704233",
        2,
        0.6,
    )
    for j in range(2):
        x = k * (0.565 + 0.066 * t)
        y = -0.074 - 0.039 * j - 0.031 * t
        sweep(vec(x, y, z(x, y) + 0.001), 0.0035 * sin(pi * t), "CF836E", 0)
# smile
u, v = grid(130, 28)
a = 2 * u - 1


def lips(a):
    return -0.488 + 0.043 * a * a + 0.007 * exp(
        -(((abs(a) - 0.30) / 0.20) ** 2)
    ), -0.496 + 0.051 * a * a


hi, lo = lips(a)
x = 0.258 * a
for b, e, cl in [(lo, hi, "6D313D")]:
    y = b + (e - b) * v
    mesh(vec(x, y, z(x, y) + (0.009 if cl[0] == "F" else 0.004)), cl, 1)
for upper in (True, False):
    r = (1 - a * a) * (0.030 if upper else -0.041)
    y = (hi if upper else lo) + r * v
    mesh(
        vec(x, y, z(x, y) + (0.014 + 0.018 * sin(pi * v)) * (1 - a * a)),
        mix(color("AD3C42" if upper else "DC5D59"), color("FF9B84"), v**2 * 0.74),
        1,
    )
# coiffure
oval((0, 0.39, -0.207), (0.909, 0.786, 0.832), "916040", 2)
oval((0, -0.015, -0.46), (0.873, 0.815, 0.604), "805039", 2)
for k in (-1, 1):
    for j in range(6):
        curl(
            [
                (k * 0.51, 0.72, -0.15 * j + 0.1),
                (k * 1.04, 0.68, 0.39 - 0.155 * j),
                (k * 0.95, -0.20, 0.20 - 0.174 * j),
                (k * 0.704, -0.4 - 0.052 * j, -0.36 - 0.028 * j),
            ],
            0.117,
            0.16,
            ["AD7751", "C48E5C", "976042"][j % 3],
        )
for j in range(6):
    q = j * 0.105
    curl(
        [
            (0.349, 0.68, 0.43 - q),
            (0.06, 1.25 + q * 0.34, 0.73 - q),
            (-0.72, 0.54 + q * 0.61, 0.74 - q),
            (-0.945, 0.247 + q * 0.42, 0.20 - q),
        ],
        0.202,
        0.183,
        ["C88E59", "DEA867", "AC724D", "C49465", "E0AB79", "A87148"][j],
    )
curl(
    [
        (0.31, 0.72, 0.45),
        (0.09, 0.75, 0.81),
        (-0.66, 0.26, 0.825),
        (-0.82, -0.01, 0.195),
    ],
    0.126,
    0.108,
    "DAA36B",
)
curl(
    [
        (0.31, 0.77, 0.46),
        (0.09, 0.89, 0.82),
        (-0.70, 0.32, 0.799),
        (-0.88, 0.15, 0.199),
    ],
    0.094,
    0.106,
    "E7B574",
)
for j in range(5):
    q = 0.132 * j
    curl(
        [
            (0.28, 0.70, 0.39 - q),
            (0.59, 1.07 + q * 0.47, 0.39 - q),
            (0.932, 0.386 + q * 0.38, 0.45 - q),
            (0.85, 0.088 + q * 0.49, 0.04 - q),
        ],
        0.176,
        0.178,
        ["D7A36F", "C48B52", "DDB279", "AE7655", "B57649"][j],
    )
curl(
    [
        (0.30, 0.69, 0.43),
        (0.635, 0.855, 0.608),
        (0.69, 0.17, 0.585),
        (0.82, 0.116, 0.084),
    ],
    0.112,
    0.134,
    "CB925E",
)
# neck and tailored jacket
u, v = grid(150, 110)
a = 2 * pi * u
y = -2.95 + 2.36 * v
rad = 0.243 + 0.063 * (y + 1.14) ** 2
mesh(
    vec(rad * sin(a), y, rad * cos(a) - 0.067),
    mix(color("9B5146"), color(skin), clip((-y - 0.799) * 2.1, 0, 1)),
)
u, v = grid(180, 105)
a = 2 * pi * u
y = -2.9 + 1.615 * sin(v * pi / 2)
r = clip((-y - 1.285), 0, 2)
w = 0.31 + 0.925 * (1 - exp(-r * 3.66)) - 0.157 * r
depth = 0.293 + 0.246 * (1 - exp(-r * 2.7))
x = w * sin(a)
coat = mix(
    color("244066"), color("FCEDDA"), clip((0.316 - 0.152 * r - abs(x)) * 270, 0, 1)
)
mesh(vec(x, y, depth * cos(a) - 0.069), coat, 5)
for k in (-1, 1):
    oval((k * 0.947, -2.43, -0.079), (0.331, 0.811, 0.343), "233B5B", 5, k * 0.195)
    u, v = grid(36, 80)
    x = k * (0.27 - 0.23 * v + u * (0.084 + 0.236 * sin(pi * v) ** 0.7))
    y = -1.28 - 1.454 * v - 0.38 * u + 0.055 * sin(v * 3 * pi)
    r = clip(-y - 1.285, 0, 2)
    z1 = (0.293 + 0.246 * (1 - exp(-r * 2.7))) * sqrt(
        clip(1 - (x / (0.31 + 0.925 * (1 - exp(-r * 3.66)) - 0.157 * r)) ** 2, 0, 1)
    ) - 0.042
    mesh(vec(x, y, z1 + 0.036 * sin(pi * u)), "39577C", 5)
    x = k * (0.019 + 0.263 * u + 0.089 * v + 0.047 * v * u)
    y = -1.383 + 0.162 * u - 0.244 * v + 0.096 * u * v
    mesh(
        vec(x, y, 0.324 - 0.189 * u * u + 0.145 * v + 0.064 * sin(pi * u)), "F9E6D3", 5
    )
for i in range(3):
    oval((0, -1.66 - 0.24 * i, 0.397 + i * 0.039), (0.025, 0.025, 0.016), "D0A378", 3)
points = ctx.buffer(np.concatenate(verts).astype("f").tobytes())
indices = ctx.buffer(np.concatenate(tris).astype("i").tobytes())
V = """#version 330
in vec3 pos,n,col; in float kind;
out vec3 P,N,C; flat out int K; uniform mat4 pv,model;
void main(){P=(model*vec4(pos,1)).xyz; N=mat3(model)*n; C=col; K=int(kind); gl_Position=pv*vec4(P,1);}
"""
F = """#version 330
in vec3 P,N,C;flat in int K;uniform mat4 lamp; uniform sampler2D sh;uniform vec3 E;
out vec4 frag;
void main(){
vec3 v=normalize(E-P),n=normalize(N);if(dot(n,v)<0.) n=-n;
vec3 l=normalize(vec3(.94,.63,.48)),f=normalize(vec3(-1.,.41,.68)),b=normalize(vec3(-.5,.48,-.86));
vec3 uv=(lamp*vec4(P,1)).xyz*.5+.5;
float occ=0.;
for (int i=0;i<32;i++){
float a=float(i)*2.39996;
vec2 ofs=sqrt(float(i)/32.)*.0108*vec2(cos(a),sin(a));
occ+=smoothstep(-.007,.005,texture(sh,uv.xy+ofs).x-uv.z+.0021)/32.;
}
float edge=pow(1.-max(dot(n,v),0.),3.);
float w=K==0?.34:.11;
float d=clamp((dot(n,l)+w)/(1.+w),0.,1.)*occ;
float secondary=pow(max(.0,dot(n,f)),1.3);
vec3 ambient=vec3(.18,.13,.19)*(.85+.27*n.y);
vec3 tint=vec3(1.,.85,.66);
vec3 res=pow(C,vec3(2.2))*(ambient+1.72*d*tint+vec3(.21,.26,.44)*secondary+.18*max(n.z,0.));
if(K==0){
 res+=vec3(.078,.013,.009)*(1.-d)*(.43+occ);
 res+=.054*pow(max(dot(normalize(v+l),n),0.),42.)*tint*occ;
 res*=1.-.20*smoothstep(.20,.49,P.y);
}
float gloss=K==3?1.:K==4?.43:K==2?.36:K==1?.12:.025;
res+=gloss*(pow(max(dot(normalize(v+l),n),0.),K==2?29.:85.)*occ*tint+.43*pow(max(dot(normalize(v+f),n),.0),62.));
res+=(edge+.056)*pow(max(dot(n,b),0.),1.22)*vec3(1.45,1.,.74)*(K==2?2.2:1.);
res+=pow(max(dot(n,normalize(vec3(.78,.58,-.77))),0.),3.)*vec3(2.5,1.7,.96)*(.27+edge);
if(K==4 && C.b>.96) res=vec3(1.9);
frag=vec4(pow(res/(.914+.34*res),vec3(.4545)),1.);
}"""
pr = ctx.program(vertex_shader=V, fragment_shader=F)
sp = ctx.program(vertex_shader=V, fragment_shader="#version 330\nvoid main(){}")


def vao(prog):
    return ctx.vertex_array(
        prog,
        [(points, "3f 3f 3f 1f", "pos", "n", "col", "kind")],
        indices,
        skip_errors=True,
    )


mesh1 = vao(pr)
mesh2 = vao(sp)
vs = """#version 330
out vec2 uv; void main(){uv=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(uv*2.-1.,.99999,1.);}"""
back = ctx.program(
    vertex_shader=vs,
    fragment_shader="""#version 330
in vec2 uv;out vec4 frag;
void main(){
 vec3 c=mix(vec3(.113,.134,.213),vec3(.402,.445,.579),exp(-3.2*dot(uv-.5,uv-.5)));
 c+=vec3(.242,.157,.104)*pow(max(uv.x,0.),2.);
 frag=vec4(c,1.);
}""",
)
bg = ctx.vertex_array(back, [])


def put(p, k, v):
    p[k].write(np.array(v.T, "f").tobytes())


def frame(deg, aim, eye, fov, width, height, name):
    model = g.mat(0, 0, 0, deg)
    light = np.diag([0.4, 0.4, -0.079, 1.0]) @ g.view([9.4, 6.3, 4.8], [0, 0, 0])
    light[2, 3] = 0.0
    g.sf.use()
    g.sf.clear()
    ctx.enable(g.gl.DEPTH_TEST)
    put(sp, "model", model)
    put(sp, "pv", light)
    mesh2.render()
    target = ctx.simple_framebuffer((width * 2, height * 2), components=3)
    target.use()
    target.clear()
    bg.render(vertices=3)
    g.shadow.use(0)
    f = 1 / np.tan(fov * pi / 360)
    vp = np.array(
        [
            [f * height / width, 0, 0, 0],
            [0, f, 0, 0],
            [0, 0, -1.001, -0.10],
            [0, 0, -1.0, 0],
        ]
    ) @ g.view(eye, aim)
    put(pr, "pv", vp)
    put(pr, "lamp", light)
    put(pr, "model", model)
    pr["E"].value = eye
    pr["sh"].value = 0
    mesh1.render()
    picture = np.frombuffer(target.read(alignment=1), np.uint8).reshape(
        height * 2, width * 2, 3
    )[::-1]
    Image.fromarray(picture).resize((width, height), Image.Resampling.LANCZOS).save(
        here / name
    )
    target.release()


if __name__ == "__main__":
    print("Dawnwritten studio", ctx.info["GL_RENDERER"], count, "vertices")
    frame(0.245, [0, -0.445, 0], [0, 0.10, 7.9], 28, 900, 1080, "Model-studio.png")
    frame(0.05, [-0.78, -0.43, 0], [0, 0.15, 7.85], 28.8, 1280, 720, "Model-16x9.png")
