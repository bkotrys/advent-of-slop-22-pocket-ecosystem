import * as T from 'three';
import { V, PI, random, soft, texture } from './material';
const { sin, cos } = Math;

// Water leaves the two mouths of the river, curls away from the broken
// shelf, and breaks into droplets before reaching the atmospheric shell.
export function cascades(clock: { value: number }, visibility: { value: number }) {
  const group = new T.Group();
  const water = new T.ShaderMaterial({
    uniforms: { time: clock, altitude: visibility, rivulets: { value: texture('cloud') } },
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    vertexShader: `
       varying vec2 st;
       void main(){
         st=uv;
         gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
       }`,
    fragmentShader: `
       varying vec2 st;
       uniform sampler2D rivulets;
       uniform float time,altitude;
       void main(){
         float t=st.y;
         float k=st.x+.018*t*sin(t*16.-time*2.);
         float cloud=texture2D(rivulets,fract(vec2(k*.46,t-time*.67))).r;
         float curtains=pow(abs(cos(k*16.+.41*sin(t*13.-time*6.))),.63);
         float crest=pow(.5+.5*cos(k*93.+sin(41.*t-time*19.)),3.);
         float spray=.45+1.54*cloud+.29*crest;
         float roll=smoothstep(.08,.31,t);
         vec3 c=mix(vec3(.091,.489,.487),vec3(.69,.94,1.),roll*spray);
         float rim=smoothstep(0.,.11,k)*(1.-smoothstep(.85,1.,k));
         gl_FragColor=vec4(c,altitude*rim*(.29+curtains*spray)*(1.-smoothstep(.54,.97,t)));
       }`,
  });
  water.forceSinglePass = true;
  const rng = random(0xe4c3);
  const foam: T.Vector3[] = [];
  for (const [x, z, span, drop] of [
    [-8.6, 60.9, 6.4, 28],
    [-10.6, -60.6, 4.76, 25],
    [-49, 37, 2.93, 24],
    [24, 56.5, 2.39, 22],
  ] as const) {
    const sheet = new T.PlaneGeometry(1, 1, 29, 53);
    const p = sheet.attributes.position!,
      uv = sheet.attributes.uv!;
    const az = Math.atan2(x, z);
    for (let i = 0; i < p.count; i++) {
      const u = uv.getX(i) - 0.5,
        t = uv.getY(i);
      const rad = 57.81 + 9.21 * (1 - Math.exp(-7.73 * t)) + t * 1.21;
      const k = u * span * (0.88 + 0.77 * t * t);
      const y = -0.27 - drop * t * t + 0.36 * sin(u * 31) * sin(PI * t);
      p.setXYZ(i, rad * sin(az) + k * cos(az), y, rad * cos(az) - k * sin(az));
    }
    const cascade = new T.Mesh(sheet, water);
    cascade.renderOrder = 6;
    group.add(cascade);
    for (let i = 0; i < 196; i++) {
      const t = rng(),
        k = span * (rng() - 0.5) * (1 + t);
      const rad = 66.5 + rng() * 2.38;
      foam.push(new V(rad * sin(az) + k * cos(az), -4.1 - t * drop, rad * cos(az) - k * sin(az)));
    }
  }
  const mist = new T.PointsMaterial({
    color: 0x9fe5ee,
    transparent: true,
    size: 1.55,
    map: soft(true),
    depthWrite: false,
    blending: T.AdditiveBlending,
    opacity: 0.37,
  });
  mist.onBeforeCompile = (s) => {
    s.uniforms.vaSeconds = clock;
    s.vertexShader =
      'uniform float vaSeconds;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      transformed.y+=2.91*cos(vaSeconds*1.83+position.z+position.x*11.);
      transformed.x+=.39*sin(vaSeconds*2.33+position.x);
    `,
      );
  };
  group.add(new T.Points(new T.BufferGeometry().setFromPoints(foam), mist));
  return group;
}
