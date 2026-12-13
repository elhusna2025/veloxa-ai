"""3D performance for the two fictional characters in The First Order."""
from math import cos, pi, sin, sqrt
import numpy as np
import stage as g
from stage import mat, ball, limb, rod, box
from cinema import pitch
from performance import daughter, mother, pose, push, rise, pulse


def roll(angle):
    m = mat()
    m[:2, :2] = [[cos(angle), -sin(angle)], [sin(angle), cos(angle)]]
    return m


def cheek(x, y):
    return .207*sqrt(max(.01, 1-(x/.232)**2-(y/.265)**2))


def tear(m, x, u):
    if not 0 < u < 1:
        return
    distance = rise(u, .17, .80)
    def point(v):
        y = -.028 - .197*v
        xx = x*(1+.09*sin(pi*v)-.26*v)
        return np.array([xx, y, cheek(xx,y)+.002])
    for i in range(15):
        if distance > .0001:
            rod(m, point(distance*i/15), point(distance*(i+1)/15),
                .00165*(1-rise(u,.82,1)), '00EFFF')
    drop = point(distance)
    r = .0098*rise(u, 0, .12)
    fall = max(0., (u-.80)*4.9)
    drop[1] -= fall**2*.76
    ball(m, drop, (r,r*(1.18+.64*fall),r), '00FFFF')
    ball(m, drop+[-.003,.004,r*.94], (.0026,.0033,.0015), 'FFFFFF')


def eyes(m, role, p):
    for k in (-1, 1):
        eye = m@mat(k*role.eye_spacing,.002,.189,-k*.31)
        height = role.eye_height
        aperture = (1-p.shut)*(1-.15*max(0,p.smile)-.12*p.brow-.16*k*p.tremor)
        # Pack the aperture and gaze into the instance tint for eyes.glsl.
        if aperture > .02:
            ball(eye, (0,0,0), (.052,height,.032), '000000')
            g.batches[1][-1][-3:] = [-1-aperture, .265*p.gaze-.16*k, .238*p.vertical]
        def lid(u):
            y = (-.22+1.12*aperture)*sqrt(max(0,1-u*u))
            return (.052*u,height*y,.032*sqrt(max(0,1-u*u-y*y))+.001)
        for i in range(-9,9):
            limb(eye,lid(i/9),lid((i+1)/9),.0041,'301725')
        for i in range(2):
            limb(eye,lid(k*(.91-.1*i)),(k*(.061-.005*i),.004+i*.008,.007),.0027,'301725')
        def eyebrow(u):
            x = k*(role.eye_spacing + (u-.5)*.084)
            y = .081 + p.brow*(.024-u*.048)+.012*sin(pi*u)+.005*p.smile*(1+.45*k)
            return (x,y,cheek(x,y)+.003)
        for i in range(8):
            limb(m,eyebrow(i/8),eyebrow((i+1)/8),.009-.00054*i,role.bun)
        if role.glasses:
            def rim(v):
                return (.068*cos(pi*v/12),.066*sin(pi*v/12),.042)
            for i in range(24):
                rod(eye,rim(i),rim(i+1),.004,'693B2A')
    if role.glasses:
        rod(m,(-.026,0,.229),(.026,0,.229),.005,'93452C')


def face(m, role, p, t, memory, flower):
    m = m@np.diag((*role.head_scale,1))
    ball(m,(0,0,0),(.232,.265,.207),role.skin)
    ball(m,(0,.129,-.042),(.252,.19,.209),role.hair)
    ball(m,(-.102,.227,-.135),(.132,.129,.14),role.bun)
    for k in (-1,1):
        ball(m,(k*.211,.087,-.015),(.042,.123,.098),role.hair)
        ball(m,(k*.223,-.022,0),(.036,.05,.035),role.skin)
        ball(m,(k*.235,-.07,.014),(.014,.018,.014),'FFCB5B')
        sweep = m@roll(-k*.37)
        ball(sweep,(k*.087,.183,.086),(.133,.063,.068),role.hair)
        if role.glasses:
            ball(m@roll(-k*.32),(k*.119,.176,.116),(.071,.013,.031),'D9B99B')
    if role.pin:
        flower(m@mat(-.161,.15,.163,.51)@roll(.32),.54)
    ball(m,(0,-.043,.205),(.024,.022,.021),role.skin)
    eyes(m,role,p)
    def lip(u, bottom):
        x = u*(.052+.012*p.smile)
        y = -.111+p.smile*(.029*u*u+.004*u)+.0038*p.tremor*(1-u*u)
        if bottom:
            y -= .018*p.jaw*(1-u*u)
        return (x,y,cheek(x,y)+.002)
    for i in range(-9,9):
        u = i/9
        if p.jaw > .015 and i != -9:
            rod(m,lip(u,False),lip(u,True),.004,'4D1823')
        limb(m,lip(u,True),lip((i+1)/9,True),.0049,'9B413C')
        limb(m,lip(u,False),lip((i+1)/9,False),.0044,'54202B')
    if not memory:
        tear(m,-.098,(t-31.29)/7.05)
        tear(m,.092,(t-33.88)/8.42)


def arm(root, k, anchor, wrist, role, curl, angle):
    # Keep upper/forearm lengths constant. Solve in body space with an
    # outward elbow pole so the hand can remain planted on the parcel.
    a, b = np.array(anchor), np.array(wrist)
    delta = b-a
    axis = g.unit(delta)
    pole = np.array([.42,-.84,1.9] if role is mother and k<0 else [k*.72,-1.,-.18])
    bend = g.unit(pole-axis*np.dot(axis,pole))
    elbow = (a+b)/2 + bend*sqrt(.345**2 - np.dot(delta,delta)/4)
    limb(root,a,elbow,.070,role.shirt)
    limb(root,elbow,b,.045,role.skin)
    hand = root@mat(*b)@roll(k*angle)@pitch(-.24*curl)
    ball(hand,(0,.018,0),(.045,.058,.037),role.skin)
    for i in range(4):
        x = k*(i-1.5)*.018
        tip = .106-.006*(i-1)**2
        limb(hand,(x,.044,.004),(x,.075,.007),.011,role.skin)
        limb(hand,(x,.075,.007),(x-k*.004*curl,tip,.007-.021*curl),.010,role.skin)
    limb(hand,(-k*.026,.016,.015),(-k*.055,.057,.022),.016,role.skin)


def actor(t, who, photo, flower, scarf):
    elder = who is mother
    mem = photo or 21 <= t < 29
    p = pose(t,who,photo)
    if mem:
        x,y = (.03,1.785) if elder else (-.51,1.71)
        if not photo:
            x += (-1 if elder else 1)*.019*rise(t,23.4,25.64)
    else:
        x,y = -.41+.043*p.reach,1.735
    root = mat(x,y-1.735,0)
    torso = mat(0,1.,0,p.turn)@pitch(p.lean)@mat(0,-1.+p.breath,0)
    body = root@torso
    ball(body,(0,1.126,-.044),(.303,.411,.19),who.shirt)
    box(body,(0,1.124,.12),(.19,.179,.023),who.apron)
    for k in [-1,1]:
        rod(body,(k*.121,1.28,.14),(k*.104,1.51,-.03),.019,who.apron)
    rod(body,(0,1.37,0),(0,1.59,0),.088,who.skin)
    # Pivot near the neck, not the centre of the skull.
    head = body@mat(0,1.555,0,p.yaw-p.turn)@roll(p.tilt)@pitch(p.pitch)@mat(0,.18,0)
    face(head,who,p,t,mem,flower)
    if elder:
        scarf(body@mat(.108,1.374,.163,-.24))
    for k in (-1,1):
        a = (torso@np.array([k*.242,1.374+.013*p.hug,0,1]))[:3]
        if mem:
            v = 1 if photo else rise(t,21.7,24.6)
            if elder and k<0:
                wrist = (-.287,1.284+.031*v,.194)
            elif not elder and k<0:
                wrist = (-.328,1.12+.23*v,.29)
            else:
                wrist = (.306,1.102,.33)
            arm(root,k,a,wrist,who,.63,-.95 if elder and k<0 else 1.12)
        else:
            v = p.reach if k>0 else 0.
            h = p.hug if k>0 else pulse(t,33.54,37.11,45.98,48.94)
            # Carry the hand along an arc, then rest both hands over the heart.
            arc = sin(pi*h)
            target = (.019,1.309,.202) if k>0 else (-.093,1.224,.236)
            home = (k*.266,1.023,.385+.195*push(t))
            wrist = np.add(home, h*np.subtract(target,home))
            wrist += [v*.37,.294*v+.067*sin(pi*v)+.068*arc+.009*p.tremor*h,.055*arc-.062*v]
            arm(root,k,a,wrist,who,.74-.49*v, .39+.86*h-1.30*v)
