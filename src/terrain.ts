import * as T from 'three';
import { dyes } from './animals';
import { clamp } from './ecology';
import { houses } from './life';
import { PI, TAU, V, random, texture, stamp, soft } from './material';

export function ground(x: number, z: number) {
  const n = Math.hypot(x, z);
  const hill =
    0.11 * Math.sin(1.42 * x + z * 0.55) +
    0.063 * Math.cos(x * 2.7 - z * 0.96) +
    0.087 * Math.sin(1.42 * z) +
    Math.max(0, n - 4.8) * 0.119 * (0.78 + Math.cos(1.5 * x + z * 0.65) * 0.63) -
    Math.max(0, n - 10) * 0.31;
  const bank = clamp((Math.abs(z - creek(x)) - 0.34) / 1.07);
  return T.MathUtils.lerp(-0.167 + x * 0.008, hill, bank * bank * (3 - 2 * bank));
}
function mineral() {
  const m = stamp(
    'gravel',
    (g, s) => {
      const rng = random(273);
      g.fillStyle = '#c9c9c9';
      g.fillRect(0, 0, s, s);
      for (let i = 0; i < 49000; i++) {
        const n = i < 2000 ? 10 : 1.9;
        const v = 90 + rng() * 160;
        g.fillStyle = 'rgba(' + v + ',' + v + ',' + v + ',.59)';
        g.beginPath();
        g.ellipse(s * rng(), s * rng(), 0.2 + n * rng(), 0.21 + n * rng(), rng() * TAU, 0, TAU);
        g.fill();
      }
    },
    512,
  );
  m.wrapS = m.wrapT = T.RepeatWrapping;
  m.repeat.set(8, 8);
  return m;
}
function leaf() {
  const geom = new T.PlaneGeometry(1, 1, 2, 7);
  const a = geom.attributes.position!,
    colors = [];
  for (let i = 0; i < a.count; i++) {
    const u = a.getX(i),
      v = a.getY(i) + 0.5;
    a.setXYZ(i, u * 0.25 * (0.069 + Math.sin(PI * v) ** 0.67), v * 0.9 - 0.044, v * v * 0.52 - 0.147 * Math.abs(u));
    colors.push(0.23 + 0.82 * v, 0.22 + 0.78 * v, 0.18 + 0.57 * v);
  }
  geom.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  geom.computeVertexNormals();
  return geom;
}
const floorHues = [
  ['#163b30', '#677536', '#352115'],
  ['#182638', '#618ca0', '#494159'],
  ['#241920', '#92342a', '#342632'],
];
function floor(r: number) {
  const geom = new T.PlaneGeometry(31, 31, 126, 126);
  geom.rotateX(-PI / 2);
  const [a, b, c] = floorHues[r]!.map((k) => new T.Color(k)) as [T.Color, T.Color, T.Color];
  const pos = geom.attributes.position!,
    color = [],
    rng = random(24);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      z = pos.getZ(i),
      n = Math.hypot(x, z);
    pos.setY(i, ground(x, z) + 0.032 * rng() - 0.038);
    const v = 0.46 + 0.22 * Math.cos(x * 3 + z * 0.3) + 0.29 * Math.sin(z * 1.3 - x * 2 + 0.48 * Math.sin(x * 7));
    const ink = a
      .clone()
      .lerp(b, clamp(v))
      .lerp(c, 0.29 + 0.23 * Math.cos(z * 2.6 + x))
      .multiplyScalar(0.7 + rng() * 0.46);
    color.push(ink.r, ink.g, ink.b, clamp((14 - n) / 3.7));
  }
  geom.setAttribute('color', new T.Float32BufferAttribute(color, 4));
  geom.computeVertexNormals();
  const mesh = new T.Mesh(
    geom,
    new T.MeshStandardMaterial({
      vertexColors: true,
      transparent: true,
      map: mineral(),
      bumpMap: mineral(),
      bumpScale: 0.036,
      roughness: r === 1 ? 0.4 : 0.9,
    }),
  );
  mesh.renderOrder = -5;
  mesh.receiveShadow = true;
  return mesh;
}
const creek = (x: number) => -3.1 + 0.63 * Math.sin(x * 1.25) + 0.38 * Math.cos(x * 2.36);
function channel(r: number) {
  const geom = new T.PlaneGeometry(1, 1, 218, 10),
    pos = geom.attributes.position!,
    uv = geom.attributes.uv!;
  const hues = [
    ['#071b22', '#266777'],
    ['#182d58', '#87d5ea'],
    ['#991822', '#ffaa42'],
  ][r]!;
  const colors = [],
    rng = random(46);
  for (let i = 0; i < pos.count; i++) {
    const u = uv.getX(i),
      v = uv.getY(i),
      x = (u - 0.5) * 18;
    const flow = (r === 2 ? 0.29 : 0.67) * (0.87 + 0.25 * Math.sin(x * 4.05));
    const k = 2 * v - 1,
      z = creek(x) + k * (flow + 0.04 * rng());
    pos.setXYZ(i, x, -0.135 + 0.008 * x + 0.0045 * Math.sin(x * 13 + z * 2) + rng() * 0.003, z);
    const color = new T.Color(hues[0]).lerp(new T.Color(hues[1]), clamp((1 - k * k) * 0.83 + rng() * 0.27));
    colors.push(color.r, color.g, color.b);
    uv.setXY(i, u * 3, v * 0.13);
  }
  geom.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  geom.computeVertexNormals();
  const mat = new T.MeshStandardMaterial({
    roughness: r === 2 ? 0.34 : 0.105,
    metalness: r === 2 ? 0.16 : 0.53,
    vertexColors: true,
    bumpMap: mineral(),
    bumpScale: 0.003,
    side: T.DoubleSide,
  });
  const river = new T.Mesh(geom, mat);
  river.receiveShadow = true;
  const light = new T.Color(hues[0]);
  return {
    river,
    update: (t: number) => {
      mat.emissive
        .copy(light)
        .multiplyScalar(r === 2 ? 0.68 + 0.31 * Math.cos(t * 2) : 0.28 + 0.137 * Math.sin(t * 0.68));
    },
  };
}
function breeze(m: T.MeshStandardMaterial) {
  const clock = { value: 0 };
  m.userData.rolling = clock;
  m.onBeforeCompile = (shader) => {
    shader.uniforms.vaTime = clock;
    shader.vertexShader =
      'uniform float vaTime;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      vec3 patchOrigin=instanceMatrix[3].xyz;
      float breeze=sin(vaTime*1.6+dot(patchOrigin.xz,vec2(1.7,.83)));
      transformed.x+=.121*breeze*position.y*position.y;
      transformed.z+=.047*sin(vaTime*2.4+patchOrigin.x*3.)*position.y;
    `,
      );
  };
}
function garden(r: number, layer: number, kind: 'leaf' | 'stone' | 'jewel', n: number) {
  const rng = random(199 + layer + n);
  const leaves = kind === 'leaf',
    gem = kind === 'jewel',
    crag = r === 1 && !leaves;
  const geometry = leaves ? leaf() : gem ? new T.SphereGeometry(1, 6, 4) : new T.DodecahedronGeometry(1, 0);
  const m = new T.MeshStandardMaterial({
    vertexColors: leaves,
    side: leaves ? T.DoubleSide : T.FrontSide,
    metalness: crag ? 0.52 : 0.05,
    roughness: gem ? 0.13 : leaves ? 0.45 : 0.76,
  });
  if (leaves) breeze(m);
  else if (!gem) {
    m.map = mineral();
    m.bumpMap = mineral();
    m.bumpScale = 0.011;
  }
  const mesh = new T.InstancedMesh(geometry, m, n);
  mesh.receiveShadow = true;
  const piece = new T.Object3D();
  const palette = dyes[r]!,
    rocks = floorHues[r]!;
  for (let j = 0; j < n; j++) {
    const a = TAU * rng(),
      length = 11 * Math.sqrt(rng()),
      x = length * Math.sin(a),
      z = length * Math.cos(a);
    const rim = clamp((length - 4) / 3.2);
    const patch = 0.26 + 0.74 * (0.5 + 0.5 * Math.cos(x * 1.38 + z * 2.2));
    let k = 0.14 + rng() * 0.25;
    if (leaves) k = (0.05 + 0.22 * rng() + rim * rng() * 0.73) * (layer === 1 ? 1 : 1.69) * patch;
    else if (gem) k = 0.009 + (layer === 2 ? 0.045 : 0.023) * rng();
    else k = (0.036 + 0.115 * rng() ** 4 + 0.43 * rim * rng() ** 2) * patch;
    const bank = Math.abs(z - creek(x));
    if (layer === 1 && bank < (r === 2 ? 0.38 : 0.81)) k *= 0.08;
    piece.position.set(x, ground(x, z) + (gem ? 0.031 : leaves ? -0.019 : -0.012), z);
    piece.rotation.set(leaves ? rng() * 0.55 - 0.2 : 0, rng() * TAU, leaves ? (rng() - 0.5) * 0.8 : rng() * 0.3);
    piece.scale.set(
      k * (leaves ? 1 : gem ? 1 : 1.54),
      k * (crag && !gem ? 1.57 : leaves ? 1 : gem ? 0.8 : 0.76),
      k,
    );
    piece.updateMatrix();
    mesh.setMatrixAt(j, piece.matrix);
    const hue = gem
      ? palette[rng() > 0.45 ? 1 : 2]
      : leaves
        ? palette[rng() > 0.21 ? (r === 0 ? 5 : 0) : 1]
        : rocks[Math.floor(rng() * 3)]!;
    const ink = new T.Color(hue).multiplyScalar((leaves ? 0.48 : gem ? 1.21 : 0.91) * (0.46 + rng() * 0.71));
    mesh.setColorAt(j, ink);
  }
  return mesh;
}
function macro(r: number) {
  const g = new T.Group();
  const rng = random(369 + r);
  const blade = new T.InstancedMesh(
    leaf(),
    new T.MeshStandardMaterial({ side: T.DoubleSide, roughness: 0.36, vertexColors: true }),
    95,
  );
  const drops = new T.InstancedMesh(
    new T.SphereGeometry(1, 16, 10),
    new T.MeshPhysicalMaterial({
      metalness: 0.16,
      roughness: 0.095,
      iridescence: 0.45,
      transparent: true,
      opacity: 0.59,
      depthWrite: false,
    }),
    95,
  );
  const piece = new T.Object3D();
  for (let j = 0; j < 95; j++) {
    const a = TAU * rng(),
      l = 6.9 + rng() * 3.84,
      x = Math.sin(a) * l,
      z = Math.cos(a) * l;
    const h = 1.69 + rng() * 4.59;
    piece.position.set(x, ground(x, z) - 0.13, z);
    piece.rotation.set(0.28 * rng(), a + rng() * 2 - 0.94, rng() * 0.95 - 0.48);
    piece.scale.set(h * 1.2, h, h * 0.73);
    piece.updateMatrix();
    blade.setMatrixAt(j, piece.matrix);
    blade.setColorAt(j, new T.Color(dyes[r]![rng() > 0.6 ? 1 : 0]).multiplyScalar(0.59 + rng() * 0.59));
    const d = 0.34 + rng() * 0.5;
    const v = new V(0, 0.9 * d - 0.04, d * d * 0.52 - 0.039).applyMatrix4(piece.matrix);
    piece.position.copy(v);
    piece.scale.setScalar(0.059 + rng() * 0.118);
    piece.updateMatrix();
    drops.setMatrixAt(j, piece.matrix);
    drops.setColorAt(j, new T.Color(dyes[r]![2]));
  }
  g.add(blade, drops);
  return g;
}
function field(r: number) {
  // Luminous, drifting suspension beyond the focal plane of the lens.
  const background = stamp(
    'fluid' + r,
    (g, s) => {
      const rng = random(r + 13);
      const tint = dyes[r]!,
        c = g.createRadialGradient(s * 0.48, s * 0.27, 0, s * 0.53, s * 0.25, s * 0.81);
      c.addColorStop(0, ['#27857c', '#6374a6', '#a4432b'][r]!);
      c.addColorStop(0.64, tint[3]);
      c.addColorStop(1, '#040c18');
      g.fillStyle = c;
      g.fillRect(0, 0, s, s);
      for (let i = 0; i < 290; i++) {
        const x = rng() * s,
          y = rng() * s,
          p = rng() ** 4 * 62 + 2;
        const l = g.createRadialGradient(x, y, 0, x, y, p);
        l.addColorStop(0, tint[2] + '04');
        l.addColorStop(0.75, tint[2] + '0e');
        l.addColorStop(0.86, tint[2] + '16');
        l.addColorStop(1, tint[2] + '00');
        g.fillStyle = l;
        g.fillRect(x - p, y - p, p * 2, p * 2);
      }
    },
    1024,
  );
  background.wrapS = T.MirroredRepeatWrapping;
  return background;
}
// The membrane is a sphere of linked vesicles surrounding the camera. The
// distant half remains in view as the lens orbits the colony.
function membrane(r: number) {
  const g = new T.Group(),
    rng = random(710 + r),
    palette = dyes[r]!;
  const skin = new T.MeshStandardMaterial({
    roughness: 0.19,
    metalness: 0.43,
    transparent: true,
    opacity: 0.58,
    depthWrite: false,
    color: palette[0],
  });
  const shell = new T.InstancedMesh(new T.SphereGeometry(1, 10, 7), skin, 780);
  const piece = new T.Object3D();
  for (let i = 0; i < 780; i++) {
    const d = new V().setFromSphericalCoords(14.4 + rng() * 3.6, Math.acos(rng() * 2 - 1), TAU * rng());
    piece.position.copy(d);
    const k = 0.189 + 0.594 * rng() ** 2;
    piece.scale.set(k * 1.52, k, k * 0.87);
    piece.lookAt(0, 0, 0);
    piece.updateMatrix();
    shell.setMatrixAt(i, piece.matrix);
    shell.setColorAt(i, new T.Color(palette[i % 3 === 0 ? 2 : 4]));
  }
  g.add(shell);
  const material = new T.MeshStandardMaterial({
    color: palette[5],
    emissive: palette[0],
    emissiveIntensity: 0.13,
    transparent: true,
    opacity: 0.38,
    depthWrite: false,
  });
  for (let j = 0; j < 20; j++) {
    const points = Array.from({ length: 42 }, (_, i) => {
      const h = (i / 41) * TAU;
      return new V().setFromSphericalCoords(
        13.54 + 0.77 * Math.sin(6 * h + j),
        h,
        0.35 * Math.sin(5 * h + 1.12 * j) + j * 0.34,
      );
    });
    const path = new T.CatmullRomCurve3(points, true);
    const cord = new T.Mesh(new T.TubeGeometry(path, 140, 0.036 + 0.073 * rng(), 6, true), material);
    cord.rotation.z = j * 0.32;
    g.add(cord);
  }
  const lamp = new T.PointLight(palette[1], 78, 26);
  lamp.position.set(-5.3, 1, -7.6);
  g.add(lamp);
  return g;
}
export function landscape(r: number, layer: number) {
  const fluid = layer >= 3,
    group = new T.Group();
  const wall = layer === 4 ? membrane(r) : null;
  if (wall) group.add(wall);
  const photo = fluid ? field(r) : texture(houses[r]!.code);
  photo.wrapS = T.MirroredRepeatWrapping;
  photo.repeat.set(fluid ? 6 : 3, 1);
  photo.offset.x = fluid ? 0.5 : 0;
  const material = new T.MeshBasicMaterial({ map: photo, side: T.BackSide, fog: false, depthWrite: false });
  const backdrop = new T.Mesh(new T.CylinderGeometry(56, 56, fluid ? 89 : 57, 96, 1, true), material);
  backdrop.renderOrder = -20;
  group.add(backdrop);
  const river = layer === 1 ? channel(r) : null;
  if (river) group.add(river.river);
  const blades = fluid ? null : garden(r, layer, 'leaf', 4680);
  if (!fluid) {
    group.add(floor(r), garden(r, layer, 'stone', 1470), blades!, garden(r, layer, 'jewel', 880));
    if (layer === 2) group.add(macro(r));
  }
  const rng = random(364 + r * 314);
  const particles = Array.from(
    { length: fluid ? 1200 : 710 },
    () => new V((rng() - 0.5) * 22, rng() * 11 - 2, (rng() - 0.5) * 22),
  );
  const pollen = new T.Points(
    new T.BufferGeometry().setFromPoints(particles),
    new T.PointsMaterial({
      color: dyes[r]![2],
      map: soft(true),
      size: fluid ? 0.095 : 0.068,
      transparent: true,
      opacity: 0.84,
      depthWrite: false,
      blending: T.AdditiveBlending,
    }),
  );
  group.add(pollen);
  const drizzle = new T.LineSegments(
    new T.BufferGeometry().setFromPoints(
      particles.flatMap((p) => [p, p.clone().add(new V(-0.036, -0.23, -0.034))]),
    ),
    new T.LineBasicMaterial({ color: 0xb8e6ff, depthWrite: false, transparent: true, opacity: 0.18 }),
  );
  if (!fluid) group.add(drizzle);
  const sunlight = new T.DirectionalLight(r === 1 ? 0xffd0e4 : 0xffe6ae, 3.8);
  sunlight.position.set(-5.3, 6.8, 4.2);
  if (!fluid) {
    sunlight.castShadow = true;
    Object.assign(sunlight.shadow.camera, {
      left: -5.85,
      right: 5.85,
      top: 5.34,
      bottom: -5.34,
      near: 0.25,
      far: 23,
    });
    sunlight.shadow.camera.updateProjectionMatrix();
    sunlight.shadow.mapSize.set(1024, 1024);
    sunlight.shadow.normalBias = 0.018;
    sunlight.shadow.bias = -0.00043;
    sunlight.shadow.radius = 2;
  }
  const rim = new T.DirectionalLight(dyes[r]![2], 4);
  rim.position.set(1, 4, -3);
  const sky = new T.HemisphereLight(0xfff9ea, dyes[r]![0], 1.35);
  group.add(sunlight, sky, rim);
  const blueHour = new T.Color(0x4562a1),
    sunTone = sunlight.color.clone(),
    moonTone = new T.Color(0x879ffe),
    dark = new T.Color(0x69543e);
  function frame(
    t: number,
    eye: T.Vector3,
    energy: number,
    rain: boolean,
    drift: boolean,
    gift: boolean,
    dusk: number,
    water: number,
  ) {
    river?.update(t);
    if (blades) {
      blades.material.userData.rolling.value = t;
      blades.material.color.setScalar(1).lerp(dark, clamp(1 - water) * 0.87);
    }
    backdrop.position.copy(eye);
    backdrop.position.y -= fluid ? 2 : 6.7;
    material.color.setScalar((0.24 + 0.69 * energy) * (wall ? 0.23 : 1));
    if (!fluid) material.color.lerp(blueHour, dusk);
    if (wall) {
      wall.rotation.y = 0.021 * t;
      wall.rotation.x = 0.066 * Math.cos(t * 0.17);
      wall.position.y = 1.6;
    }
    sunlight.color.copy(sunTone).lerp(moonTone, dusk);
    sunlight.intensity = (1.4 + energy * 2.75) * (1 - 0.68 * dusk);
    sky.intensity = (1.21 + energy * 0.62) * (1 - 0.52 * dusk);
    rim.intensity = (gift ? 6.6 : 2.86) + 0.41 * Math.cos(t);
    pollen.position.y = 0.53 * Math.sin(t * 0.357);
    pollen.rotation.y = 0.019 * t;
    pollen.material.size = (fluid ? 0.09 : 0.06) * (gift || drift ? 2.36 : 1 + dusk * 1.33);
    if (!fluid) {
      drizzle.visible = rain;
      if (rain) {
        const p = drizzle.geometry.attributes.position!;
        for (let i = 0; i < particles.length; i++) {
          const y = ((particles[i]!.y + 16 - ((t * 6.1) % 11)) % 11) - 1;
          p.setY(2 * i, y);
          p.setY(2 * i + 1, y - 0.23);
        }
        p.needsUpdate = true;
      }
    }
  }
  return { group, frame };
}
