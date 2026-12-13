import numpy as np
import scipy.signal as sig
import wave
import os
performance = os.environ.get("DW_ACTING") == "1"
from math import pi
rng=np.random.default_rng(580)
R=44100
size=R*59
audio=np.zeros((size,2))
room=audio.copy()
def hz(n):
 return 440*2**((n-69)/12)
def clock(d):return np.arange(round(d*R))/R
def add(start,x,pan=0,buf=room):
 a=round(start*R);b=min(size,a+len(x))
 if a>=size:return
 buf[a:b,0]+=x[:b-a]*(1-pan)**.5
 buf[a:b,1]+=x[:b-a]*(1+pan)**.5
def env(t,length,attack,release):
 return np.minimum(1,t/attack).clip(0)*np.minimum(1,(length-t)/release).clip(0)
def wind(n,lo,hi):
 x=sig.sosfilt(sig.butter(2,[lo,hi],btype='bandpass',fs=R,output='sos'),rng.normal(size=n))
 return x/np.std(x)
def piano(start,n,vol,d=4.4):
 f=hz(n);t=clock(d)
 x=np.zeros_like(t)
 for j,a in enumerate([1,.41,.18,.11,.041,.019,.009],1):
  detune=1+.000052*j*j
  w=2*pi*j*detune*f*t
  x+=a*(.55*np.sin(w)+.28*np.sin(w*1.00133)+.17*np.sin(w*.99857))*np.exp(-t*(.46+.13*j+f/940))
 x+=wind(len(t),290,3400)*.042*np.exp(-t*62)
 add(start,vol*x*env(t,d,.007,.48),(n-61)*.012)
def bow(at,n,vol,d,pan):
 t=clock(d)
 x=np.zeros_like(t)
 for k in range(5):
  f=hz(n)*rng.uniform(.994,1.006)
  ph=2*pi*f*t+.16*np.sin(2*pi*rng.uniform(4.7,5.31)*t+k)+k*2.37
  for j,a in enumerate([1,.39,.32,.13,.11,.082,.034,.029],1):
   x+=a*np.sin(ph*j)/3.1
 add(at,vol*x*np.sin(pi*t/d)**1.45,pan)
def phrase(start,notes,v=.12):
 for beat,n,gain in notes:piano(start+beat,n,gain*v)
def chord(start,notes,v=.043,d=5.5):
 for i,n in enumerate(notes):bow(start+i*.044,n,v*(1-.14*i),d,[-.25,.27,-.48,.55][i])
def chime(t,n,vol):
 x=clock(2.45);f=hz(n)
 a=np.sin(x*2*pi*f)+.33*np.sin(x*2*pi*f*2.012)+.111*np.sin(x*2*pi*f*4.95)
 add(t,a*vol*np.exp(-x*3.36)*env(x,2.45,.004,.3),-.15)
def motif(t,s=1,v=.16):
 for off,n,h in [(0,69,1),(.69,74,.8),(1.18,78,.72),(2.64,76,.68),(3.37,74,.74)]:
  piano(t+off*s,n,v*h)
chime(2.16,81,.142);chime(2.34,86,.134)
motif(3.05)
phrase(2.98,[(0,50,.73),(.65,57,.64),(1.2,62,.45),(2.69,54,.7),(3.43,61,.44),(4.55,43,.75),(5.2,50,.44),(6.2,71,.68),(6.88,69,.38)])
chord(3.15,[50,57,66],.048,6.21)
chord(6.28,[43,59,62],.036,4.6)
# Recognition. Let the empty place breathe.
piano(13.51,66,.058)
phrase(16.16,[(0,47,.7),(.19,54,.48),(.68,62,.45),(1.4,69,.54),(2.14,71,.75),(3.18,73,.53)])
chord(15.65,[47,54,62,66],.038,5.9)
motif(20.93,.93,.158)
phrase(20.92,[(0,50,.83),(.49,57,.65),(1.07,62,.47),(1.7,66,.4),(2.46,45,.7),(2.98,57,.52),(3.5,61,.57),(4.25,43,.8),(4.8,50,.61),(5.39,59,.54),(6.25,71,.7),(7.11,69,.59)])
chord(19.96,[50,57,66,69],.054,5.3)
chord(23.1,[43,55,62,71],.065,5.96)
bow(22.0,78,.017,4.1,.35)
bow(24.3,76,.018,4.6,.31)
# A suspended note, and then the theme displaced into minor.
piano(31.05,47,.153,6.4)
phrase(31.16,[(.07,54,.51),(.7,59,.58),(1.19,62,.79),(2.65,61,.6),(3.36,59,.7),(4.58,43,.9),(5.3,50,.62),(5.95,59,.56),(6.77,66,.76),(7.81,64,.54)],.18)
chord(31.54,[47,54,62,66],.057,6.92)
chord(34.78,[43,55,59,66],.071,7.13)
bow(35.1,71,.027,5.48,.24)
chord(38.4,[45,52,57,64],.062,6.06)
phrase(39.32,[(0,45,.84),(.89,52,.56),(1.59,57,.62),(2.24,64,.76),(3.3,66,.52),(4.42,69,.62)],.14)
motif(44.67,1.03,.154)
phrase(44.66,[(0,50,.97),(.66,57,.56),(1.34,62,.61),(1.93,66,.54),(2.72,45,.58),(3.4,57,.61),(4.52,43,.71),(5.22,50,.47),(5.96,59,.51),(6.72,71,.78),(7.89,69,.46)],.14)
chord(42.68,[50,57,62,66],.055,6.9)
chord(47.53,[43,50,59,62],.051,6.61)
chord(51.32,[38,57,62,66],.037,6.52)
phrase(53.21,[(0,50,.72),(.09,57,.44),(.27,66,.54),(.75,69,.53),(1.75,74,.66)],.135)
if performance:
 from underscore import conduct, foley
 conduct(room,R,add,clock,wind,env,hz,piano)
# Room reflections in stereo
t=clock(3.58)
for side in (0,1):
 ir=wind(len(t),180,4300)*np.exp(-t*2.24)*env(t,3.58,.032,.1)
 ir=ir/np.linalg.norm(ir)*.375
 ir[int((.112+side*.035)*R)]+=.15
 audio[:,side]=room[:,side]+sig.fftconvolve(room[:,side],ir)[:size]
t=clock(59)
def curve(points):return np.interp(t,*zip(*points))
audio*=curve([(0,1),(28.52,1),(29.51,.02),(30.62,.02),(31.01,1),(59,1)])[:,None]
rain=curve([(0,.82),(2,.75),(6,.51),(10,.73),(11.5,1.32),(15,1.1),(20.1,.7),(21,0),(28.87,0),(29.1,1.33),(31.5,.99),(38,.72),(51,.62),(56,.44),(59,0)])
for side in (0,1):
 audio[:,side]+=rain*(wind(size,120,1300)*.013+wind(size,1800,9200)*.0085+wind(size,50,200)*.006)
surface=rng.normal(size=50000)
for at in rng.uniform(0,58,2600):
 q=clock(.088)
 f=rng.uniform(840,5600)
 k=rng.integers(42000)
 noise=surface[k:k+len(q)]
 x=(.46*noise+.32*surface[k+1:k+1+len(q)]+.29*np.sin(2*pi*f*q))*np.exp(-q*rng.uniform(106,235))
 add(at,x*rng.uniform(.009,.043)*rain[int(R*at)],rng.uniform(-1,1),audio)
for at in [1.07,11.61,14.06,29.67,39.77,52.32]:
 q=clock(.3)
 add(at,.022*np.sin(2*pi*(670+1700*q)*q)*np.exp(-q*51),rng.uniform(-.8,.8),audio)
for at in [2.13,2.32]:
 q=clock(.142)
 add(at,.074*np.sin(2*pi*q*128)*env(q,.142,.02,.06),-.35,audio)
# Soft cloth, a wooden chair creaking, a cardboard box sliding forward
for at,d,v in [(8.3,.72,.021),(12.9,1,.015),(24.03,1.9,.017),(33.7,1.26,.016),(49.4,2.9,.029)]:
 q=clock(d)
 add(at,v*wind(len(q),195,1200)*env(q,d,d*.37,d*.49),.22,audio)
q=clock(1.11)
add(11.23,.032*np.sin(2*pi*(q*322+q*q*17)+.58*np.sin(q*32))*env(q,1.11,.27,.7),.5,audio)
q=clock(.45)
add(52.24,.076*np.sin(2*pi*146*q)*np.exp(-q*23),-.22,audio)
if performance:
 foley(audio,add,clock,wind,env)
 # Gentle saturation catches the combined piano and string transients.
 audio = .71*np.tanh(audio/.71)
audio*=env(t,59,.54,2.34)[:,None]
print('peak/rms',abs(audio).max(),np.mean(audio**2)**.5)
with wave.open('rain.wav','wb') as w:
 w.setparams((2,2,R,0,'NONE',''))
 w.writeframes(np.int16(29300*audio/np.max(abs(audio))).tobytes())
