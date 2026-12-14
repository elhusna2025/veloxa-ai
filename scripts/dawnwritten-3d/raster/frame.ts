// AssemblyScript. All coordinates are clipped before memory access. Memory holds
// RGB24, inverse depth, then the separable background filter and its row sums.
const W:i32=1280,H:i32=720,N=W*H,D=3*N,S=7*N,T=10*N;
export function triangle(ax:f64,ay:f64,az:f64,ar:f64,ag:f64,ab:f64,
 bx:f64,by:f64,bz:f64,br:f64,bg:f64,bb:f64,
 cx:f64,cy:f64,cz:f64,cr:f64,cg:f64,cb:f64):void{
 for(let y=i32(Math.ceil(max(0.0,ay)));y<min(<f64>H,cy);y++){
  const u=(y-ay)/(cy-ay),upper=y<by,v=upper?(y-ay)/(by-ay):(y-by)/(cy-by);
  const x=ax+u*(cx-ax),xx=upper?ax+v*(bx-ax):bx+v*(cx-bx);
  const l=i32(Math.ceil(max(0.0,min(x,xx)))),h=min(<f64>W,max(x,xx));
  if(h<=l)continue;
  const inv=1.0/(xx-x),z=az+u*(cz-az),dz=((upper?az+v*(bz-az):bz+v*(cz-bz))-z)*inv;
  const r=ar+u*(cr-ar),dr=((upper?ar+v*(br-ar):br+v*(cr-br))-r)*inv;
  const g=ag+u*(cg-ag),dg=((upper?ag+v*(bg-ag):bg+v*(cg-bg))-g)*inv;
  const b=ab+u*(cb-ab),db=((upper?ab+v*(bb-ab):bb+v*(cb-bb))-b)*inv;
  for(let j=l;j<h;j++){
    const k=y*W+j,m=j-x,d=f32(z+m*dz);
    if(d<load<f32>(D+k*4))continue;
    store<f32>(D+k*4,d);
    store<u8>(3*k,u8(r+m*dr));store<u8>(3*k+1,u8(g+m*dg));store<u8>(3*k+2,u8(b+m*db));
  }
 }
}
export function defocus(radius:i32):void {
 const span=radius*2+1;
 for(let i=0;i<H;i++){
   const lo=i*W*3,hi=lo+W*3-3;
   for(let c=0;c<3;c++){
    let sum=i32(load<u8>(lo+c))*(radius+1);
    for(let j=1;j<=radius;j++)sum+=load<u8>(lo+c+3*j);
    for(let k=lo;k<=hi;k+=3){
     store<u8>(S+k+c,u8(sum/span));
     sum+=i32(load<u8>(min(hi,k+3*radius+3)+c))-load<u8>(max(lo,k-3*radius)+c);
    }
   }
 }
 memory.fill(T,0,12*W);
 for(let j=-radius;j<=radius;j++)for(let k=0;k<W*3;k++)
   store<i32>(T+k*4,load<i32>(T+k*4)+load<u8>(S+max(0,j)*3*W+k));
 for(let j=0;j<H;j++){
   const a=min(H-1,j+radius+1)*3*W,b=max(0,j-radius)*3*W;
   for(let k=0;k<3*W;k++){
     const val=load<i32>(T+4*k);
     store<u8>(j*3*W+k,u8(val/span));
     store<i32>(T+4*k,val+load<u8>(S+a+k)-load<u8>(S+b+k));
   }
 }
}
export function finish(warm:i32,distance:f32):void{
 for(let y=0;y<H;y++){
   const y2=(y-324)*(y-324);
   for(let x=0;x<W;x++){
    const i=y*W+x,k=i*3,p=D+i*4,d=load<f32>(p);
    let gain=min(255,265-((x-640)*(x-640)*56)/409600-(y2*41)/136900);
    if(d>0){
      const q=distance-1/d;
      if(q < -1)gain-=i32(min(<f32>41,-q*15));
      if(i>W*9&&i<N-W*9){
        const bound=d+f32(.0017);
        gain-=9*(i32(load<f32>(p-20)>bound)+i32(load<f32>(p+20)>bound)+i32(load<f32>(p-20*W)>bound)+i32(load<f32>(p+20*W)>bound));
      }
    }
    store<u8>(k,u8(min(255,((load<u8>(k)*(gain+warm))>>8)+5)));
    store<u8>(k+1,u8(min(255,((load<u8>(k+1)*gain)>>8)+5)));
    store<u8>(k+2,u8(min(255,((load<u8>(k+2)*(gain-warm))>>8)+12)));
   }
 }
}
