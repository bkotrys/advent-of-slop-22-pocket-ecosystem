import * as T from 'three';
import { V, PI, TAU, random, texture } from './material';
import { clamp } from './ecology';
import { channel } from './wilderness';
import { fingerling } from './migration';

const { sin, cos, hypot } = Math;

// The young stay in the lee of the bank. A passing observer or a hunting
// adult flushes a school out of the water before they settle downstream.
export function shallows() {
  const rng = random(826);
  const group = new T.Group();
  const skin = texture('chitin');
  const n = 81;
  const fry = new T.InstancedMesh(
    fingerling(),
    new T.MeshStandardMaterial({
      map: skin,
      emissiveMap: skin,
      emissive: 0x9addff,
      emissiveIntensity: 1.04,
      metalness: 0.53,
      roughness: 0.19,
      side: T.DoubleSide,
    }),
    n,
  );
  const rings = new T.InstancedMesh(
    new T.RingGeometry(0.87, 1, 39),
    new T.MeshBasicMaterial({
      transparent: true,
      opacity: 0.37,
      side: T.DoubleSide,
      depthWrite: false,
      blending: T.AdditiveBlending,
    }),
    n,
  );
  rings.renderOrder = 4;
  const spots = Array.from({ length: n }, (_, i) => {
    const pool = Math.floor(i / 9);
    const spot = {
      row: -32 + pool * 8.01,
      bias: rng() * 2.9 - 1.45,
      phase: rng() * TAU,
      speed: 0.74 + rng() * 0.51,
      k: 0.21 + 0.33 * rng(),
      t: -10,
      splash: new V(),
      previous: -1,
      startled: false,
    };
    fry.setColorAt(i, new T.Color(i % 5 ? 0x59dce9 : 0xeecc9f));
    return spot;
  });
  fry.frustumCulled = rings.frustumCulled = false;
  group.add(fry, rings);
  const stone = new T.Object3D();
  const color = new T.Color();
  function frame(t: number, eye: T.Vector3) {
    group.visible = eye.y < 47 && Math.abs(eye.x + 9) < 39;
    if (!group.visible) return;
    let m = 0,
      k = 0;
    for (const a of spots) {
      if (Math.abs(a.row - eye.z) > 29) continue;
      const phase = t * a.speed + a.phase;
      const z = a.row + 3.46 * sin(phase * 0.56) + 0.47 * sin(phase * 1.72);
      const x = channel(z) + a.bias + 0.46 * cos(phase);
      const alarm = hypot(eye.x - x, eye.z - z, eye.y + 0.3) < 4.03;
      const splash = (t * 0.83 + a.row * 0.42 + 0.21 * a.phase + 450) % 7.3;
      if (((alarm && !a.startled) || splash < 0.18) && t - a.t > 3.41) a.t = t;
      a.startled = alarm;
      const flight = clamp((t - a.t) / 0.824);
      const h = -0.433 + 0.047 * sin(phase * 3.1) + 3.42 * flight * (1 - flight);
      stone.position.set(x, h, z);
      const speed = 1.94 * cos(phase * 0.56) + 0.81 * cos(phase * 1.72);
      const dx = ((channel(z + 0.023) - channel(z - 0.023)) / 0.046) * speed - 0.46 * sin(phase);
      stone.rotation.set(
        flight < 1 ? -0.86 + 1.71 * flight : 0,
        Math.atan2(dx, speed),
        0.33 * sin(phase * 3),
        'YXZ',
      );
      stone.scale.set(a.k, a.k, a.k * 1.41);
      stone.updateMatrix();
      fry.setMatrixAt(m++, stone.matrix);
      if (a.previous > -0.306 && h <= -0.306) a.splash.copy(stone.position);
      a.previous = h;
      const u = (t - a.t - 0.801) / 1.34;
      if (u < 0 || u >= 1 || !a.splash.lengthSq()) continue;
      const r = 0.103 + Math.sqrt(u) * 1.13;
      stone.position.set(a.splash.x, -0.29, a.splash.z + 0.23 * u);
      stone.rotation.set(-PI / 2, 0, 0.21);
      stone.scale.setScalar(r);
      stone.updateMatrix();
      rings.setMatrixAt(k, stone.matrix);
      rings.setColorAt(k++, color.set(0xa6f9ff).multiplyScalar((1 - u) ** 2));
    }
    fry.count = m;
    rings.count = k;
    fry.instanceMatrix.needsUpdate = rings.instanceMatrix.needsUpdate = true;
    if (rings.instanceColor) rings.instanceColor.needsUpdate = true;
  }
  return { group, frame };
}
