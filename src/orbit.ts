import * as T from 'three';
import { texture, random, TAU, PI, V, damp } from './material';
import { houses } from './life';
import { miniature } from './pocket';
import { clamp, type Ecology } from './ecology';
const normalVertex = `
  varying vec2 vUV;
  varying vec3 vN;
  varying vec3 vP;
  void main(){
    vUV=uv;
    vN=normalMatrix*normal;
    vP=position;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  }`;
const frag = `
  uniform sampler2D terra,weather;
  uniform float t,life,clouds,light;
  varying vec2 vUV;
  varying vec3 vN;
  varying vec3 vP;
  float noise(vec3 p){
    vec3 f=fract(p*vec3(.1031,.11369,.13787));
    f+=dot(f,f.yzx+19.19);
    return fract((f.x+f.y)*f.z);
  }
  void main(){
    vec3 n=normalize(vN);
    vec3 sun=normalize(vec3(-.84,.77,.48));
    float nd=dot(sun,n);
    float rim=1.-clamp(n.z,0.,1.);
    float sunward=smoothstep(-.4,.9,nd);
    vec2 uv=vUV;
    vec3 color=texture2D(terra,uv).rgb;
    float sea=smoothstep(.01,.11,color.b-color.r)*smoothstep(.0,.11,color.b-color.g+.04);
    float ice=smoothstep(.32,.68,color.r)*smoothstep(.33,.9,color.b);
    vec3 over=vec3(.015,.095,.15);
    color=mix(color,color*vec3(.53,1.05,1.34)+vec3(.002,.012,.024),sea);
    float luma=dot(color,vec3(.3,.6,.1));
    color=mix(mix(vec3(luma)*vec3(.82,.5,.34),color,life),color,sea);
    float ruffle=noise(floor(vP*785.));
    float h=texture2D(terra,uv+vec2(-.00058,.00082)).g;
    float relief=clamp((color.g-h)*1.6,-.27,.46)*(1.-sea);
    color*=1.+relief+.05*(ruffle-.48);
    vec2 flow=vec2(t*.00095+.1,-.025);
    float cirrus=texture2D(weather,uv+flow).r;
    float puff=texture2D(weather,vec2(uv.x*1.41-.34-flow.x*.72,uv.y*.8+.06)).r;
    float shadeCast=texture2D(weather,uv+flow+vec2(-.0014,.0022)).r;
    float air=clamp((cirrus*1.75+puff*.88)*clouds,0.,.94);
    color*=1.-min(.47,shadeCast*1.6);
    float sunGlint=pow(max(0.,dot(n,normalize(sun+vec3(0.,0.,1.)))),58.);
    color+=sunGlint*vec3(1.,.85,.61)*(.48*sea+.022+.13*ice);
    color=mix(color,vec3(.88,.9,.95),air);
    vec3 day=color*vec3(1.09,1.03,.96)*(.24+1.23*pow(max(0.,nd),.68))*light;
    float terminator=smoothstep(-.34,.27,nd);
    vec3 night=vec3(.003,.0075,.018)+color*vec3(.043,.08,.14);
    float glow=pow(noise(floor(vP*320.)),28.)*pow(noise(floor(vP*53.)),5.)*(1.-sea)*(1.-ice);
    night+=vec3(1.,.48,.13)*glow*life*1.28;
    vec3 result=mix(night,day,terminator);
    result+=vec3(.54,.235,.085)*pow(1.-abs(nd),14.)*.15;
    vec3 sky=mix(vec3(.015,.15,.37),vec3(.18,.61,1.),sunward);
    result+=sky*(.18*pow(rim,1.4)+.94*pow(rim,5.));
    result+=vec3(.95,.95,.8)*sunward*pow(rim,10.);
    result+=vec3(.09,.23,.33)*pow(rim,.85)*sunward;
    gl_FragColor=vec4(result,1.);
    #include <colorspace_fragment>
  }`;
const haloFrag = `
  varying vec3 vN;
  void main(){
    vec3 n=normalize(vN);
    float l=clamp(dot(n,vec3(-.6,.65,.0))+.36,.08,1.);
    float outside=sqrt(max(0.,1.-n.z*n.z))*1.18-1.;
    if(outside<-.002) discard;
    float a=exp(-max(outside,0.)*32.)*.43+exp(-max(outside,0.)*151.)*.67;
    gl_FragColor=vec4(mix(vec3(.11,.37,.74),vec3(.42,.82,1.),l),a*(.27+.73*l));
  }`;
const sitePositions = houses.map((h) => {
  const lon = (h.lon * PI) / 180,
    lat = (h.lat * PI) / 180;
  return new V(Math.sin(lon) * Math.cos(lat), Math.sin(lat), Math.cos(lon) * Math.cos(lat));
});
export class Planet {
  scene = new T.Scene();
  camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 65);
  world = new T.Group();
  globe = new T.Group();
  params = {
    t: { value: 0 },
    terra: { value: texture('map') },
    weather: { value: texture('cloud') },
    life: { value: 1 },
    clouds: { value: 1 },
    light: { value: 1 },
  };
  canopy = miniature(sitePositions, this.globe);
  angle = 0;
  pitch = 0;
  aim = 0;
  tilt = 0;
  spin = 0;
  drift = 0;
  clock = 0;
  cx = 0;
  cy = 0;
  radius = 0;
  points = [new V(), new V(), new V()];
  dots: T.Mesh[] = [];
  constructor() {
    this.camera.position.z = 12;
    this.scene.add(this.world);
    this.world.add(this.globe);
    this.params.weather.value.colorSpace = T.NoColorSpace;
    const stone = new T.SphereGeometry(1, 180, 112).rotateY(-PI / 2);
    this.globe.add(
      new T.Mesh(
        stone,
        new T.ShaderMaterial({ uniforms: this.params, vertexShader: normalVertex, fragmentShader: frag }),
      ),
    );
    const halo = new T.Mesh(
      new T.SphereGeometry(1.18, 160, 100),
      new T.ShaderMaterial({
        vertexShader: normalVertex,
        fragmentShader: haloFrag,
        transparent: true,
        blending: T.AdditiveBlending,
        side: T.BackSide,
        depthWrite: false,
      }),
    );
    this.world.add(halo);
    const rng = random(273825);
    for (let i = 0; i < 2; i++) {
      const plane = new T.Group();
      this.world.add(plane);
      plane.rotation.order = 'ZXY';
      plane.rotation.x = 0.21 + 0.08 * i;
      plane.rotation.z = 0.31 + 0.025 * i;
      const radius = 1.44 + i * 0.24;
      const point = (a: number, r = radius) => new V(Math.cos(a) * r, 0, Math.sin(a) * r);
      const path = Array.from({ length: 390 }, (_, j) => point((TAU * j) / 390));
      const orbit = new T.LineLoop(
        new T.BufferGeometry().setFromPoints(path),
        new T.LineBasicMaterial({
          color: 0xb1c3c4,
          opacity: 0.18 - i * 0.055,
          transparent: true,
          depthWrite: false,
        }),
      );
      plane.add(orbit);
      const moon = new T.Mesh(
        new T.SphereGeometry(i ? 0.029 : 0.056, 48, 32),
        new T.MeshStandardMaterial({
          color: i ? 0xd4e7e8 : 0xffe6c6,
          roughness: 0.98,
          map: texture('map'),
          bumpMap: texture('map'),
          bumpScale: 0.00195,
        }),
      );
      this.dots.push(moon);
      plane.add(moon);
      const grit = Array.from({ length: 630 }, () => point(TAU * rng(), radius + (rng() - 0.5) * 0.032));
      plane.add(
        new T.Points(
          new T.BufferGeometry().setFromPoints(grit),
          new T.PointsMaterial({
            color: 0xe9ece2,
            transparent: true,
            opacity: 0.23,
            sizeAttenuation: false,
            size: 1.15,
            depthWrite: false,
          }),
        ),
      );
    }
    const key = new T.DirectionalLight(0xffecc9, 4.2);
    key.position.set(-4, 3.8, 1.6);
    this.scene.add(key, new T.AmbientLight(0xbdd9ff, 0.5));
  }
  drag(dx: number, dy: number) {
    this.aim += dx / this.radius;
    this.tilt = clamp(this.tilt + dy / this.radius, -1.27, 1.27);
    this.spin = clamp(dx / this.radius, -0.09, 0.09);
  }
  pointAt(r: number) {
    const lon = (-houses[r]!.lon * PI) / 180;
    this.aim = this.angle + Math.atan2(Math.sin(lon - this.angle), Math.cos(lon - this.angle));
    this.tilt = (houses[r]!.lat * PI) / 180;
    this.spin = 0;
  }
  reset() {
    this.aim = Math.round(this.angle / TAU) * TAU;
    this.tilt = 0;
    this.spin = 0;
  }
  update(
    w: number,
    h: number,
    dt: number,
    zoom: number,
    descent: number,
    dragging: boolean,
    frozen: boolean,
    eco: Ecology,
  ) {
    if (!frozen) this.clock += dt;
    this.canopy(this.clock, eco);
    this.params.life.value = (eco.health(0) + eco.health(1) + eco.health(2)) / 215;
    this.params.t.value = this.clock;
    if (!dragging && Math.abs(this.spin) > 0.0001) {
      this.aim += this.spin * dt * 14;
      this.spin *= Math.exp(-dt * 5);
    }
    this.angle = damp(this.angle, this.aim, dt, dragging ? 22 : 7);
    this.pitch = damp(this.pitch, this.tilt, dt, dragging ? 22 : 7);
    this.globe.rotation.order = 'ZXY';
    this.globe.rotation.set(this.pitch, this.angle + 0.031 * Math.sin(this.clock * 0.09), -0.11);
    const narrow = w <= h * 1.06;
    this.cx = w / 2;
    this.cy = h / 2;
    this.radius =
      (narrow ? Math.min(w * 0.401, h * 0.39) : Math.min(w * 0.376, h * 0.39)) *
      (1 + zoom * 0.59) *
      Math.exp(2.2 * descent);
    this.camera.left = -this.cx / this.radius;
    this.camera.right = (w - this.cx) / this.radius;
    this.camera.top = this.cy / this.radius;
    this.camera.bottom = -(h - this.cy) / this.radius;
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
    this.globe.updateMatrixWorld();
    sitePositions.forEach((v, i) => {
      const p = this.points[i]!.copy(v).applyMatrix4(this.globe.matrixWorld);
      p.x = p.x * this.radius + this.cx;
      p.y = -p.y * this.radius + this.cy;
    });
    this.dots.forEach((moon, i) => {
      const a = (i ? 3.5 : -0.43) + this.clock * (i ? 0.014 : 0.009);
      moon.position.set((1.44 + i * 0.24) * Math.cos(a), 0, (1.44 + i * 0.24) * Math.sin(a));
      moon.rotation.y = this.clock * 0.06;
    });
  }
}
