"""Fictional merchant. A reusable acting and camera study, no real likenesses."""
from math import pi, cos, sin
from random import Random
import numpy as np
import stage as g
from stage import box, ball, rod, mat, I, ease, milk
from cinema import pitch, face, reach, dusk
from cast import Cast, Character

dusk()
wood, dark, teal, amber = "9A4F33", "241929", "095051", "FFDB63"


def stall(t):
    box(I,(0,-.1,0),(20,.1,20),"344759")
    box(I,(0,2,-6),(20,5,.1),"0A1F31")
    for j in range(-9,10):
        x = j*.57
        for k in range(4):
            box(I,(x,1+k*.55,-5.78),(.11,.16,.03),amber if (j+k*3)%7<2 else teal)
    for k in (-1,1):
        box(I,(k*1.56,1.38,0),(.054,1.38,.064),wood)
    box(I,(0,2.67,0),(1.75,.044,1.1),teal)
    box(I,(0,.48,.48),(1.57,.45,.33),teal)
    for k in range(-9,10):
        x = k*.168
        box(I,(x,.48,.821),(.077,.44,.014),"154243")
        box(I,(x,2.55,1.06),(.084,.142,.02),milk if k%2 else "AF4330")
    box(I,(0,.945,.48),(1.64,.034,.39),wood)
    for j in (-1,1):
        m=mat(j*.93,2.67,.56)@pitch(.04*sin(t+j))
        rod(m,(0,0,0),(0,-.31,0),.009,dark)
        ball(m,(0,-.37,0),(.173,.08,.173),"CA6236")
        ball(m,(0,-.424,0),(.109,.072,.109),amber)
    for j in range(5):
        x=1.16-j*.11
        rod(I,(x,.98,.29),(x,1.18,.29),.048,"BB5435" if j%2 else "E6AD66")
        rod(I,(x,1.18,.29),(x,1.21,.29),.041,milk)
    for j in range(5):
        box(I,(-1.21,.994+j*.069,.46),(.238,.033,.213),"D47B44")
        box(I,(-1.21,1.021+j*.069,.46),(.243,.009,.218),milk)
    # Stable per-drop offsets; keep the foreground under the awning dry.
    rand=Random(20)
    for _ in range(195):
        x,y,z=rand.uniform(-4,4),(rand.random()*4-t*4.7)%4,rand.uniform(-4,-1.29)
        rod(I,(x,y,z),(x-.012,y+.099,z),.002,"638C9E")


def griddle(t):
    m=mat(-.27,.98,.49)
    for y,r,h,color in [(0,.326,.063,dark),(.062,.281,.042,"AB4E1F"),(.103,.27,.007,"EDA242")]:
        rod(m,(0,y,0),(0,y+h,0),r,color)
    rod(m,(-.30,.03,0),(-.61,.03,.12),.03,dark)
    for j in range(62):
        r=.24*((j+1)/62)**.5
        x,z=r*cos(j*2.4),r*sin(j*2.4)
        box(m@mat(x,.114,z,j), (0,0,0),(.014,.006,.006),milk if j%3 else "572624")
    for j in range(13):
        u=(t*.52+j*.227)%1
        r=.003+.013*sin(u*pi)
        ball(m,(.16*sin(13*j+u)+.035*sin(t+u*7),.119+.26*u,.126*cos(j)),(r,r*.56,r),"FFDE9F")


cast = Cast()
seller = cast.register("merchant", Character(
    skin="CC8052", shirt="D66234", hair="301F2B", bun=dark, apron=teal,
))


def merchant(t,hope,hand):
    skin,shirt=seller.skin,seller.shirt
    breath=.009*sin(2.55*t)
    ball(I,(0,1.126+breath,-.044),(.303,.411,.19),shirt)
    box(I,(0,1.124,.12),(.19,.179,.023),seller.apron)
    for side in [-1,1]:
        rod(I,(side*.121,1.28,.14),(side*.104,1.51,-.03),.019,seller.apron)
    rod(I,(0,1.37,0),(0,1.59,0),.088,skin)
    head=mat(0,1.735+breath,0,.34+.18*hope)@pitch(.36-.44*hope+.021*sin(t*3))
    head=head@np.diag([*seller.head_scale,1.])
    if seller.bun:
        ball(head,(-.1,.233,-.134),(.124,.12,.133),seller.bun)
    face(head,t,1.42*hope-.48,-.38-.37*hope,.84-hope,skin,seller.hair)
    reach(I,(-.242,1.381+breath,0),hand,.343,shirt,skin)
    reach(I,(.242,1.381+breath,0),(.383,1.036,.292),.317,shirt,skin)


def cook(u):
    t=13*u
    stall(t)
    griddle(t)
    x=-.42+.124*sin(t*1.75)
    y=1.36+.048*sin(t*3.5)
    merchant(t,.15, (x,y,.389))
    rod(I,(x,y,.389),(x+.09,1.14,.5),.014,wood)
    box(I,(x+.09,1.131,.5),(.054,.01,.043),milk)
    if u < .39:
        return [-.82+u*1.6,1.56,.992],[-.27,1.127,.49],39
    return [.83-1.37*ease((u-.39)/.61),1.68,2.36],[0,1.48,.11],36


def order(u):
    t=11*u
    stall(t)
    griddle(t)
    v=ease((u-.37)*2.4)
    lift=ease((u-.31)*3)
    hand=(-.363,1.065+lift*.46,.423-.118*lift)
    merchant(t,v,hand)
    m=mat(*hand,-.45)@pitch(.54-.23*lift)
    box(m,(.065,.04,0),(.066,.127,.014),dark)
    box(m,(.065,.04,-.016),(.055,.113,.004),amber if u>.31 else teal)
    ball(m,(.1,.126,.015),(.014,.014,.004),"4A7582")
    rod(m,(.064,.075,.016),(.064,.078,.016),.009,amber if u>.31 else teal)
    if u<.32:
        return [-1.35+u,1.62,3.35],[0,1.37,0],45
    return [-.79+.50*v,1.79,1.5-.34*v],[-.08,1.668,.05],35


def delivery(u):
    t=13*u
    stall(t)
    griddle(t)
    merchant(t,.91,(-.4,1.57+.047*sin(t*3),.27))
    x=-.76+8.5*ease(u)
    m=mat(x,0,2.04)
    g.bike(m,x)
    g.rider(m,t,turn=.19*(1-u))
    box(m,(-.78,1,0),(.222,.234,.216),teal)
    box(m,(-.78,1.218,0),(.227,.031,.221),milk)
    for k in range(1,6):
        box(I,(k*2.8,1.84,-2),(1.32,1.83,1.34),teal)
        for j in (-1,0,1):
            box(I,(k*2.8+j*.73,2,-.647),(.21,.394,.023),amber if j%2 else dark)
        box(I,(k*2.8,.004,3.32),(.66,.003,.035),milk)
        rod(I,(k*2.8,0,.72),(k*2.8,2.71,.72),.03,dark)
        rod(I,(k*2.8,2.71,.72),(k*2.8,2.71,1.44),.03,dark)
        ball(I,(k*2.8,2.66,1.44),(.114,.069,.114),amber)
    return [x+.93+u,1.22+3.8*u*u,5.45+1.47*u],[x,.94,1.92],37+u*8
