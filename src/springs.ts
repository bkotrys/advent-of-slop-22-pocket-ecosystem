import * as T from 'three';
import { PI, TAU, V, random, texture, soft } from './material';
import { height } from './wilderness';
import type { Block } from './travel';

const { sin, cos } = Math;

// Paired banks of tidal ice and hot vents grow around the same underground
// current. Its surface activity responds to the presence of the local god.
export function springs(obstacles: Block[]) {
  const group = new T.Group();
  const rng = random(9957);
  const sites = [
    [25.8, -6.8, 1.63],
    [38.1, -13.6, 2.1],
    [35, 14, 0.91],
    [27, 24, 1.54],
    [45, 3.8, 1.42],
  ] as const;
  const basalt = new T.CylinderGeometry(0.61, 1.37, 1, 25, 11, true);
  const v = basalt.attributes.position!,
    uv = basalt.attributes.uv!;
  for (let i = 0; i < v.count; i++) {
    const h = uv.getY(i),
      a = uv.getX(i) * TAU;
    const d = 0.79 + 0.16 * cos(a * 7) + 0.083 * sin(a * 13 + h * 8) + 0.22 * h ** 5;
    v.setXYZ(
      i,
      v.getX(i) * d + 0.169 * h * h,
      h * 1.67 + 0.12 * cos(3 * a) * h,
      v.getZ(i) * d + 0.051 * sin(7 * h),
    );
  }
  basalt.computeVertexNormals();
  const rock = texture('crag');
  const tubes = new T.InstancedMesh(
    basalt,
    new T.MeshStandardMaterial({
      map: rock,
      bumpMap: rock,
      bumpScale: 0.21,
      roughness: 0.74,
      metalness: 0.16,
      side: T.DoubleSide,
      color: 0xbb7d65,
    }),
    sites.length * 7,
  );
  const pools = new T.InstancedMesh(
    new T.CircleGeometry(0.482, 27).rotateX(-PI * 0.5),
    new T.MeshBasicMaterial({ color: 0xff982c, side: T.DoubleSide }),
    tubes.count,
  );
  const p = new T.Object3D(),
    origins: T.Vector3[] = [];
  sites.forEach(([x, z, k], j) => {
    for (let i = 0; i < 7; i++) {
      const a = (i * TAU) / 6;
      const radius = i ? k * 1.21 : 0;
      const d = i ? k * (0.21 + 0.53 * rng()) : k;
      const u = x + radius * cos(a),
        w = z + radius * sin(a);
      const floor = height(u, w) - 0.24;
      p.position.set(u, floor, w);
      p.scale.set(d, d, d);
      p.rotation.set(i ? 0.14 * cos(a) : 0, a, i ? 0.24 * sin(a) : 0);
      p.updateMatrix();
      tubes.setMatrixAt(j * 7 + i, p.matrix);
      const at = new V(0.152, 1.55, 0).applyMatrix4(p.matrix);
      p.position.copy(at);
      p.updateMatrix();
      pools.setMatrixAt(j * 7 + i, p.matrix);
      if (!i) {
        origins.push(at);
        obstacles.push({ x, z, radius: 1.04 * k, bottom: floor, top: floor + 1.79 * k });
      }
    }
  });
  tubes.receiveShadow = true;
  const points: number[] = [],
    angle: number[] = [];
  for (let i = 0; i < 1600; i++) {
    const j = i % sites.length;
    origins[j]!.toArray(points, i * 3);
    angle.push(rng() * TAU, rng(), rng(), j);
  }
  const ash = new T.BufferGeometry();
  ash.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  ash.setAttribute('arc', new T.Float32BufferAttribute(angle, 4));
  const time = { value: 0 },
    calm = { value: 0 };
  const cloud = new T.Points(
    ash,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      uniforms: { time, calm },
      vertexShader: `
    attribute vec4 arc;
    uniform float time,calm;
    varying float heat;
    void main(){
      float t=mod(.48*time+arc.w*.37,2.63);
      float e=smoothstep(.04,.31,t)*(1.-smoothstep(.41,1.24,t));
      float a=arc.x;
      float u=fract(.63*time+arc.y);
      float speed=(.36+.77*arc.z)*(.71+e*5.2)*(1.-.86*calm);
      vec3 p=position;
      float d=(.13+u*.44)*sqrt(speed);
      p.xz+=vec2(cos(a),sin(a))*d;
      p.y+=4.*u*(1.-u)*speed-.11;
      vec4 mv=modelViewMatrix*vec4(p,1.);
      heat=(1.-u)*(.56+.77*e);
      gl_Position=projectionMatrix*mv;
      gl_PointSize=clamp(109.*(.29+heat)/max(.21,-mv.z),1.,21.);
    }`,
      fragmentShader: `
    varying float heat;
    void main(){
      float r=2.*length(gl_PointCoord-.5);
      float flame=pow(max(0.,1.-r),2.);
      gl_FragColor=vec4(vec3(1.,.181+.396*heat,.031)*heat,flame);
    }`,
    }),
  );
  cloud.frustumCulled = false;
  group.add(tubes, pools, cloud);
  // The rims of a hollow arch are built from the same column over and over,
  // like crystals nucleating along a seam. Each catches light at its own angle.
  const shard = new T.CylinderGeometry(0.066, 0.306, 1, 5, 3);
  const verts = shard.attributes.position!;
  for (let i = 0; i < verts.count; i++) {
    const t = verts.getY(i) + 0.5;
    verts.setXYZ(i, verts.getX(i) * (0.72 + 1.21 * sin(t * PI)), t, verts.getZ(i) + 0.21 * t * t);
  }
  shard.computeVertexNormals();
  const frost = new T.InstancedMesh(
    shard,
    new T.MeshPhysicalMaterial({
      color: 0xb3eeff,
      roughness: 0.19,
      flatShading: true,
      metalness: 0.59,
      iridescence: 0.37,
      clearcoat: 0.71,
      emissive: 0x225d8e,
      emissiveIntensity: 0.42,
    }),
    sites.length * 86,
  );
  const stars: T.Vector3[] = [];
  sites.forEach(([x, z, k], j) => {
    const y = height(-x, z),
      orient = j * 1.319 + 0.36;
    const root = new T.Object3D();
    root.position.set(-x, y, z);
    root.rotation.y = orient;
    root.scale.setScalar(k);
    root.updateMatrix();
    for (let i = 0; i < 86; i++) {
      const a = (i / 85) * PI,
        d = 2.1 + 0.4 * rng();
      const long = i % 6 === 0;
      const length = (long ? 1.54 : 0.39) + rng() ** 2 * 0.91;
      p.position.set(d * cos(a), -0.4 + 2.01 * d * sin(a), rng() * 0.52 - 0.26);
      p.scale.set(0.36 + 0.51 * rng(), length, 0.4 + 0.61 * rng());
      p.rotation.set(-0.27 + 0.54 * rng(), i * 1.36, a - PI * 0.5 + 0.26 * sin(i), 'ZXY');
      p.updateMatrix();
      const m = p.matrix.clone().premultiply(root.matrix);
      frost.setMatrixAt(j * 86 + i, m);
      frost.setColorAt(j * 86 + i, new T.Color(i % 6 ? 0x9accff : 0xefffff).multiplyScalar(0.53 + rng() * 0.58));
      if (long) stars.push(new V(0, 1, 0.21).applyMatrix4(m));
    }
  });
  const frostlight = new T.Points(
    new T.BufferGeometry().setFromPoints(stars),
    new T.PointsMaterial({
      map: soft(true),
      size: 0.61,
      color: 0x87edff,
      opacity: 0.65,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
    }),
  );
  group.add(frost, frostlight);
  return {
    group,
    frame(t: number, west: number, east: number) {
      time.value = t;
      calm.value = east;
      frostlight.material.size = 0.53 + west * 1.68 + 0.21 * sin(t * 1.73);
      frost.material.emissiveIntensity = 0.33 + west * (0.61 + 0.36 * sin(t * 1.37));
    },
  };
}
