import camera as c,stage as g
from stage import box,ball,rod,limb,mat,I,ease,sin,cos,pi
from cinema import pitch,reach
from cast import Character
if c.performance:
 import acting
from PIL import Image,ImageDraw
import numpy as np,sys,time,subprocess,random
from math import sqrt
from functools import lru_cache
from pathlib import Path
girl=Character("CC8052","D66234","301F2B","241929","095051")
mom=Character("BA6B45","603351","976868","6A5053","702735")
if c.performance:girl,mom=acting.daughter,acting.mother
gold,white,wood,dark,red,teal="FFCB5B","F9DCAA","93452C","251425","AF3238","105054"
def roll(a):
 m=mat();m[:2,:2]=[[cos(a),-sin(a)],[sin(a),cos(a)]];return m
def step(t,a,b):return ease((t-a)/(b-a))
def flower(m,r=1):
 for j in range(6):
  ball(m@roll(j*pi/3),(0,.031*r,0),(.019*r,.031*r,.014*r),"FFCB60")
 ball(m,(0,0,.014*r),(.024*r,.024*r,.013*r),"B26127")
def scarf(m):
 for i in range(2):
  box(m,(-.042+i*.084,-.087-i*.029,0),(.047,.147,.023),red)
  for j in range(2):box(m,(-.042+i*.084,-.186-i*.029-j*.017,.024),(.047,.005,.002),"E39847")
 flower(m@mat(0,0,.024))
def tear(m,x,v):
 if v<=0 or v>=1:return
 progress=step(v,.19,.87)
 def onface(p):
  y=-.046-.19*p
  xx=x*(1.+.14*sin(p*pi)-.28*p+.026*sin(8*p))
  z=.207*sqrt(max(.01,1-(xx/.232)**2-(y/.265)**2))
  return np.array([xx,y,z+.003])
 strength=step(v,0,.16)*(1-step(v,.87,1))
 # A liquid trail follows the cheek, thinning as the drop falls.
 for j in range(15):
  a=progress*j/15;b=progress*(j+1)/15
  if b-a>.00001:rod(m,onface(a),onface(b),.00245*strength,"00EFFF")
 pt=onface(progress)
 drop=step(v,.79,.9)
 pt[1]-=drop*drop*.38
 r=.011*step(v,0,.12)
 ball(m,pt,(r,r*(1.18+.64*drop),r),"00FFFF")
 ball(m,pt+[-.004,.005,r*.94],(.003,.004,.002),"FFFFFF")
def face(m,t,look,smile,pain,closed,who,mem):
 elder=who==mom
 ball(m,(0,0,0),(.232,.265,.207),who.skin)
 ball(m,(0,.129,-.042),(.252,.19,.209),who.hair)
 ball(m,(-.102,.227,-.135),(.132,.129,.14),who.bun)
 for k in [-1,1]:
  ball(m,(k*.211,.087,-.015),(.042,.123,.098),who.hair)
  ball(m,(k*.223,-.022,0),(.036,.05,.035),who.skin)
  ball(m,(k*.235,-.07,.014),(.014,.018,.014),gold)
  ball(m@roll(-k*.37),(k*.087,.183,.086),(.133,.063,.068),who.hair)
  if elder:ball(m@roll(-k*.32),(k*.119,.176,.116),(.071,.013,.031),"D9B99B")
 ball(m,(0,-.043,.205),(.024,.022,.021),who.skin)
 blink=min(1,abs((t+(.21 if elder else .63))%4.28-1.76)*10)*(1-closed)
 for k in [-1,1]:
  eye=m@mat(k*.09,.002,.189,-k*.31)
  b=max(.003,blink)
  if b>.1:ball(eye,(0,0,0),(.049,.058*b,.022),"FFEAD1")
  off=.012*look;h=-.006*pain
  if b>.1:ball(eye,(off,h*b,.011),(.036,.052*b,.022),"51252A")
  if b>.1:ball(eye,(off,h*b+.006*b,.017),(.031,.044*b,.018),"1D1621")
  if b>.16:
   ball(eye,(off-.011,.018*b,.034),(.009,.011*b,.004),"FFFFFF")
   ball(eye,(off+.012,-.015*b,.034),(.004,.005*b,.002),"FFF4CC")
  def lid(v):return (v*.049,(.058*b-.012)*sqrt(max(0,1-v*v))-.004,.017-.014*v*v)
  for i in range(-8,8):limb(eye,lid(i/8),lid((i+1)/8),.0045,dark)
  for j in range(2):limb(eye,lid(k*(1-j*.19)),(k*(.06-.006*j),.006+j*.008,.004),.003,dark)
  for j in range(4):
   def brow(v):return (k*(v-.5)*.082,.082+pain*(.024-v*.047)+.009*sin(pi*v)+.008*smile,-.014)
   limb(eye,brow(j/4),brow((j+1)/4),.009,who.bun)
  if elder:
   for j in range(24):
    def rim(v):return (.068*cos(pi*v/12),.066*sin(pi*v/12),.042)
    rod(eye,rim(j),rim(j+1),.004,"693B2A")
 if elder:rod(m,(-.022,0,.229),(.022,0,.229),.005,wood)
 for j in range(-6,6):
  def lip(k):
   x=.010*k;y=-.111+smile*.032*(k/6)**2+.0027*pain*sin(t*14+k*.43)
   return (x,y,.207*sqrt(1-(x/.232)**2-(y/.265)**2)+.002)
  limb(m,lip(j),lip(j+1),.006,"69252D")
 if not mem:
  tear(m,-.098,(t-30.8)/8.3);tear(m,.092,(t-33.4)/9.5)
def actor(t,who=girl,photo=False):
 if c.performance:return acting.actor(t,who,photo,flower,scarf)
 elder=who==mom;mem=photo or 21<=t<29
 if mem:
  x=.03 if elder else -.51
  y=1.785 if elder else 1.71
  yaw=.24 if elder else -.22
  if not photo:yaw+=(-1 if not elder else 1)*.37*(1-step(t,24,28))
  nod=.08*sin(t*4) if not photo else .02
  rollz=(.06+.095*step(t,22,25))*(1 if elder else -1)
  smile=.92;look=0;pain=0;closed=0
  if not photo:closed=1.0*step(t,24.5,26)
 else:
  x=-.41;y=1.735
  joy=step(t,4,7.1)
  turn=step(t,7.3,10.2)
  sink=step(t,10,14);ache=step(t,27.8,34);recover=step(t,39,47)
  yaw=-.05-.83*turn+.81*step(t,25,33)+.35*step(t,42,47)
  nod=.45-.54*joy+.18*sink+.29*step(t,31,39)-.43*recover+.27*step(t,47,51)
  rollz=.038*sin(t*.89)-.14*ache+.15*recover
  smile=-.16+1.11*joy-1.26*sink-.39*ache+1.12*recover
  look=.05+.92*step(t,6.95,7.55)-.93*step(t,25,31)-.68*step(t,40,42)
  pain=.36-.39*joy+.65*sink+.35*ache-.55*recover
  closed=step(t,35.6,36.6)*(1-step(t,39.9,41.5))
 breath=.011*sin(2.5*t)+(.009*sin(13*t)*step(t,34,37)*(1-step(t,37,41)) if not mem else 0)
 root=mat(x,y-1.735+breath,0)
 ball(root,(0,1.126,-.044),(.303,.411,.19),who.shirt)
 box(root,(0,1.124,.12),(.19,.179,.023),who.apron)
 for k in [-1,1]:
  rod(root,(k*.121,1.28,.14),(k*.104,1.51,-.03),.019,who.apron)
 rod(root,(0,1.37,0),(0,1.59,0),.088,who.skin)
 head=root@mat(0,1.735,0,yaw)@roll(rollz)@pitch(nod)
 face(head,t,look,smile,pain,closed,who,mem)
 if elder:scarf(root@mat(.045,1.374,.18))
 left=(-.268,1.042,.378)
 if mem:
  v=step(t,21,25) if not photo else 1
  if elder:
   left=(-.51,1.28,-.31)
  else:left=(-.328,1.12+.26*v,.29)
  right=(.325,1.134,.367)
 else:
  # Her hand starts toward the empty seat, hesitates, then returns to her heart.
  v=step(t,7.8,10.6)*(1-step(t,12,17))
  hug=step(t,32,36)*(1-step(t,46,49.5))
  push=step(t,49.4,52.4)
  left=(-.268+.02*push+.116*hug,1.051+.18*hug,.378-.182*hug+.108*push)
  right=(.267+.402*v-.317*hug-.026*push,1.054+.306*v+.26*hug,.338-.13*hug+.15*push)
 for k,hand in [(-1,left),(1,right)]:
  reach(root,(k*.242,1.374,0),hand,.345,who.shirt,who.skin)
@lru_cache(2)
def set_design(mem):
 g.batches=[[],[],[]]
 rand=random.Random(115)
 for j in range(-12,13):
  x=j*.81;z=-rand.uniform(4.7,8.2)
  box(I,(x,0,z),(.398,rand.uniform(2,5),.23),"102739" if not mem else "AF6744")
  for k in range(8):
   if rand.random()<.65:
    box(I,(x,k*.58,z+.26),(.12,.109,.022),rand.choice(["1387A1","164C63","FFB757","20527F","B04124"]) if not mem else "FFDE74")
 for j in range(-9,10):
  x=j*.38
  rod(I,(x,2.78,-1.1),(x,2.51+.14*sin(j),-1.1),.007,wood)
  ball(I,(x,2.49+.14*sin(j),-1.1),(.03,.048,.03),gold)
 box(I,(0,-.01,0),(11,.01,8),"213944")
 for k in (-1,1):
  box(I,(1.33*k,1.45,.33),(.061,1.45,.076),wood)
  box(I,(1.33*k,1.49,-.75),(.056,1.49,.056),wood)
  m=mat(.83*k,2.79,.43)
  rod(m,(0,0,0),(0,-.39,0),.01,dark)
  ball(m,(0,-.42,0),(.227,.12,.227),red)
  ball(m,(0,-.508,0),(.129,.078,.129),gold)
 box(I,(0,2.78,0),(1.52,.08,1.08),teal)
 for j in range(-8,9):
  box(I,(j*.175,2.65,1.05),(.0875,.137,.03),red if j%2 else white)
 box(I,(0,.49,.597),(1.34,.46,.31),teal)
 for j in range(-12,13):
  box(I,(j*.106,.49,.917),(.048,.45,.013),"0B3A42")
 for k in range(5):
  box(I,(0,.941,.218+.165*k),(1.4,.039,.081),[wood,"A45732"][k%2])
 for j in range(4):
  x=1.14-j*.117
  rod(I,(x,.98,.42),(x,1.18,.42),.05,"B4542C")
  rod(I,(x,1.18,.42),(x,1.21,.42),.045,white)
 # Wooden chair and the scarf
 m=mat(.42,0,-.31,-.2)
 for x in (-.262,.262):
  box(m,(x,.79,-.21),(.039,.79,.041),wood)
  ball(m,(x,1.606,-.21),(.054,.055,.054),wood)
 for x in [-.14,0,.14]:box(m,(x,1.1,-.213),(.036,.38,.018),wood)
 box(m,(0,1.464,-.21),(.27,.079,.043),wood)
 box(m,(0,.8,0),(.31,.048,.29),wood)
 if not mem:
  box(m,(.077,1.553,-.20),(.103,.017,.074),red)
  scarf(m@mat(.077,1.5,-.127))
  for j in range(5):
   box(I,(-1.148,1.027+j*.085,.272),(.159,.041,.14),"BB6738")
   box(I,(-1.148,1.06+j*.085,.272),(.16,.009,.141),white)
 return g.batches
def shop(t,mem):
 g.batches=[b.copy() for b in set_design(mem)]
 if mem:return
 # Phone, portrait and the pastry parcel.
 m=mat(-.945,1.145,.693,-.11)@pitch(-.28)
 box(m,(0,0,0),(.092,.168,.013),dark)
 box(m,(0,0,.014),(.085,.156,.001),"FF00FF")
 m=mat(.245,1.193,.703,.087)@pitch(-.13)
 box(m,(0,0,0),(.19,.21,.025),wood)
 box(m,(0,0,.026),(.178,.194,.003),white)
 box(m,(0,.002,.03),(.155,.175,.002),"00FF00")
 # Mourning ribbon
 box(m@mat(.128,.143,.036)@roll(.785),(0,0,0),(.065,.011,.002),dark)
 p=acting.push(t) if c.performance else step(t,49.4,52.4)
 m=mat(-.41,1.042,.426+.195*p)
 box(m,(0,0,0),(.217,.06,.168),"D18953")
 box(m,(0,.055,0),(.222,.014,.172),white)
 box(m,(0,.07,0),(.034,.003,.173),red)
 box(m,(0,.001,.171),(.034,.066,.004),red)
 flower(m@mat(0,.075,.041)@pitch(-pi/2),.71)
def portrait():
 shop(0,True);actor(0,mom,True);actor(0,girl,True)
 # Square photo stock from the same models, at the correct optical aspect.
 im=Image.frombytes('RGB',(c.W,c.H),c.render([-.24,1.69,2.12],[-.24,1.63,0],53,0,1,fstop=5)).transpose(Image.Transpose.FLIP_TOP_BOTTOM)
 im=im.crop((0,238,720,942))
 pic=Image.new('RGB',(720,815),'#ffe5bd');pic.paste(im)
 ImageDraw.Draw(pic).text((360,756),'Mom & Me',font=c.font(67,'Georgia Italic'),fill='#55261b',anchor='mm')
 c.photo=c.tex(pic)
def frame(t):
 mem=21<=t<29
 shop(t,mem);actor(t)
 if mem:actor(t,mom)
 def cam(eye,aim,fov,focus=None,fs=15):
  fade=step(t,0,.6)*(1-step(t,56.0,58.55))
  if 20.5<t<21:fade*=1-.5*step(t,20.5,21)
  if 21<=t<21.52:fade*=.5+.5*step(t,21,21.52)
  return c.render(eye,aim,fov,t,float(mem),focus,fade,fs)
 if t<5:
  u=step(t,0,5)
  return cam([-.75-.17*u,1.43,1.61-.19*u],[-.945,1.148,.7],40,fs=12)
 if t<11:
  u=step(t,5,11)
  return cam([-.91+u*.56,1.69,1.68-u*.33],[-.437+.137*u,1.626,.036],46,fs=17)
 if t<16:
  u=step(t,11,16)
  return cam([-.35+.58*u,1.94-.31*u,1.32],[.41,1.384,-.46],46,fs=24)
 if t<21:
  u=step(t,16,21)
  return cam([.41-u*.215,1.43-u*.15,1.72-.239*u],[.245,1.2,.72],43,fs=24)
 if t<29:
  u=step(t,21,29)
  return cam([-.55+.67*u,1.5+.31*u,2.68-.39*u],[-.245,1.596+u*.06,0],55,fs=12)
 if t<36:
  u=step(t,29,36)
  return cam([.57-.85*u,1.77-.034*u,1.49-.25*u],[-.385,1.736,.048],43-u*3,fs=9)
 if t<41:
  u=step(t,36,41)
  if c.performance:return cam([-.61+.25*u,1.585+.09*u,1.02],[-.396,1.693,.16],41.5,fs=8)
  return cam([-.69+.23*u,1.535+.11*u,.962],[-.443,1.657,.155],40,fs=7)
 if t<49:
  u=step(t,41,49)
  return cam([-.458-.42*u,1.61+.02*u,1.62+.3*u],[-.425,1.57,.06],43,fs=14)
 if t<53:
  u=step(t,49,53)
  return cam([-.66+.23*u,1.8+.23*u,1.38],[-.41,1.096,.46+.137*u],51,fs=10)
 u=step(t,53,59)
 return cam([.18-.4*u,1.38+.39*u,2.35+2.53*u],[-.06,1.49,.3],55,fs=6)
def still(t):
 return Image.frombytes('RGB',(c.W,c.H),frame(t)).transpose(Image.Transpose.FLIP_TOP_BOTTOM)
if __name__=='__main__':
 portrait()
 if len(sys.argv)==1:
  ts=[1,3,6,9,13,19,22,27,30,34,37,39,42,46,50,56]
  out=Image.new('RGB',(4*203,4*360))
  for i,t in enumerate(ts):out.paste(still(t).resize((203,360)),(i%4*203,i//4*360))
  out.save('review.jpg',quality=92)
 else:
  fps=24;start=time.time()
  ff=subprocess.check_output(['node','-p',"require('@ffmpeg-installer/ffmpeg').path"],cwd=Path(__file__).resolve().parents[3],text=True).strip()
  args=[ff,'-loglevel','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s','720x1280','-r',str(fps),'-i','-','-vf','vflip','-c:v','libx264','-threads','3','-crf','16','-preset','veryfast','-pix_fmt','yuv420p','silent.mp4']
  with subprocess.Popen(args,stdin=subprocess.PIPE) as p:
   for j in range(fps*59):
    p.stdin.write(frame(j/fps))
    if j%48==0:print(j/fps,round(time.time()-start,1),flush=True)
   p.stdin.close()
   if p.wait(): raise RuntimeError("Video encoder failed")
