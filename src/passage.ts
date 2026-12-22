import * as T from 'three';
import { houses } from './life';
import { texture } from './material';

// One moving shell through the whole flight, even while the world on the
// opposite side of the membrane is being assembled.
export class Passage {
  scene = new T.Scene();
  lens = new T.OrthographicCamera(-1, 1, 1, -1, 0, 2);
  u = {
    phase: { value: 0 },
    ink: { value: new T.Color() },
    aspect: { value: 1 },
    direction: { value: 1 },
    clouds: { value: texture('cloud') },
    air: { value: 0 },
    calm: { value: 0 },
  };
  constructor() {
    const screen = new T.Mesh(
      new T.PlaneGeometry(2, 2),
      new T.ShaderMaterial({
        uniforms: this.u,
        transparent: true,
        depthTest: false,
        depthWrite: false,
        vertexShader: `
       varying vec2 v;
       void main(){v=position.xy;gl_Position=vec4(position.xy,0.,1.);}
     `,
        fragmentShader: `
       varying vec2 v;
       uniform vec3 ink;
       uniform float aspect,phase,direction,air,calm;
       uniform sampler2D clouds;
       void main(){
         float t=(phase-.5)*direction*(1.-calm);
         float strength=1.-abs(phase*2.-1.);
         vec2 p=v*vec2(aspect,1.);
         float r=length(p);
         float theta=atan(p.y,p.x);
         float ripples=sin(theta*8.+r*7.+t*11.)*.031+sin(19.*theta+t*17.-r*2.)*.012;
         float radius=r*(1.+ripples);
         float dist=log(.131+radius)-t*6.;
         float ribs=sin(14.*dist+theta*3.+t*5.);
         vec2 uv=vec2(.5+theta*.15915494,dist*.19);
         float salt=texture2D(clouds,vec2(uv.x,fract(uv.y))).r;
         float bands=.5+.5*cos(dist*7.+sin(4.*theta+t*12.)+salt*3.);
         float stretch=.5+.5*sin(theta*148.+dist*1.6);
         vec2 vapor=p*.144*exp(-t*3.4)+.43;
         float fog=texture2D(clouds,fract(vapor)).r+texture2D(clouds,fract(vapor*2.7+.26)).r*.54;
         vec3 base=mix(vec3(.016,.043,.059),ink*.61,bands*.32+salt*.52);
         vec3 mist=vec3(.39,.58,.68)+vec3(.39,.31,.23)*fog;
         vec3 col=base+ink*(pow(bands,7.)*.2+pow(stretch,13.)*.12+ribs*.03)*smoothstep(.0,.48,radius);
         col=mix(col,mist,air);
         col+=ink*.22*exp(-4.2*r)*strength;
         float plasma=strength*(.38+smoothstep(.0,1.58,radius)*.64+salt*.72);
         float edge=mix(plasma,strength*(.32+fog*.91+radius*.31),air);
         float a=mix(min(.95,edge),1.,smoothstep(.56,.935,strength));
         gl_FragColor=vec4(col,a*smoothstep(.02,.24,strength));
         #include <colorspace_fragment>
       }`,
      }),
    );
    screen.frustumCulled = false;
    this.scene.add(screen);
  }
  draw(renderer: T.WebGLRenderer, phase: number, realm: number, up: boolean, sky: boolean, still: boolean) {
    this.u.phase.value = phase;
    this.u.ink.value.set(houses[realm]!.color);
    this.u.aspect.value = innerWidth / innerHeight;
    this.u.air.value = Number(sky);
    this.u.calm.value = Number(still);
    this.u.direction.value = up ? -1 : 1;
    renderer.autoClear = false;
    renderer.render(this.scene, this.lens);
    renderer.autoClear = true;
  }
}
