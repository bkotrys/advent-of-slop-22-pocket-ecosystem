import * as T from 'three';
import { PI, TAU, V, damp, mix } from './material';
import { boundary, height } from './wilderness';
import { clamp } from './ecology';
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
export const origin: Coordinate = { x: 0, z: 9, yaw: 0, look: -0.044, above: 0 };
export const route = (x: number, z: number, r: number) => {
  if (x > boundary) return (r + 1) % 3;
  if (x < -boundary) return (r + 2) % 3;
  if (z > boundary) return (r + 2) % 3;
  if (z < -boundary) return (r + 1) % 3;
  return -1;
};
export function arrival(loc: Coordinate): Coordinate {
  const { x, z } = loc;
  const edge = boundary - 4;
  return {
    ...loc,
    x: Math.abs(x) > boundary ? -Math.sign(x) * edge : x,
    z: Math.abs(z) > boundary ? -Math.sign(z) * edge : z,
  };
}
export class Pilot {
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
  fluid: boolean;
  camera = new T.PerspectiveCamera(61, 1, 0.041, 290);
  keys = new Set<string>();
  stick = new T.Vector2();
  calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  constructor(fluid: boolean) {
    this.fluid = fluid;
  }
  get location(): Coordinate {
    return { x: this.pos.x, z: this.pos.z, look: this.look, yaw: this.yaw, above: this.above };
  }
  restore(loc: Coordinate) {
    this.targetYaw = this.yaw = loc.yaw;
    this.targetLook = this.look = loc.look;
    this.above = loc.above;
    this.pos.set(loc.x, (this.fluid ? 2 : height(loc.x, loc.z) + 1.97) + loc.above, loc.z);
    this.stop();
  }
  stop() {
    this.keys.clear();
    this.stick.set(0, 0);
    this.destination = undefined;
    this.velocity.set(0, 0, 0);
  }
  drag(dx: number, dy: number) {
    this.targetYaw -= dx * this.camera.fov * 0.000079;
    this.targetLook = clamp(this.targetLook + dy * this.camera.fov * 0.000075, -1.34, 1.42);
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
    const p = this.pos,
      dir = v.sub(this.camera.position).normalize(),
      q = new V();
    let dist = 0;
    for (; dist < 38; dist += 0.19) {
      q.copy(p).addScaledVector(dir, dist);
      if (this.fluid ? dist > 13 : q.y < height(q.x, q.z) + 0.1) break;
    }
    if (dist > 34) q.copy(p).addScaledVector(dir, 13);
    this.destination = q;
    return q;
  }
  update(
    dt: number,
    zoom: number,
    descent: number,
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
        this.above + (up + (this.fluid || this.above > 0.81 ? sin(this.look) * f * 0.66 : 0)) * dt * speed,
        -(this.fluid ? 8 : 0),
        this.fluid ? 14 : 23,
      );
    } else if (target || this.destination) {
      const point = target ?? this.destination!;
      const x = point.x - p.x,
        z = point.z - p.z,
        d = hypot(x, z);
      const dist = target ? reach : 0.14;
      if (target) {
        this.face(point);
        const y = this.fluid ? point.y - 2 : Math.max(0, point.y - height(point.x, point.z) - 2.34);
        this.above = damp(this.above, y, dt, 1.94);
      }
      if (d > dist) {
        const pace = Math.min(target ? 10.3 : 8.6, (d - dist) * 2.5);
        dx = (x / d) * pace;
        dz = (z / d) * pace;
        if (!target) this.targetYaw = this.yaw + wrap(Math.atan2(x, -z) - this.yaw);
      } else if (!target) this.destination = undefined;
    }
    this.velocity.x = damp(this.velocity.x, dx, dt, 10);
    this.velocity.z = damp(this.velocity.z, dz, dt, 10);
    p.x += dt * this.velocity.x;
    p.z += dt * this.velocity.z;
    const ground = this.fluid ? 2 : Math.max(-0.32, height(p.x, p.z)) + 1.97;
    p.y = damp(p.y, ground + this.above, dt, 9.56);
    this.yaw = damp(this.yaw, this.targetYaw, dt, target ? 4.7 : 14);
    this.look = damp(this.look, this.targetLook, dt, target ? 4.71 : 14);
    this.walking = this.velocity.length();
    this.stride += this.walking * dt * 1.52;
    const camera = this.camera;
    camera.aspect = w / h;
    const base = w < h ? 74 : 61;
    camera.fov = mix(base, 25, zoom) + clamp(this.walking - 6, 0, 6) * 0.8 + Math.abs(descent) * 13;
    camera.position.copy(p);
    const bounce = this.calm ? 0 : this.above > 0.4 || this.fluid ? 0.014 : 0.036;
    camera.position.y += bounce * Math.sin(this.stride) * clamp(this.walking / 3);
    let tilt = this.look;
    if (descent < 0) {
      const a = -descent;
      camera.position.y += a * a * (this.fluid ? 12 : 38);
      camera.position.z += a * 6 * cos(this.yaw);
      camera.position.x -= a * 6 * sin(this.yaw);
      tilt = mix(tilt, -1.21, a);
    } else if (descent > 0) {
      const goal = target?.clone() ?? new V(p.x + sin(this.yaw) * 3, p.y - 0.75, p.z - cos(this.yaw) * 3);
      camera.position.lerp(goal, descent * 0.958);
      camera.fov = mix(camera.fov, 19, descent);
    }
    camera.rotation.set(tilt, -this.yaw, clamp(-this.velocity.x * 0.002, -0.04, 0.04), 'YXZ');
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }
}
