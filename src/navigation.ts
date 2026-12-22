import * as T from 'three';
import { PI, TAU, V, damp, mix, ease } from './material';
import { boundary, height } from './wilderness';
import { clamp } from './ecology';
import { ascent, landingSpot, overlook, skirt, type Block } from './travel';
const { sin, cos, hypot } = Math;

export type Coordinate = { x: number; z: number; yaw: number; look: number; above: number };
export const wrap = (v: number) => ((((v + PI) % TAU) + TAU) % TAU) - PI;
export const moveKeys = new Set([
  'w',
  'a',
  's',
  'd',
  'arrowup',
  'arrowdown',
  'arrowleft',
  'arrowright',
  'e',
  'q',
  'shift',
]);
export const origin: Coordinate = { x: 2.49, z: 5.26, yaw: -0.527, look: 0.081, above: 1.02 };
export class Pilot {
  solids: Block[] = [];
  approaches: Block[] = [];
  landscape: T.Object3D[] = [];
  private approachYaw?: number;
  private initialYaw = 0;
  pos = new V(0, 2.1, 9);
  velocity = new V();
  destination?: T.Vector3;
  look = -0.044;
  yaw = 0;
  targetYaw = 0;
  targetLook = -0.044;
  above = 0;
  walking = 0;
  stride = 0;
  sky = 0;
  depth = 7;
  landing = false;
  opening = false;
  watch(time: number, w: number, h: number) {
    if (!this.opening) return;
    if (this.keys.size || this.destination || this.lift > 0 || this.stick.lengthSq() > 0) {
      this.opening = false;
      return;
    }
    const portrait = clamp((0.88 - w / h) / 0.43);
    const ride = ease(clamp((time - 2.54) / 5.71));
    const attention = Math.sin(ride * PI);
    if (this.calm) {
      this.opening = false;
      return;
    }
    this.pos.x = mix(origin.x, 0.38, ride) - 0.221 * attention;
    this.pos.z = mix(origin.z + 1.23 * portrait, 8.29, ride);
    this.above = mix(origin.above, 0.28, ride) + 0.35 * attention;
    this.targetYaw = mix(origin.yaw + 0.201 * portrait, -0.061, ride);
    this.targetLook = mix(origin.look, -0.044, ride) - 0.13 * attention;
    if (ride === 1) this.opening = false;
  }
  lift = 0;
  inclination = 0.826;
  camera = new T.PerspectiveCamera(61, 1, 0.041, 690);
  keys = new Set<string>();
  stick = new T.Vector2();
  calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  get location(): Coordinate {
    return { x: this.pos.x, z: this.pos.z, look: this.look, yaw: this.yaw, above: this.above };
  }
  restore(loc: Coordinate) {
    this.targetYaw = this.yaw =
      loc.yaw + (loc === origin ? 0.201 * clamp((0.88 - innerWidth / innerHeight) / 0.43) : 0);
    this.targetLook = this.look = loc.look;
    this.above = loc.above;
    this.lift = this.sky = 0;
    this.opening = loc === origin;
    const z = loc.z + (loc === origin ? 1.23 * clamp((0.88 - innerWidth / innerHeight) / 0.43) : 0);
    this.pos.set(loc.x, height(loc.x, z) + 1.97 + loc.above, z);
    this.stop();
    this.update(0, 0, innerWidth, innerHeight, undefined);
  }
  stop() {
    this.approachYaw = undefined;
    this.keys.clear();
    this.stick.set(0, 0);
    this.landing = false;
    this.destination = undefined;
    this.velocity.set(0, 0, 0);
  }
  drag(dx: number, dy: number) {
    this.opening = false;
    this.approachYaw = undefined;
    if (this.sky > 0.2) this.inclination = clamp(this.inclination + dy * 0.004, 0.19, 1.42);
    this.targetYaw -= dx * this.camera.fov * 0.000079;
    if (this.sky <= 0.2) this.targetLook = clamp(this.targetLook + dy * this.camera.fov * 0.000075, -1.34, 1.42);
  }
  face(p: T.Vector3) {
    const dx = p.x - this.pos.x,
      dz = p.z - this.pos.z;
    const a = Math.atan2(dx, -dz);
    this.targetYaw = this.yaw + wrap(a - this.yaw);
    this.targetLook = clamp(Math.atan2(p.y - this.pos.y, hypot(dx, dz)), -1.12, 1.12);
  }
  point(x: number, y: number, w: number, h: number) {
    const v = new V((x / w) * 2 - 1, (-y / h) * 2 + 1, 0.18).unproject(this.camera);
    const p = this.camera.position,
      dir = v.sub(this.camera.position).normalize(),
      q = new V();
    const orbital = this.sky > 0.29;
    if (orbital) {
      // The visible face of a peak can be far in front of the plain behind
      // it. Pick the actual rendered relief, even at grazing angles.
      const ray = new T.Raycaster(p, dir, 0, this.camera.far);
      const hit = ray.intersectObjects(this.landscape, false)[0];
      if (!hit) return;
      q.copy(hit.point);
    } else {
      let dist = 0;
      for (; dist < (this.sky > 0.01 ? 590 : 38); dist += this.sky > 0.01 ? 0.45 : 0.19) {
        q.copy(p).addScaledVector(dir, dist);
        if (q.y < height(q.x, q.z) + 0.1) break;
      }
      if (dist > 34 && this.sky < 0.01) q.copy(p).addScaledVector(dir, 13);
    }
    this.landing = orbital;
    this.approachYaw = undefined;
    if (this.sky > 0.01) {
      this.lift = 0;
      this.above = orbital ? 1.71 : 0;
      this.targetLook = orbital ? -0.219 : -0.087;
    }
    const distance = hypot(q.x, q.z);
    if (distance > boundary) q.multiplyScalar(boundary / distance);
    const eye = (x: number, z: number) => Math.max(-0.32, height(x, z)) + 1.97 + this.above;
    if (orbital) {
      this.initialYaw = this.targetYaw = this.yaw;
      this.approachYaw = overlook(q, this.approaches, boundary, eye, this.yaw);
    } else landingSpot(q, this.solids, boundary, eye);
    this.destination = q;
  }
  update(dt: number, zoom: number, w: number, h: number, target: T.Vector3 | undefined, reach = 4) {
    const p = this.pos;
    const down = (key: string, other = '') => Number(this.keys.has(key) || this.keys.has(other));
    const f = clamp(down('w', 'arrowup') - down('s', 'arrowdown') - this.stick.y, -1, 1);
    const s = clamp(down('d', 'arrowright') - down('a', 'arrowleft') + this.stick.x, -1, 1);
    const up = down('e') - down('q');
    const fast = this.keys.has('shift');
    const speed = fast ? 13.5 : 6.25;
    let dx = 0,
      dz = 0;
    const walking = hypot(f, s) > 0.057 || !!up;
    if (walking || target || !this.destination || this.lift > 0) {
      this.landing = false;
      this.approachYaw = undefined;
    }
    if (this.approachYaw !== undefined) {
      const turn = 1 - T.MathUtils.smoothstep(this.sky, 0.0, 0.69);
      this.targetYaw = mix(this.initialYaw, this.approachYaw, turn);
    }
    if (walking) {
      this.destination = undefined;
      const m = speed / Math.max(1, hypot(f, s));
      dx = (sin(this.yaw) * f + cos(this.yaw) * s) * m;
      dz = (-cos(this.yaw) * f + sin(this.yaw) * s) * m;
      this.above = clamp(
        this.above + (up + (this.above > 0.81 ? sin(this.look) * f * 0.66 : 0)) * dt * speed,
        0,
        26,
      );
    } else if (target || this.destination) {
      const point = target ?? this.destination!;
      const x = point.x - p.x,
        z = point.z - p.z,
        d = hypot(x, z);
      const dist = target ? reach : 0.14;
      if (target) {
        this.face(point);
        const y = Math.max(0, point.y - height(point.x, point.z) - 2.34);
        this.above = damp(this.above, y, dt, 1.94);
      }
      if (this.landing && this.sky > 0.29) {
        // Move the ground anchor while the camera is high enough to clear
        // the trees. The orbit itself remains centred on the island.
        const k = 1 - Math.exp(-dt * 22.4);
        p.x += x * k;
        p.z += z * k;
        this.velocity.set(0, 0, 0);
      } else if (d > dist) {
        const pace = Math.min(target ? 10.3 : 8.6 + 79 * this.sky, (d - dist) * (2.5 + 5 * this.sky));
        dx = (x / d) * pace;
        dz = (z / d) * pace;
        if (!target && !this.landing && d > 1.3 && this.sky < 0.41)
          this.targetYaw = this.yaw + wrap(Math.atan2(x, -z) - this.yaw);
      } else if (!target && (!this.landing || this.sky <= 0.001)) this.destination = undefined;
    }
    this.velocity.x = damp(this.velocity.x, dx, dt, 10);
    this.velocity.z = damp(this.velocity.z, dz, dt, 10);
    p.x = clamp(p.x + dt * this.velocity.x, -boundary, boundary);
    p.z = clamp(p.z + dt * this.velocity.z, -boundary, boundary);
    if (!this.landing || this.sky < 0.14) skirt(p, this.solids, boundary);
    const ground = Math.max(-0.32, height(p.x, p.z)) + 1.97;
    p.y = damp(p.y, ground + this.above, dt, 9.56);
    this.yaw = damp(this.yaw, this.targetYaw, dt, target ? 4.7 : 14);
    this.look = damp(this.look, this.targetLook, dt, target ? 4.71 : 14);
    this.walking = this.velocity.length();
    this.stride += this.walking * dt * 1.52;
    const camera = this.camera;
    camera.aspect = w / h;
    const base = 54 + 25 * ease(clamp((1.22 - w / h) / 0.77));
    camera.fov = mix(base, 25, zoom) + clamp(this.walking - 6, 0, 6) * 0.8;
    camera.position.copy(p);
    const bounce = this.calm ? 0 : this.above > 0.4 ? 0.014 : 0.036;
    camera.position.y += bounce * Math.sin(this.stride) * clamp(this.walking / 3);
    this.sky = this.landing
      ? Math.max(0, this.sky - dt / (this.calm ? 0.74 : 2.41))
      : damp(this.sky, this.lift, dt, 3.8);
    const high = ease(this.sky);
    let tilt = this.look;
    this.depth = 7.23 + this.above;
    if (high > 0.00001) {
      const adjusted = 1 / Math.min(1, (camera.aspect * Math.tan((camera.fov * PI) / 360)) / 0.54);
      const distance = 181 * adjusted;
      const arc = ascent(high, distance, this.look, this.inclination, this.depth);
      const from = new V(-sin(this.yaw) * arc.arm, 5 + arc.height, cos(this.yaw) * arc.arm);
      tilt = arc.tilt;
      this.depth = arc.depth;
      camera.near = Math.max(camera.near, arc.depth * 0.0063);
      camera.position.lerp(from, high);
      camera.position.y += arc.arc;
    }
    camera.rotation.set(tilt, -this.yaw, clamp(-this.velocity.x * 0.002, -0.04, 0.04), 'YXZ');
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }
}
