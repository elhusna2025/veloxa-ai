// Negative red identifies an eye. The remaining channels carry local gaze.
// Move the lid across a round cornea, never flatten the iris during a blink.
if(C.r < -.5){
  vec2 p = uv*2.-1.;
  float arc = sqrt(max(0.,1.-p.x*p.x));
  float openEye = clamp(-1.-C.r,0.,1.);
  float lid = mix(-.22, .90, openEye)*arc;
  float base = mix(-.22, -.87, openEye)*arc;
  if (p.y>lid || p.y<base) discard;
  vec2 q = (p-C.gb)*vec2(1.,1.12);
  float d = length(q);
  float glint = pow(max(0.,dot(n,normalize(v+normalize(l)))),48.);
  vec3 sclera = vec3(.97,.82,.69)*(1.-.4*pow(abs(p.x),3.));
  float fleck = .5+.5*sin(atan(q.y,q.x)*46.+2.*sin(30.*d));
  vec3 iris = mix(vec3(.063,.016,.014),vec3(.41,.124,.036),clamp(.44-q.y,0.,1.));
  iris *= (.81+.28*fleck)*(1.-.84*smoothstep(.64,.76,d));
  iris = mix(vec3(.013,.006,.014),iris,smoothstep(.554,.594,d));
  vec3 col = mix(iris,sclera,smoothstep(.793,.833,d));
  col *= (.34+.84*smoothstep(0.,.52,lid-p.y))*(.69+.47*light);
  col += vec3(.08,.145,.23)*smoothstep(.07,.85,p.y);
  col += vec3(.92,.95,1.)*(.18*glint + 1.55*(1.-smoothstep(.109,.146,length(q-vec2(-.213,.28))))
        + .75*(1.-smoothstep(.042,.07,length(q-vec2(-.025,.414)))));
  col += vec3(.79,.68,.51)*exp(-68.*abs(p.y-base-.043))*arc;
  frag=vec4(pow(col/(.89+.45*col),vec3(.4545)),1.);
  return;
}
