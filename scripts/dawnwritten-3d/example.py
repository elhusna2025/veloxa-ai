"""Three independent shots for a fictional bicycle shop story."""
from math import pi
import stage as g
from film import room, desk, employee, computer


def repair(u):
    room("shop")
    g.bike(g.I, 0)
    # Lower a spare wheel onto the workbench.
    m = g.mat(-.55, 1.6-.49*g.ease(u), .72)
    desk(g.mat(-.55, 0, .72))
    for j in range(32):
        a = j*pi/16
        b = a+pi/16
        p = (.27*g.cos(a), .27*g.sin(a), 0)
        g.rod(m, p, (.27*g.cos(b), .27*g.sin(b), 0), .028, g.black)
        if j%2 == 0:
            g.rod(m, (0,0,0), p, .008, g.navy)
    return [1.2-u,1.6,3], [-.44,1.14,.7], 36


def order(u):
    room("office")
    desk(g.I)
    employee(g.mat(0,0,-.65), u*4, g.navy, call=True)
    computer(g.I, u*5)
    return [1.6-u*.5,1.7,1.2], [0,1.16,-.36], 36


def departure(u):
    g.batches = [a.copy() for a in g.static]
    g.rider(g.mat(-1.8+3.6*u,0,0), u*3, walking=True, phase=13*u, wave=g.ease(u*3))
    return [1+u,1.32,3.6], [-1.5+3*u,1,0], 36


shots = [
    ("The spare wheel arrived first.", "lower wheel onto bench", repair),
    ("She called their first customer.", "confirm order by phone", order),
    ("He waved from the street.", "walk and wave", departure),
]
