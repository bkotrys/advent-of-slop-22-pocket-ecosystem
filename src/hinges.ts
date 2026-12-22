import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Each plate of the exoskeleton belongs to exactly one joint. Keep vertices
// local to that joint and let a single bone palette position the whole animal.
export function articulated(source: T.Group) {
  source.updateMatrixWorld(true);
  const parts = new Map<T.Material, T.BufferGeometry[]>();
  const layout = source.clone();
  const nodes: T.Group[] = [];
  layout.traverse((o) => {
    if (o instanceof T.Group) nodes.push(o);
  });
  nodes.forEach((g, index) => {
    const bone = new T.Bone();
    bone.userData.slot = index;
    g.add(bone);
    for (const obj of [...g.children]) {
      if (!(obj instanceof T.Mesh)) continue;
      const mesh = obj.geometry.clone() as T.BufferGeometry;
      obj.updateMatrix();
      mesh.applyMatrix4(obj.matrix);
      const n = mesh.attributes.position!.count;
      const ids = new Uint16Array(n * 4),
        weights = new Float32Array(n * 4);
      for (let i = 0; i < n; i++) {
        ids[4 * i] = index;
        weights[4 * i] = 1;
      }
      mesh.setAttribute('skinIndex', new T.Uint16BufferAttribute(ids, 4));
      mesh.setAttribute('skinWeight', new T.Float32BufferAttribute(weights, 4));
      const batch = parts.get(obj.material) ?? [];
      batch.push(mesh);
      parts.set(obj.material, batch);
      g.remove(obj);
    }
  });
  const panels = [...parts].map(([m, gs]) => ({ material: m, geometry: mergeGeometries(gs, false) }));
  const unit = new T.Matrix4();
  return () => {
    const close = layout.clone();
    const bones: T.Bone[] = [];
    close.traverse((o) => {
      if (o instanceof T.Bone) bones[o.userData.slot] = o;
    });
    const skeleton = new T.Skeleton(
      bones,
      bones.map(() => new T.Matrix4()),
    );
    for (const part of panels) {
      const sheet = new T.SkinnedMesh(part.geometry, part.material);
      sheet.bind(skeleton, unit);
      // The owning creature already has distance and view culling. Its
      // antennae can extend well outside the undeformed vertex bounds.
      sheet.frustumCulled = false;
      sheet.boundingSphere = new T.Sphere(new T.Vector3(), 5.8);
      close.add(sheet);
    }
    return close;
  };
}
