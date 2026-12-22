import * as T from 'three';
import { dyes } from './animals';
import { TAU, V, random, stamp, soft } from './material';
function field(r: number) {
  // Luminous, drifting suspension beyond the focal plane of the lens.
  const background = stamp(
    'fluid' + r,
    (g, s) => {
      const rng = random(r + 13);
      const tint = dyes[r]!,
        c = g.createRadialGradient(s * 0.48, s * 0.27, 0, s * 0.53, s * 0.25, s * 0.81);
      c.addColorStop(0, ['#27857c', '#6374a6', '#a4432b'][r]!);
      c.addColorStop(0.64, tint[3]);
      c.addColorStop(1, '#040c18');
      g.fillStyle = c;
      g.fillRect(0, 0, s, s);
      for (let i = 0; i < 290; i++) {
        const x = rng() * s,
          y = rng() * s,
          p = rng() ** 4 * 62 + 2;
        const l = g.createRadialGradient(x, y, 0, x, y, p);
        l.addColorStop(0, tint[2] + '04');
        l.addColorStop(0.75, tint[2] + '0e');
        l.addColorStop(0.86, tint[2] + '16');
        l.addColorStop(1, tint[2] + '00');
        g.fillStyle = l;
        g.fillRect(x - p, y - p, p * 2, p * 2);
      }
    },
    1024,
  );
  background.wrapS = T.MirroredRepeatWrapping;
  return background;
}
// The membrane is a sphere of linked vesicles surrounding the camera. The
// distant half remains in view as the lens orbits the colony.
function membrane(r: number) {
  const g = new T.Group(),
    rng = random(710 + r),
    palette = dyes[r]!;
  const skin = new T.MeshStandardMaterial({
    roughness: 0.19,
    metalness: 0.43,
    transparent: true,
    opacity: 0.58,
    depthWrite: false,
    color: palette[0],
  });
  const shell = new T.InstancedMesh(new T.SphereGeometry(1, 10, 7), skin, 780);
  const piece = new T.Object3D();
  for (let i = 0; i < 780; i++) {
    const d = new V().setFromSphericalCoords(14.4 + rng() * 3.6, Math.acos(rng() * 2 - 1), TAU * rng());
    piece.position.copy(d);
    const k = 0.189 + 0.594 * rng() ** 2;
    piece.scale.set(k * 1.52, k, k * 0.87);
    piece.lookAt(0, 0, 0);
    piece.updateMatrix();
    shell.setMatrixAt(i, piece.matrix);
    shell.setColorAt(i, new T.Color(palette[i % 3 === 0 ? 2 : 4]));
  }
  g.add(shell);
  const material = new T.MeshStandardMaterial({
    color: palette[5],
    emissive: palette[0],
    emissiveIntensity: 0.13,
    transparent: true,
    opacity: 0.38,
    depthWrite: false,
  });
  for (let j = 0; j < 20; j++) {
    const points = Array.from({ length: 42 }, (_, i) => {
      const h = (i / 41) * TAU;
      return new V().setFromSphericalCoords(
        13.54 + 0.77 * Math.sin(6 * h + j),
        h,
        0.35 * Math.sin(5 * h + 1.12 * j) + j * 0.34,
      );
    });
    const path = new T.CatmullRomCurve3(points, true);
    const cord = new T.Mesh(new T.TubeGeometry(path, 140, 0.036 + 0.073 * rng(), 6, true), material);
    cord.rotation.z = j * 0.32;
    g.add(cord);
  }
  const lamp = new T.PointLight(palette[1], 78, 26);
  lamp.position.set(-5.3, 1, -7.6);
  g.add(lamp);
  return g;
}
export function fluidWorld(r: number, l: number, scene: T.Scene) {
  const group = new T.Group();
  scene.fog = new T.FogExp2(dyes[r]![3], 0.046);
  const photo = field(r);
  photo.repeat.set(5, 1);
  const mat = new T.MeshBasicMaterial({ map: photo, side: T.BackSide, depthWrite: false, fog: false });
  const bubble = new T.Mesh(new T.SphereGeometry(160, 48, 31), mat);
  bubble.renderOrder = -12;
  group.add(bubble);
  const wall = membrane(r);
  wall.scale.setScalar(l === 4 ? 2.16 : 3.47);
  if (l === 4) group.add(wall);
  const rng = random(33 + r + l);
  const pores = new T.InstancedMesh(
    new T.IcosahedronGeometry(1, 1),
    new T.MeshStandardMaterial({
      roughness: 0.13,
      color: dyes[r]![5],
      transparent: true,
      opacity: 0.22,
      metalness: 0.51,
      depthWrite: false,
    }),
    2500,
  );
  const unit = new T.Object3D();
  for (let i = 0; i < pores.count; i++) {
    unit.position.set((rng() - 0.5) * 122, (rng() - 0.39) * 42, (rng() - 0.5) * 122);
    unit.scale.setScalar(0.046 + 0.36 * rng() ** 8);
    unit.updateMatrix();
    pores.setMatrixAt(i, unit.matrix);
  }
  group.add(pores);
  const fiber = new T.MeshStandardMaterial({ color: dyes[r]![0], roughness: 0.24, metalness: 0.61 });
  for (let i = 0; i < 32; i++) {
    const a = TAU * rng(),
      rr = 13 + 47 * rng();
    const points = Array.from({ length: 16 }, (_, k) => {
      const u = k / 15;
      return new V(Math.cos(a) * rr - 8 + 16 * u, (u - 0.32) * 36, Math.sin(a) * rr + 1.53 * Math.cos(k * 1.13));
    });
    const curve = new T.CatmullRomCurve3(points);
    const strand = new T.Mesh(new T.TubeGeometry(curve, 64, 0.082 + rng() * 0.49, 9, false), fiber);
    group.add(strand);
  }
  const specs = Array.from(
    { length: 4300 },
    () => new V((rng() - 0.5) * 128, (rng() - 0.31) * 51, (rng() - 0.5) * 128),
  );
  const flecks = new T.Points(
    new T.BufferGeometry().setFromPoints(specs),
    new T.PointsMaterial({
      color: dyes[r]![2],
      depthWrite: false,
      transparent: true,
      blending: T.AdditiveBlending,
      map: soft(true),
      size: 0.16,
    }),
  );
  const sun = new T.DirectionalLight(dyes[r]![4], 3.24);
  sun.position.set(-1, 4, 2);
  const rim = new T.DirectionalLight(dyes[r]![2], 4.6);
  rim.position.set(1, 3, -4);
  group.add(flecks, sun, rim, new T.HemisphereLight(dyes[r]![2], dyes[r]![0], 1.61));
  function frame(
    t: number,
    eye: T.Vector3,
    energy: number,
    _rain: boolean,
    drift: boolean,
    gift: boolean,
    dusk: number,
  ) {
    flecks.rotation.y = 0.013 * t;
    pores.rotation.y = -0.016 * t;
    pores.position.y = 0.4 * Math.cos(t);
    wall.rotation.y = 0.017 * t;
    wall.rotation.x = Math.sin(0.14 * t) * 0.17;
    bubble.position.copy(eye);
    mat.color.setScalar((l === 4 ? 0.27 : 0.64) * (0.52 + energy * 0.41) * (1 - 0.59 * dusk));
    flecks.material.size = 0.21 + (drift ? 0.18 : 0);
    rim.intensity = gift ? 8.41 : 4.7;
  }
  return { group, frame };
}
