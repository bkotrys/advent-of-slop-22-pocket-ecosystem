import * as T from 'three';
import { base, deity, life, houses } from './life';
import { Ecology, clamp } from './ecology';
import { PI, TAU, V, random, damp, mix, soft, dispose, probe } from './material';
import { design, type Model } from './animals';
import { activity } from './behavior';
import { landscape, ground } from './terrain';

type Creature = Model & {
  id: number;
  role: number;
  index: number;
  seed: number;
  scale: number;
  hover: number;
  height: number;
  anchor: T.Vector3;
  origin: T.Vector3;
  screen: T.Vector3;
  shadow: T.Mesh;
  span: number;
  walk: number;
  started: boolean;
};
const space = [1.11, 1.22, 0.91, 1.22, 1.1, 1.34, 0.9, 1.37, 1.05, 1.3, 1.14, 1.23, 1.05, 1.19, 1.05, 1.13];
const center = [1.08, 0.82, 0, 0, 0.68, 0.39, 0, 0.51, 0, 0, 0, -0.17, 0, 0, 0, 0];
const flights = [0, 0, 2.44, 2.71, 0, 0, 1.94, 0, 1.61, 1.43, 2.55, 2.59, 1.48, 1.39, 2.85, 2.36];
const layout = [
  [-3.13, -0.57],
  [-0.81, 1.21],
  [-0.21, -0.74],
  [3.1, -0.82],
];
const home = new V(0, 1.53, 0);
export class Habitat {
  scene = new T.Scene();
  camera = new T.PerspectiveCamera(42, 1, 0.04, 92);
  land: ReturnType<typeof landscape>;
  actors: Creature[] = [];
  primary: Creature[] = [];
  aim = 0;
  angle = 0;
  tilt = 0.159;
  pitch = 0.159;
  look = home.clone();
  clock = 0;
  visitor?: Model;
  arrival = 0;
  light = 1;
  dusk = 0;
  follow = -1;
  usable = 0;
  realm: number;
  layer: number;
  constructor(realm: number, layer: number) {
    this.realm = realm;
    this.layer = layer;
    const rng = random(realm * 630 + layer);
    const env = [0x92ad8e, 0x6979ae, 0x8e452c][realm]!;
    this.scene.background = new T.Color(env);
    this.scene.environment = probe();
    this.scene.environmentIntensity = layer >= 3 ? 0.82 : 0.48;
    this.scene.fog = new T.FogExp2(env, layer >= 3 ? 0.033 : 0.031);
    this.land = landscape(realm, layer);
    this.scene.add(this.land.group);
    const contact = new T.PlaneGeometry(1, 1);
    contact.rotateX(-PI / 2);
    const ink = new T.MeshBasicMaterial({
      map: soft(),
      color: 0x100807,
      transparent: true,
      opacity: 0.91,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    const first = base(realm, layer);
    for (let j = 0; j < 4; j++) {
      const id = first + j,
        s = life[id]!,
        factory = design(id),
        local = s.local;
      const limit = [6, 4, 3, 2][j]!;
      for (let k = 0; k < limit; k++) {
        const model = factory();
        if (!k && layer < 3)
          model.group.traverse((o) => {
            if (o instanceof T.Mesh) {
              o.castShadow = !o.material.transparent;
              o.receiveShadow = true;
            }
          });
        const a = rng() * TAU,
          d = 4.8 + rng() * 3.05;
        const [x, z] = layout[j] as [number, number];
        const anchor = k ? new V(Math.cos(a) * d, 0, Math.sin(a) * d) : new V(x, 0, z);
        if (layer >= 3 && !k) anchor.x *= 0.9;
        const scale = space[local]! * (k ? 0.38 + 0.31 * rng() : 1);
        const hover = flights[local]!;
        const shadow = new T.Mesh(contact, ink);
        shadow.scale.set(2.42 * scale, 1, 1.33 * scale);
        const actor = {
          ...model,
          id,
          role: j,
          index: k,
          seed: k ? TAU * rng() : [0.9, 0, 2.55, 3.8][j]!,
          scale,
          hover,
          height: center[local]! * scale,
          anchor,
          origin: new V(),
          screen: new V(),
          shadow,
          span: 0,
          walk: a,
          started: false,
        };
        actor.group.scale.setScalar(scale);
        this.actors.push(actor);
        if (!k) this.primary.push(actor);
        this.scene.add(actor.group);
        if (layer < 3) this.scene.add(shadow);
      }
    }
  }
  drag(x: number, y: number) {
    this.aim -= x * 0.0074;
    this.tilt = clamp(this.tilt + y * 0.004, -0.034, 0.63);
  }
  reset() {
    this.aim = TAU * Math.round(this.angle / TAU);
    this.tilt = 0.159;
    this.follow = -1;
  }
  nearest(x: number, y: number, strict = false) {
    let best = strict ? 0.91 : Infinity,
      match = -1;
    for (const a of this.actors) {
      if (!a.group.visible || a.screen.z > 1 || a.screen.z < 0) continue;
      const distance = Math.hypot(a.screen.x - x, a.screen.y - y) / Math.max(19, a.span);
      if (distance < best) {
        best = distance;
        match = a.id;
      }
    }
    return match;
  }
  update(
    w: number,
    h: number,
    dt: number,
    zoom: number,
    descent: number,
    e: Ecology,
    speed: number,
    overlay: boolean,
  ) {
    const portrait = w / h < 1.06,
      fluid = this.layer >= 3;
    const first = base(this.realm, this.layer);
    const climate = e.climate(this.realm);
    this.clock += dt * Math.min(2.41, Math.sqrt(speed));
    this.light = damp(this.light, clamp(climate.light, 0.035, 1.48), dt, 2);
    const t = this.clock;
    const hunt = (e.rules.hunt / 100) * (this.realm === 2 && e.active(2) ? 0.5 : 1);
    const { grazing, pursuit, escape } = activity(
      t,
      e.count[first + 1]!,
      e.count[first]!,
      e.count[first + 2]!,
      hunt,
      e.count[first + 3]!,
    );
    if (this.layer === 1) {
      const blessed = e.active(this.realm);
      if (blessed && !this.visitor) {
        this.visitor = design(deity(this.realm))();
        const aura = new T.Sprite(
          new T.SpriteMaterial({
            map: soft(true),
            transparent: true,
            color: houses[this.realm]!.color,
            opacity: 0.64,
            depthWrite: false,
            blending: T.AdditiveBlending,
          }),
        );
        aura.scale.setScalar(7.5);
        aura.position.z = -0.66;
        this.visitor.group.add(aura);
        const light = new T.PointLight(houses[this.realm]!.color, 17, 7);
        light.position.set(-1.26, 1.76, 2.26);
        this.visitor.group.add(light);
        this.scene.add(this.visitor.group);
      }
      if (this.visitor) {
        this.arrival = damp(this.arrival, blessed ? 1 : 0, dt, 2.46);
        const god = this.visitor.group;
        god.visible = this.arrival > 0.016;
        god.scale.setScalar(this.arrival * (portrait ? 1.29 : 1.24));
        god.position.set(
          portrait ? 1.48 : 0.13,
          (portrait ? 4.71 : 3.98) + 0.218 * Math.sin(t * 0.84) - 1.21 * (1 - this.arrival),
          -9.15,
        );
        this.visitor.pose(t, 0);
      }
    }
    const focused = this.primary.find((a) => a.id === this.follow && !!e.count[a.id]);
    for (const a of this.actors) {
      const n = e.count[a.id]!,
        j = a.role,
        k = a.index;
      const visible = n > 0 && (!k || k < Math.ceil(n * [4.6, 3.1, 2.04, 1.39][j]!));
      a.group.visible = visible;
      a.shadow.visible = visible;
      if (!visible) continue;
      const p = a.group.position;
      const fly = a.hover > 0,
        still = !fly && j === 0;
      const pace = [0.26, 0.31, 0.52, 0.237][j]! * (this.layer === 2 && j === 3 ? 0.4 : 1) * (k ? 1.38 : 1);
      const phase = a.seed + pace * t;
      const radius = (k ? 1.61 : portrait ? 0.47 : 1) * (j === 3 ? 0.48 : j === 2 ? 1.42 : 0.94);
      const stride = still ? 0 : radius;
      let x = a.anchor.x * (portrait && k === 0 ? 0.79 : 1) + stride * Math.sin(phase);
      let z = a.anchor.z + (still ? 0 : Math.cos(phase) * stride * 0.74);
      // Feed near a living producer, retreat when threatened, and stoop only
      // when there is prey in the patch. Smaller animals trail the lead pair.
      const food = this.primary[0]!.origin,
        prey = this.primary[1]!.origin;
      if (!k && j === 1) {
        x = mix(x, food.x + (fluid ? 1.39 : 1.55), grazing) + escape * 2.08;
        z = mix(z, food.z + 0.41, grazing) - escape * 0.96;
      } else if (!k && j === 2) {
        x = mix(x, prey.x - 0.87, pursuit);
        z = mix(z, prey.z - 0.38, pursuit);
      } else if (k && j === 1 && k < 3) {
        const w = 0.43 + 0.19 * Math.sin(t * 0.51 + k);
        x = mix(x, prey.x + Math.cos(k * 3) * 1.76, w);
        z = mix(z, prey.z - 1.6, w);
      }
      const floor = ground(x, z);
      const lift = portrait && !k ? (j === 2 ? 1.55 : j === 3 ? 0.34 : j === 0 ? 0.34 : -0.28) : 0;
      let y = fly ? a.hover + lift + 0.21 * Math.sin(t * 0.937 + a.seed) + Math.sin(phase * 0.9) * 0.22 : floor;
      if (!k && j === 2) y = mix(y, prey.y + 0.78, pursuit);
      if (!k && j === 1 && fly) y = mix(y, food.y + 0.19, grazing);
      // Accumulate steps from displacement so legs stop during a meal.
      if (!a.started) {
        a.group.rotation.y = still ? a.seed : Math.atan2(0.74 * Math.sin(phase), Math.cos(phase));
        a.started = true;
      } else if (!still && speed) {
        const dx = x - p.x,
          dz = z - p.z;
        const length = Math.hypot(dx, dz);
        const direction =
          j === 1 && !k && grazing > 0.77 ? Math.atan2(z - food.z, food.x - x) : Math.atan2(-dz, dx);
        if (length > 0.00001 || grazing > 0.77) {
          const turn = direction - a.group.rotation.y;
          a.group.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-5.4 * dt));
        }
        a.walk += (Math.min(0.24, length) * (this.layer === 2 ? 11.2 : 7.91)) / a.scale;
        if (fly)
          a.group.rotation.z = damp(
            a.group.rotation.z,
            0.097 * Math.sin(phase * 3.79) + Math.atan2(y - p.y, length + 0.002) * 0.45,
            dt,
            4,
          );
      }
      p.set(x, y, z);
      a.origin.set(x, y + a.height, z);
      a.group.scale.setScalar(a.scale * (still ? 0.8 + 0.24 * clamp(n) : 1));
      if (!fluid) {
        a.shadow.position.set(x, floor + 0.012, z);
        a.shadow.rotation.order = 'YXZ';
        a.shadow.rotation.y = a.group.rotation.y;
      }
      a.pose(t + a.seed, a.walk, k ? 0 : grazing);
    }
    this.angle = damp(this.angle, this.aim, dt, 12);
    this.pitch = damp(this.pitch, this.tilt, dt, 12);
    const focus = focused ? focused.origin : home;
    this.look.lerp(focus, 1 - Math.exp(-dt * 5.79));
    const aspect = w / h;
    const dist = portrait ? Math.max(10.47, 9.28 / aspect) : Math.max(8.17, 14.61 / aspect);
    const distance =
      mix(dist, (focused ? focused.scale : 1) * Math.max(2.58, 2.49 / aspect), zoom) * Math.exp(-1.27 * descent);
    const eye = this.camera.position;
    eye
      .set(
        Math.sin(this.angle) * Math.cos(this.pitch),
        Math.sin(this.pitch),
        Math.cos(this.angle) * Math.cos(this.pitch),
      )
      .multiplyScalar(distance)
      .add(this.look);
    if (!fluid) eye.y = Math.max(ground(eye.x, eye.z) + 0.38, eye.y);
    this.camera.aspect = aspect;
    this.camera.fov = 42 + this.arrival * 6 * (1 - zoom);
    this.camera.lookAt(this.look);
    this.usable = damp(this.usable, overlay && w > 780 ? Math.min(450, w * 0.415) : 0, dt, 8);
    if (this.usable > 0.1) this.camera.setViewOffset(w, h, this.usable / 2, 0, w, h);
    else this.camera.clearViewOffset();
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
    const night =
      climate.weather === 'Eclipse' ? 0.93 : clamp((31 - Math.abs(34 - ((e.tick * 0.25) % 40)) * 4) / 31) * 0.72;
    this.dusk = damp(this.dusk, night, dt, 1.39);
    this.land.frame(
      t,
      eye,
      this.light,
      climate.weather === 'Rainfall' && climate.rain > 0,
      climate.weather === 'Spore drift',
      e.active(this.realm),
      this.dusk,
      climate.rain,
    );
    for (const a of this.actors) {
      if (!a.group.visible) continue;
      const v = a.screen.copy(a.origin).project(this.camera);
      v.x = (0.5 + 0.5 * v.x) * w;
      v.y = (0.5 - 0.5 * v.y) * h;
      const d = eye.distanceTo(a.origin);
      a.span = (h * a.scale) / (Math.max(d, 0.2) * 0.82);
      if (d < 1.34 && a !== focused) a.group.visible = false;
    }
  }
  destroy() {
    dispose(this.scene);
    this.primary = [];
    this.actors = [];
  }
}
