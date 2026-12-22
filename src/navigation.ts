import * as T from 'three';
import { PI, TAU, V, damp, mix, ease } from './material';
import { boundary, height } from './wilderness';
import { clamp } from './ecology';
import { skirt, type Block } from './travel';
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
export const origin: Coordinate = { x: 0.37, z: 8.67, yaw: -0.031, look: 0.008, above: 0 };
export class Pilot {
  solids: Block[] = [];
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
    this.targetYaw = this.yaw = loc.yaw;
    this.targetLook = this.look = loc.look;
    this.above = loc.above;
    this.lift = this.sky = 0;
    this.pos.set(loc.x, height(loc.x, loc.z) + 1.97 + loc.above, loc.z);
    this.stop();
  }
  stop() {
    this.keys.clear();
    this.stick.set(0, 0);
    this.destination = undefined;
    this.velocity.set(0, 0, 0);
  }
  drag(dx: number, dy: number) {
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
    let dist = 0;
    for (; dist < (this.sky > 0.01 ? 590 : 38); dist += this.sky > 0.01 ? 0.45 : 0.19) {
      q.copy(p).addScaledVector(dir, dist);
      if (q.y < height(q.x, q.z) + 0.1) break;
    }
    if (dist > 34 && this.sky < 0.01) q.copy(p).addScaledVector(dir, 13);
    if (this.sky > 0.01) {
      this.lift = 0;
      this.above = 0;
      this.targetLook = -0.087;
    }
    const distance = hypot(q.x, q.z);
    if (distance > boundary) q.multiplyScalar(boundary / distance);
    q.y = Math.max(-0.32, height(q.x, q.z)) + 1.97 + this.above;
    skirt(q, this.solids, boundary);
    this.destination = q;
    return q;
  }
  update(
    dt: number,
    zoom: number,

    w: number,
    h: number,
    target: T.Vector3 | undefined,
    reach = 4,
  ) {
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
      if (d > dist) {
        const pace = Math.min(target ? 10.3 : 8.6 + 79 * this.sky, (d - dist) * (2.5 + 5 * this.sky));
        dx = (x / d) * pace;
        dz = (z / d) * pace;
        if (!target && d > 1.3 && this.sky < 0.41) this.targetYaw = this.yaw + wrap(Math.atan2(x, -z) - this.yaw);
      } else if (!target) this.destination = undefined;
    }
    this.velocity.x = damp(this.velocity.x, dx, dt, 10);
    this.velocity.z = damp(this.velocity.z, dz, dt, 10);
    p.x = clamp(p.x + dt * this.velocity.x, -boundary, boundary);
    p.z = clamp(p.z + dt * this.velocity.z, -boundary, boundary);
    skirt(p, this.solids, boundary);
    const ground = Math.max(-0.32, height(p.x, p.z)) + 1.97;
    p.y = damp(p.y, ground + this.above, dt, 9.56);
    this.yaw = damp(this.yaw, this.targetYaw, dt, target ? 4.7 : 14);
    this.look = damp(this.look, this.targetLook, dt, target ? 4.71 : 14);
    this.walking = this.velocity.length();
    this.stride += this.walking * dt * 1.52;
    const camera = this.camera;
    camera.aspect = w / h;
    const base = w < h ? 72 : 54;
    camera.fov = mix(base, 25, zoom) + clamp(this.walking - 6, 0, 6) * 0.8;
    camera.position.copy(p);
    const bounce = this.calm ? 0 : this.above > 0.4 ? 0.014 : 0.036;
    camera.position.y += bounce * Math.sin(this.stride) * clamp(this.walking / 3);
    this.sky = damp(this.sky, this.lift, dt, 3.8);
    const high = ease(this.sky);
    const tilt = mix(this.look, -this.inclination, high);
    if (high > 0.00001) {
      const adjusted = 1 / Math.min(1, (camera.aspect * Math.tan((camera.fov * PI) / 360)) / 0.54);
      const distance = 181 * adjusted;
      const arm = distance * cos(this.inclination);
      const from = new V(-sin(this.yaw) * arm, 5 + distance * sin(this.inclination), cos(this.yaw) * arm);
      camera.position.lerp(from, high);
      camera.position.y += Math.sin(high * PI) * 17.4;
    }
    camera.rotation.set(tilt, -this.yaw, clamp(-this.velocity.x * 0.002, -0.04, 0.04), 'YXZ');
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }
}
