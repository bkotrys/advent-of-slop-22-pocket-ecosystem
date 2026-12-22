// A distant ring plane and two sunlit bodies behind the atmosphere. The
// backdrop is sampled by direction, so the dust drifts as the observer moves.
export const cosmos = `
uniform sampler2D continents,cloudMask;
uniform float ephemeris,aspectRatio;
varying vec2 halfView;
vec2 galaxyHash(vec2 q){
  vec3 p=fract(vec3(q.xyx)*vec3(.1031,.103,.0973));
  p+=dot(p,p.yzx+33.33);
  return fract((p.xx+p.yz)*p.zy);
}
float grainField(vec2 p){
  vec2 i=floor(p),d=fract(p);
  d=d*d*(3.-2.*d);
  return mix(mix(galaxyHash(i).x,galaxyHash(i+vec2(1.,0.)).x,d.x),
             mix(galaxyHash(i+vec2(0.,1.)).x,galaxyHash(i+1.).x,d.x),d.y);
}
float plume(vec2 p){
 float s=0.;
 for(int i=0;i<6;i++){
   s+=grainField(p)*exp2(-float(i)-1.);
   p=mat2(1.69,1.27,-1.27,1.69)*p+13.68;
 }
 return s;
}
vec3 pinpoints(vec2 p,float scatter){
 vec2 cell=floor(p);
 vec2 pair=galaxyHash(cell);
 float m=galaxyHash(cell+83.46).x;
 vec2 delta=fract(p)-(.159+.682*pair);
 float d=length(delta);
 float star=exp(-d*d*mix(214.,670.,pair.x));
 float hot=pow(pair.y,16.);
 return mix(vec3(.44,.74,1.),vec3(1.,.72,.47),pair.x*pair.x)*
   step(scatter,m)*(star*(.32+hot*4.)+.114*hot*exp(-d*10.));
}
vec3 satellite(vec3 sky,vec2 p,bool rings,float spin){
  vec3 sun=normalize(vec3(-.84,.49,-.29));
  float d=length(p);
  float nearLimb=1.-smoothstep(.988,1.01,d);
  float front=sqrt(max(.0,1.-d*d));
  vec3 n=normalize(vec3(p,front+.00001));
  vec3 axis=normalize(vec3(-.341,.92,.208));
  float latitude=dot(n,axis);
  vec2 geo=vec2(atan(n.x,n.z)*.15915494+spin,asin(clamp(latitude,-1.,1.))*.31830989+.5);
  vec3 rock=texture2D(continents,geo).rgb;
  float weather=texture2D(cloudMask,geo+vec2(.01*spin,0.)).r;
  float diffuse=max(.0,dot(n,sun));
  float filaments=plume(vec2(geo.x*7.,latitude*18.));
  float wisps=plume(vec2(geo.x*24.,latitude*72.)+.19*filaments);
  float stripes=sin(latitude*46.+filaments*4.68+wisps*2.54)+.29*sin(latitude*139.-filaments*6.);
  stripes+=.29*cos(latitude*217.+19.*wisps);
  vec3 gas=mix(vec3(.128,.187,.246),vec3(.82,.556,.354),smoothstep(.22,.78,filaments+stripes*.139));
  gas*=.5+.61*wisps+.39*filaments;
  gas+=weather*.31+max(.0,stripes)*vec3(.12,.068,.041);
  vec3 surface=rings?gas:rock*1.1+vec3(weather*.77);
  float terminator=smoothstep(-.19,.24,dot(n,sun));
  float rim=exp(-abs(1.-d)*36.);
  vec3 glow=rings?vec3(.36,.67,1.):vec3(.239,.848,.92);
  float lit=clamp(dot(n.xy,sun.xy)+.21,0.,1.);
  vec3 body=surface*(vec3(.017,.041,.086)+vec3(1.6,1.24,1.1)*pow(diffuse,.71));
  body+=glow*(.21*pow(1.-front,3.)*terminator+.73*rim*lit);
  body+=vec3(.003,.007,.015);
  if(rings){
    // Occlusion of the upper hemisphere by the rings.
    float hit=-dot(n,axis)/dot(sun,axis);
    float ringShadow=length(n+sun*hit);
    if(hit>0.&&ringShadow>1.28&&ringShadow<2.11)body*=.59;
  }
  sky=mix(sky,body,nearLimb);
  sky+=glow*lit*(.35*rim+.046*exp(-abs(1.-d)*6.));
  if(rings){
    vec3 q=vec3(p,-dot(p,axis.xy)/axis.z);
    float r=length(q);
    float belt=smoothstep(1.19,1.46,r)*(1.-smoothstep(2.05,2.24,r));
    float coverage=fwidth(r);
    float bands=.18*sin(r*27.+.34)+.18*sin(r*52.)*exp(-coverage*24.)+.17*cos(r*170.)*exp(-coverage*89.);
    belt*=.54+bands;
    belt*=.09+.91*smoothstep(.023,.055+coverage,abs(r-1.865));
    float hidden=dot(q,sun)<0.&&length(cross(q,sun))<1.? .11:1.;
    if(q.z>=front||d>=1.)sky=mix(sky,vec3(.527,.437,.342)*hidden,belt*.73);
  }
  return sky;
}
vec3 heavens(vec3 dir){
 vec3 v=mat3(viewMatrix)*dir;
 vec2 p=v.xy/max(.1,-v.z);
 // Restrained parallax against the arc of the much nearer pocket.
 vec2 q=p+vec2(dir.x*.118,dir.z*.093);
 vec2 gal=vec2(q.x*.68-q.y*.291,q.y+q.x*.46);
 float haze=plume(gal*vec2(3.1,5.1)+8.);
 float lane=exp(-abs(gal.y+.23+(haze-.5)*.81)*5.);
 float clouds=texture2D(cloudMask,fract(vec2(.49,.54)+gal*vec2(.69,1.09))).r;
 vec3 photo=texture2D(space,clamp(vec2(.5,.53)+q*vec2(.375,.644),.001,.999)).rgb;
 vec3 nebula=vec3(.0011,.0031,.009)+photo*.794;
 vec3 ash=mix(vec3(.043,.151,.239),vec3(.34,.139,.081),smoothstep(.36,.82,haze-.33*q.x));
 nebula+=ash*pow(lane,.77)*(.039+.81*clouds+.81*haze*haze);
 nebula+=vec3(.011,.026,.057)*pow(haze,2.);
 nebula+=pinpoints(q*101.,.915-lane*.106)+pinpoints(q*219.+183.,.946)*.51;
 float portrait=1.-smoothstep(.66,1.49,aspectRatio);
 float narrow=1.-smoothstep(1.47,2.,aspectRatio);
 vec2 starPlace=mix(vec2(-.687,.217),vec2(-.19,.351),portrait)+.041*dir.zx;
 vec2 star=p-max(starPlace,vec2(-halfView.x+.057,0.));
 float sun=length(star);
 nebula+=vec3(1.6,.89,.41)*(.0033/(.0036+sun*sun*3.)+3.1*exp(-sun*148.));
 nebula+=vec3(1.95,1.48,.98)*(.69*exp(-abs(star.y)*812.-abs(star.x)*16.)+.42*exp(-abs(star.x)*921.-abs(star.y)*24.));
 float radius=min(.131-.033*narrow,.082+smoothstep(1.34,2.,aspectRatio)*.049+.016*portrait);
 vec2 origin=mix(vec2(.723-narrow*.103,.218+.114*narrow),vec2(.151,.493),portrait);
 origin+=vec2(-.045*dir.x,.047*dir.z);
 origin=min(origin,halfView-radius*vec2(2.15,1.08)-.012);
 vec2 main=(p-origin)/radius;
 if(length(main)<2.57)nebula=satellite(nebula,main,true,.271+ephemeris*.00171);
 vec2 moonPlace=mix(vec2(-.623,-.21),vec2(-.125,-.54),portrait)+vec2(-.051*dir.x,.039*dir.z);
 vec2 moon=(p-max(moonPlace,-halfView+.082))/(.0581-.009*portrait);
 if(length(moon)<2.4)nebula=satellite(nebula,moon,false,.367+ephemeris*.00261);
 return nebula;
}`;
