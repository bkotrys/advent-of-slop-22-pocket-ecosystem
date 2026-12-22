import * as T from 'three';
import { base, life, houses } from './life';
import { clamp, type Ecology } from './ecology';
import { V, PI, TAU, soft, random, texture, damp, dispose } from './material';
import { design, type Model } from './animals';
import { follicles } from './nursery';

import { habitat, type HostSite } from './hosts';
import {
  bands,
  segments,
  sweep,
  terrains,
  radiusX,
  radiusZ,
  nests,
  brood,
  feeding,
  constrain,
  nearColony,
  farColony,
} from './skinland';
import { delta } from './delta';

const { cos, sin, hypot } = Math;
const shields = new Map<number, T.SphereGeometry>();
function relief(slices: number, role: number) {
  const { shellAt, bank } = terrains[role]!;
  const key = slices * 10 + role;
  const cached = shields.get(key);
  if (cached) return cached;
  const mesh = new T.SphereGeometry(1, slices, bands(slices), 0, TAU, 0, sweep);
  const pos = mesh.attributes.position!,
    uv = mesh.attributes.uv!;
  const color: number[] = [],
    shore: number[] = [];
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) * radiusX,
      z = pos.getZ(i) * radiusZ;
    const h = pos.getY(i);
    const y = h < 0 ? 3.64 + h * 24 : shellAt(x, z);
    pos.setXYZ(i, x, y, z);
    // Follow the arc length down the flank, where a top projection pinches.
    const theta = Math.acos(clamp(h, -1, 1));
    const stretch = theta < 1e-6 ? 1 : theta / sin(theta);
    uv.setXY(i, ((0.5 + 0.5 * stretch) * x) / 18 + 0.5, (stretch * z) / 18 + 0.5);
    const shade = (0.53 + 0.67 * Math.max(h, 0)) * (0.92 + 0.113 * cos(0.75 * x + 0.3 * z));
    color.push(shade, shade, shade);
    shore.push(bank(x, z));
  }
  mesh.setAttribute('color', new T.Float32BufferAttribute(color, 3));
  mesh.setAttribute('shore', new T.Float32BufferAttribute(shore, 1));
  mesh.computeVertexNormals();
  shields.set(key, mesh);
  return mesh;
}
function shield(site: HostSite) {
  const { realm } = site;
  const mesh = relief(96, site.role);
  const map = texture('dermis');
  map.wrapS = map.wrapT = T.MirroredRepeatWrapping;
  map.anisotropy = 8;
  const mat = new T.MeshPhysicalMaterial({
    map,
    color: realm === 2 ? 0xff9273 : realm === 1 ? 0xc2dcff : 0xffffff,
    bumpMap: map,
    bumpScale: 0.042,
    emissiveMap: map,
    emissive: 0xd9fff3,
    emissiveIntensity: 0.23,
    clearcoat: 0.29,
    clearcoatRoughness: 0.298,
    iridescence: 0.53,
    metalness: 0.22,
    roughness: 0.451,
    vertexColors: true,
  });
  mat.color.multiply(new T.Color(site.hue));
  const beat = { value: new T.Vector3(0, 0, 20) };
  mat.userData.beat = beat;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.vaPulse = beat;
    shader.uniforms.vaRealm = { value: realm };
    shader.vertexShader =
      'attribute float shore; varying float vaBank; varying vec2 vaSurface;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvaSurface=position.xz;vaBank=shore;',
      );
    shader.fragmentShader =
      'varying float vaBank; varying vec2 vaSurface; uniform vec3 vaPulse;uniform float vaRealm;\n' +
      shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <map_fragment>',
        `
       #include <map_fragment>
       vec3 trace=texture2D(map,vMapUv*5.467+.618).rgb;
       float l=dot(trace,vec3(.21,.72,.07));
       vec3 grain=texture2D(map,vMapUv*19.06-.22).rgb;
       float terrace=vaBank;
       float shelf=1.-smoothstep(.06,1.13,terrace+.41*trace.r);
       diffuseColor.rgb*=.648+1.37*l+grain.g*.711;
       diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.11,.266,.219)*(.57+trace.g*1.3),shelf*.71);
       diffuseColor.rgb*=1.-.49*shelf;

       float tone=dot(diffuseColor.rgb,vec3(.212,.715,.073));
       if(vaRealm>1.5){
           diffuseColor.rgb=tone*vec3(2.26,.78,.307)+diffuseColor.b*vec3(.219,.048,.071);
       }else if(vaRealm>.5){
           diffuseColor.rgb=vec3(.59,1.31,1.73)*tone+vec3(.19,.28,.34)*pow(tone*4.,1.4);
       }
     `,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `
       #include <emissivemap_fragment>
       vec2 p=vaSurface-vaPulse.xy;
       float d=length(p);
       float front=vaPulse.z*6.37;
       float signal=(1.-smoothstep(.0,1.08+front*.09,abs(d-front+.46*trace.g)))*(1.-smoothstep(6.,22.,d));
       vec3 halo=vec3(.11,.94,.87);
       if(vaRealm>1.5){
           halo=vec3(1.,.36,.039);
           totalEmissiveRadiance=halo*(.071+smoothstep(.064,.387,tone)*.56);
       }else if(vaRealm>.5){
           halo=vec3(.39,.91,1.);
           totalEmissiveRadiance=halo*(.016+smoothstep(.073,.351,tone)*.247);
       }
       totalEmissiveRadiance+=halo*signal*(.21+trace.b*3.1);
     `,
      );
  };
  const lid = new T.Mesh(mesh, mat);
  lid.receiveShadow = true;
  lid.castShadow = true;
  return lid;
}

export function mount(host: T.Group, realm: number, role: number, index: number) {
  const layout = habitat(realm, role, index);
  const joint = role === 5 ? host : host.getObjectByName('move0')!;
  const site = new T.Group();
  site.userData.layout = layout;
  site.position.set(layout.x, layout.y, layout.z);
  site.scale.setScalar(layout.scale);
  site.add(shield(layout));
  // A low-cost glimmer of the colony remains visible to a ground observer.
  // These lights share the positions of the individual nurseries.
  const seeds = new T.BufferGeometry().setFromPoints(
    nests.map(([x, z], i) => new V(x, terrains[role]!.shellAt(x, z) + (i < 4 ? 1.39 : 2.48), z)),
  );
  const dew = new T.Points(
    seeds,
    new T.PointsMaterial({
      color: realm === 0 ? 0xffdb61 : realm === 1 ? 0x9befff : 0xff9a46,
      map: soft(true),
      transparent: true,
      opacity: 0.77,
      blending: T.AdditiveBlending,
      size: 0.17 * (layout.scale / 0.024),
      depthWrite: false,
    }),
  );
  site.add(dew);
  joint.add(site);
  return site;
}

function hairs(realm: number, role: number) {
  const { contact } = terrains[role]!;
  const rng = random(realm * 342 + 712);
  const group = new T.Group();
  const stalk = new T.CylinderGeometry(0.003, 0.051, 1, 6, 6);
  const v = stalk.attributes.position!;
  for (let i = 0; i < v.count; i++) {
    const y = v.getY(i) + 0.5;
    v.setXYZ(i, v.getX(i) + 0.33 * y * y, y, v.getZ(i) + 0.051 * sin(7 * y));
  }
  stalk.computeVertexNormals();
  const cuticle = new T.MeshStandardMaterial({ color: 0xb88663, emissive: 0x492b18, roughness: 0.54 });
  const n = 803;
  const hairs = new T.InstancedMesh(stalk, cuticle, n);
  const bead = new T.SphereGeometry(1, 8, 6);
  const lens = new T.MeshPhysicalMaterial({
    color: 0xbaf9ff,
    iridescence: 0.62,
    metalness: 0.65,
    roughness: 0.16,
    opacity: 0.38,
    transparent: true,
    depthWrite: false,
  });
  const drops = new T.InstancedMesh(bead, lens, 327);
  const piece = new T.Object3D();
  const luminous = [];
  for (let i = 0; i < n; i++) {
    const a = TAU * rng(),
      rr = Math.sqrt(rng()) * 0.948;
    const x = cos(a) * rr * radiusX,
      z = sin(a) * rr * radiusZ,
      h = contact(x, z);
    const k = 0.069 + (0.51 + 1.32 * rr) * rng() ** 3;
    piece.scale.set(k, k, k);
    piece.position.set(x, h - 0.087, z);
    piece.rotation.set(z * 0.051, rng() * 0.91, -0.139 - x * 0.021);
    piece.updateMatrix();
    hairs.setMatrixAt(i, piece.matrix);
    hairs.setColorAt(i, new T.Color(i % 6 ? 0xffcf80 : 0xe8f5ee).multiplyScalar(0.69 + rng() * 0.41));
    if (i < drops.count) {
      const s = 0.053 + rng() ** 4 * 0.341;
      piece.position.set(x, h + s * 0.48, z);
      piece.scale.set(s * 1.1, s * 0.84, s);
      piece.updateMatrix();
      drops.setMatrixAt(i, piece.matrix);
    }
    if (i % 5 === 0) luminous.push(new V(0.33, 1, 0).applyMatrix4(hairsMatrix(hairs, i)));
  }
  const dust = new T.Points(
    new T.BufferGeometry().setFromPoints(luminous),
    new T.PointsMaterial({
      color: houses[realm]!.color,
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
      size: 0.0073,
      map: soft(true),
    }),
  );
  group.add(hairs, drops, dust);
  return group;
}
function hairsMatrix(inst: T.InstancedMesh, i: number) {
  const mat = new T.Matrix4();
  inst.getMatrixAt(i, mat);
  return mat;
}

function nursery(site: HostSite) {
  const { role, realm } = site;
  const sprouts = follicles(realm, terrains[role]!.contact);
  const river = delta(site);
  const group = new T.Group();
  group.add(sprouts.group, river.group, hairs(realm, role));
  const specks: T.PointsMaterial[] = [];
  group.traverse((o) => {
    if (o instanceof T.Points) {
      const m = o.material as T.PointsMaterial;
      m.userData.originalSize = m.size;
      specks.push(m);
    }
  });
  return {
    group,
    scale: (size: number) => {
      for (const m of specks) m.size = (m.userData.originalSize * size) / 0.04104;
    },
    frame: (t: number, signal: T.Vector3, blessed: boolean, nutrient: number) => {
      sprouts.frame(t, signal, blessed);
      river.frame(t, signal, blessed, nutrient);
    },
  };
}

export type Symbiont = Model & {
  id: number;
  x: number;
  z: number;
  nest: number;
  i: number;
  anchor?: Symbiont;
  k: number;
  u: number;
  phase: number;
  speed: number;
  shadow: T.Mesh;
  screen: T.Vector3;
};
const proportions = [0.616, 0.562, 0.481, 0.711, 0.466, 0.39, 0.447, 0.527, 0.365, 0.316, 0.361, 0.512];
const elevations = [0, 0, 1.28, 0, 0.62, 0.94, 1.34, 1.58, 0.81, 0.65, 1.11, 1.31];
export class Colony {
  root = new T.Group();
  inhabitants: Symbiont[] = [];
  camera = new T.PerspectiveCamera();
  beacon = new V(1, 22, -4);
  time = 0;
  pulse = new V(0, 0, 20);
  phase = 0;
  target?: Symbiont;
  x = 0;
  z = 0;
  range = 9;
  angle = 0;
  tilt = 0.57;
  toX = 0;
  toZ = 0;
  toRange = 9;
  toAngle = 0;
  toTilt = 0.57;
  key = new Set<string>();
  realm: number;
  private marsh: ReturnType<typeof nursery>;
  private site: HostSite;
  private gardens = new Map<number, ReturnType<typeof nursery>>();
  private built = 0;
  private lift = 0.43;
  private hosts: Symbiont[][] = nests.map(() => []);
  private skin?: T.Mesh<T.BufferGeometry, T.MeshPhysicalMaterial>;

  private ground = new T.PlaneGeometry(1, 1).rotateX(-PI * 0.5);
  private ink = new T.MeshBasicMaterial({
    map: soft(),
    color: 0x09121e,
    transparent: true,
    depthWrite: false,
    opacity: 0.83,
  });
  constructor(realm: number) {
    this.realm = realm;

    this.site = habitat(realm, 1, 0);
    this.marsh = nursery(this.site);
    this.gardens.set(this.site.seed, this.marsh);
    this.root.add(this.marsh.group);
  }
  prepare(limit = 1) {
    const until = Math.min(proportions.length, this.built + limit);
    while (this.built < until) {
      const i = this.built++;
      const id = base(this.realm, 2) + i;
      const factory = design(id);
      const count = 3 * brood[i % 4]!;
      for (let j = 0; j < count; j++) {
        const point = terrains[this.site.role]!.seatOf(i, j);
        const m = factory(true);
        const u = elevations[i]!;
        const k = proportions[i]! * (point.i ? 0.48 + 0.43 * sin(point.phase * 31.7) ** 2 : 1);
        const shadow = new T.Mesh(this.ground, this.ink);
        shadow.scale.set(k * 2.71, 1, k * 1.78);
        const actor = {
          ...m,
          id,
          ...point,
          anchor: this.hosts[point.nest]!.filter((a) => life[a.id]!.role === (i % 4) - 1)[
            point.i % brood[(i + 3) % 4]!
          ],
          k,
          u,
          speed: 0,
          shadow,
          screen: new V(),
        };
        m.group.scale.setScalar(k);
        this.inhabitants.push(actor);
        this.hosts[point.nest]!.push(actor);
        this.root.add(m.group, shadow);
      }
    }
    return this.built === proportions.length;
  }
  seat(mount: T.Group) {
    this.prepare(proportions.length);
    this.detach();
    this.site = mount.userData.layout;
    const { seed, shift, index } = this.site;
    if (this.gardens.get(seed) !== this.marsh) {
      this.marsh.group.removeFromParent();
      let garden = this.gardens.get(seed);
      if (!garden) {
        if (this.gardens.size >= 3) {
          const first = this.gardens.keys().next().value!;
          dispose(this.gardens.get(first)!.group);
          this.gardens.delete(first);
        }
        garden = nursery(this.site);
        this.gardens.set(seed, garden);
      }
      this.marsh = garden;
      this.root.add(garden.group);
    }
    const next = new Map<number, number>();
    for (const a of this.inhabitants) {
      const species = a.id - base(this.realm, 2);
      const n = next.get(species) ?? 0;
      Object.assign(a, terrains[this.site.role]!.seatOf(species, n, shift, index));
      next.set(species, n + 1);
    }
    this.phase = this.site.seed * 0.19;
    this.time = 0;
    this.skin = mount.children[0] as T.Mesh<T.BufferGeometry, T.MeshPhysicalMaterial>;
    this.skin.geometry = relief(segments, this.site.role);
    this.root.removeFromParent();
    mount.add(this.root);
    // The microscope has a second depth interval. A wing or a nearby
    // branch can pass behind the valley without clipping the whole view.
    this.root.traverse((o) => o.layers.set(1));
    this.skin.layers.set(1);
    this.pulse = (
      mount.children[0] as T.Mesh<T.BufferGeometry, T.MeshPhysicalMaterial>
    ).material.userData.beat.value;
    this.pulse.z = 20;
    this.x = this.z = this.toX = this.toZ = this.angle = this.toAngle = 0;
    this.tilt = this.toTilt = 0.778;
    this.lift = 0.43;
    this.range = this.toRange = innerWidth < innerHeight ? 13.8 : 12.45;
    this.target = undefined;
    this.key.clear();
  }
  detach() {
    if (this.skin) {
      this.skin.geometry = relief(96, this.site.role);
      this.skin.layers.set(0);
      const points = this.skin.parent?.children[1] as T.Points<T.BufferGeometry, T.PointsMaterial> | undefined;
      if (points) points.material.opacity = 0.77;
    }
    this.root.removeFromParent();
    this.skin = undefined;
  }
  pan(dx: number, dy: number, height: number) {
    this.target = undefined;
    this.offset(-dx, -dy / Math.max(0.35, sin(this.tilt)), this.range / height);
  }
  private offset(x: number, z: number, step: number) {
    this.toX += (x * cos(this.angle) + z * sin(this.angle)) * step;
    this.toZ += (z * cos(this.angle) - x * sin(this.angle)) * step;
  }
  drag(dx: number, dy: number) {
    this.target = undefined;
    this.toAngle -= dx * 0.0061;
    this.toTilt = clamp(this.toTilt + dy * 0.0051, 0.19, 1.52);
  }
  pick(x: number, y: number, w: number, h: number, zoomOnly = false) {
    const vector = new V((x / w) * 2 - 1, 1 - (2 * y) / h, 0.5).unproject(this.camera);
    const ray = new T.Raycaster(this.camera.position, vector.sub(this.camera.position).normalize());
    ray.layers.enable(1);
    const body = this.root.parent!.children[0]!;
    const match = ray.intersectObject(body, false)[0];
    let best = 0.18;
    this.target = undefined;
    for (const a of this.inhabitants) {
      if (!a.group.visible || a.screen.z < 0 || a.screen.z > 1) continue;
      const d = hypot(a.screen.x - x, a.screen.y - y) / h;
      const radius = Math.max(15 / h, (0.68 * a.k) / this.range);
      if (d < best && d < radius) {
        this.target = a;
        best = d;
      }
    }
    if (this.target) {
      if (!zoomOnly) this.toRange = clamp(this.target.k * 5.45, nearColony + 0.39, 4.7);
      const p = this.target.group.position;
      if (!zoomOnly) this.pulse.set(p.x, p.z, 0);
    } else if (match) {
      const p = this.root.worldToLocal(match.point);
      this.toX = p.x;
      this.toZ = p.z;
      if (!zoomOnly) this.pulse.set(p.x, p.z, 0);
    }
  }
  frame(t: number, dt: number, e: Ecology, surface: T.Group, opened: number) {
    this.phase += Math.max(0, t - this.time) * (1 + 1.43 * opened);
    this.time = t;
    t = this.phase * this.site.rate;
    this.pulse.z += dt;
    const blessed = e.active(this.realm);
    const { contact, shellAt } = terrains[this.site.role]!;
    this.marsh.scale(surface.getWorldScale(new V()).x);
    this.marsh.frame(t, this.pulse, blessed, e.nutrient(this.realm, 2));
    const cycles = nests.map((_, n) => feeding(t, n, blessed));
    this.root.visible = opened > 0.116;
    const glint = surface.children[1] as T.Points<T.BufferGeometry, T.PointsMaterial>;
    glint.material.opacity = 0.84 * (1 - clamp(opened * 3.1));
    for (const a of this.inhabitants) {
      const s = life[a.id]!,
        j = s.role;
      const v = t * (0.43 + 0.16 * j) + a.phase;
      const k = j === 0 ? 0.025 : j === 1 ? 0.79 : j === 3 ? 0.63 : 1.55;
      const d = hypot(a.x - this.pulse.x, a.z - this.pulse.y);
      const delay = this.pulse.z - d / 6.37;
      const answer = delay > 0 ? Math.sin(PI * clamp(delay / 1.49)) : 0;
      const { harvest, strike, scatter } = cycles[a.nest]!;
      const prey = a.anchor;
      const response = prey && e.count[prey.id]! > 0 ? (j === 1 ? 0.78 * harvest : j === 2 ? 0.94 * strike : 0) : 0;
      const ripple = answer * (j === 1 ? -0.61 : j === 2 ? 1.41 : 0) + (j === 1 ? 0.83 * scatter : 0);
      let x = a.x + k * sin(v) + (ripple * (a.x - this.pulse.x)) / (d + 0.31);
      let z = a.z + 0.631 * k * cos(v) + (ripple * (a.z - this.pulse.y)) / (d + 0.31);
      if (prey && response) {
        x = T.MathUtils.lerp(x, prey.group.position.x + 0.51 * cos(a.phase), response);
        z = T.MathUtils.lerp(z, prey.group.position.z + 0.51 * sin(a.phase), response);
      }
      const h = contact(x, z);
      const lift = a.u
        ? Math.max(0.23, a.u + 0.21 * sin(v * 1.71) + answer * 0.55 - (j === 2 ? strike * 0.73 : 0))
        : 0;
      const p = a.group.position;
      const ground = a.u === 0;
      const dx = x - p.x,
        dz = z - p.z;
      const moving = hypot(dx, dz);
      if (j && moving > 0.001 && dt > 0) {
        const desired = Math.atan2(-dz, dx) - a.group.rotation.y;
        a.group.rotation.y += Math.atan2(sin(desired), cos(desired)) * (1 - Math.exp(-dt * 7.26));
      }
      a.speed += Math.min(0.13, moving) * 7.41;
      p.set(x, h + lift, z);
      const slope = Math.atan((shellAt(x + 0.05, z) - shellAt(x - 0.05, z)) * 10);
      const other = Math.atan((shellAt(x, z - 0.05) - shellAt(x, z + 0.05)) * 10);
      a.group.rotation.set(
        ground ? other : 0.061 * sin(v),
        j ? a.group.rotation.y : a.phase,
        ground ? slope : 0.08 * sin(v * 1.71),
        'XZY',
      );
      a.group.visible = e.count[a.id]! > 0;
      a.shadow.visible = a.group.visible;
      a.shadow.position.set(x, h + 0.038, z);
      a.shadow.rotation.set(other, 0, slope, 'XZY');
      a.group.scale.setScalar(a.k * (j === 0 ? 1 + 0.31 * e.nutrient(this.realm, s.layer) + answer * 0.47 : 1));
      if (a.group.visible) {
        const distant = opened < 0.58 || hypot(x - this.x, z - this.z) > 3.6 + this.range * 0.35;
        a.pose(t + a.phase, a.speed, harvest, distant && a !== this.target);
      }
    }
    const x =
      Number(this.key.has('d') || this.key.has('arrowright')) -
      Number(this.key.has('a') || this.key.has('arrowleft'));
    const z =
      Number(this.key.has('s') || this.key.has('arrowdown')) - Number(this.key.has('w') || this.key.has('arrowup'));
    const zoom = Number(this.key.has('e')) - Number(this.key.has('q'));
    if (zoom) this.toRange = clamp(this.toRange * Math.exp(zoom * dt * 1.41), nearColony, farColony - 0.1);
    if (x || z) {
      this.target = undefined;
      this.offset(x, z, dt * clamp(this.range * 0.68, 2.1, 8.5));
    }
    if (this.target) {
      this.toX = this.target.group.position.x;
      this.toZ = this.target.group.position.z;
    }
    const goal = constrain(this.toX, this.toZ);
    this.toX = goal.x;
    this.toZ = goal.z;
    this.x = damp(this.x, this.toX, dt, 4);
    this.z = damp(this.z, this.toZ, dt, 4);
    this.range = damp(this.range, this.toRange, dt, 7.23);
    this.angle = damp(this.angle, this.toAngle, dt, 12);
    this.tilt = damp(this.tilt, this.toTilt, dt, 12);
    const height = shellAt(this.x, this.z);
    const lift = this.target
      ? this.target.group.position.y - height + (this.target.u ? 0.04 : 0.41 * this.target.k)
      : 0.43;
    this.lift = damp(this.lift, clamp(lift, 0.08, 2.1), dt, 6.51);
    const focus = new V(this.x, height + this.lift, this.z);
    const eye = new V(sin(this.angle) * cos(this.tilt), sin(this.tilt), cos(this.angle) * cos(this.tilt))
      .multiplyScalar(this.range)
      .add(focus);
    eye.y = Math.max(eye.y, shellAt(eye.x, eye.z) + 0.49);
    surface.updateWorldMatrix(true, false);
    const pos = surface.localToWorld(eye);
    surface.localToWorld(focus);
    return { pos, focus };
  }
  project(cam: T.PerspectiveCamera, e: Ecology, w: number, h: number) {
    this.camera.copy(cam);
    this.camera.updateMatrixWorld();
    const frustum = new T.Frustum().setFromProjectionMatrix(
      new T.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse),
    );
    const ball = new T.Sphere(),
      size = this.root.getWorldScale(new V()).x;
    for (const a of this.inhabitants) {
      const screen = a.screen.copy(a.group.position);
      screen.y += a.u ? 0 : 0.53 * a.k;
      this.root.localToWorld(screen);
      ball.center.copy(screen);
      ball.radius = a.k * size * 1.95;
      a.group.visible = a.group.visible && frustum.intersectsSphere(ball);
      a.shadow.visible = a.group.visible;
      screen.project(cam);
      const d = hypot(screen.x, screen.y);
      if (a.group.visible && screen.z < 1 && screen.z > 0 && d < 0.73 && this.range < 9.6) e.discover(a.id);
      screen.x = (screen.x * 0.5 + 0.5) * w;
      screen.y = (0.5 - screen.y * 0.5) * h;
    }
  }
}
