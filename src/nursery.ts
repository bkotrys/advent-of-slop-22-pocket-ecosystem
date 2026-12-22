import * as T from 'three';
import { V, PI, TAU, random, texture, soft } from './material';
import { clamp } from './ecology';
const { sin, cos, hypot } = Math;

// Sensory follicles shelter small nests along the lips of the scales.
// The wave is measured in local skin space, just like the light on the host.
export function follicles(realm: number, surface: (x: number, z: number) => number) {
  const group = new T.Group();
  const rng = random(0x9518 + realm * 213);
  const clock = { value: 0 },
    beat = { value: new V(0, 0, 20) },
    order = { value: 0 };
  const pigment = realm === 0 ? 0x95ead1 : realm === 1 ? 0x99ccff : 0xff9f64;
  const rows = [
    [0.096, -0.094],
    [0.123, 0.042],
    [0.083, 0.113],
    [0.051, 0.174],
    [0.031, 0.32],
    [0.021, 0.58],
    [0.031, 0.752],
    [0.072, 0.821],
    [0.098, 0.871],
    [0.086, 0.929],
    [0.041, 0.984],
    [0.001, 1],
  ] as const;
  const pod = new T.LatheGeometry(
    rows.map(([r, y]) => new T.Vector2(r, y)),
    7,
  );
  const color: number[] = [];
  const xyz = pod.attributes.position!;
  for (let i = 0; i < xyz.count; i++) {
    const v = xyz.getY(i);
    const st = clamp(v);
    xyz.setXYZ(i, xyz.getX(i) + 0.161 * st * st, v, xyz.getZ(i) + 0.063 * sin(PI * st));
    const base = clamp(v * 1.35);
    const tip = clamp((v - 0.78) * 7);
    color.push(0.08 + 0.18 * base + 0.69 * tip, 0.067 + 0.36 * base + 0.54 * tip, 0.042 + 0.32 * base + 0.45 * tip);
  }
  pod.setAttribute('color', new T.Float32BufferAttribute(color, 3));
  pod.computeVertexNormals();
  const skin = new T.MeshPhysicalMaterial({
    roughness: 0.37,
    metalness: 0.27,
    iridescence: 0.44,
    clearcoat: 0.39,
    clearcoatRoughness: 0.17,
    bumpMap: texture('velvet'),
    bumpScale: 0.00193,
    vertexColors: true,
  });
  skin.onBeforeCompile = (shader) => {
    shader.uniforms.vaSeconds = clock;
    shader.uniforms.vaBeat = beat;
    shader.uniforms.vaGift = order;
    shader.vertexShader =
      'uniform float vaSeconds,vaGift; uniform vec3 vaBeat; varying vec2 vaLight;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        vec2 root=instanceMatrix[3].xz;
        float age=vaBeat.z-length(root-vaBeat.xy)/6.37;
        float pulse=smoothstep(.0,.44,age)*(1.-smoothstep(.76,2.4,age));
        float pressure=.5+.5*vaGift;
        float wave=sin(vaSeconds*2.15+1.31*root.x+.83*root.y);
        float extent=pow(max(0.,position.y),1.63);
        transformed.y+=extent*(.094*wave+.39*pulse+.096*vaGift);
        transformed.x+=extent*(.077*wave+.28*pulse);
        transformed.z+=extent*.073*cos(1.64*vaSeconds+root.y);
        vaLight=vec2(smoothstep(.72,.93,position.y),pressure*(.16+.124*wave)+pulse);
     `,
      );
    shader.fragmentShader =
      'varying vec2 vaLight;\n' +
      shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `
       #include <emissivemap_fragment>
       totalEmissiveRadiance+=diffuseColor.rgb*vaLight.x*(.28+vaLight.y*4.76);
     `,
      );
  };
  const places = [
    [-1.42, -2.16],
    [2.19, -1.47],
    [-2.84, 1.29],
    [2.76, 2.29],
    [-1.6, 3.8],
    [0.87, -3.69],
    [-6.83, -1.81],
    [6.71, -0.491],
    [8.49, -1.94],
    [-3.69, -5.27],
    [5.16, -5.38],
    [5.15, 5.08],
  ];
  for (let i = 0; i < 41; i++) {
    const d = 0.29 + 0.58 * Math.sqrt(rng()),
      a = rng() * TAU;
    places.push([d * 22.4 * sin(a), d * 11.91 * cos(a)]);
  }
  const poses: T.Matrix4[] = [],
    colors: T.Color[] = [],
    launch: T.Vector3[] = [];
  const o = new T.Object3D();
  for (const [x, z] of places as [number, number][]) {
    const number = 11 + Math.round(17 * rng());
    const height = (0.53 + 0.71 * rng()) * clamp(hypot(x, z) * 0.21, 0.53, 1.29);
    for (let i = 0; i < number; i++) {
      const d = Math.sqrt(i / number),
        a = i * 2.399963;
      const posX = x + 0.61 * d * cos(a) * height,
        posZ = z + 0.51 * d * sin(a) * height;
      const stem = height * (0.73 + rng() * 0.49) * (0.91 - 0.54 * d);
      const width = stem * (0.39 + rng() * 0.69);
      o.scale.set(width, stem, width);
      o.position.set(posX, surface(posX, posZ) - 0.071, posZ);
      o.rotation.set(0.63 * d * sin(a) + posZ * 0.026, a, -0.51 * d * cos(a) - posX * 0.021, 'ZXY');
      o.updateMatrix();
      poses.push(o.matrix.clone());
      const c = new T.Color(pigment).lerp(
        new T.Color(realm === 2 ? 0xdd284a : realm === 1 ? 0x957af9 : 0xeebb61),
        rng() ** 3,
      );
      colors.push(c.multiplyScalar(0.72 + rng() * 0.68));
      if (i < 5) launch.push(new V(0.16, 1, 0).applyMatrix4(o.matrix));
    }
  }
  const garden = new T.InstancedMesh(pod, skin, poses.length);
  for (let i = 0; i < poses.length; i++) {
    garden.setMatrixAt(i, poses[i]!);
    garden.setColorAt(i, colors[i]!);
  }
  garden.receiveShadow = true;
  const dust = new T.Points(
    new T.BufferGeometry().setFromPoints(launch),
    new T.PointsMaterial({
      color: pigment,
      map: soft(true),
      transparent: true,
      opacity: 0.87,
      blending: T.AdditiveBlending,
      depthWrite: false,
      size: 0.0061,
    }),
  );
  dust.frustumCulled = false;
  group.add(garden, dust);
  function frame(t: number, signal: T.Vector3, blessed: boolean) {
    clock.value = t;
    beat.value = signal;
    order.value = Number(blessed);
    const pos = dust.geometry.attributes.position!;
    let n = 0;
    for (let i = 0; i < launch.length; i++) {
      const p = launch[i]!;
      const delay = hypot(p.x - signal.x, p.z - signal.y) / 6.37;
      const v = signal.z - delay - 0.069 * (i % 5);
      const active = v > 0 && v < 2.8;
      if (!active && i % (blessed ? 3 : 11)) continue;
      const age = active ? v : (t * 0.53 + i * 0.431) % 2.8;
      const spread = 0.153 * age;
      const y = age * (0.49 + 0.39 * sin(i) ** 2);
      pos.setXYZ(
        n++,
        p.x + spread * cos(i + t) + 0.081 * age,
        p.y + y + 0.046 * sin(i + 3 * t),
        p.z + spread * sin(i * 7 - t),
      );
    }
    dust.geometry.setDrawRange(0, n);
    pos.needsUpdate = true;
  }
  return { group, frame };
}
