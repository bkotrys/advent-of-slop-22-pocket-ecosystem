import * as T from 'three';
import { base, deity, houses, life } from './life';
import { clamp, type Ecology } from './ecology';
import { TAU, PI, V, damp, dispose, probe, soft, mix, random, texture } from './material';
import { design, type Model } from './animals';
import { wilderness, height } from './wilderness';
import { fluidWorld } from './terrain';
import { Pilot, origin, wrap, route } from './navigation';
import { hostGarden } from './niche';
import { school, currents } from './migration';
import { activity } from './behavior';

const { sin, cos, hypot } = Math;
const ratios = [1.93, 1.29, 1.52, 3.8, 1.48, 1.67, 1.62, 2.38, 1.39, 1.66, 1.44, 2.45, 1.35, 1.54, 1.53, 2.63];
const hover = [0, 0, 4.76, 6.83, 0, 0, 3.33, 0, 1.41, 2.46, 3.5, 4.01, 2.36, 1.55, 3.27, 4.6];
const centers = [1.02, 1.18, 0, 0, 0.62, 0.49, 0, 0.64, 0, 0, 0, -0.17, 0, 0, 0, 0];
const habitatNames = [
  ['Falls of Elyra', 'Root vault', 'Veil meadow', 'Crown cliffs'],
  ['Mirror shelf', 'The blue hollow', 'Drifting arches', 'Winter nursery'],
  ['The black spring', 'Ash labyrinth', 'Sleeping vents', 'Furnace rim'],
];
type Actor = Model & {
  id: number;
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
  turn: number;
};
const ringMat = (color: string, opacity: number) =>
  new T.MeshBasicMaterial({
    color,
    opacity,
    transparent: true,
    side: T.DoubleSide,
    depthWrite: false,
    blending: T.AdditiveBlending,
  });
const pathMarker = (color: string) => {
  const obj = new T.Mesh(new T.RingGeometry(0.88, 1, 55), ringMat(color, 0.93));
  obj.rotation.x = -PI / 2;
  obj.visible = false;
  return obj;
};
export function biomeName(r: number, x: number, z: number) {
  const k = x < -8 ? 0 : x > 11 ? 1 : z > -14 ? 2 : 3;
  return habitatNames[r]![k]!;
}
function portal(r: number, l: number) {
  const group = new T.Group();
  const color = houses[r]!.color;
  // A miniature world nesting inside a bead on an open seedpod. The same
  // geography can be recognised from space at the opposite end of the zoom.
  const skin = new T.MeshPhysicalMaterial({
    color,
    metalness: 0.23,
    iridescence: 0.84,
    roughness: 0.056,
    clearcoat: 1,
    transparent: true,
    opacity: 0.33,
    depthWrite: false,
    envMapIntensity: 2,
  });
  const drop = new T.Mesh(new T.SphereGeometry(1, 38, 27), skin);
  group.add(drop);
  const land = texture('map');
  const pearl = new T.Mesh(
    new T.SphereGeometry(0.651, 46, 24),
    new T.MeshStandardMaterial({
      map: land,
      emissiveMap: land,
      emissive: 0xfffada,
      emissiveIntensity: 1.04,
      roughness: 0.39,
    }),
  );
  group.add(pearl);
  const stem = new T.MeshStandardMaterial({ map: texture('chitin'), roughness: 0.36, metalness: 0.22 });
  const silk = new T.MeshStandardMaterial({
    map: texture('mantle'),
    side: T.DoubleSide,
    roughness: 0.36,
    emissiveMap: texture('mantle'),
    emissive: color,
    emissiveIntensity: 0.72,
  });
  const leaves = new T.Group();
  const blade = new T.PlaneGeometry(1, 1, 7, 17);
  const v = blade.attributes.position!,
    uv = blade.attributes.uv!;
  for (let i = 0; i < v.count; i++) {
    const u = uv.getX(i) - 0.5,
      t = uv.getY(i);
    v.setXYZ(
      i,
      1.58 * t - 0.26 * t * t,
      -1.23 + 0.82 * t * t + 0.168 * sin(3.2 * t) + u * u * 0.13,
      u * Math.sin(PI * t) ** 0.54,
    );
  }
  blade.computeVertexNormals();
  for (let i = 0; i < 14; i++) {
    const a = (TAU * i) / 14;
    const leaf = new T.Mesh(blade, i % 2 ? silk : stem);
    leaf.rotation.y = a;
    leaf.scale.setScalar(i % 2 ? 0.94 : 1.16);
    leaves.add(leaf);
  }
  group.add(leaves);
  if (l < 3) {
    const support = new T.Mesh(new T.CylinderGeometry(0.293, 0.121, 1.51, 13), stem);
    support.position.y = -1.87;
    group.add(support);
  }
  const lamp = new T.PointLight(color, 11, 7);
  group.add(lamp);
  const glow = new T.Sprite(
    new T.SpriteMaterial({
      map: soft(true),
      color,
      transparent: true,
      opacity: 0.81,
      depthWrite: false,
      blending: T.AdditiveBlending,
    }),
  );
  glow.scale.setScalar(3.81);
  group.add(glow);
  const points = Array.from({ length: 199 }, (_, i) =>
    new V().setFromSphericalCoords(0.99 + 0.272 * Math.sin(i), i * 0.22, i * 1.713),
  );
  const spores = new T.Points(
    new T.BufferGeometry().setFromPoints(points),
    new T.PointsMaterial({ color, size: 0.019 }),
  );
  group.add(spores);
  const x = l === 1 ? -6 : l === 2 ? 6.1 : -4.7,
    z = l === 1 ? -8.6 : l === 2 ? -6.2 : -6.6;
  group.position.set(x, (l <= 2 ? height(x, z) : 0.7) + 1.85, z);
  group.scale.setScalar(0.81);
  function frame(t: number) {
    pearl.rotation.set(0.33, 0.31 * t, 0.18);
    spores.rotation.y = -0.63 * t;
    glow.material.opacity = 0.36 + 0.14 * Math.cos(t * 2.7);
    drop.scale.setScalar(0.973 + 0.019 * Math.cos(t * 1.7));
    drop.position.y = pearl.position.y = 0.095 * sin(t * 1.47);
    leaves.rotation.y = 0.049 * sin(t * 0.4);
  }
  return { group, frame };
}
export class Habitat {
  realm: number;
  layer: number;
  scene = new T.Scene();
  pilot: Pilot;
  world: ReturnType<typeof wilderness> | ReturnType<typeof fluidWorld>;
  actors: Actor[] = [];
  primary: Actor[] = [];
  guide?: Actor;
  watch?: Actor;
  focus?: Actor;
  visitor?: Model;
  gate: ReturnType<typeof portal>;
  gateVec = new V();
  gateDistance = 0;
  clock = 0;
  light = 1;
  dusk = 0;
  arrival = 0;
  swarm: ReturnType<typeof school>;
  stream: ReturnType<typeof currents>;
  order = 0;
  gateArmed = false;
  host: number;
  nursery?: ReturnType<typeof hostGarden>;
  get localCourt() {
    return this.primary.map((a) => a.origin);
  }
  touch(e: Ecology) {
    if (!this.guide) return;
    const a = this.guide;
    this.stream.touch(a.origin, this.clock);
    e.tend(a.id);
  }
  radar = 0;
  follow = -1;
  path = pathMarker('#ffeabc');
  sweep = pathMarker('#80f4eb');
  pulseOrigin = new V();
  toGate = false;
  picked?: Actor;
  transitioning = false;
  get camera() {
    return this.pilot.camera;
  }
  get nextRealm() {
    return route(this.pilot.pos.x, this.pilot.pos.z, this.realm);
  }
  get fluid() {
    return this.layer >= 3;
  }
  constructor(r: number, l: number, host = 0) {
    this.host = host;
    this.realm = r;
    this.layer = l;
    this.pilot = new Pilot(this.fluid);
    this.scene.environment = probe();
    this.scene.environmentIntensity = this.fluid ? 0.81 : 0.27;
    this.scene.background = new T.Color('#153a4a');
    this.world = this.fluid ? fluidWorld(r, l, this.scene) : wilderness(r, l, this.scene);
    if (l > 1) {
      this.nursery = hostGarden(r, l, host);
      this.scene.add(this.nursery.group);
    }
    this.swarm = school(r, l);
    this.stream = currents(r);
    this.scene.add(this.swarm.mesh, this.stream.dust);
    this.gate = portal(r, l);
    this.scene.add(this.world.group, this.gate.group, this.path, this.sweep);
    const contact = new T.PlaneGeometry(1, 1);
    contact.rotateX(-PI / 2);
    const ink = new T.MeshBasicMaterial({
      map: soft(),
      color: 0x030605,
      transparent: true,
      opacity: 0.87,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
    });
    const rng = random(r * 317 + l * 6);
    // Each species occupies its own range. Several populations can share the
    // river, but the high sovereign stays in a remote nesting ground.
    const centersXZ = [
      [
        [-4.9, -1.7],
        [-8.3, 1.1],
        [12, 13],
        [-29, 11],
        [19, -24],
        [-4, -23],
        [32, 19],
        [-21, -27],
        [12, -12],
      ],
      [
        [-0.66, 1.15],
        [-3.61, -4.7],
        [-23, 13],
        [25, -18],
        [-13, -28],
        [31, 22],
        [6, 22],
      ],
      [
        [12, -10.9],
        [7, -14],
        [-22, 16],
        [-16, -25],
        [9, 27],
      ],
      [
        [-4, -28.3],
        [36, 19],
      ],
    ];
    for (let j = 0; j < 4; j++) {
      const id = base(r, l) + j,
        s = life[id]!,
        factory = design(id);
      const points = centersXZ[j]!;
      for (let k = 0; k < points.length; k++) {
        const [u, v] = points[k] as [number, number],
          model = factory(k > 0 || j >= 2);
        const scale = ratios[s.local]! * (k ? (j === 3 ? 0.91 : 0.58 + 0.38 * rng()) : 1);
        const shadow = new T.Mesh(contact, ink);
        const angle = (l - 1) * 1.21 + (l > 1 ? host * 0.38 : 0);
        let x = u * cos(angle) - v * sin(angle),
          z = u * sin(angle) + v * cos(angle);
        if (k === 0 && j === 1) {
          x = -0.56;
          z = 1.19;
        }
        if (j === 0 && k === 0 && l > 1) {
          x = l % 2 ? -4 : 4.7;
          z = -2.43;
        }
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
          turn: 0,
        };
        actor.group.scale.setScalar(scale);
        actor.group.traverse((o) => {
          if (o instanceof T.Mesh) {
            o.castShadow = !this.fluid && !o.material.transparent;
            o.receiveShadow = !this.fluid;
          }
        });
        shadow.scale.set(scale * 2.41, 1, scale * 1.53);
        this.actors.push(actor);
        if (!k) this.primary.push(actor);
        this.scene.add(actor.group);
        if (!this.fluid) this.scene.add(shadow);
      }
    }
  }
  reset() {
    this.release();
    this.pilot.restore(origin);
    this.radar = 0;
  }
  release() {
    this.follow = -1;
    this.guide = undefined;
    this.watch = undefined;
    this.toGate = false;
    this.pilot.destination = undefined;
  }
  drag(x: number, y: number) {
    this.release();
    this.pilot.drag(x, y);
  }
  go(x: number, y: number, w: number, h: number) {
    this.release();
    this.pilot.point(x, y, w, h);
  }
  track(id: number) {
    this.release();
    this.follow = id;
    this.guide =
      this.picked?.id === id && this.picked.alive
        ? this.picked
        : this.actors.filter((a) => a.alive && a.id === id).sort((a, b) => a.distance - b.distance)[0];
    this.picked = undefined;
  }
  findGate() {
    this.release();
    this.toGate = true;
    this.radar = 7;
  }
  scan() {
    this.radar = 8;
    this.pulseOrigin.copy(this.pilot.pos);
    this.sweep.position.copy(this.pulseOrigin);
    if (!this.fluid) this.sweep.position.y = height(this.pulseOrigin.x, this.pulseOrigin.z) + 0.193;
  }
  nearest(x: number, y: number, strict = false) {
    let best = strict ? 0.934 : Infinity,
      match: Actor | undefined;
    for (const a of this.actors) {
      if (!a.group.visible || a.screen.z > 1 || a.screen.z < 0 || a.distance > 37) continue;
      const d = hypot(a.screen.x - x, a.screen.y - y) / Math.max(14, a.span);
      if (d < best) {
        best = d;
        match = a;
      }
    }
    this.picked = match;
    return match?.id ?? -1;
  }
  private blessing(t: number, dt: number, blessed: boolean) {
    const phase = t % 67;
    const eclipse = clamp(Math.min((phase - 8) / 4, (31 - phase) / 5));
    const visit = blessed ? 1 : eclipse * 0.83;
    if (visit > 0 && !this.visitor) {
      this.visitor = design(deity(this.realm))();
      this.visitor.group.position.set(0, 15, -18);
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
      const light = new T.PointLight(houses[this.realm]!.color, 15, 7);
      light.position.set(-1.26, 1.76, 2.26);
      this.visitor.group.add(aura, light);
      this.scene.add(this.visitor.group);
    }
    if (!this.visitor) return;
    const god = this.visitor.group;
    this.arrival = damp(this.arrival, visit, dt, 1.47);
    this.order = damp(this.order, clamp((this.arrival - 0.17) * 1.3), dt, 1.3);
    god.visible = this.arrival > 0.031;
    god.scale.setScalar(this.arrival * (this.fluid ? 2.36 : 3.64));
    const reach = blessed ? 1 : 0.32;
    const center = blessed ? 0 : 8.31 * Math.sin(t * 0.21);
    god.position.x = damp(god.position.x, center + 2.19 * cos(0.61 * t), dt, 2.1);
    god.position.y = damp(
      god.position.y,
      (this.fluid ? 4.8 : 8.3) + sin(0.73 * t) * 0.76 + 8 * (1 - this.arrival),
      dt,
      2,
    );
    god.position.z = damp(god.position.z, -20.71 + 8.41 * reach + 1.116 * cos(0.37 * t), dt, 1.41);
    god.rotation.y = Math.atan2(this.pilot.pos.x - god.position.x, this.pilot.pos.z - god.position.z);
    this.visitor.pose(t, 0);
  }
  private move(a: Actor, t: number, dt: number, e: Ecology, speed: number, blessed: boolean) {
    const j = a.role,
      k = a.index,
      s = life[a.id]!,
      n = e.count[a.id]!;
    const density = [6.62, 5.62, 3.86, 1.38][j]!;
    a.alive = n > 0 && (!k || k < Math.ceil(density * n));
    if (!a.alive) {
      a.group.visible = a.shadow.visible = false;
      return;
    }
    const first = base(this.realm, this.layer);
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
    const phase = t * [0.14, 0.28, 0.39, 0.109][j]! + a.phase;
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
        x = mix(x, 6.81 * cos(t * 0.27), this.order);
        z = mix(z, -6.93 + 3.1 * sin(t * 0.27), this.order);
        h = mix(h, this.fluid ? 2.16 : 4.71, this.order);
      }
    }
    // The local sovereign relays the command before the other animals
    // change course. Hunters break off, then the grazer herd bows and feeds.
    if (this.order > 0.16 && k < 3) {
      const answer = clamp(this.order * 1.36 - 0.29 - 0.11 * k);
      if (j === 1 && k === 0) {
        feed = Math.max(feed, answer * 0.81);
        x = mix(x, 0.11, answer);
        z = mix(z, -0.48, answer);
      }
      if (j === 2 && !pacified) {
        x = mix(x, (k ? 6 : -6) * cos(t * 0.41 + k), answer);
        z = mix(z, -8 + 3.21 * sin(t * 0.41 + k), answer);
        h = mix(h, 3.8 + 1.41 * sin(t * 0.61 + k), answer);
      }
    }
    const floor = this.fluid ? 0 : height(x, z);
    const y = fly ? (this.fluid ? 0 : Math.max(-0.29, floor)) + h : floor;
    if (a.first) {
      p.set(x, y, z);
      a.group.rotation.y = still ? a.phase : Math.atan2(0.69 * sin(phase), cos(phase));
      a.first = false;
    }
    const dx = x - p.x,
      dz = z - p.z;
    if (!still && speed) {
      const look = feed > 0.65 && food ? Math.atan2(p.z - food.origin.z, food.origin.x - p.x) : Math.atan2(-dz, dx);
      const turn = wrap(look - a.group.rotation.y);
      if (hypot(dx, dz) > 0.001 || feed > 0.65) a.group.rotation.y += turn * (1 - Math.exp(-dt * 5.7));
      const prev = p.clone();
      const factor = 1 - Math.exp(-dt * (j === 2 ? 3.8 : 3.17));
      a.drift
        .set(dx, y - p.y, dz)
        .multiplyScalar(factor)
        .clampLength(0, dt * (j === 2 ? 14.1 : j === 1 ? 5.9 : 4.3));
      p.add(a.drift);
      if (!fly) p.y = height(p.x, p.z);
      a.walk += (p.distanceTo(prev) * (s.layer === 2 ? 11.2 : 7.3)) / a.scale;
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
    const sap = e.nutrient(this.realm, this.layer);
    const growth = still
      ? (0.78 + 0.27 * clamp(n)) * (1 + 0.274 * sap) * (blessed && this.realm === 0 ? 1 + 0.42 * this.arrival : 1)
      : 1;
    a.group.scale.setScalar(a.scale * growth);
    const view = a.origin.clone().project(this.camera);
    a.group.visible =
      a.distance < 48 &&
      a.distance > 0.39 * a.scale &&
      (a.distance < 5.4 || (view.z > 0 && view.z < 1.01 && Math.abs(view.x) < 1.76 && Math.abs(view.y) < 1.72));
    if (!this.fluid) {
      a.shadow.visible = a.group.visible && a.distance < 21;
      a.shadow.position.set(p.x, height(p.x, p.z) + 0.032, p.z);
      a.shadow.rotation.y = a.group.rotation.y;
    }
    if (a.group.visible) a.pose(t + a.phase, a.walk, feed, a.distance > 18.6 && this.guide !== a);
  }
  update(
    w: number,
    h: number,
    dt: number,
    zoom: number,
    descent: number,
    e: Ecology,
    speed: number,
    blocked: boolean,
  ) {
    this.clock += dt * Math.min(2.84, Math.sqrt(speed));
    const t = this.clock,
      c = e.climate(this.realm),
      gift = e.active(this.realm);
    this.light = damp(this.light, clamp(c.light, 0.051, 1.48), dt, 1.63);
    this.blessing(t, dt, gift);
    for (const a of this.actors) this.move(a, t, dt, e, speed, gift);
    if (this.guide && !this.guide.alive) this.release();
    if (this.follow >= 0 && this.follow !== this.guide?.id) this.track(this.follow);
    if (this.follow === -1 && this.guide) this.release();
    const target = this.toGate ? this.gate.group.position : this.guide?.origin;
    if (blocked) {
      this.pilot.keys.clear();
      this.pilot.stick.set(0, 0);
    }
    const reach = this.toGate ? 2.43 : this.guide ? Math.max(2.2, this.guide.scale * 3.13) * (w < h ? 1.27 : 1) : 3;
    this.pilot.update(dt, zoom, descent, w, h, target, reach);
    const eye = this.camera.position;
    const night = c.weather === 'Eclipse' ? 0.98 : clamp(1 - Math.abs(34 - ((e.tick * 0.25) % 40)) / 7.6) * 0.84;
    this.dusk = damp(this.dusk, night, dt, 1.47);
    this.world.frame(
      t,
      eye,
      this.light,
      c.weather === 'Rainfall' && c.rain > 0,
      c.weather === 'Spore drift',
      gift,
      this.dusk,
      c.rain,
    );
    this.gate.frame(t);
    const sap = e.nutrient(this.realm, this.layer);
    this.nursery?.frame(t, sap);
    const council = this.localCourt;
    this.swarm.frame(t, dt, sap, council[3]!, this.order, this.stream.food(t));
    this.stream.frame(t, this.order, this.visitor?.group.position, council);
    const project = (v: T.Vector3, p: T.Vector3) => {
      v.copy(p).project(this.camera);
      v.x = (0.5 + 0.5 * v.x) * w;
      v.y = (0.5 - 0.5 * v.y) * h;
    };
    this.gateDistance = this.gate.group.position.distanceTo(this.pilot.pos);
    if (this.gateDistance > 3.1 || this.toGate) this.gateArmed = true;
    project(this.gateVec, this.gate.group.position);
    this.radar = Math.max(0, this.radar - dt);
    this.sweep.visible = this.radar > 4;
    if (this.sweep.visible) {
      this.sweep.scale.setScalar((8 - this.radar) * 13 + 0.16);
      this.sweep.material.opacity = (0.51 * (this.radar - 4)) / 4;
      if (this.fluid) this.sweep.quaternion.copy(this.camera.quaternion);
    }
    this.path.visible = !!this.pilot.destination;
    if (this.pilot.destination) {
      this.path.position.copy(this.pilot.destination);
      if (!this.fluid)
        this.path.position.y = Math.max(height(this.path.position.x, this.path.position.z) + 0.073, -0.286);
      this.path.scale.setScalar(0.31 + 0.087 * sin(t * 4));
    }
    this.focus = undefined;
    let nearest = 0.68;
    const seen = new Set<number>();
    for (const a of this.actors) {
      if (!a.group.visible) continue;
      project(a.screen, a.origin);
      const depth = Math.max(0.31, a.distance);
      a.span = (h * a.scale) / (depth * 2 * Math.tan((this.camera.fov * PI) / 360));
      const distance = hypot(a.screen.x - w / 2, a.screen.y - h / 2) / Math.max(27, a.span);
      if (distance < nearest && a.distance < 18) {
        nearest = distance;
        this.focus = a;
      }
      if (!seen.has(a.role) || this.primary[a.role]!.distance > a.distance) this.primary[a.role] = a;
      seen.add(a.role);
    }
  }
  destroy() {
    dispose(this.scene);
    this.actors = [];
    this.primary = [];
  }
}
