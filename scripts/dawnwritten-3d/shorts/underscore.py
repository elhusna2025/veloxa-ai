"""The daughter's bell interval returns in the mother's lower register."""
import numpy as np
from performance import order, absence, memory, grief, release, push


def intensity(t):
    # Leave the empty chair and the first breath back in the shop exposed.
    return (.92 + .08*order(t) - .61*absence(t) + .12*memory(t)
            + .16*grief(t) + .14*release(t) - .08*push(t))


def conduct(room, rate, add, clock, wind, env, hz, piano):
    duration = len(room)/rate
    times = np.arange(0, duration+.01, .01)
    gain = np.interp(np.arange(len(room))/rate, times, [intensity(t) for t in times])
    room *= gain[:, None]

    def cello(at, note, length, level, slide=0):
        t = clock(length)
        # Delayed vibrato and bow pressure. A small pitch approach at the
        # beginning of a slur keeps the line connected across notes.
        vib = .0037*np.sin(2*np.pi*(4.85*t+.063*np.sin(4*t)))*(1-np.exp(-3*t))
        phase = np.cumsum(2*np.pi*hz(note)/rate*(1+vib+slide*np.exp(-t*18)))
        tone = np.zeros_like(t)
        for k, weight in enumerate((.74,.59,.52,.36,.14,.12,.085,.041,.034,.025),1):
            tone += weight*np.sin(phase*k+.21*k*k)
        tone += .026*wind(len(t),440,3100)
        swell = env(t,length,.18,.35)*(.48+.52*np.sin(np.pi*t/length))
        add(at,level*tone*swell,-.23)

    # The high phrase only has an answer in the memory, and once she smiles.
    cello(memory.start+.32, 57, 1.72, .037)
    cello(memory.start+1.78, 62, 1.64, .044, -.02)
    cello(memory.start+3.19, 66, 1.48, .037, -.014)
    cello(memory.start+4.46, 64, 1.61, .041)
    cello(memory.start+5.82, 62, 2.54, .033)
    cello(grief.start+1.86, 47, 3.62, .043)
    cello(grief.peak-1.56, 50, 1.87, .047, -.012)
    cello(grief.peak-.06, 55, 2.27, .049, -.02)
    cello(grief.hold-.34, 54, 1.94, .046)
    cello(release.start-.03, 52, 3.12, .035)
    cello(release.peak-2.65, 57, 2.93, .038)
    cello(release.peak-.08, 62, 2.61, .047, -.015)
    cello(release.peak+2.16, 61, 1.66, .034)
    cello(release.peak+3.51, 59, 2.39, .032)
    cello(push.peak-2.05, 57, 2.95, .035)
    cello(push.peak+.55, 50, 4.81, .043)
    # The little two-note chime from order number one, now on felt piano.
    piano(push.peak+1.59,81,.045,3.37)
    piano(push.peak+2.55,86,.032,3.65)


def foley(audio, add, clock, wind, env):
    # Close, irregular staggered breaths followed by a single release.
    for at, length, level in ((34.12,.58,.012), (35.27,.42,.009), (37.58,1.84,.014),
                              (41.41,1.31,.008), (43.12,1.65,.009)):
        t = clock(length)
        air = wind(len(t), 620, 1380)*.68 + wind(len(t), 1850, 4900)*.29
        add(at, level*air*env(t,length,.33*length,.57*length),.05,audio)
    for at in (grief.start+.64, 31.12, 32.26, 33.38, 34.43, 35.45, 36.44, 37.54, 38.78):
        for offset, volume in ((0,.033),(.211,.016)):
            t = clock(.36)
            pulse = np.sin(2*np.pi*(83*t-47*t*t)) * np.exp(-t*15)
            add(at+offset, volume*grief(at)*pulse*env(t,.36,.014,.07),0,audio)
