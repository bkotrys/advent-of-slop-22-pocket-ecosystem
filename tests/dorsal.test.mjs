import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { sites, habitat } from '../src/hosts.ts';
import {
  terrains,
  segments,
  bands,
  sweep,
  radiusX,
  radiusZ,
  brood,
  nests,
  tide,
  feeding,
  constrain,
  curvature,
  nearColony,
  farColony,
} from '../src/skinland.ts';

test('Each of the 73 large-world hosts has a repeatable, distinct garden', () => {
  const seeds = new Set();
  const families = new Set();
  assert.equal(terrains.length, sites.length);
  for (let realm = 0; realm < 3; realm++) {
    const counts = [9, 7, 5, 2, 1, realm === 0 ? 1 : 0];
    for (let role = 0; role < sites.length; role++)
      for (let index = 0; index < counts[role]; index++) {
        const profile = habitat(realm, role, index);
        assert.deepEqual(profile, habitat(realm, role, index));
        assert(profile.scale > 0 && profile.rate > 0);
        assert(!seeds.has(profile.seed));
        seeds.add(profile.seed);
        const { bank, contact, seatOf } = terrains[role];
        const table = nests.map(() => [0, 0, 0, 0]);
        for (let species = 0; species < 12; species++) {
          const job = species % 4;
          for (let n = 0; n < 3 * brood[job]; n++) {
            const { x, z, nest } = seatOf(species, n, profile.shift, index);
            table[nest][job]++;
            assert.ok(Number.isFinite(contact(x, z)));
            assert.ok(curvature(x, z) > 0.39);
            if (!job) assert.ok(bank(x, z) > 0.07);
          }
        }
        for (const colony of table) assert.deepEqual(colony, [4, 5, 2, 1]);
        assert.equal(
          table.flat().reduce((a, b) => a + b),
          108,
        );
        families.add(profile.shift);
      }
  }
  assert.equal(seeds.size, 73);
  assert.equal(families.size, 9);
});
test('Every host has a distinct channel below its waterline and all brood chambers stay on dry land', () => {
  const signatures = new Set();
  for (const { width, bed, bank, shellAt, contact } of terrains) {
    signatures.add(Array.from({ length: 18 }, (_, i) => bed(i - 9).toFixed(3)).join(','));
    for (let i = -120; i <= 120; i++) {
      const z = i * 0.1,
        x = bed(z);
      assert(width(z) > 0.26);
      assert(shellAt(x, z) < tide(x, z));
      assert(contact(x, z) < tide(x, z));
      for (const side of [-1, 1]) {
        const edge = x + side * (width(z) + 0.16);
        assert(shellAt(edge, z) > tide(edge, z));
      }
    }
    for (const [x, z] of nests)
      for (let j = 0; j < 90; j++) {
        assert(bank(x + 0.54 * Math.cos(j), z + 0.54 * Math.sin(j)) > 0);
      }
  }
  assert.equal(signatures.size, 6);
});
test('Contact height matches the triangle under a root, including the seam and the pole', () => {
  const geometry = new T.SphereGeometry(1, segments, bands(segments), 0, 2 * Math.PI, 0, sweep);
  const p = geometry.getAttribute('position');
  const table = geometry.index;
  for (const { contact, shellAt } of terrains) {
    for (let k = 0; k < table.count; k += 1515) {
      const centroid = new T.Vector3();
      for (let n = 0; n < 3; n++) {
        const i = table.getX(k + n);
        const x = radiusX * p.getX(i),
          z = radiusZ * p.getZ(i);
        centroid.addScaledVector(new T.Vector3(x, shellAt(x, z), z), [0.22, 0.31, 0.47][n]);
      }
      const { x, y, z } = centroid;
      if (curvature(x, z) < 0.27) continue;
      assert.ok(Math.abs(y - contact(x, z)) < 0.00002);
    }
    for (const [x, z] of [
      [0, 0],
      [-13, 0],
      [-14, -1e-8],
      [-14, 1e-8],
    ])
      assert(Number.isFinite(contact(x, z)));
  }
});
test('Wardens interrupt predation during a blessing without preventing grazing', () => {
  for (let nest = 0; nest < nests.length; nest++) {
    const t = (Math.PI * 24 + 3.23 - 4.85 * nest) / 0.53;
    const dive = feeding(t, nest, false),
      flight = feeding(t + 0.55 / 0.53, nest, false);
    const calm = feeding(t, nest, true);
    assert(dive.strike > 0.999 && flight.scatter > 0.999);
    assert(dive.scatter < flight.scatter);
    assert.equal(calm.strike, 0);
    assert.equal(calm.scatter, 0);
    assert.equal(calm.harvest, dive.harvest);
    assert(feeding(t - 3.23 / 0.53, nest, true).harvest > 0.999);
  }
});
test('The camera can reach every nursery and stop safely on a distant slope', () => {
  assert.ok(farColony / nearColony > 19);
  for (const [x, z] of nests) assert.deepEqual(constrain(x, z), { x, z });
  for (let i = 0; i < 500; i++) {
    const { x, z } = constrain(51 * Math.cos(i), 18 * Math.sin(i));
    assert.ok(curvature(x, z) > 0.5);
    assert.ok(Math.hypot(x / 21.4, z / 11.38) < 1.00001);
  }
});
