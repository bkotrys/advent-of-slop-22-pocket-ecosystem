import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { houses } from './life';
import { clamp } from './ecology';
import { TAU, PI, V, damp, random, soft, texture } from './material';
import { height } from './wilderness';

const { sin, cos } = Math;
// Fry point down their local Z axis. Only the two lateral sails bend in
// the vertex shader. One draw call can animate a whole migrating school.
export function fingerling() {
  const body = new T.SphereGeometry(1, 11, 7);
  body.scale(0.088, 0.063, 0.364);
  const fin = new T.PlaneGeometry(1, 1, 7, 9);
  const v = fin.attributes.position!,
    uv = fin.attributes.uv!;
  for (let i = 0; i < v.count; i++) {
    const u = uv.getX(i),
      t = uv.getY(i);
    v.setXYZ(
      i,
      t * 0.459,
      0.075 * sin(PI * u) + 0.061 * t * t,
      0.174 - 0.271 * t - 0.464 * u * Math.pow(sin(PI * (0.29 + 0.71 * t)), 0.67),
    );
  }
  fin.computeVertexNormals();
  const tail = new T.PlaneGeometry(1, 1, 1, 6);
  const p = tail.attributes.position!;
  for (let i = 0; i < p.count; i++) {
    const t = tail.attributes.uv!.getY(i);
    p.setXYZ(i, p.getX(i) * (0.069 - 0.063 * t), 0.119 * t * t, -0.26 - 0.41 * t);
  }
  tail.computeVertexNormals();
  const mirrored = fin.clone().scale(-1, 1, 1);
  const combined = mergeGeometries([body, fin, mirrored, tail]);
  for (const g of [body, fin, mirrored, tail]) g.dispose();
  return combined;
}
export function school(r: number, l: number) {
  const n = l > 2 ? 94 : 78;
  const rng = random(838 + r * 570 + l);
  const part = fingerling();
  const mat = new T.MeshStandardMaterial({
    map: texture(r === 1 ? 'chitin' : 'mantle'),
    side: T.DoubleSide,
    roughness: 0.34,
    emissiveMap: texture(r === 1 ? 'chitin' : 'mantle'),
    emissive: houses[r]!.color,
    emissiveIntensity: 0.71,
  });
  const time = { value: 0 };
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.vaTime = time;
    shader.vertexShader =
      'uniform float vaTime;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
       #include <begin_vertex>
       float phase=float(gl_InstanceID)*.87;
       float beat=sin(9.4*vaTime+phase+position.z*2.);
       transformed.y+=max(0.,abs(position.x)-.07)*beat*.85;
       transformed.x+=max(-position.z-.29,0.)*sin(vaTime*5.+phase+position.z*3.)*.45;
     `,
      );
  };
  const mesh = new T.InstancedMesh(part, mat, n);
  mesh.frustumCulled = false;
  const seeds = Array.from({ length: n }, (_, i) => {
    const tint = new T.Color(i % 6 ? 0xffdd9d : 0xffffff);
    if (r === 1) tint.set(0x84f2ff);
    if (r === 2) tint.set(0xff8664);
    mesh.setColorAt(i, tint.multiplyScalar(0.57 + 0.69 * rng()));
    return {
      x: rng() - 0.5,
      y: rng() - 0.5,
      z: rng() - 0.5,
      k: 0.38 + rng() * 0.614,
      a: TAU * rng(),
      pace: 0.64 + 0.38 * rng(),
    };
  });
  const point = new T.Object3D(),
    next = new V(),
    home = new V(),
    following = new V();
  let influenced = 0;
  function anchor(time: number, which: number) {
    const t = time * 0.142 + which * PI * 0.82;
    const x = (which ? 17 : 11) * sin(t - 0.78) + 3.6 * cos(1.7 * t) - 2;
    const z = (which ? 12 : 8.6) * sin(t * 0.842 + 1.24) - 5.8;
    const h = (l >= 3 ? 0.62 : 1.75) + 1.4 * which + 2.55 * (0.5 + 0.5 * sin(t * 1.52 - 2.31));
    return home.set(x, h + (l >= 3 ? 1 : height(x, z)), z);
  }
  function frame(t: number, dt: number, nectar: number, leader: T.Vector3, order: number, food?: T.Vector3) {
    time.value = t;
    influenced = damp(influenced, order, dt, 1.53);
    mat.emissiveIntensity = 0.69 + 0.65 * influenced + nectar * 1.28;
    mesh.count = Math.floor(n * clamp(0.467 + 0.479 * nectar + influenced));
    for (let i = 0; i < mesh.count; i++) {
      const s = seeds[i]!,
        k = i % 2;
      const a = 0.183 * t + i * 0.93;
      const target = (v: T.Vector3, t: number) => {
        const u = t - 2.3 * s.x;
        v.copy(anchor(u, k));
        v.x += s.x * 6.28 + 0.739 * sin(s.a + 0.72 * u);
        v.y += s.y * 2.39 + 0.397 * sin(s.a + u * s.pace * 2);
        v.z += s.z * 4.8 + 0.41 * sin(u * 1.68 + s.a);
        if (food && k === 0)
          v.lerp(following.copy(food).add(new V(1.73 * cos(a + u), 0.71 + 1.06 * s.y, 1.56 * sin(a + u))), 0.87);
        if (influenced > 0.01) {
          following.set(3.41 * cos(a + u * 0.48), s.y * 5.2 + 0.67 * sin(a), 3.41 * sin(a + u * 0.48)).add(leader);
          v.lerp(following, influenced);
        }
        if (l < 3) v.y = Math.max(height(v.x, v.z) + 0.68, v.y);
      };
      target(point.position, t);
      target(next, t + 0.06);
      point.lookAt(next);
      point.rotateZ(0.381 * sin(s.a + 2 * t));
      point.scale.setScalar(s.k * (l >= 3 ? 0.68 : 0.92));
      point.updateMatrix();
      mesh.setMatrixAt(i, point.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }
  return { mesh, frame };
}
// Fine pollen carried by visitors. Streams fork at the warden when a god is
// present, making the local hierarchy visible without diagrams or labels.
export function currents(r: number) {
  const n = 450;
  const xyz = new T.BufferAttribute(new Float32Array(n * 3), 3);
  xyz.setUsage(T.DynamicDrawUsage);
  const geo = new T.BufferGeometry().setAttribute('position', xyz);
  const mat = new T.PointsMaterial({
    color: r === 0 ? 0xffed9b : r === 1 ? 0x9feaff : 0xff9f28,
    transparent: true,
    opacity: 0.91,
    size: 0.156,
    map: soft(true),
    blending: T.AdditiveBlending,
    depthWrite: false,
  });
  const dust = new T.Points(geo, mat);
  dust.frustumCulled = false;
  const start = new V(),
    end = new V(),
    mark = new V(),
    point = new V();
  let due = -20;
  const touch = (p: T.Vector3, t: number) => {
    mark.copy(p);
    due = t + 6.6;
  };
  function frame(t: number, power: number, throne: T.Vector3 | undefined, chain: T.Vector3[]) {
    const stream = throne && power > 0.08;
    const recent = clamp((due - t) / 6.6);
    dust.visible = !!stream || recent > 0;
    if (!dust.visible) return;
    const count = stream ? n : 143;
    mat.size = stream ? 0.184 : 0.118;
    mat.opacity = stream ? 0.78 * power : 0.86 * clamp(recent * 2);
    geo.setDrawRange(0, count);
    for (let i = 0; i < count; i++) {
      const u = (t * 0.47 + i * 0.61803398875) % 1;
      const a = 31 * i + t * 3.1;
      if (i < 143 && recent > 0) {
        const d = (1 - recent) * 5.71 * (0.63 + 0.32 * sin(i));
        point.set(d * cos(a * 0.32), d * 0.69 * (0.77 + sin(7 * i)) + u * 0.41, d * sin(a * 0.32)).add(mark);
      } else {
        const j = i % 6;
        if (j < 3) {
          start.copy(throne!);
          end.copy(chain[3]!);
        } else {
          start.copy(chain[3]!);
          end.copy(chain[j - 3]!);
        }
        point.lerpVectors(start, end, u);
        const d = sin(PI * u);
        point.y += d * (0.66 + 0.23 * sin(a));
        point.x += d * (0.51 * cos(a) + 0.21 * sin(u * 23));
        point.z += d * 0.45 * sin(a);
      }
      xyz.setXYZ(i, point.x, point.y, point.z);
    }
    xyz.needsUpdate = true;
  }
  return { dust, touch, frame, food: (clock: number) => (clock < due ? mark : undefined) };
}
