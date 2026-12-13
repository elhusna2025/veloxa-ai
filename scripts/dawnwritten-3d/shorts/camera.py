from fonts import font
from pathlib import Path
import os

performance = os.environ.get("DW_ACTING") == "1"
eye_shader = Path(__file__).with_name("eyes.glsl").read_text() if performance else ""
import stage as g
import numpy as np, moderngl as gl
from math import tan,pi
from PIL import Image,ImageDraw
ctx=g.ctx
W,H=720,1280
fb=ctx.framebuffer([ctx.texture((W,H),4)],ctx.depth_texture((W,H)))
fb.depth_attachment.compare_func=''
final=ctx.simple_framebuffer((W,H),components=3)
vertex=g.vert.replace('out vec3 N,C,P;', 'out vec3 N,C,P; out vec2 uv;').replace('P=w.xyz;', 'uv=xyz.xy*.5+.5; P=w.xyz;')
shader=ctx.program(vertex_shader=vertex,fragment_shader="""#version 330
in vec3 N,C,P;
in vec2 uv;
uniform sampler2D screen,portrait;
uniform vec3 eye;
uniform float day;
out vec4 frag;
void main(){
 vec3 n=normalize(N), v=normalize(eye-P);
 vec3 l=vec3(-.88,2.46,1.07)-P;
 float light=max(.0,dot(n,normalize(l))+.14)*2.6/(1.+dot(l,l));
 """ + eye_shader + """
 float edge=pow(1.-max(0.,dot(n,v)),3.);
 vec3 r=normalize(vec3(.85,.44,-.59));
 vec3 blue=mix(vec3(.19,.59,.90),vec3(1.,.58,.21),day);
 vec3 gold=vec3(1.,.62,.34);
 vec3 diffuse=mix(vec3(.115,.164,.25),vec3(.56,.39,.22),day)*(.92+.32*n.y)
    +gold*light*(1.06+.43*day)+blue*max(0.,dot(n,r))*.86;
 vec3 rgb=pow(C,vec3(2.2))*diffuse+blue*edge*.53*max(0.,dot(n,r))+.025*light*edge;
 float glint=pow(max(0.,dot(n,normalize(v+normalize(l)))),40.);
 rgb+=glint*gold*light*.098;
 if(C.r>.99&&C.g>.74&&C.b<.56)rgb=vec3(1.64,.83,.23);
 if(C.r>.997&&C.b>.996&&C.g>.996)rgb=vec3(2.1);
 if(C.r<.008&&C.b>.99&&C.g>.99)rgb=vec3(.09,.44,.66)*(.51+edge)+blue*edge+.43*glint+1.4*pow(max(0.,dot(n,normalize(v+r))),22.);
 if(C.r<.008&&C.b>.99&&C.g>.91&&C.g<.98)rgb=vec3(.34,.185,.104)+.15*glint+edge*.45;
 if(C.r>.99&&C.b>.99&&C.g<.01)rgb=pow(texture(screen,uv).rgb,vec3(2.2))*1.16;
 if(C.g>.997&&C.b<.01&&C.r<.01)rgb=pow(texture(portrait,uv).rgb,vec3(2.2))*vec3(1.,.87,.74);
 if(P.z < -2.8)rgb+=C*C*1.1;
 vec3 color=rgb/(.89+.45*rgb);
 frag=vec4(pow(max(color,vec3(0)),vec3(.4545)),1.);
}""")
vaos=[g.vao(shader,i) for i in range(3)]
post=ctx.program(vertex_shader='''#version 330
out vec2 uv;
void main(){
 uv=vec2(gl_VertexID==1?2.:0.,gl_VertexID==2?2.:0.);
 gl_Position=vec4(uv*2.-1.,0.,1.);
}''',fragment_shader='''#version 330
in vec2 uv;
uniform sampler2D col, depth;
uniform float focus,time,day,fade,fstop;
out vec4 frag;
float h(vec2 p){return fract(sin(dot(p,vec2(32.712,91.63)))*42475.91);}
void main(){
 vec2 s=vec2(720,1280);
 float z=.1/(1.001-(texture(depth,uv).r*2.-1.));
 float rad=clamp(abs(1.-focus/z)*fstop-.28,0.,16.);
 vec3 c=texture(col,uv).rgb;
 vec3 sum=c;
 if(rad>.2){
  vec2 dir=vec2(.92,.39);
  for(int k=1;k<=20;k++){
    dir=mat2(-.7374,.6755,-.6755,-.7374)*dir;
    sum+=texture(col,clamp(uv+dir*rad*sqrt(float(k)*.05)/s,.001,.999)).rgb;
  }
  c=sum/21.;
 }
 if(day<.5 && z>2.6){
  for(int j=0;j<2;j++){
   vec2 p=vec2(uv.x+uv.y*.27,uv.y)*vec2(49.,6.)*(1.+.74*float(j));
   float id=floor(p.x);
   p.y+=time*(3.+h(vec2(id,8.))*3.5)+h(vec2(id,2.))*11.;
   vec2 local=fract(p)-.5;
   float drop=max(0.,1.-abs(local.x)*17.)*max(0.,1.-abs(local.y)*6.);
   c+=vec3(.43,.65,.87)*drop*.51*step(.35,h(floor(p)));
  }
 }
 vec2 center=uv-.5;
 c*=1.-.86*dot(center,center);
 c+=.019*(h(floor(uv*s)+mod(time,30.))-.5);
 frag=vec4(c*fade,1.);
}''')
quad=ctx.vertex_array(post,[])
def tex(img):
 t=ctx.texture(img.size,3,img.convert('RGB').transpose(Image.Transpose.FLIP_TOP_BOTTOM).tobytes())
 t.build_mipmaps();return t
def phone(on):
 im=Image.new('RGB',(480,880),'#102931' if on else '#12202b');d=ImageDraw.Draw(im)
 def label(y,s,n,c):
  d.text((240,y),s,font=font(n),anchor='mm',fill=c)
 label(100,'09:41 PM',36,'#f4dec2')
 if on:
  d.ellipse((168,200,312,344),fill='#f6bd70')
  d.line([(200,270),(227,296),(277,245)],fill='#153548',width=17)
  label(430,'NEW ORDER',54,'#ffdb95');label(531,'#001',100,'#fff3e3')
  label(675,'1 × Martabak',43,'#ffdeab')
 else: label(440,'No orders yet',46,'#617980')
 d.rounded_rectangle((145,807,335,818),5,fill='#99a9a9')
 return tex(im)
phones=[phone(False),phone(True)]
photo=phones[0]
def render(eye,aim,fov,t,day=0,focus=None,fade=1,fstop=17):
 f=1/tan(fov*pi/360)
 vp=np.array([[f*H/W,0,0,0],[0,f,0,0],[0,0,-1.001,-.1],[0,0,-1,0]])@g.view(eye,aim)
 fb.use();fb.clear(*((.89,.51,.25) if day else (.032,.095,.15)))
 ctx.enable(gl.DEPTH_TEST)
 shader['vp'].write(vp.T.astype('f').tobytes())
 shader['eye'].value=eye;shader['day'].value=day
 phones[int(t>=2.16)].use(0);photo.use(1)
 shader['screen'].value=0;shader['portrait'].value=1
 for vao,buf,b in zip(vaos,g.buffers,g.batches):
  if len(b):
   buf.write(np.asarray(b,'f').tobytes());vao.render(instances=len(b))
 final.use();ctx.disable(gl.DEPTH_TEST);fb.color_attachments[0].use(0);fb.depth_attachment.use(1)
 for k,v in dict(col=0,depth=1,focus=focus or np.linalg.norm(np.subtract(eye,aim)),day=day,time=t,fade=fade,fstop=fstop).items():post[k].value=v
 quad.render(vertices=3)
 return final.read(alignment=1)
