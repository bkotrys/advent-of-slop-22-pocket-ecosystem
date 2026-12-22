import * as T from 'three';
import { base, houses } from './life';
import { clamp, type Ecology } from './ecology';
import { PI, TAU, V, texture, random, soft } from './material';
import { design } from './animals';

const { sin, cos } = Math;
const up = new V(0, 1, 0);
// Tiny crowns and herds around the rim let you recognise a habitat from
// outside. Each miniature samples the very same populations as the full valley.
export function miniature(places: T.Vector3[], planet: T.Group) {
  const rng = random(80391);
  const bark = new T.MeshStandardMaterial({ map: texture('moss'), roughness: 0.71 });
  const fabric = new T.MeshStandardMaterial({
    map: texture('mantle'),
    side: T.DoubleSide,
    roughness: 0.42,
    emissiveMap: texture('mantle'),
    emissive: 0xffd883,
    emissiveIntensity: 0.46,
  });
  const cap = new T.SphereGeometry(1, 17, 7);
  const pos = cap.attributes.position!;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      z = pos.getZ(i),
      a = Math.atan2(z, x);
    const k = 1 + 0.17 * sin(a * 6);
    pos.setXYZ(i, x * k, pos.getY(i) * 0.27 + 0.12 * cos(a * 3) * Math.hypot(x, z), z * k);
  }
  cap.computeVertexNormals();
  const stem = new T.CylinderGeometry(0.104, 0.181, 1, 6);
  const crystals = new T.OctahedronGeometry(1, 0);
  const object = new T.Object3D();
  const halos = new T.SpriteMaterial({
    map: soft(true),
    transparent: true,
    opacity: 0.478,
    depthWrite: false,
    blending: T.AdditiveBlending,
  });
  const areas = places.map((normal, r) => {
    const anchor = new T.Group();
    anchor.quaternion.setFromUnitVectors(up, normal);
    planet.add(anchor);
    const local = r === 1 ? crystals : cap;
    const trees = 48;
    const poles = new T.InstancedMesh(stem, bark, trees);
    const coat =
      r === 1
        ? new T.MeshStandardMaterial({
            emissive: 0x5ddfff,
            emissiveIntensity: 0.67,
            roughness: 0.16,
            metalness: 0.4,
          })
        : fabric;
    const crowns = new T.InstancedMesh(local, coat, trees);
    anchor.add(poles, crowns);
    const halo = new T.Sprite(halos.clone());
    halo.material.color.set(houses[r]!.color);
    halo.scale.setScalar(0.41);
    halo.position.y = 1.045;
    anchor.add(halo);
    const sites = Array.from({ length: trees }, (_, i) => {
      const a = TAU * rng(),
        d = 0.035 + rng() * 0.266;
      const u = new V(d * cos(a), 1, d * sin(a)).normalize();
      object.quaternion.setFromUnitVectors(up, u);
      const tint = new T.Color(houses[r]!.color);
      if (r === 0) tint.lerp(new T.Color(0xff9c6a), rng());
      poles.setColorAt(i, tint);
      crowns.setColorAt(i, tint);
      return { u, scale: 0.016 + 0.072 * rng() ** 2, order: rng() };
    });
    let lastSize = -1;
    const grow = (supply: number) => {
      const density = Math.round(supply * 30);
      if (density === lastSize) return;
      lastSize = density;
      sites.forEach(({ u, scale, order }, i) => {
        const s = scale * (0.41 + 0.72 * supply) * (order < supply ? 0.98 : 0.31);
        object.quaternion.setFromUnitVectors(up, u);
        object.scale.setScalar(s);
        object.position.copy(u).multiplyScalar(0.996 + s * 0.5);
        object.updateMatrix();
        poles.setMatrixAt(i, object.matrix);
        object.position.copy(u).multiplyScalar(0.996 + s);
        if (r === 1) object.scale.set(s * 0.23, s * 0.62, s * 0.23);
        else object.scale.setScalar(s * 0.475);
        object.updateMatrix();
        crowns.setMatrixAt(i, object.matrix);
      });
      poles.instanceMatrix.needsUpdate = crowns.instanceMatrix.needsUpdate = true;
    };
    grow(0.69);
    const factory = design(base(r) + 2);
    const flock = Array.from({ length: 3 }, (_, i) => {
      const actor = factory();
      actor.group.scale.setScalar(0.039 - i * 0.009);
      anchor.add(actor.group);
      return actor;
    });
    return (t: number, eco: Ecology) => {
      const level = clamp(eco.count[base(r)]! * 0.76 + eco.nutrient(r, 1) * 0.52);
      grow(level);
      halo.material.opacity = (0.28 + 0.18 * sin(2 * t + r)) * (eco.active(r) ? 2.6 : 1);
      flock.forEach(({ group, pose }, i) => {
        const a = t * 0.49 - i * 0.476 + r * PI * 0.351;
        group.visible = i < Math.ceil(eco.count[base(r) + 2]! * 4);
        group.position.set(0.248 * sin(a), 1.121 + 0.041 * sin(t * 1.6 + i), 0.239 * cos(a));
        group.rotation.order = 'YXZ';
        group.rotation.set(0.16 * cos(t), a, -0.27 * sin(a));
        pose(t + i * 0.47, t);
      });
    };
  });
  return (time: number, eco: Ecology) => areas.forEach((frame) => frame(time, eco));
}
