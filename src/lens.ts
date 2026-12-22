import * as T from 'three';
import { damp } from './material';

// One camera, with a circle of confusion based on view depth. The kernel
// rejects foreground samples behind an edge, to keep fine hairs legible.
const vertex = `
  varying vec2 coord;
  void main(){coord=uv;gl_Position=vec4(position.xy,0.,1.);}
`;
const fragment = `
  varying vec2 coord;
  uniform sampler2D world,dist;
  uniform float focus,sensor,aperture,near,far,charge;
  uniform vec2 texel,fov;
  uniform mat4 viewToWorld;
  uniform float sun,macroView,orbit;
  // Filtered light under the canopy. Rays are fixed to the island and
  // integrated up to the nearest surface along this pixel's line of sight.
  vec3 airlight(vec2 p,float depth,float seed){
    vec3 ray=mat3(viewToWorld)*normalize(vec3(p*fov,-1.));
    vec3 origin=viewToWorld[3].xyz;
    float length=min(depth,31.);
    float forward=pow(max(0.,dot(ray,normalize(vec3(-.84,.77,-.57)))),3.);
    float spread=0.;
    for(int i=0;i<6;i++){
      float t=(float(i)+.455+.087*seed)/6.;
      vec3 pos=origin+ray*length*t;
      vec2 q=pos.xz+pos.y*vec2(.91,.67);
      float n=.46*sin(q.x*.64+.17*sin(q.y*3.1))+.56*cos(q.y*.86);
      n+=.176*cos(q.x*4.+sin(q.y*2.7))+.22*sin(q.y*3.1);
      spread+=smoothstep(.21,.93,n);
    }
    vec3 warmth=vec3(1.,.693,.314)*(.08+.45*spread)*(.061+.54*forward);
    return (warmth+vec3(.007,.039,.037))*smoothstep(2.6,22.,length)*sun;
  }
  vec3 radiance(vec2 uv) {
    vec3 col=texture2D(world,uv).rgb;
    if(any(isnan(col))||any(isinf(col)))return vec3(.08,.14,.12);
    return min(col,vec3(16.));
  }
  float zAt(vec2 uv){
    float z=texture2D(dist,uv).r;
    return near*far/(far+z*(near-far));
  }
  float blur(float z){
    float width=clamp(abs(1.-focus/max(z,near))-.16,0.,2.);
    return (1.-.91*orbit)*width*aperture+macroView*6.4*smoothstep(focus+.23,focus+1.15,z);
  }
  vec3 film(vec3 x){
    // Soft shoulder rolloff into the highlights while preserving separation
    // between different colours of luminous tissue.
    vec3 gain=x*1.19;
    vec3 bright=gain/(1.05+gain*.64);
    float luma=dot(bright,vec3(.2126,.7152,.0722));
    vec3 c=mix(vec3(luma),bright,1.014);
    c=pow(max(vec3(.0),c),vec3(1.126,1.109,1.078))*1.077;
    float cool=1.-smoothstep(.0,.48,luma);
    c*=mix(vec3(1.05,1.,.945),vec3(.69,.85,.968),cool);
    c+=vec3(.0007,.002,.0031)*cool;
    return max(vec3(0.),c);
  }
  void main(){
    vec2 p=coord*2.-1.;
    float z=zAt(coord);
    float edge=smoothstep(.02,.36,fwidth(z)/max(z,.001));
    float radius=max(blur(z),.82*edge);
    vec3 center=radiance(coord);
    float seed=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
    float a=seed*1.38;
    vec2 b=vec2(cos(a),sin(a));
    vec3 cloud=center;
    float weights=1.;
    float occlusion=0.;
    vec3 bloom=max(center-.63,vec3(0.));
    for(int i=0;i<9;i++){
       b=mat2(-.73737,.67549,-.67549,-.73737)*b;
       float w=sqrt((float(i)+.51)/9.);
       vec2 q=coord+texel*b*w*max(.17,radius);
       vec3 c=radiance(q);
       float sampleZ=zAt(q);
       float weight=mix(.33,1.,smoothstep(.73,1.,sampleZ/z));
       if(sampleZ>z*1.079&&radius<1.) weight*=.62;
       cloud+=c*weight;
       weights+=weight;
       vec2 wide=coord+texel*b*(1.+w*w*sensor);
       float depth=zAt(wide);
       float fraction=1.-depth/z;
       occlusion+=smoothstep(.041,.15,fraction)*(1.-smoothstep(.13,.41,fraction));
       bloom+=max(radiance(wide)-.76,vec3(0.));
    }
    vec3 col=mix(cloud/weights,center,.51*(1.-smoothstep(.15,1.56,radius)));
    col*=1.-.56*occlusion/9.;
    col+=bloom*(.028+.013*charge);
    if(sun>.01)col+=airlight(p,z,seed);
    // Keep the horizon in the atmosphere behind the ridge. The position
    // of the veil follows the focal plane during the descent.
    float horizon=macroView*smoothstep(focus+.19,focus+.98,z);
    col=mix(col,vec3(.044,.124,.147)+.19*col,horizon*.886);
    // Gentle lens falloff and a restrained photographic grain.
    col*=max(.54,1.046-.246*dot(p,p));
    col=film(col);
    col+=(seed-.5)*.0024;
    gl_FragColor=vec4(col,1.);
    #include <colorspace_fragment>
  }`;
export class Lens {
  scene = new T.Scene();
  projection = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  buffer: T.WebGLRenderTarget;
  px = new T.Vector2();
  uniforms = {
    fov: { value: new T.Vector2() },
    viewToWorld: { value: new T.Matrix4() },
    sun: { value: 0 },
    macroView: { value: 0 },
    orbit: { value: 0 },
    world: { value: null as T.Texture | null },
    dist: { value: null as T.Texture | null },
    texel: { value: new T.Vector2() },
    focus: { value: 2.16 },
    near: { value: 0.04 },
    far: { value: 290 },
    aperture: { value: 4 },
    sensor: { value: 16 },
    charge: { value: 0 },
  };
  constructor(public renderer: T.WebGLRenderer) {
    const hdr = renderer.extensions.has('EXT_color_buffer_float');
    this.buffer = new T.WebGLRenderTarget(1, 1, {
      depthTexture: new T.DepthTexture(1, 1, T.UnsignedIntType),
      type: hdr ? T.HalfFloatType : T.UnsignedByteType,
      minFilter: T.LinearFilter,
      magFilter: T.LinearFilter,
    });
    const u = this.uniforms;
    u.world.value = this.buffer.texture;
    u.dist.value = this.buffer.depthTexture;
    this.scene.add(
      new T.Mesh(
        new T.PlaneGeometry(2, 2),
        new T.ShaderMaterial({
          uniforms: u,
          vertexShader: vertex,
          fragmentShader: fragment,
          depthTest: false,
          depthWrite: false,
        }),
      ),
    );
  }
  draw(scene: T.Scene, camera: T.PerspectiveCamera, dt: number, depth: number, macro: number, charge: number) {
    const r = this.renderer,
      u = this.uniforms;
    r.getDrawingBufferSize(this.px);
    const { x, y } = this.px;
    this.buffer.setSize(x, y);
    u.texel.value.set(1 / x, 1 / y);
    u.near.value = camera.near;
    u.far.value = camera.far;
    u.focus.value = damp(u.focus.value, depth, dt, macro > 0 ? 24 : 5);
    u.sensor.value = Math.max(9, y * 0.021);
    u.aperture.value = Math.min(y, 1150) * (0.0042 + 0.0039 * macro + 0.0052 * Math.max(0, 1 - depth / 5));
    const overview = T.MathUtils.smoothstep(depth, 0.08, 0.56) * T.MathUtils.smoothstep(macro, 0.67, 1);
    u.aperture.value *= 1 - 0.76 * overview;
    u.orbit.value = T.MathUtils.smoothstep(depth, 36, 95);
    u.macroView.value = T.MathUtils.smoothstep(macro, 0.51, 1);
    u.charge.value = charge;
    u.fov.value.set(1 / camera.projectionMatrix.elements[0]!, 1 / camera.projectionMatrix.elements[5]!);
    u.viewToWorld.value.copy(camera.matrixWorld);
    u.sun.value =
      (1 - T.MathUtils.smoothstep(camera.position.y, 10, 32)) *
      (1 - T.MathUtils.smoothstep(Math.abs(camera.position.x), 9, 22)) *
      (1 - macro * 0.91) *
      (scene.userData.daylight ?? 1);
    r.setRenderTarget(this.buffer);
    if (macro > 0.64) {
      const layers = camera.layers.mask;
      const front = camera.near;
      const backdrop = scene.background;
      const clear = r.autoClear,
        shadows = r.shadowMap.autoUpdate;
      // The scale of a passenger on the courier is much smaller than the
      // host's wing. Reserve a fresh depth interval for the attached world
      // and progressively clip nearby obstructions in the distant interval.
      camera.layers.set(0);
      camera.near = Math.max(front, depth * 1.79 * T.MathUtils.smoothstep(macro, 0.64, 0.98));
      camera.updateProjectionMatrix();
      r.render(scene, camera);
      camera.layers.set(1);
      camera.near = front;
      camera.updateProjectionMatrix();
      r.autoClear = false;
      r.shadowMap.autoUpdate = false;
      scene.background = null;
      r.clearDepth();
      r.render(scene, camera);
      r.autoClear = clear;
      r.shadowMap.autoUpdate = shadows;
      scene.background = backdrop;
      camera.layers.mask = layers;
    } else r.render(scene, camera);
    r.setRenderTarget(null);
    r.render(this.scene, this.projection);
  }
}
