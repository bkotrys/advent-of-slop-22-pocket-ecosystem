import * as T from 'three';
import { V } from './material';

// Collapse vertices sharing a small cell in the distant, unarticulated pose.
// The original rig and all its surface attributes stay intact for close-ups.
export function simplify(source: T.BufferGeometry, precision: number) {
  const pos = source.attributes.position!,
    index = source.index!;
  const cells = new Map<number, number>();
  const ref = new Uint32Array(pos.count);
  const normals = source.attributes.normal!,
    uv = source.attributes.uv!,
    color = source.attributes.color!;
  const points: number[] = [],
    norm: number[] = [],
    pigment: number[] = [],
    tex: number[] = [],
    tri: number[] = [];
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      y = pos.getY(i),
      z = pos.getZ(i);
    const key = Math.round(x * precision) * 1048576 + Math.round(y * precision) * 1024 + Math.round(z * precision);
    let id = cells.get(key);
    if (id === undefined) {
      id = cells.size;
      cells.set(key, id);
      points.push(x, y, z);
      norm.push(normals.getX(i), normals.getY(i), normals.getZ(i));
      pigment.push(color.getX(i), color.getY(i), color.getZ(i));
      tex.push(uv.getX(i), uv.getY(i));
    }
    ref[i] = id;
  }
  for (let i = 0; i < index.count; i += 3) {
    const a = ref[index.getX(i)]!,
      b = ref[index.getX(i + 1)]!,
      c = ref[index.getX(i + 2)]!;
    if (a !== b && b !== c && a !== c) tri.push(a, b, c);
  }
  const mesh = new T.BufferGeometry();
  for (const [name, arr, size] of [
    ['position', points, 3],
    ['normal', norm, 3],
    ['color', pigment, 3],
    ['uv', tex, 2],
  ] as const)
    mesh.setAttribute(name, new T.Float32BufferAttribute(arr, size));
  mesh.setIndex(tri);
  return mesh;
}

// Spatially cull individual trees and rocks in each instanced mesh. Originals
// stay in a compact CPU-side table. The GPU sees a dense prefix of that table.
export function gather(group: T.Group) {
  const routines: ((frustum: T.Frustum, eye: T.Vector3) => void)[] = [];
  group.traverse((o) => {
    if (!(o instanceof T.InstancedMesh) || o.count < 18 || o.userData.always) return;
    const geom = o.geometry as T.BufferGeometry;
    geom.computeBoundingSphere();
    const base = geom.boundingSphere!;
    const matrices = o.instanceMatrix.array.slice();
    const color = o.instanceColor?.array.slice();
    const cell = geom.getAttribute('tile') as T.InstancedBufferAttribute | undefined,
      tiles = cell?.array.slice();
    const count = o.count;
    o.frustumCulled = false;
    const mat = new T.Matrix4();
    const spheres = Array.from({ length: count }, (_, i) => {
      const s = base.clone().applyMatrix4(mat.fromArray(matrices, i * 16));
      s.radius += 0.42;
      return s;
    });
    routines.push((frustum, eye) => {
      let n = 0;
      for (let i = 0; i < count; i++) {
        const ball = spheres[i]!;
        if (!frustum.intersectsSphere(ball)) continue;
        const distance = ball.center.distanceToSquared(eye);
        if ((ball.radius < 0.63 && distance > 960) || (ball.radius < 1.53 && distance > 3800)) continue;
        for (let j = 0; j < 16; j++) o.instanceMatrix.array[n * 16 + j] = matrices[i * 16 + j]!;
        if (color && o.instanceColor)
          for (let j = 0; j < 3; j++) o.instanceColor.array[n * 3 + j] = color[i * 3 + j]!;
        if (cell && tiles) {
          cell.array[n * 2] = tiles[i * 2]!;
          cell.array[n * 2 + 1] = tiles[i * 2 + 1]!;
        }
        n++;
      }
      o.count = n;
      o.instanceMatrix.needsUpdate = true;
      if (o.instanceColor) o.instanceColor.needsUpdate = true;
      if (cell) cell.needsUpdate = true;
    });
  });
  const frustum = new T.Frustum(),
    matrix = new T.Matrix4(),
    eye = new V(0, 1000, 0),
    look = new T.Quaternion();
  let last = 0,
    aspect = 0;
  return function cull(camera: T.PerspectiveCamera) {
    if (
      eye.distanceToSquared(camera.position) < 0.081 &&
      Math.abs(look.dot(camera.quaternion)) > 0.99952 &&
      Math.abs(camera.fov - last) < 0.71 &&
      aspect === camera.aspect
    )
      return;
    last = camera.fov;
    aspect = camera.aspect;
    eye.copy(camera.position);
    look.copy(camera.quaternion);
    matrix.copy(camera.projectionMatrix);
    matrix.elements[0]! *= 0.88;
    matrix.elements[5]! *= 0.88;
    frustum.setFromProjectionMatrix(matrix.multiply(camera.matrixWorldInverse));
    for (const run of routines) run(frustum, eye);
  };
}
