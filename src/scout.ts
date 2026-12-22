import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { V, PI, TAU, texture, soft, ease } from './material';
import { clamp } from './ecology';
const { sin, cos } = Math;

// A winged juvenile alights on the animal's nose, then takes a small bundle
// of spores home. Both ends of the flight live on the moving skeleton.
export function scout() {
  const group = new T.Group();
  const wings: T.Group[] = [];
  const shell = new T.MeshStandardMaterial({ map: texture('velvet'), roughness: 0.27, metalness: 0.39 });
  const wing = new T.MeshPhysicalMaterial({
    map: texture('lamella'),
    side: T.DoubleSide,
    transparent: true,
    opacity: 0.83,
    metalness: 0.27,
    iridescence: 0.89,
    clearcoat: 1,
    roughness: 0.21,
    emissive: 0xffc15d,
    emissiveMap: texture('lamella'),
    emissiveIntensity: 0.71,
  });
  const emission = new T.MeshBasicMaterial({ color: 0xb6fff2 });
  const body: T.BufferGeometry[] = [],
    marks: T.BufferGeometry[] = [];
  function sphere(x: number, y: number, z: number, a: number, b: number, c: number, lit = false) {
    const part = new T.SphereGeometry(1, 11, 8);
    part.scale(a, b, c);
    part.translate(x, y, z);
    (lit ? marks : body).push(part);
  }
  for (let i = 0; i < 9; i++) {
    const k = 1 - i / 12;
    sphere(-i * 0.118, 0.113 * sin(i * 0.36), 0, k * 0.148, k * 0.149, k * 0.151);
    if (i > 2) sphere(-i * 0.118, 0.11 * sin(i * 0.36), 0, k * 0.052, k * 0.157, k * 0.157, true);
  }
  sphere(0.146, 0.051, 0, 0.183, 0.16, 0.17);
  for (const a of [-1, 1]) {
    sphere(0.211, 0.111, 0.119 * a, 0.076, 0.073, 0.064, true);
    sphere(0.242, 0.118, 0.165 * a, 0.041, 0.046, 0.039);
    for (let i = 0; i < 3; i++) {
      const u = i * 0.126;
      const path = new T.CatmullRomCurve3([
        new V(-u, 0.03, 0),
        new V(0.11 - 2 * u, -0.08, 0.21 * a),
        new V(0.146 - 2 * u, -0.249, 0.269 * a),
        new V(0.19 - 2 * u, -0.258, 0.299 * a),
      ]);
      body.push(new T.TubeGeometry(path, 9, 0.014, 5, false));
    }
    const whisker = new T.CatmullRomCurve3([
      new V(0.219, 0.121, 0.046 * a),
      new V(0.284, 0.251, 0.057 * a),
      new V(0.347, 0.472, 0.186 * a),
      new V(0.519, 0.529, 0.321 * a),
    ]);
    body.push(new T.TubeGeometry(whisker, 11, 0.008, 4, false));
    sphere(0.519, 0.529, 0.321 * a, 0.018, 0.024, 0.021, true);
    for (let j = 0; j < 2; j++) {
      const bone = new T.Group();
      bone.position.set(0.043 - 0.23 * j, 0.128, 0.101 * a);
      bone.userData.side = a;
      const fin = new T.PlaneGeometry(1, 1, 13, 22);
      const p = fin.attributes.position!,
        uv = fin.attributes.uv!;
      for (let i = 0; i < p.count; i++) {
        const u = uv.getX(i) - 0.5,
          v = uv.getY(i);
        const f = Math.pow(sin(PI * v), 0.58);
        const x = (j ? -0.66 : 0.23) * v + 0.173 * f + u * f * (0.46 + 0.33 * v);
        p.setXYZ(i, x, 0.13 * sin(PI * v) + 0.049 * sin(u * 15) * v, v * (j ? 0.96 : 1.26) * a);
      }
      fin.computeVertexNormals();
      bone.add(new T.Mesh(fin, wing));
      group.add(bone);
      wings.push(bone);
    }
  }
  group.add(new T.Mesh(mergeGeometries(body), shell), new T.Mesh(mergeGeometries(marks), emission));
  group.scale.setScalar(0.143);
  const trail = Array.from({ length: 42 }, () => new V());
  const pollen = new T.Points(
    new T.BufferGeometry().setFromPoints(trail),
    new T.PointsMaterial({
      map: soft(true),
      transparent: true,
      color: 0xffc871,
      depthWrite: false,
      blending: T.AdditiveBlending,
      size: 0.032,
    }),
  );
  pollen.frustumCulled = false;
  const cloud = new T.Group();
  cloud.add(group, pollen);
  const nose = new V(),
    home = new V(),
    end = new V(),
    wingtip = new V();
  function frame(t: number, head: T.Object3D, back: T.Object3D, skin: number, distance: number, follow = false) {
    cloud.visible = follow || (distance < 13 && skin < 0.51);
    if (!cloud.visible) return;
    const clock = t % 23;
    head.localToWorld(nose.set(0.432, 0.183, 0));
    back.localToWorld(home.set(1.34, 19.821, 1.832));
    const arrived = ease(clamp((clock - 0.18) / 2.19));
    const leave = ease(clamp((clock - 3.68) / 2.74));
    const returnTrip = ease(clamp((clock - 8.47) / 12.6));
    const fly =
      1 - arrived + sin(PI * leave) + sin(PI * returnTrip) + ease(clamp((clock - 20.28) / 1.44)) * returnTrip;
    const turn = TAU * returnTrip;
    end.copy(nose).add(wingtip.set(1.49 * cos(turn) - 0.62, 0.39 + 0.37 * sin(2 * turn), 0.568 + 1.79 * sin(turn)));
    group.position.lerpVectors(end, nose, arrived).lerp(home, leave).lerp(end, returnTrip);
    group.position.y += fly * (0.41 + 0.11 * cos(t * 5.31)) + 0.009 * cos(t * 5);
    group.position.z += sin(leave * PI) * 0.91 + 0.056 * fly * cos(t * 4.68);
    group.position.x += fly * 0.093 * sin(t * 4.2);
    group.rotation.set(
      0.16 * sin(t * 5.2) * fly,
      PI + 0.44 * cos(t * 1.83) - turn,
      -0.24 * arrived * (1 - returnTrip) + 0.12 * sin(t * 3.1),
    );
    for (const [i, b] of wings.entries()) {
      const lag = (i % 2) * 0.24;
      const beat = sin(t * 39 + lag) * fly + sin(t * 5.7 + lag) * (1 - fly);
      b.rotation.x = b.userData.side * (-0.61 - 0.37 * (1 - fly) - (0.221 + 0.571 * fly) * beat);
    }
    const attr = pollen.geometry.attributes.position!;
    pollen.visible = clock > 3.64 && clock < 7.72;
    if (pollen.visible)
      for (let i = 0; i < trail.length; i++) {
        const point = trail[i]!;
        if (!i || !point.lengthSq() || clock < 3.86) point.copy(group.position);
        else point.lerp(trail[i - 1]!, 0.61);
        const k = i / trail.length;
        attr.setXYZ(
          i,
          point.x + 0.081 * k * cos(i + t),
          point.y - 0.196 * k - 0.042 * k * sin(i * 7),
          point.z + 0.19 * k * cos(2 * i + t),
        );
      }
    pollen.material.opacity = 0.95 * clamp((7.72 - clock) / 1.53);
    if (pollen.visible) attr.needsUpdate = true;
  }
  return { cloud, group, frame };
}
