import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { HostSite } from './hosts';
import { terrains, nests } from './skinland';
import { V, TAU, PI, texture, random } from './material';
const { sin, cos, hypot } = Math;

// The long ridges on flyers are hollow respiratory arches. At the inner
// edge, strands hang in the lee of the wing. On gods, the same tissue
// folds back on itself in a crown protecting the central brood.
export function crowns(site: HostSite) {
  const group = new T.Group();
  const { role, seed } = site;
  const { contact, bed, width } = terrains[role]!;
  const rng = random(seed * 753 + 52);
  const tubes: T.BufferGeometry[] = [];
  const beads: T.Matrix4[] = [];
  const stamp = new T.Object3D();
  const pearl = (p: T.Vector3, r: number) => {
    stamp.position.copy(p);
    stamp.scale.set(r, r * 1.41, r);
    stamp.updateMatrix();
    beads.push(stamp.matrix.clone());
  };
  const core = new T.MeshStandardMaterial({
    roughness: 0.27,
    metalness: 0.28,
    emissive: site.tip,
    emissiveIntensity: 0.47,
    color: site.tip,
  });
  const bubble = new T.MeshPhysicalMaterial({
    color: site.water,
    clearcoat: 1,
    roughness: 0.09,
    metalness: 0.19,
    iridescence: 1,
    transparent: true,
    opacity: 0.46,
    depthWrite: false,
    bumpMap: texture('velvet'),
    bumpScale: 0.0018,
  });
  bubble.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
     float rim=1.-clamp(abs(dot(normal,normalize(vViewPosition))),0.,1.);
     diffuseColor.a=.094+.86*rim*rim;
     outgoingLight+=rim*rim*vec3(.69,.75,.9);
     #include <opaque_fragment>
   `,
    );
  };
  function spine(path: T.Vector3[], r: number, n: number) {
    const tube = new T.TubeGeometry(new T.CatmullRomCurve3(path), n, r, 9);
    const p = tube.attributes.position!,
      uv = tube.attributes.uv!;
    const cols: number[] = [];
    for (let i = 0; i < p.count; i++) {
      const t = uv.getX(i),
        v = uv.getY(i);
      const a = path.length - 1;
      const centre = new V().fromBufferAttribute(p, i);
      const normal = new V().fromBufferAttribute(tube.attributes.normal!, i);
      const bulge =
        0.33 * cos(t * PI * 2) + 0.133 * sin(t * PI * 2 * a + sin(v * TAU * 3)) + 0.09 * cos(v * TAU * 3 + t * 12);
      centre.addScaledVector(normal, r * bulge);
      p.setXYZ(i, centre.x, centre.y, centre.z);
      const edge = 0.38 + 0.61 * sin(PI * t);
      cols.push(edge, edge * (0.71 + 0.28 * v), edge * (0.84 + 0.16 * v));
      uv.setXY(i, t * 4, v);
    }
    tube.setAttribute('color', new T.Float32BufferAttribute(cols, 3));
    tube.computeVertexNormals();
    tubes.push(tube);
  }
  if (role === 2 || role === 3) {
    // Bridges occur in groups matching the host's respiratory rhythm.
    const path = role === 2 ? [-8.26, -6.14, -4.73, -3.61, 6.42, 7.88] : [-6.1, -3.53, 5.15, 8.35];
    for (let j = 0; j < path.length; j++) {
      const z = path[j]! + 0.19 * sin(seed + j),
        x = bed(z);
      const span = width(z) + (role === 2 ? 1.13 : 1.75);
      const rise = (role === 2 ? 1.91 : 2.67) + 0.37 * cos(j * 1.73);
      const left = contact(x - span, z) - 0.13,
        right = contact(x + span, z) - 0.13;
      const line = [];
      for (let i = 0; i <= 26; i++) {
        const a = i / 26,
          b = PI * a;
        const u = x - span * cos(b),
          v = z + (0.34 + 0.16 * sin(a * 12)) * sin(b);
        const y = (1 - a) * left + a * right + rise * sin(b) ** 0.83;
        const p = new V(u, y, v);
        line.push(p);
        if (i < 4 || i > 22 || i % 2) continue;
        const length = (0.17 + 0.56 * rng()) * rise * 0.69;
        const bottom = p.clone().add(new V(0.047 * sin(i), -length, 0.046));
        spine([p, p.clone().add(new V(0.087 * cos(i), -length * 0.44, -0.06)), bottom], 0.009, 10);
        pearl(bottom, 0.032 + rng() * 0.048);
      }
      spine(line, role === 2 ? 0.094 : 0.137, 78);
    }
  }
  if (role === 4) {
    const x = bed(-4.37),
      z = -4.37;
    const floor = contact(x, z);
    for (let i = 0; i < 17; i++) {
      const a = (i * TAU) / 17;
      const r = 2.78 + 0.23 * cos(5 * a);
      const h = 3.56 + 0.73 * sin(a * 3 + seed);
      const u = x + r * cos(a),
        v = z + 1.79 * sin(a);
      const tip = new V(x + 1.43 * cos(a + 0.68), floor + h, z + 1.32 * sin(a + 0.68));
      const root = new V(u, contact(u, v) - 0.12, v);
      spine(
        [
          root,
          new V(u, floor + 0.73, v),
          new V(x + 2.52 * cos(a + 0.27), floor + h * 0.76, z + 1.63 * sin(a + 0.27)),
          tip,
        ],
        0.055 + 0.036 * rng(),
        28,
      );
      pearl(tip, 0.087);
    }
    for (let i = 0; i < 3; i++) {
      const line = [];
      const radius = 1.28 + 0.47 * i;
      for (let j = 0; j <= 60; j++) {
        const a = (j * TAU) / 60;
        const x0 = radius * cos(a),
          y0 = radius * sin(a);
        const p = new V(x + x0, floor + 3.19 + y0, z + 0.46 * sin(a * 3 + i * 1.83));
        if (j % 4 === 0) pearl(p, 0.027);
        line.push(p);
      }
      spine(line, 0.024 + i * 0.006, 94);
    }
  }
  if (tubes.length) {
    const skin = texture('chitin');
    const tissue = new T.MeshPhysicalMaterial({
      map: skin,
      bumpMap: skin,
      bumpScale: 0.0046,
      roughness: 0.29,
      metalness: 0.27,
      iridescence: 0.53,
      clearcoat: 0.37,
      emissiveMap: skin,
      emissive: site.tip,
      emissiveIntensity: 0.316,
      vertexColors: true,
    });
    group.add(new T.Mesh(mergeGeometries(tubes), tissue));
    tubes.forEach((t) => t.dispose());
  }
  const oval = new T.SphereGeometry(1, 14, 10);
  const jewels = new T.InstancedMesh(oval, core, beads.length);
  for (let i = 0; i < beads.length; i++) jewels.setMatrixAt(i, beads[i]!);
  if (beads.length) group.add(jewels);
  // Pollen drifts away from a flower, crossing into a courier's slipstream.
  // The crown holds its eggs in stationary orbits above the central hollow.
  const count = role === 0 ? 108 : role === 5 ? 73 : role === 4 ? 33 : 0;
  const globes = new T.InstancedMesh(oval, bubble, count),
    embryos = new T.InstancedMesh(oval, core, count);
  if (count) group.add(globes, embryos);
  globes.frustumCulled = embryos.frustumCulled = false;
  const positions = Array.from({ length: count }, (_, i) => {
    const [u, v] = nests[i % nests.length]!;
    const x = u + 1.36 * cos(i * 2.39),
      z = v + 1.31 * sin(i * 2.39);
    return { x, z, y: contact(x, z), phase: rng() * TAU, r: 0.071 + rng() ** 2 * 0.22 };
  });
  function frame(t: number, beat: T.Vector3, blessed: boolean) {
    core.emissiveIntensity = 0.49 + 0.47 * sin(t * 1.46) ** 6 + (blessed ? 0.71 : 0);
    for (let i = 0; i < count; i++) {
      const { x, y, z, phase, r } = positions[i]!;
      const k = (phase / TAU + t * (0.078 + 0.029 * sin(i))) % 1;
      const age = beat.z - hypot(x - beat.x, z - beat.y) / 6.37;
      const spread = age <= 0 || age > 2 ? 0 : sin(age * PI * 0.5);
      let scale = r * sin(k * PI) ** 0.63;
      if (role === 4) {
        const a = t * 0.66 + i * 2.399963;
        const d = i ? 0.37 + 0.61 * sin(phase) ** 2 : 0;
        stamp.position.set(
          bed(-4.37) + d * cos(a),
          contact(bed(-4.37), -4.37) + 3.19 + d * sin(a),
          -4.37 + 0.61 * sin(phase + t * 0.31),
        );
        scale = i ? r * 0.53 : 0.59 + 0.071 * sin(t * 2.36);
      } else {
        stamp.position.set(
          x + 0.29 * cos(t + phase) + k * (role === 5 ? 2.54 : 0.51),
          y + k * 3.47 + 0.44 * spread,
          z + 0.41 * sin(phase + t * 0.76),
        );
      }
      stamp.scale.setScalar(scale);
      stamp.updateMatrix();
      globes.setMatrixAt(i, stamp.matrix);
      stamp.scale.multiplyScalar(0.324 + 0.084 * sin(phase + t));
      stamp.updateMatrix();
      embryos.setMatrixAt(i, stamp.matrix);
    }
    if (count) globes.instanceMatrix.needsUpdate = embryos.instanceMatrix.needsUpdate = true;
  }
  return { group, frame };
}
