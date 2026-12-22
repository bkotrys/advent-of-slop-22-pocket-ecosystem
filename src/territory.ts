import * as T from 'three';
import { base, deity, houses, life } from './life';
import { clamp, type Ecology } from './ecology';
import { TAU, V, damp, soft, mix, random, ease } from './material';
import { design, type Model } from './animals';
import { height } from './wilderness';
import { Pilot, wrap } from './navigation';
import { currents } from './migration';
import { activity } from './behavior';
import { mount } from './symbiosis';
const { sin, cos, hypot } = Math;
export type Actor = Model & {
  id: number;
  back?: T.Group;
  role: number;
  index: number;
  scale: number;
  origin: T.Vector3;
  screen: T.Vector3;
  home: T.Vector3;
  alive: boolean;
  phase: number;
  span: number;
  walk: number;
  distance: number;
  drift: T.Vector3;
  shadow: T.Mesh;
  state: string;
  first: boolean;
  hover: number;
  height: number;
  scared: number;
  stride: number;
};

// A visitor remains a valid camera anchor while the player is following it.
export function visitor(model: Model, id: number, role: number, scale: number): Actor {
  const actor: Actor = {
    ...model,
    id,
    role,
    scale,
    index: 0,
    origin: new V(),
    home: new V(),
    screen: new V(),
    phase: 0,
    alive: false,
    span: 0,
    walk: 0,
    shadow: new T.Mesh(),
    drift: new V(),
    state: 'Visiting',
    first: false,
    hover: 0,
    height: 0,
    distance: Infinity,
    scared: 0,
    stride: 0,
    back: mount(model.group, life[id]!.realm, role, 0),
  };
  return actor;
}

export class Territory {
  actors: Actor[] = [];
  visitor?: Actor;
  guide?: Actor;
  order = 0;
  macro = false;
  arrival = 0;
  stream: ReturnType<typeof currents>;
  offset: number;
  private seeds: Generator<void>;
  private grown = false;
  constructor(
    public realm: number,
    public scene: T.Scene,
    public pilot: Pilot,
  ) {
    const r = realm;
    this.offset = r === 1 ? -31.4 : r === 2 ? 31.4 : 0;
    this.stream = currents(r);
    scene.add(this.stream.dust);
    this.seeds = this.hatch();
  }
  populate(immediate: boolean) {
    while (!this.grown) {
      this.grown = !!this.seeds.next().done;
      if (!immediate) break;
    }
    return this.grown;
  }
  // Yield between mesh construction and posing, then between individual
  // animals. All of them enter their territory on the same simulation tick.
  private *hatch() {
    const r = this.realm;
    const contact = new T.PlaneGeometry(1, 1);
    contact.rotateX(-Math.PI / 2);
    const ink = new T.MeshBasicMaterial({
      map: soft(),
      color: 0x030605,
      transparent: true,
      opacity: 0.87,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
    });
    const rng = random(r * 317 + 6);
    const centersXZ = [
      [
        [-4.9, -1.7],
        [-8.3, 1.1],
        [12, 13],
        [-9.2, 11],
        [13, -24],
        [-4, -23],
        [5.3, 19],
        [-6.3, -27],
        [12, -12],
      ],
      [
        [-0.78, 1.15],
        [-3.61, -4.7],
        [-7.12, 13],
        [9, -18],
        [-13, -28],
        [7, 22],
        [6, 22],
      ],
      [
        [12, -10.9],
        [7, -14],
        [-9, 16],
        [-16, -25],
        [9, 27],
      ],
      [
        [-4, -28.3],
        [6, 19],
      ],
    ];
    const ratios = [1.51, 1.71, 1.39, 3.8];
    const hover = [0, 0, 4.76, 6.83];
    const centers = [1.02, 1.18, 0, 0];
    for (let j = 0; j < 4; j++) {
      const id = base(r, 1) + j,
        s = life[id]!,
        factory = design(id);
      yield;
      const points = centersXZ[j]!;
      for (let k = 0; k < points.length; k++) {
        const [u, v] = points[k] as [number, number],
          model = factory(true);
        const scale = ratios[j]! * (k ? (j === 3 ? 0.91 : 0.58 + 0.38 * rng()) : 1);
        const shadow = new T.Mesh(contact, ink);
        const x = this.offset + u,
          z = v;
        const h = hover[s.local]!;
        const actor: Actor = {
          ...model,
          id,
          role: j,
          index: k,
          scale,
          origin: new V(),
          home: new V(x, 0, z),
          screen: new V(),
          phase: k ? rng() * TAU : 0.31 * j,
          alive: true,
          span: 0,
          walk: k,
          shadow,
          drift: new V(),
          state: 'Roaming',
          first: true,
          hover: h,
          height: centers[s.local]! * scale,
          distance: Infinity,
          scared: 0,
          stride: 0,
        };
        actor.group.scale.setScalar(scale);
        actor.group.traverse((o) => {
          if (o instanceof T.Mesh) {
            o.castShadow = !o.material.transparent;
            o.receiveShadow = true;
          }
        });
        shadow.scale.set(scale * 2.41, 1, scale * 1.53);
        this.actors.push(actor);
        actor.back = mount(actor.group, r, j, k);
        yield;
      }
    }
    for (const a of this.actors) {
      a.group.visible = a.shadow.visible = false;
      this.scene.add(a.group, a.shadow);
    }
  }
  private blessing(t: number, dt: number, blessed: boolean) {
    const phase = (t + this.realm * 21) % 67;
    const eclipse = clamp(Math.min((phase - 8) / 4, (31 - phase) / 5));
    const held = this.visitor !== undefined && this.guide === this.visitor;
    const visit = blessed || held ? 1 : eclipse * 0.83;
    if (visit > 0 && !this.visitor) {
      this.visitor = visitor(design(deity(this.realm))(), deity(this.realm), 4, 3.64);
      this.visitor.group.position.set(this.offset, 15, -18);
      const aura = new T.Sprite(
        new T.SpriteMaterial({
          color: houses[this.realm]!.color,
          map: soft(true),
          transparent: true,
          opacity: 0.51,
          depthWrite: false,
          blending: T.AdditiveBlending,
        }),
      );
      aura.scale.setScalar(7.5);
      aura.position.z = -0.66;
      this.visitor.group.add(aura);
      this.scene.add(this.visitor.group);
    }
    if (!this.visitor) return;
    const god = this.visitor.group;
    this.arrival = damp(this.arrival, visit, dt, 1.47);
    this.order = damp(this.order, clamp((this.arrival - 0.17) * 1.3), dt, 1.3);
    god.visible = this.arrival > 0.031;
    god.scale.setScalar(this.arrival * 3.64);
    const reach = blessed ? 1 : 0.32;
    const center = blessed ? 0 : 8.31 * Math.sin(t * 0.21);
    god.position.x = damp(god.position.x, this.offset + center + 2.19 * cos(0.61 * t), dt, 2.1);
    god.position.y = damp(god.position.y, 8.3 + sin(0.73 * t) * 0.76 + 8 * (1 - this.arrival), dt, 2);
    god.position.z = damp(god.position.z, -20.71 + 8.41 * reach + 1.116 * cos(0.37 * t), dt, 1.41);
    god.rotation.y = Math.atan2(this.pilot.pos.x - god.position.x, this.pilot.pos.z - god.position.z);
    this.visitor.pose(t, 0);
    this.visitor.origin.copy(god.position);
    this.visitor.distance = this.pilot.pos.distanceTo(god.position);
    this.visitor.alive = god.visible && (this.arrival > 0.29 || held);
    this.visitor.back!.visible = held || this.visitor.distance < 27;
    this.visitor.scale = god.scale.x;
  }
  private move(a: Actor, t: number, dt: number, e: Ecology, speed: number, blessed: boolean) {
    const j = a.role,
      k = a.index,
      s = life[a.id]!,
      n = e.count[a.id]!;
    const density = [6.62, 5.62, 3.86, 1.38][j]!;
    a.alive = this.guide === a || (n > 0 && (!k || k < Math.ceil(density * n)));
    if (!a.alive) {
      a.group.visible = a.shadow.visible = false;
      return;
    }
    const first = base(this.realm, 1);
    const master = e.count[first + 3]!;
    const pacified = blessed && this.realm === 2;
    const { grazing, pursuit, escape } = activity(
      t + k * 4.429,
      e.count[first + 1]!,
      e.count[first]!,
      e.count[first + 2]!,
      (e.rules.hunt / 100) * (pacified ? 0.14 : 1),
      master,
    );
    const p = a.group.position,
      fly = a.hover > 0,
      still = !fly && j === 0;
    const main = this.realm === 0 && j === 1 && !k;
    const wake = main ? ease(clamp((t - 6.46) / 3.41)) : 1;
    const phase =
      (main ? Math.max(0, t - 6.72) : t) * [0.14, j === 1 && !k ? 0.179 : 0.28, 0.39, 0.109][j]! + a.phase;
    const radius = (still ? 0 : 1) * (k === 0 && j === 1 ? 1.67 : 2.81) * (j === 2 ? 2.14 : j === 3 ? 1.91 : 1);
    let x = a.home.x + radius * sin(phase),
      z = a.home.z + 0.69 * radius * cos(phase);
    let h = a.hover + (fly ? 0.42 * sin(t * 0.891 + a.phase) + 0.29 * cos(phase * 1.5) : 0);
    const grazer = this.actors.find((b) => b.role === 1 && b.index === k);
    const food = this.actors.find((b) => b.role === 0 && b.index === k);
    let feed = 0;
    if (j === 0)
      a.state =
        blessed && this.realm === 0
          ? 'Releasing luminous seeds'
          : e.climate(s.realm).light < 0.44
            ? 'Resting in darkness'
            : 'Harvesting light';
    if (j === 1) {
      a.state = 'Foraging';
      const nearby = a.distance < 3.6 && this.pilot.walking > 2.66;
      a.scared = damp(a.scared, nearby ? 1 : 0, dt, nearby ? 6 : 0.42);
      if (food?.alive && food.home.distanceTo(a.home) < 16) {
        x = mix(x, food.origin.x + 1.93, grazing);
        z = mix(z, food.origin.z + 0.73, grazing);
        feed = grazing;
        if (grazing > 0.7) a.state = 'Feeding';
      }
      const flee = Math.max(escape, a.scared);
      if (flee > 0.05) {
        x += flee * 4.36;
        z -= flee * 2.64;
        feed = 0;
        a.state = 'Fleeing';
      }
      if (blessed && this.realm === 1) {
        x += sin(phase) * 2;
        feed = 1;
        a.state = 'Feeding on the returning tide';
      }
    } else if (j === 2) {
      a.state = master === 0 ? 'Hunting without restraint' : 'Patrolling';
      if (grazer?.alive && pursuit > 0.038 && !pacified) {
        x = mix(x, grazer.origin.x - 1.6, pursuit);
        z = mix(z, grazer.origin.z - 0.49, pursuit);
        h = mix(h, Math.max(1.22, grazer.origin.y + 1.13), pursuit);
        a.state = 'Diving on prey';
      }
      if (pacified) {
        h = 1.54 + 0.23 * Math.sin(phase * 2);
        x = mix(x, a.home.x, 0.71);
        a.state = 'Grounded by the truce';
      }
    } else if (j === 3) {
      a.state = blessed ? 'Carrying a divine command' : 'Guarding the nest';
      if (this.order > 0 && !k) {
        x = mix(x, this.offset + 6.81 * cos(t * 0.27), this.order);
        z = mix(z, -6.93 + 3.1 * sin(t * 0.27), this.order);
        h = mix(h, 4.71, this.order);
      }
    }
    // The local sovereign relays the command before the other animals
    // change course. Hunters break off, then the grazer herd bows and feeds.
    if (this.order > 0.16 && k < 3) {
      const answer = clamp(this.order * 1.36 - 0.29 - 0.11 * k);
      if (j === 1 && k === 0) {
        feed = Math.max(feed, answer * 0.81);
        x = mix(x, this.offset + 0.11, answer);
        z = mix(z, -0.48, answer);
      }
      if (j === 2 && !pacified) {
        x = mix(x, this.offset + (k ? 6 : -6) * cos(t * 0.41 + k), answer);
        z = mix(z, -8 + 3.21 * sin(t * 0.41 + k), answer);
        h = mix(h, 3.8 + 1.41 * sin(t * 0.61 + k), answer);
      }
    }
    if (wake < 1 && a.scared < 0.01) {
      // The visitor needs to settle before the host turns to feed.
      x = mix(a.home.x + radius * sin(a.phase), x, wake);
      z = mix(a.home.z + 0.69 * radius * cos(a.phase), z, wake);
      feed *= wake;
    }
    const floor = height(x, z);
    const y = fly ? Math.max(-0.29, floor) + h : floor;
    if (a.first) {
      p.set(x, y, z);
      a.group.rotation.y = main && t < 5 ? -0.14 : still ? a.phase : Math.atan2(0.69 * sin(phase), cos(phase));
      a.first = false;
    }
    const dx = x - p.x,
      dz = z - p.z;
    if (!still && speed) {
      const look = feed > 0.65 && food ? Math.atan2(p.z - food.origin.z, food.origin.x - p.x) : Math.atan2(-dz, dx);
      const turn = wrap(look - a.group.rotation.y);
      if (hypot(dx, dz) > 0.001 || feed > 0.65) {
        const rate = j === 1 ? (a.scared > 0.26 ? 2.54 : 1.04) : 6.8;
        const limit = rate * dt;
        a.group.rotation.y += clamp(turn * (1 - Math.exp(-dt * 5.7)), -limit, limit);
      }
      const prev = p.clone();
      const factor = 1 - Math.exp(-dt * (j === 2 ? 3.8 : 3.17));
      a.drift
        .set(dx, y - p.y, dz)
        .multiplyScalar(factor)
        .clampLength(0, dt * (j === 2 ? 14.1 : j === 1 ? 5.9 : 4.3));
      p.add(a.drift);
      if (!fly) p.y = height(p.x, p.z);
      a.walk += (p.distanceTo(prev) * (j === 1 ? 10.16 : 7.3)) / a.scale;
      if (dt > 0) a.stride = damp(a.stride, clamp((a.drift.length() / dt) * 0.94), dt, 5.9);
      if (fly) {
        a.group.rotation.z = damp(
          a.group.rotation.z,
          0.071 * sin(t * 1.23 + a.phase) + Math.atan2(a.drift.y, 0.01 + hypot(a.drift.x, a.drift.z)) * 0.49,
          dt,
          4,
        );
        a.group.rotation.x = damp(a.group.rotation.x, clamp(-turn * 0.34, -0.56, 0.56), dt, 4);
      }
    }
    a.origin.copy(p);
    a.origin.y += a.height;
    a.distance = this.pilot.pos.distanceTo(a.origin);
    const sap = e.nutrient(this.realm, 1);
    const growth = still
      ? (0.78 + 0.27 * clamp(n)) * (1 + 0.274 * sap) * (blessed && this.realm === 0 ? 1 + 0.42 * this.arrival : 1)
      : 1;
    a.group.scale.setScalar(a.scale * growth);
    const view = a.origin.clone().project(this.pilot.camera);
    a.group.visible =
      this.guide === a ||
      (a.distance < 51 &&
        a.distance > 0.25 * a.scale &&
        (a.distance < 4.1 || (view.z > 0 && view.z < 1.01 && Math.abs(view.x) < 1.34 && Math.abs(view.y) < 1.38)));
    {
      a.shadow.visible = a.group.visible && a.distance < 21;
      a.shadow.position.set(p.x, height(p.x, p.z) + 0.032, p.z);
      a.shadow.rotation.y = a.group.rotation.y;
    }
    if (a.back) a.back.visible = (!this.macro && a.distance < 14.11) || this.guide === a;
    if (a.group.visible) {
      const far = (this.macro || a.distance > (j === 1 ? 10.3 : 12.1)) && this.guide !== a;
      a.pose(t + a.phase, a.walk, feed, far);
      if (j === 1 && (!far || !k)) {
        const c = cos(a.group.rotation.y) * a.scale,
          s = sin(a.group.rotation.y) * a.scale;
        a.step(
          a.walk,
          a.stride,
          (dx, dz) => (height(p.x + c * dx + s * dz, p.z - s * dx + c * dz) - p.y) / a.scale,
        );
      }
    }
  }

  frame(t: number, dt: number, e: Ecology, speed: number, guide: Actor | undefined, macro: boolean) {
    this.macro = macro;
    this.guide = guide;
    const awake = e.active(this.realm);
    this.blessing(t, dt, awake);
    for (const a of this.actors) this.move(a, t, dt, e, speed, awake);
    const chain = [0, 1, 2, 3].map(
      (j) => this.actors.find((a) => a.role === j && a.alive)?.origin ?? new V(this.offset, 2, 0),
    );
    this.stream.frame(t, this.order, this.visitor?.group.position, chain);
    return chain[3]!;
  }
}
