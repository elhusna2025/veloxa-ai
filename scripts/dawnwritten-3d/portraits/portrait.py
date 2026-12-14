"""Standalone still tests for a fictional wine-estate proprietor.
Run from repo root with scripts/dawnwritten-3d and its shorts folder on PYTHONPATH.
Uses Dawnwritten's stage framebuffer, meshes, cast, eye geometry and shader.
No input photos, textures, generated faces, animations or compositing.
"""

from pathlib import Path
import numpy as np
from math import pi, sin, cos, sqrt
from types import SimpleNamespace
from PIL import Image
import stage as g
import cinema
from acting import eyes, cheek, roll
from performance import Performer
from cast import Cast

OUT = Path("output/dawnwritten/portraits")
OUT.mkdir(parents=True, exist_ok=True)
model = Cast().register(
    "estate host",
    Performer(
        "EEAE89", "26395B", "B88B5F", "754830", None, (0.96, 1.035, 1), 0.088, 0.046
    ),
)
eye = (
    (Path(eyes.__code__.co_filename).with_name("eyes.glsl"))
    .read_text()
    .replace(".063,.016,.014", ".018,.060,.058")
    .replace(".41,.124,.036", ".24,.47,.25")
)
vert = g.vert.replace("out vec3 N,C,P;", "out vec3 N,C,P; out vec2 uv;").replace(
    "P=w.xyz;", "uv=xyz.xy*.5+.5; P=w.xyz;"
)
frag = (
    """#version 330
in vec3 N,C,P; in vec2 uv; in vec4 S; uniform sampler2D sh; uniform vec3 eye;
out vec4 frag;
void main(){
 vec3 n=normalize(N),v=normalize(eye-P),l=normalize(vec3(-.58,.79,.86));
 vec3 q=S.xyz*.5+.5;
 float shade=step(q.z-.0018,texture(sh,q.xy).r);
 float light=pow(max(.0,(dot(n,l)+.32)/1.32),1.52);
"""
    + eye
    + """
 vec3 rim=normalize(vec3(-.66,1.,-.42));
 float side=max(.0,dot(n,normalize(vec3(1.,.43,-.66))));
 vec3 fill=vec3(.26,.325,.46)*(.93+.18*n.y)+vec3(1.,.845,.70)*light+vec3(.19,.42,.67)*side;
 vec3 col=pow(C,vec3(2.2))*fill;
 col+=vec3(1.,.71,.30)*pow(max(0.,dot(n,rim)),2.)*shade*(.2+.77*pow(1.-max(.0,dot(n,v)),2.));
 col+=.075*pow(max(.0,dot(n,normalize(v+l))),34.);
 col+=vec3(.26,.38,.58)*side*pow(1.-max(.0,dot(v,n)),3.);
 if(C.g>.90 && C.b>.8)col+=vec3(.66,.49,.35)*pow(max(.0,dot(n,normalize(v+l))),50.);
 if(P.z < -1.3){
 vec2 st=gl_FragCoord.xy/vec2(2560.,1440.);
 col=mix(vec3(.006,.012,.028),vec3(.048,.117,.144),exp(-6.*dot(st-.5,st-.5)));
 }
 frag=vec4(pow(max(col/(.96+.27*col),vec3(.0)),vec3(.4545)),1.);
}"""
)
g.prog = g.ctx.program(vertex_shader=vert, fragment_shader=frag)
g.vaos[1] = [g.vao(g.prog, i) for i in range(3)]


def strand(M, pts, width, depth, tint, twist=0):
    # Sweep a smooth elliptic section down a cubic spine in local coordinates.
    sections = []
    pts = np.array(pts)
    for u in np.linspace(0, 1, 38):
        t = 1 - u
        v = np.array([t**3, 3 * t * t * u, 3 * t * u * u, u**3]) @ pts
        b = g.unit(np.array([t * t, 2 * t * u, u * u]) @ np.diff(pts, axis=0))
        a = g.unit(np.cross(b, [0, 0, 1]))
        c = np.cross(a, b)
        taper = (0.012 + 1.07 * sin(pi * u) ** 0.42) * (1 - 0.24 * u)
        r = np.linspace(0, 2 * pi, 46, endpoint=False)[:, None]
        sections.append(
            v
            + taper
            * (1 + 0.024 * np.cos(r * 9 + u * 1.7))
            * (width * np.cos(r) * a + depth * np.sin(r) * c)
        )
    p = np.array(sections)
    n = np.cross(np.gradient(p, axis=0), np.roll(p, -1, axis=1) - np.roll(p, 1, axis=1))
    n = n / np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 0.0000001)
    idx = np.arange(p.shape[0] * p.shape[1]).reshape(p.shape[:2])
    a, b = idx[:-1], np.roll(idx, -1, axis=1)[:-1]
    tri = np.stack([a, b, a + 46, b, b + 46, a + 46], axis=-1).ravel()
    xyz = np.concatenate([p, n], axis=2).reshape(-1, 6)[tri]
    index = len(g.meshes)
    g.meshes.append(g.ctx.buffer(xyz.astype("f").tobytes()))
    g.buffers.append(g.ctx.buffer(reserve=76))
    g.batches.append([])
    for j, pr in enumerate([g.shprog, g.prog]):
        g.vaos[j].append(g.vao(pr, index))
    g.shape(index, M, (0, 0, 0), (1, 1, 1), tint)


def bust(root):
    role = model
    skin = role.skin
    ink = role.shirt
    ivory = "FFF1D9"
    g.ball(root, (0, -0.64, -0.06), (0.355, 0.33, 0.21), ink)
    for k in [-1, 1]:
        g.ball(
            root @ g.mat(k * 0.247, -0.583, -0.06) @ roll(k * 0.18),
            (0, 0, 0),
            (0.126, 0.175, 0.14),
            ink,
        )
    g.ball(root, (0, -0.345, -0.022), (0.088, 0.166, 0.088), skin)
    g.ball(root, (0, -0.50, 0.071), (0.13, 0.172, 0.115), ivory)
    for k in [-1, 1]:
        g.ball(
            root @ g.mat(k * 0.13, -0.51, 0.122) @ roll(k * 0.41),
            (0, 0, 0),
            (0.077, 0.208, 0.042),
            "334970",
        )
        g.ball(
            root @ g.mat(k * 0.068, -0.411, 0.081) @ roll(k * 0.23),
            (0, 0, 0),
            (0.043, 0.108, 0.038),
            "FBEBD1",
        )
    m = root @ np.diag([*role.head_scale, 1])
    g.ball(m, (0, 0, 0), (0.232, 0.265, 0.207), skin)
    g.ball(m, (0, 0.102, -0.087), (0.255, 0.229, 0.204), "856244")
    g.ball(m, (0, 0.159, -0.04), (0.235, 0.168, 0.181), role.hair)
    for k in [-1, 1]:
        g.ball(m, (k * 0.225, -0.027, 0), (0.032, 0.05, 0.035), skin)
        g.ball(m, (k * 0.234, -0.032, 0.017), (0.019, 0.026, 0.017), "D38E72")
        g.ball(m, (k * 0.233, -0.072, 0.028), (0.022, 0.022, 0.022), "F4E6D7")
        g.ball(m, (k * 0.228, -0.064, 0.046), (0.006, 0.005, 0.005), "FFF4DE")
        for j in range(4):
            strand(
                m,
                [
                    (k * 0.145, 0.195, 0.05 - j * 0.048),
                    (k * (0.26 + j * 0.012), 0.161, 0.103 - j * 0.04),
                    (k * 0.247, 0.06 - j * 0.018, 0.054 - j * 0.048),
                    (k * 0.213, -0.007 - j * 0.03, 0.04 - j * 0.052),
                ],
                0.049,
                0.071,
                ["BE9065", "AD7F52", "966D4B", "866047"][j],
            )
        for j in range(4):
            strand(
                m,
                [
                    (0.042, 0.205, 0.107 - j * 0.043),
                    (
                        k * (0.117 + 0.008 * j),
                        (0.343 if k < 0 else 0.30) + j * 0.009,
                        0.123 - j * 0.026,
                    ),
                    (k * 0.212, 0.183 + j * 0.032, 0.123 - j * 0.023),
                    (k * (0.213 + 0.008 * j), 0.08 + j * 0.022, 0.035 - j * 0.039),
                ],
                0.061,
                0.064,
                ["D5AA79", "E5C595", "D9B781", "AF885D"][j],
            )
    for j in range(4):
        strand(
            m,
            [
                (0.117, 0.194, 0.103 - j * 0.015),
                (0.07, 0.147 + 0.022 * j, 0.222 - j * 0.013),
                (-0.115, 0.15 + 0.026 * j, 0.209 - j * 0.009),
                (-0.201, 0.10 + j * 0.022, 0.093 - j * 0.005),
            ],
            0.039 + j * 0.002,
            0.032,
            ["CAA16E", "D9B682", "E7C799", "EFD6AB"][j],
        )
    strand(
        m,
        [
            (0.11, 0.183, 0.124),
            (0.18, 0.231, 0.183),
            (0.198, 0.151, 0.146),
            (0.226, 0.034, 0.038),
        ],
        0.044,
        0.045,
        "CFA978",
    )
    eyes(
        m,
        role,
        SimpleNamespace(
            shut=0, smile=0.47, brow=0.09, tremor=0, gaze=0.03, vertical=0.01
        ),
    )
    g.ball(m, (0, -0.042, 0.204), (0.026, 0.022, 0.022), skin)
    for j in range(-12, 12):

        def lip(x):
            y = -0.109 + 0.012 * x * x + 0.0025 * x
            return (x * 0.062, y, cheek(x * 0.062, y) + 0.001)

        g.limb(m, lip(j / 12), lip((j + 1) / 12), 0.0052, "933F3E")
    g.ball(m, (0, -0.114, 0.185), (0.039, 0.006, 0.005), "BF6860")
    for k in [-1, 1]:
        for j in range(2):
            x = k * 0.144
            y = -0.015 - 0.011 * j
            g.limb(
                m,
                (x, y, cheek(x, y)),
                (x + 0.015 * k, y - 0.005, cheek(x + 0.015 * k, y - 0.005)),
                0.00145,
                "CD8566",
            )


def still():
    g.W, g.H = 2560, 1440
    g.target = g.ctx.simple_framebuffer((g.W, g.H), components=3)
    g.batches = [[], [], []]
    g.box(g.I, (0, 0, -2), (6, 5, 0.1), "244453")
    bust(g.mat(-0.402, 1.375, 0, -0.145))
    bust(g.mat(0.402, 1.375, 0, 0.796))
    frame = g.capture([0, 1.365, 2.7], [0, 1.318, 0], 19.3)
    Image.fromarray(frame).resize((1280, 720), Image.Resampling.LANCZOS).save(
        OUT / "Wajah-OpenGL.png"
    )


if __name__ == "__main__":
    still()
