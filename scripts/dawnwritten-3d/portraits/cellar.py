"""One landscape still. Same casting and geometry as portrait.py."""

from portrait import g, OUT, bust, frag, vert, Image, np
from math import pi, sin, cos
import random

rng = random.Random(170)
g.W, g.H = 2560, 1440
tex = g.ctx.texture((g.W, g.H), 3)
depth = g.ctx.depth_texture(tex.size)
depth.compare_func = ""
g.target = g.ctx.framebuffer([tex], depth)
g.batches = [[], [], []]
frag = frag.replace("if(P.z < -1.3)", "if(false)").replace(
    "frag=vec4(pow(max(col/",
    """
 if(C.r>.998 && C.g<.76) col=vec3(5.,2.1,.54);
 if(P.z<-.6) col*=vec3(.74,.55,.48);
 if(P.z>-.5) col+=pow(C,vec3(2.2))*(vec3(1.,.48,.19)*.86*max(.0,dot(n,normalize(vec3(.76,.44,-.56)))) + vec3(.19,.084,.05));
 frag=vec4(pow(max(col/""",
)
g.prog = g.ctx.program(vertex_shader=vert, fragment_shader=frag)
g.vaos[1] = [g.vao(g.prog, i) for i in range(3)]


def bottle(m, glass, cap):
    g.rod(m, (0, 0, 0), (0, 0.265, 0), 0.057, glass)
    g.ball(m, (0, 0.262, 0), (0.057, 0.065, 0.057), glass)
    g.rod(m, (0, 0.302, 0), (0, 0.409, 0), 0.021, glass)
    g.rod(m, (0, 0.367, 0), (0, 0.426, 0), 0.0225, cap)
    g.rod(m, (0, 0.414, 0), (0, 0.425, 0), 0.025, cap)
    g.rod(m, (0, 0.061, 0), (0, 0.186, 0), 0.058, "E2C8A0")
    g.rod(m, (0, 0.067, 0), (0, 0.072, 0), 0.059, cap)
    g.ball(m, (0, 0.146, 0.058), (0.019, 0.022, 0.001), cap)


g.box(g.I, (0, 1.3, -3), (5, 3, 0.10), "422623")
for j in range(5):
    y = 0.055 + 0.57 * j
    g.box(g.I, (0, y, -1.85), (4, 0.031, 0.29), "90542D")
    for i in range(-18, 18):
        if rng.random() < 0.17:
            continue
        bottle(
            g.mat(i * 0.182, y + 0.035, -1.82),
            rng.choice(["223D30", "31352A", "181A2D"]),
            rng.choice(["952438", "C18A55", "632131"]),
        )
for j in range(-2, 3):
    g.box(g.I, (j * 0.83, 1.45, -1.59), (0.035, 1.6, 0.072), "582E26")
for i in range(6):
    x = -1.5 + i * 0.59
    y = rng.uniform(1.52, 1.98)
    g.rod(g.I, (x, 2.55, -1.29), (x, y, -1.29), 0.005, "643819")
    g.ball(g.I, (x, y, -1.29), (0.042, 0.066, 0.042), "FFAC36")
    g.ball(g.I, (x, y + 0.067, -1.29), (0.099, 0.053, 0.099), "B27E44")
g.box(g.I, (0, 0.825, 0.38), (2, 0.048, 0.35), "7B442A")
for i in range(3):
    bottle(
        g.mat(-0.72 + i * 0.155, 0.873, 0.3 + i * 0.089),
        ["0A2F29", "222632", "18392D"][i],
        ["8B2531", "BD8754", "932D42"][i],
    )
bust(g.mat(0.291, 1.36, 0, 0.53))
g.capture([0, 1.295, 2.84], [0, 1.286, 0], 21.5)
lens = g.ctx.program(
    vertex_shader="""#version 330
out vec2 uv; void main(){uv=vec2((gl_VertexID<<1)&2,gl_VertexID&2); gl_Position=vec4(2.*uv-1.,0.,1.);}""",
    fragment_shader="""#version 330
uniform sampler2D img,dep;
in vec2 uv;out vec4 color;
void main(){
 float d=.05/(1.0005-texture(dep,uv).x);
 float radius=clamp((abs(d-2.71)-.24)*.008,0.,.019);
 vec3 c=texture(img,uv).rgb;
 if(radius>.00005){
   float sum=1.;
   for(int j=0;j<55;j++){
     float a=float(j)*2.39996;
     vec2 p=uv+vec2(.5625*cos(a),sin(a))*sqrt(float(j)/55.)*radius;
     vec3 s=texture(img,p).rgb;
     float k=1.+11.*smoothstep(.65,.92,s.r);
     c+=k*s;sum+=k;
   }
   c/=sum;
 }
 c*=1.-.74*dot(uv-.5,uv-.5);
 color=vec4(c,1.);
}""",
)
final = g.ctx.simple_framebuffer(tex.size, components=3)
final.use()
g.ctx.disable(g.gl.DEPTH_TEST)
tex.use(0)
depth.use(1)
lens["img"].value = 0
lens["dep"].value = 1
g.ctx.vertex_array(lens, []).render(vertices=3)
a = np.frombuffer(final.read(alignment=1), np.uint8).reshape(g.H, g.W, 3)[::-1]
Image.fromarray(a).resize((1280, 720), Image.Resampling.LANCZOS).save(
    OUT / "Cellar-OpenGL.png"
)
