"""Deterministic acting curves. Sample by story time, never by frame count."""
from dataclasses import dataclass
from math import pi, sin
from cast import Cast, Character


@dataclass(frozen=True)
class Performer(Character):
    eye_spacing: float = .09
    eye_height: float = .057
    glasses: bool = False
    pin: bool = False


cast = Cast()
daughter = cast.register('daughter', Performer(
    'CC8052', 'D66234', '301F2B', '241929', '095051', pin=True))
mother = cast.register('mother', Performer(
    'BA6B45', '603351', '976868', '6A5053', '702735',
    (1.045, .984, 1.), .094, .050, True))


def rise(t, start, end):
    u = min(1., max(0., (t - start) / (end - start)))
    return u**3 * (10 + u * (6*u - 15))


def pulse(t, start, peak, hold, end):
    return rise(t, start, peak) * (1 - rise(t, hold, end))


def blink(t, beats):
    # Closing is faster than opening. Each role has its own performance.
    return max((pulse(t, b, b+.081, b+.112, b+.262) for b in beats), default=0.)


@dataclass(frozen=True)
class Beat:
    # One envelope controls the visual accent and its musical response.
    start: float
    peak: float
    hold: float
    end: float

    def __call__(self, t):
        return pulse(t, self.start, self.peak, self.hold, self.end)


order = Beat(2.16, 5.6, 9.12, 11.45)
absence = Beat(9.68, 11.51, 14.3, 16.85)
memory = Beat(20.5, 21.64, 28.40, 29.24)
grief = Beat(29.24, 35.9, 38.1, 44.9)
release = Beat(39.35, 44.68, 53, 58.7)
push = Beat(49.4, 52.4, 60, 61)


@dataclass(frozen=True)
class Pose:
    gaze: float
    vertical: float
    shut: float
    smile: float
    brow: float
    jaw: float
    tilt: float
    pitch: float
    yaw: float
    breath: float
    lean: float
    turn: float
    reach: float = 0.
    hug: float = 0.
    tremor: float = 0.


def pose(t, role, photo=False):
    elder = role is mother
    if photo:
        return Pose(0, 0, 0, .79, .06, 0, .095 if elder else -.095,
                    .035, .12 if elder else -.12, 0, 0, 0)
    if 21 <= t < 29:
        side = 1 if elder else -1
        n = t - (0 if elder else .46)
        nestle = rise(n, 22.95, 25.78)
        laugh = pulse(n, 21.86, 22.57, 22.84, 23.67)
        return Pose(-side * (.87 - .59*nestle), (-.37 if elder else .39)*(1-nestle),
                    max(blink(n, (21.55,)), rise(n, 24.6, 25.17)),
                    .62 + .28*memory(t) + .10*laugh, .08, .52*laugh,
                    side*(.03+.135*nestle), .01 + .094*nestle + .064*laugh*sin(10*n),
                    side*(.61-.49*nestle), .006*sin(2.16*n)+.009*laugh,
                    .009*nestle, side*.13*(1-nestle))

    # Notice the phone, glance at the chair, reach out, then register the loss.
    joy = order(t)
    hurt = grief(t)
    calm = release(t)
    turn = rise(t, 7.24, 9.34) - rise(t, 16.2, 30.55)
    search = pulse(t, 8.13, 8.26, 8.66, 8.8)
    glance = pulse(t, 6.86, 7.11, 8.1, 9.56)
    look = -.58 + .51*rise(t, 4.1, 5.22) + glance - .27*search
    look += .73*pulse(t, 28., 29.2, 30.5, 30.72) - .54*pulse(t, 31.8, 32., 33.2, 33.39)
    look += .72*pulse(t, 41.26, 41.51, 45.04, 46.72) + .13*rise(t, 50., 52.)
    gaze_y = -.75 + .81*rise(t, 4.37, 5.07) - .28*search - .70*rise(t, 9.3, 10.07)
    gaze_y += .56*pulse(t, 30.49, 30.71, 31.72, 32.05) + .54*calm - .46*rise(t, 46.1, 47.1)
    close = max(blink(t, (1.11, 4.42, 7.24, 10.17, 29.89, 32.82, 33.16, 45.58, 50.11, 55.32)),
                pulse(t, 36.23, 36.72, 39.65, 41.19))
    catch = pulse(t, 34.12, 34.64, 34.83, 35.23) + .64*pulse(t, 35.27, 35.56, 35.67, 36.04)
    trembling = hurt * (.48+.52*catch) * sin(23.8*t + .4*sin(6*t))
    # A held breath through the close-up and a long, uneven exhale.
    breath = (.009*sin(t*1.67) + .003*sin(t*3.34-.8))*(1-.93*hurt)
    breath += .013*catch + .021*pulse(t, 33, 35.84, 37.01, 40.36) - .011*rise(t, 36.6, 39.2)
    breath += .012*calm + .011*pulse(t, 41.4, 42.82, 43.06, 45.53)
    hope = rise(t, 42.91, 46.61)
    smile = -.08 + .99*joy - .26*rise(t, 10, 11.4) - .26*hurt + .96*hope
    smile += .10*pulse(t, 43.2, 43.91, 44.06, 44.94)
    brow = .12 + .38*absence(t) + .33*rise(t, 27, 30) + .50*hurt - .32*calm
    jaw = .69*pulse(t, 5., 5.62, 6.14, 6.85) + .35*catch + .25*pulse(t, 37, 38, 39.1, 40.32)
    tilt = .04*sin(t*.89) - .115*hurt + .067*calm + .015*trembling
    pitch = .38 - .44*rise(t, 4.39, 5.88) + .20*rise(t, 9.8, 11.21) + .21*hurt
    pitch += .10*rise(t, 36.45, 38.42) - .25*calm + .24*rise(t, 46.3, 49.16)
    pitch += .034*pulse(t, 44.8, 45.27, 45.34, 46.03) + .012*sin(1.9*t)
    yaw = .21 - .25*rise(t, 4.36, 5.3) - .75*turn - .18*pulse(t, 41.57, 43.78, 45.12, 47.93)
    yaw += .093*pulse(t, 32, 32.61, 33.66, 36.6)
    lean = .032*hurt - .021*joy + .071*pulse(t, 48.74, 52.16, 52.43, 54.08)
    return Pose(look, gaze_y, close, smile, brow, jaw, tilt, pitch, yaw, breath, lean,
                -.25*rise(t, 7.69, 10.07)+.25*rise(t, 13.07, 17.6),
                pulse(t, 7.9, 9.92, 10.34, 14.29), pulse(t, 32.42, 36.61, 46.19, 49.32),
                trembling)
