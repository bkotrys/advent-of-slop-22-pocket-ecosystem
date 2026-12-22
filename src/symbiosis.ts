import * as T from 'three';
import { base, life, houses } from './life';
import { clamp, type Ecology } from './ecology';
import { V, PI, TAU, soft, random, texture, damp } from './material';
import { design, type Model } from './animals';
import { follicles } from './nursery';

const { cos, sin, hypot } = Math;
export const unit = 0.024;
export const radiusX = 25,
  radiusZ = 13.92;
export function shellAt(x: number, z: number) {
  const u = x / radiusX,
    v = z / radiusZ;
  const h = Math.sqrt(Math.max(0, 1 - u * u - v * v));
  const grooves =
    0.071 * sin(2.4 * x + z * 0.66) + 0.058 * cos(0.71 * x + 0.49 * z) + 0.116 * sin(3.21 * z - x * 0.191);
  const dorsal = 0.61 * cos(0.75 * x + 1.96 * u + 0.63 * v ** 2) * (0.51 + 0.49 * sin(0.861 * z));
  return 3.64 + h * (14.98 + grooves + dorsal);
}
function shield(realm: number) {
  const mesh = new T.SphereGeometry(1, 94, 58, 0, TAU, 0, PI * 0.56);
  const pos = mesh.attributes.position!,
    uv = mesh.attributes.uv!;
  const color: number[] = [];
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
    const tint = new T.Color(realm === 2 ? 0xff9273 : realm === 1 ? 0xc2dcff : 0xffffff);
    color.push(tint.r * shade, tint.g * shade, tint.b * shade);
  }
  mesh.setAttribute('color', new T.Float32BufferAttribute(color, 3));
  mesh.computeVertexNormals();
  const map = texture('dermis');
  map.wrapS = map.wrapT = T.MirroredRepeatWrapping;
  map.anisotropy = 8;
  const mat = new T.MeshPhysicalMaterial({
    map,
    bumpMap: map,
    bumpScale: 0.061,
    emissiveMap: map,
    emissive: 0xd9fff3,
    emissiveIntensity: 0.23,
    clearcoat: 0.29,
    clearcoatRoughness: 0.298,
    iridescence: 0.53,
    metalness: 0.22,
    roughness: 0.397,
    vertexColors: true,
  });
  const beat = { value: new T.Vector3(0, 0, 20) };
  mat.userData.beat = beat;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.vaPulse = beat;
    shader.uniforms.vaRealm = { value: realm };
    shader.vertexShader =
      'varying vec2 vaSurface;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvaSurface=position.xz;');
    shader.fragmentShader =
      'varying vec2 vaSurface; uniform vec3 vaPulse;uniform float vaRealm;\n' + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <map_fragment>',
        `
       #include <map_fragment>
       vec3 trace=texture2D(map,vMapUv*5.467+.618).rgb;
       float l=dot(trace,vec3(.21,.72,.07));
       diffuseColor.rgb*=.79+1.11*l;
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

export function mount(host: T.Group, realm: number) {
  const joint = host.getObjectByName('move0')!;
  const site = new T.Group();
  site.position.set(-0.1, 0, 0);
  site.scale.setScalar(unit);
  site.add(shield(realm));
  // A low-cost glimmer of the colony remains visible to a ground observer.
  // These lights share the positions of the individual nurseries.
  const seeds = new T.BufferGeometry().setFromPoints(
    nurseries.map(([x, z], i) => new V(x, shellAt(x, z) + (i < 4 ? 1.39 : 2.48), z)),
  );
  const dew = new T.Points(
    seeds,
    new T.PointsMaterial({
      color: realm === 0 ? 0xffdb61 : realm === 1 ? 0x9befff : 0xff9a46,
      map: soft(true),
      transparent: true,
      opacity: 0.77,
      blending: T.AdditiveBlending,
      size: 0.17,
      depthWrite: false,
    }),
  );
  site.add(dew);
  joint.add(site);
  return site;
}

function hairs(realm: number) {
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
      h = shellAt(x, z);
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

export type Symbiont = Model & {
  id: number;
  x: number;
  z: number;
  y: number;
  k: number;
  u: number;
  phase: number;
  speed: number;
  shadow: T.Mesh;
  screen: T.Vector3;
};
const nurseries = [
  [-4.6, -1.7, 2.1],
  [-0.5, 0, 2.156],
  [6.85, -3.6, 1.52],
  [-9.26, -3.7, 2.15],
  [5.21, 2.31, 1.64],
  [-6.3, 4.71, 1.36],
  [-11.26, 1.16, 1.55],
  [8.93, 4.17, 1.73],
  [11.45, -1.64, 1.25],
  [-3.61, -6.11, 1.37],
  [1.43, -4.76, 1.21],
  [0.21, 5.13, 1.61],
] as const;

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
  private built = 0;
  private follicles: ReturnType<typeof follicles>;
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
    this.follicles = follicles(realm, shellAt);
    this.root.add(hairs(realm), this.follicles.group);
  }
  prepare(limit = 1) {
    const until = Math.min(nurseries.length, this.built + limit);
    while (this.built < until) {
      const i = this.built++;
      const id = base(this.realm, 2) + i;
      const factory = design(id);
      const count = i === 0 ? 6 : i === 1 ? 4 : i % 4 === 0 ? 3 : i % 4 === 1 ? 2 : 1;
      for (let j = 0; j < count; j++) {
        const m = factory(),
          [x, z, size] = nurseries[i]!;
        const u = i < 4 ? (i === 2 ? 2.54 : 0) : 1.55 + 0.47 * (i % 4);
        const k = size * (j ? 0.31 + 0.28 * Math.sin(j + 1) ** 2 : 1);
        const shadow = new T.Mesh(this.ground, this.ink);
        shadow.scale.set(k * 2.71, 1, k * 1.78);
        const actor = {
          ...m,
          id,
          x: x + (j ? 2.71 * cos(j * 2.421) : 0),
          y: 0,
          z: z + (j ? 2.27 * sin(j * 2.421) : 0),
          k,
          u,
          phase: i * 2.13 + j * 0.81,
          speed: 0,
          shadow,
          screen: new V(),
        };
        m.group.scale.setScalar(k);
        this.inhabitants.push(actor);
        this.root.add(m.group, shadow);
      }
    }
    return this.built === nurseries.length;
  }
  seat(mount: T.Group) {
    this.prepare(nurseries.length);
    this.root.removeFromParent();
    mount.add(this.root);
    this.pulse = (
      mount.children[0] as T.Mesh<T.BufferGeometry, T.MeshPhysicalMaterial>
    ).material.userData.beat.value;
    this.pulse.z = 20;
    this.x = this.z = this.toX = this.toZ = this.angle = this.toAngle = 0;
    this.tilt = this.toTilt = 0.57;
    this.range = this.toRange = 9;
    this.target = undefined;
    this.key.clear();
  }
  drag(dx: number, dy: number) {
    this.target = undefined;
    this.toAngle -= dx * 0.0061;
    this.toTilt = clamp(this.toTilt + dy * 0.0051, 0.27, 1.43);
  }
  pick(x: number, y: number, w: number, h: number) {
    const vector = new V((x / w) * 2 - 1, 1 - (2 * y) / h, 0.5).unproject(this.camera);
    const ray = new T.Raycaster(this.camera.position, vector.sub(this.camera.position).normalize());
    const body = this.root.parent!.children[0]!;
    const match = ray.intersectObject(body, false)[0];
    let best = 0.18;
    this.target = undefined;
    for (const a of this.inhabitants) {
      if (a.screen.z < 0 || a.screen.z > 1) continue;
      const d = hypot(a.screen.x - x, a.screen.y - y) / h;
      const radius = (0.58 * a.k) / this.range;
      if (d < best && d < radius) {
        this.target = a;
        best = d;
      }
    }
    if (this.target) {
      this.toRange = clamp(this.target.k * 3.1, 3.8, 8.4);
      const p = this.target.group.position;
      this.pulse.set(p.x, p.z, 0);
    } else if (match) {
      const p = this.root.worldToLocal(match.point);
      this.toX = p.x;
      this.toZ = p.z;
      this.pulse.set(p.x, p.z, 0);
    }
  }
  frame(t: number, dt: number, e: Ecology, surface: T.Group, opened: number) {
    this.phase += Math.max(0, t - this.time) * (1 + 1.43 * opened);
    this.time = t;
    t = this.phase;
    this.pulse.z += dt;
    this.follicles.frame(t, this.pulse, e.active(this.realm));
    this.root.visible = opened > 0.116;
    const glint = surface.children[1] as T.Points<T.BufferGeometry, T.PointsMaterial>;
    glint.material.opacity = 0.84 * (1 - clamp(opened * 3.1));
    for (const a of this.inhabitants) {
      const s = life[a.id]!,
        j = s.role;
      const v = t * (0.39 + j * 0.23) + a.phase;
      const k = j === 0 ? 0.125 : j === 1 ? 1.27 : j === 3 ? 0.39 : 1.67;
      const d = hypot(a.x - this.pulse.x, a.z - this.pulse.y);
      const delay = this.pulse.z - d / 6.37;
      const answer = delay > 0 ? Math.sin(PI * clamp(delay / 1.49)) : 0;
      const ripple = answer * (j === 1 ? -0.61 : j === 2 ? 1.8 : 0);
      const x = a.x + k * sin(v) + (ripple * (a.x - this.pulse.x)) / (d + 0.31);
      const z = a.z + 0.631 * k * cos(v) + (ripple * (a.z - this.pulse.y)) / (d + 0.31);
      const h = shellAt(x, z),
        lift = a.u ? Math.max(0.17, a.u + 0.47 * sin(v * 1.71) + answer * 0.84) : 0;
      const p = a.group.position;
      const ground = a.u === 0;
      a.speed += Math.min(0.13, hypot(p.x - x, p.z - z)) * 5;
      p.set(x, h + lift, z);
      const slope = ground ? Math.atan((shellAt(x + 0.05, z) - shellAt(x - 0.05, z)) * 10) : 0;
      const other = ground ? Math.atan((shellAt(x, z - 0.05) - shellAt(x, z + 0.05)) * 10) : 0;
      a.group.rotation.set(other, j ? Math.atan2(0.631 * sin(v), cos(v)) : a.phase, slope, 'XZY');
      a.group.visible = e.count[a.id]! > 0;
      a.shadow.visible = a.group.visible;
      a.shadow.position.set(x, h + 0.084, z);
      a.shadow.rotation.set(other, 0, slope);
      a.group.scale.setScalar(a.k * (j === 0 ? 1 + 0.31 * e.nutrient(this.realm, s.layer) + answer * 0.47 : 1));
      if (a.group.visible) a.pose(t + a.phase, a.speed);
    }
    const x =
      Number(this.key.has('d') || this.key.has('arrowright')) -
      Number(this.key.has('a') || this.key.has('arrowleft'));
    const z =
      Number(this.key.has('s') || this.key.has('arrowdown')) - Number(this.key.has('w') || this.key.has('arrowup'));
    if (x || z) {
      this.target = undefined;
      this.toX += (x * cos(this.angle) + z * sin(this.angle)) * dt * 4.6;
      this.toZ += (z * cos(this.angle) - x * sin(this.angle)) * dt * 4.6;
    }
    if (this.target) {
      this.toX = this.target.group.position.x;
      this.toZ = this.target.group.position.z;
    }
    const wall = hypot(this.toX / 15, this.toZ / 7.9);
    if (wall > 1) {
      this.toX /= wall;
      this.toZ /= wall;
    }
    this.x = damp(this.x, this.toX, dt, 4);
    this.z = damp(this.z, this.toZ, dt, 4);
    this.range = damp(this.range, this.toRange, dt, 7.23);
    this.angle = damp(this.angle, this.toAngle, dt, 12);
    this.tilt = damp(this.tilt, this.toTilt, dt, 12);
    const lift = this.target ? this.target.u + 0.45 : 0.931;
    const focus = new V(this.x, shellAt(this.x, this.z) + lift, this.z);
    const eye = new V(sin(this.angle) * cos(this.tilt), sin(this.tilt), cos(this.angle) * cos(this.tilt))
      .multiplyScalar(this.range)
      .add(focus);
    eye.y = Math.max(eye.y, shellAt(eye.x, eye.z) + 1.21);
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
      if (a.group.visible && screen.z < 1 && screen.z > 0 && d < 0.73 && this.range < 11) e.discover(a.id);
      screen.x = (screen.x * 0.5 + 0.5) * w;
      screen.y = (0.5 - screen.y * 0.5) * h;
    }
  }
}
