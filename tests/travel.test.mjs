import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { ascent, approach, flight, landingSpot, overlook, shoulderArc, skirt } from '../src/travel.ts';
import { articulated } from '../src/hinges.ts';

test('A single reversible approach keeps a continuous view for hosts near and far', () => {
  for (const distance of [0.17, 1, 6, 36, 142]) {
    const start = flight(0, distance),
      end = flight(1, distance);
    assert.equal(start.along, 0);
    assert.equal(start.rise, 0);
    assert.equal(end.along, 1);
    assert.ok(end.rise < 1e-10);
    let pos = start;
    for (let i = 1; i <= 2000; i++) {
      const next = flight(i / 2000, distance);
      assert.ok(next.along >= pos.along && next.along <= 1 && next.rise >= 0);
      assert.ok(next.along - pos.along < 0.003);
      assert.ok(Math.abs(next.rise - pos.rise) < 0.04);
      pos = next;
    }
  }
});
test('Reduced motion and normal flight both reach exact endpoints without overshoot', () => {
  for (const calm of [false, true])
    for (const fps of [8, 25, 60, 120]) {
      let v = 0,
        t = 0;
      while (v < 1 && t < 5) {
        v = approach(v, true, 1 / fps, calm);
        t += 1 / fps;
      }
      assert.equal(v, 1);
      assert.ok(Math.abs(t - (calm ? 0.82 : 3.46)) <= 1.01 / fps);
      while (v > 0 && t < 9) {
        v = approach(v, false, 1 / fps, calm);
        t += 1 / fps;
      }
      assert.equal(v, 0);
    }
});
test('The pilot can slide past a trunk, fly above it and remain inside the island rim', () => {
  const walls = [{ x: 1, z: 2, bottom: 0, top: 7, radius: 2 }];
  const p = { x: 1, y: 2, z: 2 };
  skirt(p, walls, 54);
  assert.equal(p.x, 3);
  p.z += 0.6;
  p.x -= 0.4;
  skirt(p, walls, 54);
  assert.ok(p.z > 2.6);
  assert.ok(Math.abs(Math.hypot(p.x - 1, p.z - 2) - 2) < 1e-8);
  p.y = 10;
  p.x = 1;
  skirt(p, walls, 54);
  assert.equal(p.x, 1);
  p.x = 50;
  p.z = -50;
  skirt(p, walls, 54);
  assert.ok(Math.hypot(p.x, p.z) <= 54.000001);
});
test('Rigid plates keep the same coordinates after merging and each animal poses independently', () => {
  const root = new T.Group(),
    material = new T.MeshBasicMaterial();
  const fore = new T.Group();
  fore.name = 'fore';
  fore.position.set(1, 2, -1);
  root.add(fore);
  const toe = new T.Group();
  toe.name = 'toe';
  fore.add(toe);
  toe.position.y = -1;
  const shape = new T.BoxGeometry(0.4, 0.6, 0.7);
  for (const parent of [root, fore, toe]) parent.add(new T.Mesh(shape, material));
  const make = articulated(root);
  const a = make(),
    b = make();
  for (const actor of [a, b]) {
    actor.scale.setScalar(1.62);
    actor.position.set(4, 5, 6);
    actor.getObjectByName('fore').rotation.z = actor === a ? 0.6 : -0.32;
    actor.updateMatrixWorld(true);
    const sheets = actor.children.filter((x) => x.isSkinnedMesh);
    assert.equal(sheets.length, 1);
    const sheet = sheets[0];
    sheet.skeleton.update();
    for (let i = 0; i < 3; i++) {
      const expected = new T.Vector3().fromBufferAttribute(shape.attributes.position, 0);
      [actor, actor.getObjectByName('fore'), actor.getObjectByName('toe')][i].localToWorld(expected);
      const actual = sheet.getVertexPosition(i * shape.attributes.position.count, new T.Vector3());
      sheet.localToWorld(actual);
      assert.ok(expected.distanceTo(actual) < 1e-6);
    }
  }
});
test('The perspective tracks its anchor through an ascent at any starting pitch', () => {
  for (const pitch of [-1.34, -0.15, 0, 1.35])
    for (const range of [181, 330]) {
      const target = 0.826;
      const start = ascent(0, range, pitch, target, 7.23);
      const end = ascent(1, range, pitch, target, 7.23);
      assert.ok(Math.abs(start.tilt - pitch) < 1e-8);
      assert.ok(Math.abs(end.tilt + target) < 1e-8);
      for (let i = 0; i < 500; i++) {
        const high = i / 500;
        const { tilt, depth, arm, height, arc } = ascent(high, range, pitch, target, 7.23);
        assert.ok(Math.abs(depth * Math.cos(tilt) - arm * high - 7.23 * Math.cos(pitch) * (1 - high)) < 1e-6);
        assert.ok(
          Math.abs(depth * Math.sin(tilt) + height * high + arc - 7.23 * Math.sin(pitch) * (1 - high)) < 1e-6,
        );
      }
    }
});
test('Land at the closest free elevation between overlapping rocks and the island rim', () => {
  const walls = [
    { x: 5, z: 0, radius: 2, bottom: 0, top: 4 },
    { x: 4, z: 2, radius: 2.1, bottom: 0, top: 5 },
  ];
  const point = { x: 5, y: 1, z: 0 };
  landingSpot(point, walls, 5, (x, z) => Math.sin(x + z) + 2);
  assert.ok(Math.hypot(point.x, point.z) < 5);
  assert.equal(point.y, Math.sin(point.x + point.z) + 2);
  for (const wall of walls) assert.ok(Math.hypot(point.x - wall.x, point.z - wall.z) > wall.radius);
});

test('The flight keeps the horizon upright even if the host turns under the camera', () => {
  const forward = { x: 1, y: 0, z: 0 };
  for (const flank of [-1, 1])
    for (const distance of [0.8, 4.7, 14, 100]) {
      const start = { x: 0, y: 0.67, z: distance };
      let previous,
        turn = 0;
      for (let i = 0; i <= 480; i++) {
        const progress = i / 480;
        const theta = Math.PI + flank * (progress - 0.52) * 0.64;
        const finish = { x: 0.41 * Math.sin(theta), y: 0.25, z: 0.41 * Math.cos(theta) };
        const pos = shoulderArc(start, finish, forward, progress, turn, flank);
        turn = pos.turn;
        if (i === 0) assert.ok(Math.hypot(pos.x, pos.z - distance, pos.y - start.y) < 1e-8);
        if (i === 480) assert.ok(Math.hypot(pos.x - finish.x, pos.z - finish.z, pos.y - finish.y) < 1e-8);
        const radius = Math.hypot(pos.x, pos.z);
        assert.ok(radius > 0.4099);
        if (previous) {
          const angularStep = Math.atan2(
            pos.x * previous.z - pos.z * previous.x,
            pos.x * previous.x + pos.z * previous.z,
          );
          assert.ok(Math.abs(angularStep) < 0.013);
        }
        previous = pos;
      }
    }
});

test('The descent keeps a clear line of sight even if the tap falls between two trees', () => {
  const trees = [
    { x: 0, z: -3, bottom: 0, top: 15, radius: 1.55 },
    { x: 1.86, z: 0, bottom: 0, top: 12, radius: 1 },
  ];
  const p = { x: 0, y: 0, z: 0 };
  const bearing = overlook(p, trees, 54, () => 3.68, 0);
  assert.ok(Math.hypot(p.x, p.z) < 7);
  for (let t = 0; t <= 6; t += 0.25) {
    for (const tree of trees)
      assert.ok(
        Math.hypot(p.x + Math.sin(bearing) * t - tree.x, p.z - Math.cos(bearing) * t - tree.z) > tree.radius + 0.6,
      );
  }
  assert.equal(p.y, 3.68);
});
test('Open clearings preserve the selected point and heading. Approaches to the rim look inland', () => {
  const clearing = { x: 9, y: 0, z: 0 };
  const yaw = overlook(clearing, [], 54, () => 4, 1.34);
  assert.deepEqual(clearing, { x: 9, y: 4, z: 0 });
  assert.equal(yaw, 1.34);
  const shore = { x: 54, y: 0, z: 0 };
  const inland = overlook(shore, [], 54, () => 4, Math.PI / 2);
  assert.ok(Math.hypot(shore.x, shore.z) < 54);
  assert.ok(Math.hypot(shore.x + 16 * Math.sin(inland), shore.z - 16 * Math.cos(inland)) < 54);
});
