import * as T from 'three';
import { PI, TAU, texture, V, random, soft } from './material';
import { height } from './wilderness';
import { houses } from './life';
const { sin, cos } = Math;

// The surface of the host becomes a landscape at the next scale. Plants carry
// filaments, grazers a row of plates, flyers a pair of fluted sail membranes,
// and a warden houses a ring of incubating eggs.
export function hostGarden(realm: number, layer: number, host: number) {
  const group = new T.Group();
  const rng = random(realm * 202 + layer * 7 + host);
  const a = texture(host === 1 || host === 3 ? 'chitin' : 'mantle');
  const coat = new T.MeshStandardMaterial({
    map: a,
    bumpMap: a,
    bumpScale: 0.061,
    side: T.DoubleSide,
    roughness: 0.43,
    metalness: 0.18,
    emissiveMap: a,
    emissive: houses[realm]!.color,
    emissiveIntensity: 0.31,
  });
  const shell = new T.MeshPhysicalMaterial({
    color: houses[realm]!.color,
    metalness: 0.19,
    iridescence: 0.92,
    roughness: 0.121,
    transparent: true,
    opacity: 0.46,
    depthWrite: false,
    side: T.DoubleSide,
  });
  shell.forceSinglePass = true;
  const n = layer === 2 ? 27 : 69;
  const shape = new T.SphereGeometry(1, 21, 15);
  const v = shape.attributes.position!;
  for (let i = 0; i < v.count; i++) {
    const x = v.getX(i),
      y = v.getY(i),
      z = v.getZ(i);
    const u = Math.atan2(z, x);
    const ripples = 1 + 0.088 * sin(u * 8 + 2.6 * y) + 0.058 * cos(u * 3 - y * 5);
    if (host === 0) v.setXYZ(i, x * ripples * 0.43 + 0.124 * sin(4 * y), y, z * 0.27 + 0.79 * y * y);
    if (host === 1) v.setXYZ(i, x * ripples * (0.71 - 0.24 * y), y + 0.061 * sin(u * 3), z * 0.251 + 0.53 * y * y);
    if (host === 2) v.setXYZ(i, x * (0.81 + 0.16 * y), y, 0.179 * z + 0.059 * sin(u * 12) + 0.43 * sin(x * 2.7));
    if (host === 3) v.setXYZ(i, x * ripples * 0.73, y, z * 0.81);
  }
  shape.computeVertexNormals();
  const ridges = new T.InstancedMesh(shape, coat, n);
  const body = new T.Object3D();
  const space = layer !== 2;
  for (let i = 0; i < n; i++) {
    const side = i % 2 ? 1 : -1;
    const t = (i + 1) / n;
    const s = 0.62 + 2.73 * rng() ** 2;
    const x = side * (4.67 + 0.34 * rng() + 1.44 * sin(t * 16) + s);
    const z = 8 - 47 * t + 0.717 * cos(6 * t);
    const y = space ? -4.1 : height(x, z);
    body.position.set(x, y + 0.31 * s, z);
    if (layer > 2 && i % 3 === 0) body.position.y += 8 + 7 * rng();
    if (i > n * 0.64) {
      const a = t * TAU * 3;
      const d = 19 + 10 * rng();
      body.position.set(cos(a) * d, space ? (rng() - 0.48) * 24 : height(cos(a) * d, sin(a) * d) + 1.2, sin(a) * d);
    }
    body.scale.set(s, s * (host === 3 ? 1.21 : 2.68), s);
    body.rotation.set(0.41 * cos(t * 18), -side * PI * 0.52 + sin(i) * 0.27, side * 0.33 + sin(t * 11) * 0.318);
    body.updateMatrix();
    ridges.setMatrixAt(i, body.matrix);
    ridges.setColorAt(i, new T.Color(houses[realm]!.color).multiplyScalar(0.51 + 0.54 * rng()));
  }
  group.add(ridges);
  const eggs = new T.InstancedMesh(new T.SphereGeometry(1, 13, 9), shell, host === 3 ? 214 : 68);
  const nuclei = new T.InstancedMesh(new T.SphereGeometry(1, 9, 7), coat, eggs.count);
  const gems = new T.Object3D();
  const light = Array.from({ length: eggs.count }, (_, i) => {
    const a = TAU * rng(),
      d = 4.2 + 16 * rng();
    const k = host === 3 ? 0.24 + 0.72 * rng() ** 2 : 0.014 + 0.331 * rng() ** 2;
    const x = cos(a) * d,
      z = sin(a) * d;
    const y = space ? (rng() - 0.46) * 16 : height(x, z) + k * 0.95;
    gems.position.set(x, y, z);
    gems.scale.setScalar(k);
    gems.updateMatrix();
    eggs.setMatrixAt(i, gems.matrix);
    gems.scale.multiplyScalar(0.52);
    gems.updateMatrix();
    nuclei.setMatrixAt(i, gems.matrix);
    return new V(x, y + k * 0.31, z + 0.64 * k);
  });
  const shine = new T.Points(
    new T.BufferGeometry().setFromPoints(light),
    new T.PointsMaterial({
      color: houses[realm]!.color,
      size: 0.128,
      transparent: true,
      map: soft(true),
      blending: T.AdditiveBlending,
      depthWrite: false,
    }),
  );
  group.add(eggs, nuclei, shine);
  function frame(t: number, charge: number) {
    const shift = sin(t * 0.415);
    if (space) {
      eggs.rotation.y = nuclei.rotation.y = shine.rotation.y = shift * 0.19;
      eggs.position.y = nuclei.position.y = shine.position.y = 0.49 * sin(t * 0.71);
      ridges.rotation.y = 0.037 * shift;
    }
    shine.material.size = 0.13 + 0.33 * charge;
    coat.emissiveIntensity = 0.24 + 0.142 * shift + 0.71 * charge;
  }
  return { group, frame };
}
