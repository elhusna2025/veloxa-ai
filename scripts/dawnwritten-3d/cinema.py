"""Optional tools for a hand-directed Dawnwritten storyboard in its own process."""
from math import cos, sin, pi
import numpy as np
import stage as g


def dusk():
    """Select warm practical lighting, cool window fill and night haze."""
    fragment = """#version 330
    in vec3 N,C,P;
    in vec4 S;
    uniform sampler2D sh;
    uniform vec3 eye;
    out vec4 outColor;
    void main() {
        vec3 n=normalize(N), v=normalize(eye-P);
        vec3 q=S.xyz*.5+.5;
        float shade=0.;
        for(int x=-1;x<=1;x++) for(int y=-1;y<=1;y++)
            shade+=step(q.z-.0015,texture(sh,q.xy+vec2(x,y)/2048.).r)/9.;
        vec3 rim=normalize(vec3(-.65,1.,-.42));
        vec3 light=vec3(-.68,2.39,.81)-P;
        vec3 l=normalize(light);
        float fill=max(dot(n,l),0.)*4.2/(.95+dot(light,light));
        vec3 c=pow(C,vec3(2.2))*(vec3(.23,.3,.42)*(.84+.32*n.y)
               +vec3(1.55,.89,.44)*fill+vec3(.23,.65,.95)*shade*max(dot(n,rim),0.));
        c+=vec3(1.,.59,.23)*fill*.31*pow(max(dot(n,normalize(v+l)),0.),32.);
        c+=vec3(.15,.46,.65)*pow(1.-max(dot(v,n),0.),3.)*shade*max(dot(n,rim),0.);
        if(C.r>.99 && C.g>.76 && C.b<.52) c+=vec3(1.9,1.,.33);
        c=mix(c,vec3(.019,.055,.093),smoothstep(2.,12.,length(P-eye))*.95);
        vec2 uv=gl_FragCoord.xy/vec2(1280.,720.)-.5;
        c*=1.-.98*dot(uv,uv);
        outColor=vec4(pow(max(c/(.88+.42*c),vec3(0)),vec3(.4545)),1.);
    }"""
    g.prog = g.ctx.program(vertex_shader=g.vert, fragment_shader=fragment)
    g.vaos[1] = [g.vao(g.prog, i) for i in range(3)]


def pitch(angle):
    m = g.mat()
    m[1:3, 1:3] = [[cos(angle), -sin(angle)], [sin(angle), cos(angle)]]
    return m


def face(m, t, smile, gaze, brow, skin="CB784B", hair="301F2B"):
    """Local +Z is forward. Smile, gaze and brow are signed controls in [-1,1]."""
    g.ball(m,(0,0,0),(.232,.265,.207),skin)
    g.ball(m,(0,.119,-.042),(.247,.188,.208),hair)
    g.ball(m,(0,-.039,.207),(.026,.024,.023),skin)
    blink = max(.045, min(1, abs((t+.32)%3.45-.8)*11))
    for side in (-1,1):
        x = side*.091
        g.ball(m,(side*.224,-.022,0),(.035,.05,.033),skin)
        g.ball(m,(x,.004,.19),(.036,.046*blink,.018),"FFE6BA")
        g.ball(m,(x+.012*gaze,.003,.202),(.021,.032*blink,.014),"211925")
        g.ball(m,(x+.012*gaze-.005,.015*blink,.216),(.006,.008*blink,.004),"FFFDF3")
        g.limb(m,(side*.048,.079+brow*.017,.198),
               (side*.13,.08-brow*.014,.164),.011,hair)
    for k in range(-4,4):
        def lip(j):
            return (j*.016,-.109+smile*.028*(j/4)**2,.192-.00058*j*j)
        g.limb(m,lip(k),lip(k+1),.006,"712F28")


def reach(m, shoulder, hand, length, sleeve, skin):
    """Equal-length arm segments with a downward/outward elbow pole."""
    a, b = np.array(shoulder), np.array(hand)
    axis = g.unit(b-a)
    pole = np.array([np.sign(a[0])*.46,-1.,-.25])
    bend = g.unit(pole-axis*np.dot(axis,pole))
    span = length**2 - np.dot(b-a,b-a)/4
    if span < 0:
        raise ValueError("Hand target out of reach")
    elbow = (a+b)/2 + bend*np.sqrt(span)
    g.limb(m,shoulder,elbow,.072,sleeve)
    g.limb(m,elbow,hand,.047,skin)
    g.ball(m,hand,(.058,.046,.063),skin)
