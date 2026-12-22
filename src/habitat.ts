import * as T from 'three';
import { deity, life, houses } from './life';
import { clamp, type Ecology } from './ecology';
import { V, damp, probe, PI, ease, mix, soft } from './material';
import { wilderness, height, boundary } from './wilderness';
import { gather } from './detail';
import { Pilot, origin } from './navigation';
import { school } from './migration';
import { Territory, visitor, type Actor } from './territory';
import { Colony } from './symbiosis';
import { scout } from './scout';
import { approach, shoulderArc } from './travel';

const { hypot } = Math;

export class Habitat {
  scene = new T.Scene();
  lantern = new T.PointLight(0xffdfad, 0, 8);
  pilot = new Pilot();
  camera = this.pilot.camera;
  world = wilderness(0, 1, this.scene);
  ranges = new Map<number, Territory>();
  available = new Map<number, Colony>();
  cull = gather(this.world.group);
  swarm = school(0, 1);
  scout = scout();
  courier = visitor({ group: this.scout.group, pose: () => {}, step: () => {} }, 6, 5, 0.143);
  focus?: Actor;
  guide?: Actor;
  picked?: Actor;
  riding?: Actor;
  colony?: Colony;
  private turn = 0;
  private flank = 1;
  skin = 0;
  boarding = false;
  clock = 0;
  realm = 0;
  light = 1;
  dusk = 0;
  focusDistance = 7;
  order = 0;
  waypoint = new T.Sprite(
    new T.SpriteMaterial({
      map: soft(true),
      color: '#fcefa4',
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
    }),
  );
  markers = new T.Raycaster();
  constructor() {
    this.scene.environment = probe();
    this.scene.environmentIntensity = 0.41;
    this.scene.background = new T.Color('#153a4a');
    this.scene.add(this.world.group, this.swarm.mesh, this.waypoint, this.lantern, this.scout.cloud);
    this.scene.traverse((o) => {
      if (o instanceof T.Light) o.layers.enable(1);
    });
    this.camera.layers.enable(1);
    this.pilot.solids = this.world.obstacles;
    this.pilot.restore(origin);
    this.ensure(0);
  }
  private growing = new Map<number, Territory>();
  private populate(r: number, immediate: boolean) {
    if (this.ranges.has(r)) return true;
    let range = this.growing.get(r);
    if (!range) {
      range = new Territory(r, this.scene, this.pilot);
      this.growing.set(r, range);
    }
    if (!range.populate(immediate)) return false;
    this.growing.delete(r);
    this.ranges.set(r, range);
    return true;
  }
  ensure(r: number) {
    this.populate(r, true);
    return this.ranges.get(r)!;
  }
  prepare() {
    const r = this.realm;
    let c = this.available.get(r);
    if (!c) {
      c = new Colony(r);
      this.available.set(r, c);
    }
    if (!c.prepare()) return false;
    return this.populate(1, false) && this.populate(2, false);
  }
  get actors() {
    const actors = Array.from(this.ranges.values()).flatMap((q) => q.actors);
    for (const q of this.ranges.values()) if (q.visitor?.alive) actors.push(q.visitor);
    if (this.courier.alive) actors.push(this.courier);
    return actors;
  }
  get immersed() {
    return this.boarding || this.skin > 0;
  }
  get onboard() {
    return this.boarding && this.skin > 0.935;
  }
  reset() {
    this.leave();
    this.pilot.restore(origin);
  }
  stop() {
    this.pilot.stop();
    this.colony?.key.clear();
  }
  release() {
    this.guide = undefined;
    this.pilot.destination = undefined;
  }
  leave() {
    this.boarding = false;
    this.colony?.key.clear();
    // A very fast reversal can arrive before the first rendered frame.
    if (this.skin === 0 && this.riding) this.dismount();
  }
  private dismount() {
    this.colony!.root.visible = false;
    this.colony!.detach();
    this.riding = undefined;
    this.colony = undefined;
  }
  enter(e: Ecology, subject?: Actor) {
    if (this.boarding) return;
    if (this.riding && this.skin > 0) {
      this.boarding = true;
      return;
    }
    const host = subject?.back
      ? subject
      : this.guide?.back
        ? this.guide
        : this.focus?.back
          ? this.focus
          : this.actors
              .filter((a) => a.alive && a.back)
              .sort((a, b) => {
                const score = (actor: Actor) =>
                  actor.distance + (actor.group.visible ? 0 : 12) + (actor.role === 1 ? 0 : 4);
                return score(a) - score(b);
              })[0];
    if (!host?.back) return;
    this.stop();
    this.pilot.opening = false;
    this.pilot.lift = 0;
    this.guide = this.riding = host;
    this.boarding = true;
    const r = life[host.id]!.realm;
    let c = this.available.get(r);
    if (!c) {
      c = new Colony(r);
      this.available.set(r, c);
    }
    this.colony = c;
    c.seat(host.back);
    this.turn = 0;
    this.flank = host.back.worldToLocal(this.camera.position.clone()).z < 0 ? -1 : 1;
    if (this.flank < 0) c.angle = c.toAngle = PI;
    c.root.visible = true;
    e.discover(host.id);
  }
  drag(dx: number, dy: number) {
    if (this.onboard) {
      this.colony!.drag(dx, dy);
      return;
    }
    if (this.immersed) return;
    this.release();
    this.pilot.drag(dx, dy);
  }
  track(a: Actor, e: Ecology) {
    this.stop();
    this.pilot.opening = false;
    this.pilot.lift = 0;
    this.guide = a;
    this.ranges.get(life[a.id]!.realm)!.stream.touch(a.origin, this.clock);
    e.tend(a.id);
  }
  nearest(x: number, y: number, strict = false) {
    let best = Infinity,
      match: Actor | undefined;
    const cam = this.camera;
    if (this.scout.cloud.visible) {
      const host = this.ranges.get(0)!.actors.find((a) => a.id === 1 && a.index === 0)!;
      const insect = this.scout.group.position.clone();
      const depth = -insect.clone().applyMatrix4(cam.matrixWorldInverse).z;
      insect.project(cam);
      if (
        this.courier.alive &&
        depth > 0.08 &&
        hypot((0.5 + 0.5 * insect.x) * innerWidth - x, (0.5 - 0.5 * insect.y) * innerHeight - y) <
          Math.max(9, (0.044 * innerHeight * cam.projectionMatrix.elements[5]!) / depth)
      )
        return this.courier;
      if (host.group.visible && host.distance < 9) {
        const head = host.group.getObjectByName('move2')!;
        // The eyes project well outside the torso silhouette in the opening.
        for (const side of [-1, 1]) {
          const eye = head.localToWorld(new V(0.221, 0.059, 0.329 * side));
          const distance = cam.position.distanceTo(eye);
          eye.project(cam);
          const radius = Math.max(15, (0.21 * innerHeight * cam.projectionMatrix.elements[5]!) / distance);
          if (
            eye.z > 0 &&
            eye.z < 1 &&
            hypot((0.5 + 0.5 * eye.x) * innerWidth - x, (0.5 - 0.5 * eye.y) * innerHeight - y) < radius
          )
            return host;
        }
      }
      const screen = this.scout.group.position.clone().project(cam);
      if (
        screen.z < 1 &&
        hypot((0.5 + 0.5 * screen.x) * innerWidth - x, (0.5 - 0.5 * screen.y) * innerHeight - y) <
          Math.max(28, 0.053 * innerHeight)
      )
        return host;
    }
    this.markers.setFromCamera(new T.Vector2((2 * x) / innerWidth - 1, 1 - (2 * y) / innerHeight), cam);
    for (const a of this.actors) {
      if (!a.group.visible || a.screen.z > 1 || a.screen.z < 0 || a.distance > 47) continue;
      const dist = hypot(a.screen.x - x, a.screen.y - y) / Math.max(14, a.span);
      if (dist > 2.48) continue;
      if (strict && dist > 0.56 && !this.markers.intersectObject(a.group, true).length) continue;
      const value = dist + 0.008 * a.distance;
      if (value < best) {
        best = value;
        match = a;
      }
    }
    this.picked = match;
    return match;
  }
  go(x: number, y: number, w: number, h: number) {
    if (this.onboard) {
      this.colony!.pick(x, y, w, h);
      return;
    }
    if (this.immersed) return;
    this.release();
    this.pilot.opening = false;
    const goal = this.pilot.point(x, y, w, h);
    goal.x = clamp(goal.x, -boundary, boundary);
    goal.z = clamp(goal.z, -boundary, boundary);
  }
  // Interpolate the actual eye and aim along a curved path in world space.
  // The last centimetres are in the moving reference frame of the dorsal joint.
  private ride(w: number, h: number, dt: number, e: Ecology) {
    const c = this.colony!,
      back = this.riding!.back!,
      cam = this.camera;
    const { pos, focus } = c.frame(this.clock, dt, e, back, this.skin);
    const ratio = ease(this.skin);
    const eye = cam.position.clone();
    const start = eye.clone().sub(focus);
    // A frontal approach must curve around the sensory fan. Use the
    // animal's own forward axis so the same path also works as it turns.
    const forward = new V(1, 0, 0).transformDirection(back.matrixWorld);
    forward.y = 0;
    forward.normalize();
    const arc = shoulderArc(start, pos.sub(focus), forward, this.skin, this.turn, this.flank);
    this.turn = this.skin === 1 ? 0 : arc.turn;
    eye.set(arc.x, arc.y, arc.z).add(focus);
    const aim = new T.Quaternion().setFromRotationMatrix(new T.Matrix4().lookAt(eye, focus, new V(0, 1, 0)));
    // Resolve the original framing separately from the shoulder turn. This
    // lets the colony move to centre just once even during a wide orbit.
    if (this.skin < 0.46) {
      const initial = new T.Quaternion().setFromRotationMatrix(
        new T.Matrix4().lookAt(cam.position, focus, new V(0, 1, 0)),
      );
      const residual = initial.invert().multiply(cam.quaternion);
      residual.slerp(new T.Quaternion(), ease(this.skin / 0.46));
      aim.multiply(residual);
    }
    cam.position.copy(eye);
    cam.quaternion.copy(aim);
    const scale = back.getWorldScale(new V()).x;
    cam.near = mix(0.041, Math.min(0.0021, scale * 0.077), ease(clamp(this.skin * 1.78)));
    cam.fov = mix(cam.fov, w < h ? 64 : 53, ratio);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    this.focusDistance = mix(this.focusDistance, eye.distanceTo(focus), ease(clamp(this.skin * 2.83)));
    if (this.skin > 0.87) {
      c.project(cam, e, w, h);
      const r = c.realm;
      if (e.seals(r).every(Boolean)) {
        e.discover(deity(r));
        if (!e.active(r)) e.invoke(r);
      }
    }
  }
  update(w: number, h: number, dt: number, zoom: number, e: Ecology, running: boolean) {
    const previousSkin = this.skin;
    this.skin = approach(this.skin, this.boarding, dt, this.pilot.calm);
    if (previousSkin > 0 && this.skin === 0) this.dismount();
    const step = running ? dt * (1 - 0.79 * ease(this.skin)) : 0;
    this.clock += step;
    const t = this.clock;
    const x = this.pilot.pos.x;
    this.realm = this.riding ? life[this.riding.id]!.realm : x < -16 ? 1 : x > 16 ? 2 : 0;
    if (x < -6) this.ensure(1);
    if (x > 6) this.ensure(2);
    const c = e.climate(this.realm),
      gift = e.active(this.realm);
    this.light = damp(this.light, clamp(c.light, 0.051, 1.48), dt, 1.63);
    for (const range of this.ranges.values()) {
      const top = range.frame(
        t,
        step,
        e,
        Number(running),
        this.riding ?? this.guide,
        this.skin > 0.4 || this.pilot.sky > 0.32,
      );
      if (range.realm === 0) this.swarm.frame(t, step, e.nutrient(0, 1), top, range.order, range.stream.food(t));
    }
    const hero = this.ranges.get(0)!.actors.find((q) => q.id === 1 && !q.index)!;
    this.scout.frame(
      t,
      hero.group.getObjectByName('move2')!,
      hero.back!,
      this.skin,
      hero.distance,
      (this.riding ?? this.guide) === this.courier,
    );
    this.courier.alive = this.scout.cloud.visible;
    this.courier.origin.copy(this.scout.group.position);
    this.courier.distance = this.pilot.pos.distanceTo(this.courier.origin);
    this.pilot.watch(t, w, h);
    this.order = this.ranges.get(this.realm)?.order ?? 0;
    if (this.guide && !this.guide.alive) this.release();
    const reach = this.guide ? Math.max(3.1, this.guide.scale * 3.14) * (w < h ? 1.27 : 1) : 3;
    this.camera.near = 0.041;
    const followTime = this.boarding ? dt * ease(clamp(this.skin / 0.46)) : dt;
    this.pilot.update(followTime, zoom, w, h, this.guide?.origin, reach);
    this.focusDistance = this.guide?.distance ?? this.focus?.distance ?? Math.max(7.23, this.pilot.above + 1.6);
    if (this.pilot.sky < 0.001 && !this.immersed) {
      let best = 0;
      for (const range of this.ranges.values())
        for (const host of range.actors) {
          if (host.role !== 1 || host.distance > 8 || !host.group.visible || (this.guide && this.guide !== host))
            continue;
          const face = host.group.getObjectByName('move2')!;
          // Focus on the eye on this side of the head, also when the animal's
          // centre has moved outside the frame. Use distance along the lens axis.
          const side = face.worldToLocal(this.camera.position.clone()).z < 0 ? -1 : 1;
          const point = face.localToWorld(new V(0.221, 0.059, 0.329 * side));
          const depth = -point.clone().applyMatrix4(this.camera.matrixWorldInverse).z;
          const center = point.project(this.camera);
          const strength =
            (1 - ease(clamp((host.distance - 4.9) / 2.69))) *
            (1 - ease(clamp((Math.max(Math.abs(center.x), Math.abs(center.y)) - 0.64) / 0.44)));
          if (depth < 0.27 || strength <= best) continue;
          best = strength;
          this.focusDistance = mix(this.focusDistance, depth, strength);
        }
    }
    if (this.pilot.sky > 0.001) this.focusDistance = this.pilot.depth;
    if (this.skin > 0) this.ride(w, h, dt, e);
    // Reuse a single glow, keeping shader variants stable while the god
    // rises or the colony comes into focus.
    const visitor = this.ranges.get(this.realm)?.visitor?.group;
    this.lantern.color.set(houses[this.realm]!.color);
    if (this.colony && this.skin > 0.19) {
      this.lantern.position.copy(this.colony.beacon);
      this.colony.root.localToWorld(this.lantern.position);
      const ratio = this.colony.root.getWorldScale(new V()).x / 0.04104;
      this.lantern.distance = 0.637 * ratio;
      this.lantern.intensity = (gift ? 0.041 : 0.018) * this.skin * ratio * ratio;
    } else {
      this.lantern.distance = 7;
      this.lantern.intensity = visitor?.visible ? 15 * this.order : 0;
      if (visitor) this.lantern.position.copy(visitor.position).add(new V(-1.26, 1.76, 2.26));
    }
    this.cull(this.camera);
    const eye = this.camera.position;
    const night = c.weather === 'Eclipse' ? 0.98 : clamp(1 - Math.abs(34 - ((e.tick * 0.25) % 40)) / 7.6) * 0.84;
    this.dusk = damp(this.dusk, night, dt, 1.47);
    this.world.frame(
      t,
      eye,
      this.light,
      c.weather === 'Rainfall',
      c.weather === 'Spore drift',
      gift,
      this.dusk,
      c.rain,
      this.skin,
      this.ranges.get(1)?.order ?? 0,
      this.ranges.get(2)?.order ?? 0,
    );
    const goal = this.pilot.destination;
    this.waypoint.visible = !!goal;
    if (goal) {
      this.waypoint.position.copy(goal);
      this.waypoint.position.y = Math.max(height(goal.x, goal.z) + 0.21, -0.19);
      this.waypoint.scale.setScalar(0.53 + 0.139 * Math.sin(t * 5));
    }
    if (this.immersed) return;
    this.focus = undefined;
    let nearest = 0.76;
    for (const a of this.actors) {
      if (!a.group.visible) continue;
      a.screen.copy(a.origin).project(this.camera);
      a.screen.x = (0.5 + 0.5 * a.screen.x) * w;
      a.screen.y = (0.5 - 0.5 * a.screen.y) * h;
      const depth = Math.max(0.31, a.distance);
      a.span = (h * a.scale) / (depth * 2 * Math.tan((this.camera.fov * PI) / 360));
      const distance = hypot(a.screen.x - w / 2, a.screen.y - h / 2) / Math.max(27, a.span);
      if (distance < nearest && a.distance < 19 && a.screen.z < 1) {
        nearest = distance;
        this.focus = a;
      }
    }
    const nearby = this.guide ?? this.focus;
    if (nearby && nearby.distance < Math.max(7.5, nearby.scale * 4.38)) e.discover(nearby.id);
  }
}
