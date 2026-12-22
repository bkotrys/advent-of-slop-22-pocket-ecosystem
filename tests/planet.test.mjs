import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Ecology } from '../src/ecology.ts';
import { life, base, deity, food, ruler, subjects } from '../src/life.ts';
const run = (p, d) => {
  for (let i = 0; i < 4 * d; i++) p.advance();
  return p;
};
test('Three hierarchies. Every living subject can trace an unbroken path to one god.', () => {
  assert.equal(life.length, 51);
  assert.equal(new Set(life.map((s) => s.name)).size, 51);
  for (const s of life) {
    let n = s.id;
    for (let i = 0; i < 6 && ruler(n) !== null; i++) {
      const k = ruler(n);
      assert.ok(subjects(k).includes(n));
      n = k;
    }
    assert.equal(n, deity(s.realm));
    assert.ok(food(s.id).every((i) => life[i].realm === s.realm && s.id !== i));
  }
});
test('Five thousand days without intervention keep all species alive', () => {
  const p = run(new Ecology(), 5000);
  assert.equal(p.alive, 48);
  assert.ok(p.count.every((x) => Number.isFinite(x) && x > 0 && x <= 1.8));
  assert.equal(p.history.length, 48);
  assert.equal(p.events.length, 36);
  assert.ok(p.born > 0 && p.lost > 0);
});
test('Loss of light eventually extinguishes the whole food web. Reintroduction costs favor.', () => {
  const p = new Ecology();
  p.rules.light = 0;
  run(p, 800);
  assert.equal(p.alive, 0);
  p.rules.light = 100;
  run(p, 45);
  assert.equal(p.alive, 0);
  const old = p.favor[0];
  assert.ok(p.restore(12));
  assert.equal(p.favor[0], old - 15);
  assert.ok(!p.restore(12));
  run(p, 35);
  assert.ok(p.count[12] > 0.38);
  assert.equal(p.alive, 1);
});
test('Ending predation removes hunters. Drought has different effects on desert and cloud forest.', () => {
  const p = new Ecology();
  p.rules.hunt = 0;
  run(p, 200);
  assert.equal(p.alive, 36);
  for (const s of life) if (s.role === 2) assert.equal(p.count[s.id], 0);
  const q = new Ecology();
  q.rules.rain = 0;
  run(q, 150);
  assert.ok(q.health(2) > q.health(0));
});
test('Each god needs a discovery at every scale. The effect lasts sixteen days and alters populations.', () => {
  for (let r = 0; r < 3; r++) {
    const p = new Ecology();
    assert.ok(!p.discover(deity(r)));
    for (const z of [1, 2, 3, 4]) {
      assert.ok(!p.invoke(r));
      assert.ok(!p.discover(deity(r)));
      assert.ok(p.discover(base(r, z)));
      assert.ok(!p.discover(base(r, z)));
    }
    assert.ok(p.discover(deity(r)));
    assert.equal(p.gods, 1);
    const a = Ecology.load(p.save());
    assert.ok(p.invoke(r));
    assert.equal(p.favor[r], a.favor[r] - 45);
    assert.equal(p.left(r), 16);
    run(p, 10);
    run(a, 10);
    assert.notDeepEqual(p.count, a.count);
    assert.ok(!p.invoke(r));
    run(p, 6);
    assert.ok(!p.active(r));
    assert.ok(p.favor[r] >= 22 && p.favor[r] <= 100);
  }
});
test('Round-tripping saves keeps the next 100 days identical. Broken saves open a new world.', () => {
  const p = run(new Ecology(), 117);
  p.discover(30);
  p.rules.rain = 41;
  const q = Ecology.load(p.save());
  run(p, 100);
  run(q, 100);
  assert.equal(q.save(), p.save());
  for (const val of [null, '', '{', '{}', '{"count":["no"]}']) assert.equal(Ecology.load(val).day, 1);
});
test('Extreme laws never yield negative numbers, NaNs or overshoots', () => {
  const p = new Ecology();
  for (let i = 0; i < 2200; i++) {
    p.rules = { light: (37 * i) % 201, rain: (53 * i) % 201, hunt: (i * 17) % 201 };
    run(p, 5);
    assert.ok(p.count.every((x) => Number.isFinite(x) && x >= 0 && x <= 1.8));
    assert.ok(p.favor.every((x) => x >= 0 && x <= 100));
  }
});

import { activity } from '../src/behavior.ts';
test('The deepest colony seeds the next scale and affects the surface', () => {
  const control = new Ecology(),
    trial = new Ecology();
  const seed = base(0, 4);
  trial.count[seed] = 0;
  run(trial, 40);
  run(control, 40);
  for (const l of [3, 2, 1]) {
    const i = base(0, l);
    assert.ok(trial.count[i] < control.count[i]);
  }
  assert.deepEqual(trial.count.slice(base(1)), control.count.slice(base(1)));
});
test('Observed pursuits require a grazer, a hunter and permission to hunt', () => {
  const show = (a, b, c, d, w = 1) => activity(24.4, a, b, c, d, w);
  assert.ok(show(1, 1, 1, 1).pursuit > 0.9);
  assert.equal(show(0, 1, 1, 1).pursuit, 0);
  assert.equal(show(1, 1, 0, 1).pursuit, 0);
  assert.equal(show(1, 1, 1, 0).pursuit, 0);
  assert.ok(show(1, 1, 1, 0.5, 1).pursuit < show(1, 1, 1, 0.5, 0).pursuit);
  assert.equal(activity(12, 1, 1, 1, 1, 1).grazing, 1);
  assert.equal(activity(12, 1, 0, 1, 1, 1).grazing, 0);
  assert.equal(activity(26, 1, 1, 1, 0, 1).escape, 0);
});
test('Every discovery can be recorded once, all courts can be met and persist independently', () => {
  const p = new Ecology();
  for (const s of life) {
    assert.ok(p.discover(s.id));
    assert.ok(!p.discover(s.id));
  }
  const read = Ecology.load(p.save());
  assert.equal(read.gods, 3);
  assert.equal(read.known, 48);
  assert.equal(read.seals(2).length, 4);
  assert.deepEqual(read.discoveries, p.discoveries);
  assert.ok(read.invoke(0));
  assert.ok(!read.active(1));
});

test('An interaction with a living cell travels through each host, then fades', () => {
  const p = new Ecology(),
    earlier = new Ecology();
  const id = base(1, 4) + 1;
  assert.ok(p.tend(id));
  assert.equal(p.tend(id), false);
  assert.equal(p.tend(deity(1)), false);
  assert.equal(p.tend(101), false);
  for (let i = 1; i <= 3; i++) {
    p.advance();
    for (let j = 1; j <= 4; j++) assert.equal(p.nutrient(1, j) > 0, j >= 4 - i);
  }
  run(p, 9);
  run(earlier, 9);
  for (let l = 1; l <= 4; l++) {
    assert.ok(p.count[base(1, l)] > earlier.count[base(1, l)]);
    assert.equal(p.nutrient(0, l), 0);
    assert.equal(p.nutrient(2, l), 0);
  }
  const restored = Ecology.load(p.save());
  run(restored, 120);
  run(p, 120);
  assert.equal(p.save(), restored.save());
  run(p, 350);
  assert.ok(p.sap.every((n) => n === 0));
});
