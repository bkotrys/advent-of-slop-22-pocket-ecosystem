import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { TAU, PI, V, stamp, random, mix } from './material';
import { life } from './life';
type P = [number, number, number];
type Pose = (o: T.Object3D, t: number, walk: number, feeding: number) => void;
export const dyes = [
  ['#156b65', '#ffaf3f', '#c6ffc5', '#124642', '#fbe4ab', '#80df72'],
  ['#6c9ac7', '#b69dff', '#baffff', '#303360', '#f5eafa', '#71ecff'],
  ['#644043', '#ff752c', '#ffe072', '#351d32', '#ffc29a', '#e54939'],
] as const;
function hide() {
  const tex = stamp(
    'hide',
    (g, s) => {
      const rng = random(657);
      g.fillStyle = '#7d7d7d';
      g.fillRect(0, 0, s, s);
      for (let y = 0; y < s + 5; y += 8)
        for (let x = 0; x < s + 10; x += 12) {
          const x1 = x + (y % 16 ? 0 : 6) - 6;
          const c = 147 + rng() * 104;
          const grad = g.createLinearGradient(x1, y - 6, x1, y + 5);
          grad.addColorStop(0, '#444');
          grad.addColorStop(0.39, 'rgb(' + c + ' ' + c + ' ' + c + ')');
          grad.addColorStop(1, '#eee');
          g.fillStyle = grad;
          g.beginPath();
          g.ellipse(x1, y, 5.9, 5.5, 0, 0, TAU);
          g.fill();
          g.fillStyle = '#fff9';
          g.fillRect(x1 - 2, y + 2, 3, 1);
        }
    },
    512,
  );
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  return tex;
}
function patch(cols: number, rows: number, point: (u: number, v: number) => P) {
  const a = [],
    uv = [],
    faces = [];
  for (let j = 0; j <= rows; j++)
    for (let i = 0; i <= cols; i++) {
      const u = i / cols,
        v = j / rows;
      a.push(...point(u, v));
      uv.push(u, v);
      if (i < cols && j < rows) {
        let k = j * (cols + 1) + i;
        faces.push(k, k + 1, k + cols + 1, k + cols + 1, k + 1, k + cols + 2);
      }
    }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(a, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geo.setIndex(faces);
  geo.computeVertexNormals();
  return geo;
}
function limb(points: P[], radii: number[], sides = 7, res = 10) {
  const path = new T.CatmullRomCurve3(points.map(([x, y, z]) => new V(x, y, z)));
  const frames = path.computeFrenetFrames(res, false);
  return patch(sides, res, (u, v) => {
    const t = v * (radii.length - 1),
      k = Math.min(Math.floor(t), radii.length - 2);
    const r = mix(radii[k]!, radii[k + 1]!, t - k);
    const j = Math.round(v * res);
    const p = path
      .getPointAt(v)
      .addScaledVector(frames.normals[j]!, r * Math.cos(TAU * u))
      .addScaledVector(frames.binormals[j]!, r * Math.sin(TAU * u));
    return [p.x, p.y, p.z];
  });
}
function bake(g: T.Group) {
  // Skin, emissive markings and translucent membranes are batched per moving joint.
  const batch = new Map<T.Material, T.BufferGeometry[]>();
  for (const o of [...g.children]) {
    if (o instanceof T.Group) {
      bake(o);
      continue;
    }
    if (!(o instanceof T.Mesh)) continue;
    o.updateMatrix();
    const geom = o.geometry as T.BufferGeometry;
    geom.applyMatrix4(o.matrix);
    if (!geom.index) geom.setIndex(Array.from({ length: geom.getAttribute('position').count }, (_, i) => i));
    const list = batch.get(o.material) || [];
    list.push(geom);
    batch.set(o.material, list);
    g.remove(o);
  }
  for (const [m, gs] of batch) {
    const geo = gs.length === 1 ? gs[0]! : mergeGeometries(gs, false);
    g.add(new T.Mesh(geo, m));
    if (gs.length > 1) gs.forEach((f) => f.dispose());
  }
}
export function design(id: number) {
  const s = life[id]!,
    r = s.realm,
    rng = random(id * 975 + 4);
  const [body, accent, light, black, ivory, leaf] = dyes[r]!;
  const root = new T.Group();
  const skin = new T.MeshStandardMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    map: hide(),
    bumpMap: hide(),
    bumpScale: 0.009,
    metalness: r === 1 ? 0.33 : 0.18,
    roughness: 0.43,
  });
  const bright = new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide });
  const glass = new T.MeshPhysicalMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    roughness: 0.12,
    metalness: 0.14,
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
    iridescence: 0.63,
    iridescenceIOR: 1.55,
    clearcoat: 1,
    clearcoatRoughness: 0.068,
  });
  glass.forceSinglePass = true;
  // Fresnel highlight around the membranes makes their edges legible against the water.
  glass.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
    float shellEdge=pow(1.0-abs(dot(normal,normalize(vViewPosition))),2.4);
    outgoingLight+=shellEdge*(vec3(.32)+diffuseColor.rgb);
    diffuseColor.a=clamp(.19+shellEdge,.19,.91);
    #include <opaque_fragment>
   `,
    );
  };
  const motions: Pose[] = [];
  function joint(parent: T.Group, p: P, fn: Pose) {
    const group = new T.Group();
    group.position.set(...p);
    group.name = 'move' + motions.length;
    motions.push(fn);
    parent.add(group);
    return group;
  }
  function add(parent: T.Group, geom: T.BufferGeometry, col: string, p: P = [0, 0, 0], mat: T.Material = skin) {
    const n = geom.getAttribute('position').count;
    const shade = new T.Color(col);
    const data = new Float32Array(3 * n);
    const uv = geom.getAttribute('uv');
    for (let k = 0; k < n; k++) {
      const v = uv.getY(k),
        u = uv.getX(k);
      const l = mat === bright ? 1 : 0.61 + 0.44 * v + 0.15 * Math.sin(74 * u + Math.sin(11 * v)) + 0.19 * rng();
      shade
        .clone()
        .multiplyScalar(l)
        .toArray(data, k * 3);
    }
    geom.setAttribute('color', new T.BufferAttribute(data, 3));
    const obj = new T.Mesh(geom, mat);
    obj.position.set(...p);
    parent.add(obj);
    return obj;
  }
  function oval(g: T.Group, c: string, p: P, b: P, m: T.Material = skin, n = 14) {
    const o = add(g, new T.SphereGeometry(1, n, Math.max(5, Math.round(n * 0.68))), c, p, m);
    o.scale.set(...b);
    return o;
  }
  function line(g: T.Group, c: string, points: P[], rs: number[], m: T.Material = skin, sides = 7, segments = 10) {
    return add(g, limb(points, rs, sides, segments), c, [0, 0, 0], m);
  }
  function eye(g: T.Group, x: number, y: number, z: number, k: number) {
    for (const a of [-1, 1]) {
      oval(g, ivory, [x, y, z * a], [k * 1.35, k * 1.14, k * 0.72]);
      oval(g, '#070d14', [x + k * 0.15, y, z * a + k * a * 0.25], [k * 1.1, k, k * 0.87]);
      oval(g, light, [x + k * 0.55, y + k * 0.3, (z + k * 0.94) * a], [k * 0.36, k * 0.29, k * 0.19], bright, 8);
    }
  }
  function crest(g: T.Group, a: number, size: number) {
    const side = a * size;
    if (r === 2) {
      const arc: P[] = Array.from({ length: 14 }, (_, j) => {
        const t = (j / 13) * TAU * 0.86,
          h = (0.31 - (0.16 * j) / 13) * size;
        return [
          -0.095 * size + Math.sin(t + 0.8) * h,
          0.24 * size + Math.cos(t + 0.8) * h,
          side * (0.21 + j * 0.016),
        ];
      });
      line(
        g,
        accent,
        [[0, 0.07, 0.095 * a], ...arc],
        [0.097 * size, 0.076 * size, 0.043 * size, 0.005],
        skin,
        9,
        25,
      );
      return;
    }
    for (let i = 0; i < 5; i++) {
      const h = (0.3 + Math.sin(i * 0.68) * 0.22) * size,
        x = (i - 2) * 0.11 * size,
        z = side * (0.22 + i * 0.07);
      line(
        g,
        r === 1 ? body : accent,
        [
          [0, 0.065, 0.09 * a],
          [x * 0.33, 0.22 * size, z * 0.8],
          [x - 0.025, h, z],
          [x + 0.07, h + 0.08, z - 0.04 * a],
        ],
        [0.038 * size, 0.048 * size, 0.035 * size, 0.002],
      );
      if (r === 0) oval(g, accent, [x, h, z], [0.063 * size, 0.13 * size, 0.025 * size]).rotation.z = -0.42;
    }
  }
  function antlers() {
    const torso = joint(root, [0, 0.57, 0], (o, _t, w) => {
      o.position.y = 0.57 + 0.018 * Math.sin(w * 2);
      o.rotation.z = 0.021 * Math.sin(w * 2 + 1);
    });
    oval(torso, body, [0, 0, 0], [0.57, 0.29, 0.225], skin, 24);
    oval(torso, ivory, [0.08, -0.095, 0], [0.41, 0.2, 0.17]);

    const neck = joint(torso, [0.33, 0.096, 0], (o, t, _w, feeding) => {
      o.rotation.z = -feeding * 1.04 + 0.026 * Math.sin(t * 0.92);
    });
    line(
      neck,
      body,
      [
        [-0.06, -0.066, 0],
        [0.16, 0.084, 0],
        [0.25, 0.334, 0],
        [0.28, 0.444, 0],
      ],
      [0.251, 0.177, 0.107, 0.116],
      skin,
      14,
      14,
    );
    const head = joint(neck, [0.285, 0.414, 0], (o, t) => {
      o.rotation.z = -0.14 + 0.09 * Math.sin(t * 1.3) + 0.09 * Math.sin(t * 0.51);
      o.rotation.y = 0.18 * Math.sin(t * 0.74);
    });
    oval(head, body, [0.035, 0.04, 0], [0.213, 0.154, 0.143], skin, 22);
    oval(head, ivory, [0.195, 0, 0], [0.18, 0.081, 0.087]);
    oval(head, black, [0.333, 0.027, 0], [0.055, 0.046, 0.069]);
    eye(head, 0.129, 0.072, 0.113, 0.044);
    for (const a of [-1, 1]) {
      crest(head, a, 1);
      oval(head, body, [-0.1, 0.055, 0.17 * a], [0.123, 0.042, 0.062]).rotation.y = 0.34 * a;
      for (let i = 0; i < 8; i++) {
        oval(
          torso,
          r === 1 ? ivory : accent,
          [0.35 - 0.103 * i, 0.173 + Math.sin(i * 0.41) * 0.08, 0.12 * a],
          [0.102, 0.042, 0.12],
          skin,
          9,
        ).rotation.z = 0.34;
        oval(
          torso,
          light,
          [0.31 - 0.091 * i, 0.079 + 0.049 * Math.cos(i), 0.208 * a],
          [0.015, 0.014, 0.013],
          bright,
          7,
        );
      }
      const n = r === 1 ? 3 : 2;
      for (let k = 0; k < n; k++) {
        const x = 0.33 - (k * 0.675) / (n - 1),
          phase = (a > 0 ? 0 : PI) + k * PI * 0.86,
          dir = k === 0 ? -1 : 1;
        const thigh = joint(root, [x, 0.581, 0.135 * a], (o, _t, w) => {
          o.rotation.z = 0.39 * Math.sin(w + phase);
        });
        line(
          thigh,
          body,
          [
            [0, 0.065, 0],
            [0.025 * dir, -0.104, 0],
            [0.058 * dir, -0.282, 0],
          ],
          [0.112, 0.105, 0.052],
        );
        const shin = joint(thigh, [0.058 * dir, -0.28, 0], (o, _t, w) => {
          o.rotation.z = 0.11 * dir + dir * 0.68 * Math.max(0, Math.cos(w + phase));
        });
        line(
          shin,
          body,
          [
            [0, 0.016, 0],
            [-0.088 * dir, -0.119, 0],
            [-0.051 * dir, -0.26, 0],
          ],
          [0.057, 0.04, 0.031],
        );
        oval(shin, black, [-0.036 * dir, -0.264, 0], [0.067, 0.05, 0.042]);
      }
    }
    const tail = joint(torso, [-0.48, 0.06, 0], (o, t) => {
      o.rotation.y = 0.38 * Math.sin(t * 1.9);
      o.rotation.z = 0.12 * Math.sin(t * 2.7);
    });
    line(
      tail,
      body,
      [
        [0, 0, 0],
        [-0.17, -0.07, 0],
        [-0.33, -0.36, 0],
        [-0.52, -0.411, 0],
      ],
      [0.067, 0.041, 0.035, 0.01],
    );
    for (let i = -1; i <= 1; i++)
      oval(tail, accent, [-0.45, -0.383, 0.04 * i], [0.16, 0.031, 0.038]).rotation.z = 0.38 + i * 0.26;
  }
  function blossom() {
    const height = 1.62;
    line(
      root,
      body,
      [
        [0, -0.12, 0],
        [-0.09, 0.5, 0.05],
        [0.05, 1, 0],
        [0, height, 0],
      ],
      [0.221, 0.082, 0.061, 0.118],
      skin,
      14,
      17,
    );
    for (let k = 0; k < 11; k++) {
      const a = (TAU * k) / 11,
        x = Math.cos(a),
        z = Math.sin(a);
      line(
        root,
        black,
        [
          [0, 0.44, 0],
          [x * 0.21, 0.086, z * 0.21],
          [x * 0.58, -0.035, z * 0.58],
        ],
        [0.042, 0.058, 0.005],
      );
      if (k % 2 === 0)
        line(
          root,
          body,
          [
            [0, 0.42, 0],
            [x * 0.35, 1.05, z * 0.35],
            [x * 0.68, 1.5, z * 0.68],
          ],
          [0.02, 0.051, 0.003],
        );
    }
    for (let i = 0; i < (r === 1 ? 13 : 4); i++) {
      const a = i * 2.4,
        x = i ? Math.cos(a) * 0.35 : 0,
        z = i ? Math.sin(a) * 0.35 : 0;
      const y = i ? 0.91 + 0.35 * Math.sin(a) : height;
      const cap = joint(root, [x, y, z], (o, t) => {
        o.rotation.z = 0.039 * Math.sin(t * 0.92 + a) + x * 0.46;
        o.rotation.y = a;
      });
      const span = i ? 0.24 + 0.1 * rng() : 0.86;
      if (r === 1) {
        const g = add(cap, new T.OctahedronGeometry(1), i % 2 ? light : body);
        g.scale.set(0.185, 0.72, 0.155);
        g.rotation.z = -0.57;
        oval(cap, accent, [0, 0, 0], [0.23, 0.89, 0.16], glass).rotation.z = -0.57;
        continue;
      }
      add(
        cap,
        patch(66, 12, (u, v) => {
          const a = u * TAU,
            l = span * v * (1 + 0.11 * Math.cos(7 * a) + 0.038 * Math.sin(17 * a));
          return [
            Math.cos(a) * l,
            span *
              (0.21 * Math.sin(v * 2) + 0.18 * Math.sin(4 * a) * v * v + 0.035 * Math.cos(32 * a) * v + 0.12 * v),
            Math.sin(a) * l,
          ];
        }),
        accent,
      );
      for (let k = 0; k < 32; k++) {
        const a = (k * TAU) / 32,
          h = span * (1 + 0.11 * Math.cos(7 * a) + 0.038 * Math.sin(17 * a)),
          x = h * Math.cos(a),
          z = h * Math.sin(a);
        line(
          cap,
          k % 4 === 0 ? light : ivory,
          [
            [0, -0.24 * span, 0],
            [0.55 * x, 0.17 * span, 0.55 * z],
            [x, span * (0.437 + 0.18 * Math.sin(4 * a)), z],
          ],
          [0.012, 0.013, 0.002],
          k % 4 === 0 ? bright : skin,
          4,
          5,
        );
      }
    }
  }

  // Rays and aerial hunters have a shared keel, with independently banking fins.
  function ray(royal: boolean) {
    const spine = joint(root, [0, 0, 0], (o, t) => {
      o.rotation.x = 0.12 * Math.sin(t * 0.8);
      o.rotation.z = 0.09 * Math.sin(t * 1.41);
    });
    const w = royal ? 0.51 : 0.23;
    oval(spine, body, [0, 0, 0], [0.76, w * 0.56, w], skin, 26);
    oval(spine, ivory, [0.14, -w * 0.22, 0], [0.54, w * 0.4, w * 0.96]);
    line(
      spine,
      body,
      [
        [0.25, 0, 0],
        [0.66, 0.018, 0],
        [0.86, 0.02, 0],
        [1, 0.018, 0],
      ],
      [0.16, 0.135, 0.093, 0.003],
      skin,
      14,
      14,
    );
    eye(spine, 0.611, 0.054, royal ? 0.31 : 0.147, 0.046);
    for (const a of [-1, 1]) {
      for (let q = 0; q < (royal ? 1 : 2); q++) {
        const fin = joint(spine, [0.19 - q * 0.59, 0.01, a * w * 0.51], (o, t) => {
          o.rotation.x = a * ((royal ? 0.19 : 0.51) * Math.sin(t * (royal ? 1.42 : 4.7) - q * 0.9) - q * 0.26);
        });
        const width = (royal ? 1.26 : 1) - q * 0.32;
        const blade = (u: number, v: number): P => [
          0.51 -
            1.18 * v ** 1.53 +
            (u - 1) * (royal ? 1.23 : 0.82) * (1 - v ** 1.53) * (0.91 + 0.086 * Math.cos(21 * v)),
          0.22 * v ** 3 + 0.113 * Math.sin(u * PI) * Math.sin(v * PI) - 0.07 * v,
          a * v * width,
        ];
        add(fin, patch(11, 28, blade), royal ? body : accent, [0, 0, 0], q ? glass : skin);
        for (let j = 0; j <= 8; j++) {
          const v = (j + 1) / 10;
          line(
            fin,
            j % 3 === 0 ? light : ivory,
            [blade(0.96, v * 0.46), blade(0.58, v * 0.81), blade(0.04, v)],
            [0.014, 0.009, 0.001],
            j % 3 === 0 ? bright : skin,
            4,
            6,
          );
        }
        line(
          fin,
          royal ? accent : light,
          Array.from({ length: 11 }, (_, i) => blade(0.994, i / 10)),
          [0.052, 0.031, 0.003],
          skin,
          8,
          18,
        );
      }
      const threadCount = royal ? 8 : 2;
      for (let i = 0; i < threadCount; i++) {
        const u = i / threadCount;
        const tail = joint(spine, [-0.39 + u * 0.88, -0.08, (0.03 + u * 0.18) * a], (o, t) => {
          o.rotation.y = 0.23 * a * Math.sin(t * 2.15 + u * 5);
          o.rotation.z = 0.186 * Math.cos(t * 2.51 + u * 6);
        });
        const tip: P = royal ? [-0.71 + u * 0.48, -0.89 + u * 0.46, 0.18 * a] : [-1.28 + u * 0.72, 0.19, 0.25 * a];
        line(
          tail,
          i % 2 ? accent : body,
          [[0, 0, 0], [-0.16, tip[1] * 0.17, 0.06 * a], [0.8 * tip[0], tip[1] * 0.93, 0.11 * a], tip],
          [0.047, 0.024, 0.012, 0.001],
        );
        oval(tail, light, tip, [0.019, 0.022, 0.018], bright, 7);
      }
    }
    for (let j = -4; j <= 4; j++) {
      const x = j * 0.131;
      oval(
        spine,
        accent,
        [x, w * 0.51 * (1 - Math.abs(x) * 0.68), 0],
        [0.128, w * 0.19, w * 0.62],
        skin,
        13,
      ).rotation.z = 0.39;
      if (royal) {
        const y = 0.32 + 0.32 * Math.cos(j * 0.61);
        line(
          spine,
          r === 1 ? ivory : leaf,
          [
            [x, 0.12, 0],
            [x - 0.03, 0.29, 0],
            [x - 0.17, y + 0.14, 0],
          ],
          [0.067, 0.064, 0.003],
        );
        if (r === 0) oval(spine, accent, [x - 0.16, y + 0.14, 0], [0.16, 0.054, 0.152]);
      }
    }
  }
  function fan() {
    for (let i = 0; i < 15; i++) {
      const a = i * 2.397,
        h = 0.58 + rng() * 0.87;
      const stalk = joint(root, [0.125 * Math.sin(a), 0, 0.125 * Math.cos(a)], (o, t) => {
        o.rotation.y = a;
        o.rotation.z = -((i / 16) * 0.88 + 0.15) + 0.061 * Math.sin(t * 1.33 + a);
      });
      const mid = (v: number) => 0.194 * v * v;
      add(
        stalk,
        patch(8, 17, (u, v) => [
          mid(v) + 0.051 * Math.sin(u * PI),
          h * v,
          (u - 0.5) * Math.sin(PI * v) ** 0.71 * (0.34 + 0.035 * Math.sin(16 * PI * v)),
        ]),
        r === 2 ? accent : leaf,
      );
      line(
        stalk,
        ivory,
        [
          [0, -0.02, 0],
          [0.048, h * 0.5, 0],
          [0.19, h, 0],
        ],
        [0.02, 0.009, 0.004],
      );
      for (let j = 0; j < 6; j++) {
        const v = 0.37 + j * 0.102;
        oval(
          stalk,
          r === 2 ? light : accent,
          [mid(v) + 0.051, h * v, 0.062 * (j % 2 ? 1 : -1)],
          [0.029, 0.064, 0.027],
          skin,
          8,
        );
      }
      oval(stalk, light, [0.19, h, 0], [0.068, 0.112, 0.061], glass);
      oval(stalk, ivory, [0.198, h, 0.011], [0.024, 0.049, 0.026], bright, 8);
    }
  }
  function crawler() {
    const shell = joint(root, [0, 0.36, 0], (o, _t, w) => {
      o.rotation.x = 0.09 * Math.sin(w);
      o.position.y = 0.36 + 0.018 * Math.sin(w * 2);
    });
    oval(shell, black, [-0.09, 0, 0], [0.59, 0.281, 0.359], skin, 26);
    oval(shell, body, [0.442, -0.035, 0], [0.283, 0.21, 0.23]);
    eye(shell, 0.57, 0.055, 0.16, 0.069);
    for (const a of [-1, 1]) {
      oval(shell, accent, [-0.23, 0.106, 0.134 * a], [0.477, 0.28, 0.266], skin, 26);
      oval(shell, ivory, [0.18, 0.043, 0.125 * a], [0.175, 0.257, 0.231]);
      for (let j = 0; j < 7; j++) {
        const h = j / 7;
        oval(shell, body, [0.062 - h * 0.65, 0.337 - h * h * 0.135, 0.203 * a], [0.053, 0.046, 0.048]);
        oval(shell, light, [0.073 - h * 0.658, 0.354 - h * h * 0.135, 0.215 * a], [0.022, 0.03, 0.021], bright);
      }
      for (let j = -1; j < 2; j++) {
        const phase = j * PI + (a > 0 ? 0 : PI),
          k = j * 0.21;
        const leg = joint(shell, [j * 0.294, -0.09, 0.206 * a], (o, _t, w) => {
          o.rotation.y = a * 0.38 * Math.sin(w + phase);
          o.rotation.x = -a * 0.37 * Math.max(0, Math.cos(w + phase));
        });
        line(
          leg,
          body,
          [
            [0, 0, 0],
            [k * 0.82, 0.156, 0.295 * a],
            [k, -0.23, 0.49 * a],
            [k + 0.046, -0.279, 0.551 * a],
          ],
          [0.069, 0.046, 0.024, 0.004],
        );
        oval(leg, accent, [k * 0.82, 0.149, 0.298 * a], [0.061, 0.053, 0.055]);
      }
      const feel = joint(shell, [0.585, 0.082, 0.107 * a], (o, t) => {
        o.rotation.z = 0.21 * Math.sin(t * 3 + a);
        o.rotation.y = 0.28 * Math.cos(t * 3.54);
      });
      line(
        feel,
        body,
        [
          [0, 0, 0],
          [0.164, 0.294, 0.033 * a],
          [0.481, 0.345, 0.141 * a],
        ],
        [0.022, 0.012, 0.006],
      );
      oval(feel, light, [0.481, 0.345, 0.141 * a], [0.041, 0.039, 0.037], bright);
      line(
        shell,
        ivory,
        [
          [0.605, -0.06, 0.108 * a],
          [0.779, -0.092, 0.166 * a],
          [0.92, -0.106, 0.084 * a],
        ],
        [0.065, 0.033, 0.004],
      );
    }
  }
  function moth() {
    oval(root, black, [0, 0, 0], [0.48, 0.104, 0.097]);
    oval(root, accent, [0.318, 0.023, 0], [0.159, 0.153, 0.151]);
    eye(root, 0.387, 0.058, 0.099, 0.063);
    for (const a of [-1, 1]) {
      line(
        root,
        body,
        [
          [0.33, 0.102, 0.016 * a],
          [0.541, 0.277, 0.064 * a],
          [0.686, 0.281, 0.234 * a],
        ],
        [0.016, 0.009, 0.004],
      );
      for (let i = 0; i < 2; i++) {
        const wing = joint(root, [0.12 - 0.29 * i, 0.028, 0.034 * a], (o, t) => {
          o.rotation.x = a * (-0.43 + 0.638 * Math.cos(6.7 * t - i * 0.4));
        });
        const shape = (u: number, v: number): P => [
          (0.63 - 0.91 * i) * v +
            (u - 0.5) * Math.pow(Math.sin(v * PI), 0.55) * (0.64 + 0.32 * v) * (0.89 + 0.11 * Math.cos(24 * v)),
          Math.sin(PI * u) * 0.063 + v * v * 0.158,
          a * (1.12 - 0.28 * i) * v,
        ];
        add(wing, patch(12, 26, shape), i ? body : accent);
        for (let k = 1; k <= 8; k++) {
          const u = k / 9;
          line(
            wing,
            ivory,
            Array.from({ length: 7 }, (_, j) => shape(u, 0.08 + j * 0.151)),
            [0.011, 0.005, 0.002],
            skin,
            4,
            7,
          );
        }
        const [x, y, z] = shape(0.52, 0.7);
        for (let j = 0; j < 3; j++) {
          const d = 0.157 - 0.048 * j;
          oval(wing, [black, leaf, light][j]!, [x, y + j * 0.009, z], [d, 0.021, d], j === 2 ? bright : skin);
        }
        if (i)
          line(
            wing,
            accent,
            [shape(0.5, 0.91), [-0.37, 0, 0.98 * a], [-0.77, -0.27, 1.08 * a]],
            [0.066, 0.022, 0.002],
          );
      }
    }
  }
  function shell() {
    const beast = joint(root, [0, 0.14, 0], (o, _t, w) => {
      o.scale.x = 0.98 + 0.062 * Math.cos(w * 0.34);
    });
    oval(beast, body, [0, 0, 0], [0.84, 0.182, 0.266]);
    oval(beast, ivory, [0, -0.06, 0], [0.798, 0.105, 0.262]);
    line(
      beast,
      body,
      [
        [0.29, 0.062, 0],
        [0.58, 0.121, 0],
        [0.66, 0.365, 0],
      ],
      [0.224, 0.181, 0.143],
    );
    oval(beast, accent, [-0.087, 0.45, 0], [0.481, 0.5, 0.37], skin, 26);
    for (const a of [-1, 1]) {
      const spiral = Array.from({ length: 56 }, (_, i): P => {
        const t = i * 0.211,
          h = 0.493 - i * 0.0086;
        return [-0.094 + h * Math.cos(t), 0.45 + h * Math.sin(t), a * (0.07 + 0.316 * Math.sin((i / 41) * 1.57))];
      });
      line(beast, ivory, spiral, [0.115, 0.09, 0.04, 0.018], skin, 9, 55);
      for (const [x, y, z] of spiral.filter((_, i) => i % 2 === 0))
        oval(beast, light, [x, y, z + a * 0.074], [0.025, 0.023, 0.022], bright, 8);
      const feel = joint(beast, [0.66, 0.38, 0.081 * a], (o, t) => {
        o.rotation.z = 0.18 * Math.cos(t * 2.26 + a);
        o.rotation.y = 0.23 * Math.cos(t * 1.8);
      });
      line(
        feel,
        body,
        [
          [0, 0, 0],
          [0.032, 0.178, 0.038 * a],
          [0.213, 0.352, 0.151 * a],
        ],
        [0.053, 0.029, 0.03],
      );
      oval(feel, accent, [0.213, 0.352, 0.151 * a], [0.084, 0.089, 0.078]);
      oval(feel, black, [0.259, 0.373, 0.177 * a], [0.065, 0.062, 0.059]);
      oval(feel, light, [0.286, 0.39, 0.218 * a], [0.023, 0.022, 0.019], bright);
    }
  }

  function star() {
    const disc = joint(root, [0, 0, 0], (o, t) => {
      o.rotation.x = 0.171 * Math.cos(t * 1.53);
      o.rotation.y = 0.22 * Math.sin(t * 0.6);
      o.rotation.z = t * 0.18;
    });
    oval(disc, body, [0, 0, 0], [0.463, 0.463, 0.23], glass, 32);
    oval(disc, accent, [0, 0, 0], [0.271, 0.271, 0.22], skin, 26);
    const spokes = [18, 12, 24][r]!;
    for (let j = 0; j < spokes; j++) {
      const a = (j * TAU) / spokes,
        x = Math.cos(a),
        y = Math.sin(a);
      const z = 0.127 * Math.sin(a * 3);
      oval(disc, leaf, [0.49 * x, 0.49 * y, z], [0.291, 0.073, 0.078], glass).rotation.z = a;
      line(
        disc,
        ivory,
        [
          [0.15 * x, 0.15 * y, 0.145],
          [0.45 * x, 0.45 * y, z],
          [0.826 * x, 0.826 * y, z + 0.065],
        ],
        [0.031, 0.017, 0.007],
      );
      oval(disc, light, [0.709 * x, 0.709 * y, z + 0.017], [0.038, 0.036, 0.036], bright, 8);
      oval(disc, light, [0.156 * x, 0.156 * y, 0.191], [0.022, 0.022, 0.028], bright, 8);
    }
  }
  function pod() {
    const sack = joint(root, [0, 0, 0], (o, t) => {
      o.rotation.x = t * 0.53;
      o.rotation.z = 0.31 * Math.sin(t * 0.92);
      o.scale.x = 1 + 0.1 * Math.sin(t * 2.83);
    });
    oval(sack, body, [0, 0, 0], [0.786, 0.462, 0.428], glass, 32);
    oval(sack, accent, [0.23, 0, 0], [0.232, 0.24, 0.254]);
    for (let j = 0; j < 38; j++) {
      const x = rng() * 0.91 - 0.51,
        a = rng() * TAU,
        r = 0.19 + rng() * 0.13,
        k = 0.026 + rng() * 0.05;
      oval(sack, j % 6 ? leaf : light, [x, r * Math.sin(a), r * Math.cos(a)], [k, k, k], j % 6 ? skin : bright, 9);
    }
    for (let n = 0; n < 6; n++) {
      const k = n / 6,
        a = k * TAU;
      const cilia = joint(sack, [0, 0, 0], (o, t) => {
        o.rotation.x = 0.103 * Math.cos(t * 4.162 + a * 2);
      });
      for (let j = 0; j < 19; j++) {
        const b = 0.12 + (j / 19) * 2.98,
          x = 0.756 * Math.cos(b),
          z = 0.411 * Math.sin(b) * Math.cos(a),
          y = 0.446 * Math.sin(b) * Math.sin(a);
        line(
          cilia,
          j % 2 ? ivory : light,
          [
            [x, y, z],
            [x * 1.13 - 0.046, y * 1.25, z * 1.25],
            [x * 1.22 - 0.166, y * 1.34, z * 1.34],
          ],
          [0.011, 0.008, 0.001],
          skin,
          4,
          4,
        );
      }
    }
  }
  function eel() {
    let part = root;
    for (let i = 0; i < 17; i++) {
      const u = i / 16,
        w = 0.042 + 0.19 * (1 - u) ** 0.64;
      part = joint(part, [i ? -0.112 : 0.801, 0, 0], (o, t) => {
        o.rotation.z = (i ? 0.149 : 0.08) * Math.sin(t * 4.73 - i * 0.58);
        o.rotation.y = 0.11 * Math.cos(t * 3.1 - i * 0.52);
      });
      oval(part, i % 2 ? body : accent, [0, 0, 0], [w * 0.67 + 0.055, w, w * 0.84], skin, 15);
      oval(part, light, [0, 0, 0.81 * w], [0.027, 0.049, 0.021], bright, 8);
      if (!i) {
        eye(part, 0.038, 0.061, 0.16, 0.051);
        line(
          part,
          ivory,
          [
            [0.047, 0, 0],
            [0.246, -0.05, 0],
            [0.437, -0.021, 0],
          ],
          [0.126, 0.04, 0.003],
        );
      }
      if (i % 2) {
        for (const a of [-1, 1])
          oval(part, leaf, [-w, w * 0.86 * a, 0], [w * 0.38, w, 0.027], glass).rotation.z = a * 0.85;
      }
    }
  }
  function jelly() {
    const bell = joint(root, [0, 0.14, 0], (o, t) => {
      o.scale.x = o.scale.z = 0.91 + 0.115 * Math.sin(t * 2.973);
      o.scale.y = 1 + 0.146 * Math.cos(t * 2.973);
    });
    add(
      bell,
      patch(66, 22, (u, v) => {
        const a = u * TAU,
          h = 0.639 * Math.sin(v * 1.933) * (1 + 0.051 * Math.sin(a * 13));
        return [h * Math.cos(a), 0.62 * Math.cos(v * 1.933) + 0.059 * v * v * Math.sin(13 * a), h * Math.sin(a)];
      }),
      body,
      [0, 0, 0],
      glass,
    );
    oval(bell, accent, [0, 0.1, 0], [0.334, 0.35, 0.321]);
    for (let i = 0; i < 13; i++) {
      const a = (i / 13) * TAU,
        x = Math.cos(a),
        z = Math.sin(a);
      line(
        bell,
        ivory,
        [
          [0, 0.608, 0],
          [0.44 * x, 0.452, 0.44 * z],
          [0.588 * x, 0.21, 0.588 * z],
          [0.588 * x, -0.218, 0.588 * z],
        ],
        [0.005, 0.014, 0.026, 0.008],
      );
      const h = 0.684 + rng() * 0.76;
      const arm = joint(bell, [x * 0.444, -0.079, z * 0.444], (o, t) => {
        o.rotation.z = 0.25 * Math.sin(a * 3 + t * 2.9);
        o.rotation.x = 0.24 * Math.cos(a * 2 + t * 1.56);
      });
      const cord = Array.from({ length: 16 }, (_, k): P => [
        0.076 * Math.cos(a + k * 0.75),
        (-h * k) / 15,
        0.085 * Math.sin(a + k * 0.75),
      ]);
      line(arm, i % 2 ? body : accent, cord, [0.038, 0.022, 0.004], skin, 5, 21);
      for (const p of cord.filter((_q, j) => j % 4 === 0)) oval(arm, light, p, [0.026, 0.028, 0.026], bright, 8);
    }
  }
  function helix() {
    const coil = joint(root, [0, 0, 0], (o, t) => {
      o.rotation.x = t * 0.61;
      o.rotation.z = 1.05 + Math.sin(t * 0.92) * 0.27;
      o.rotation.y = 0.23 * Math.cos(t);
    });
    for (let j = 0; j < (r === 1 ? 2 : 1); j++) {
      const strand = Array.from({ length: 44 }, (_, i): P => {
        const u = i / 43;
        const a = u * TAU * (r === 2 ? 1.31 : 1.88) + PI * j,
          h = r === 0 ? 0.12 + 0.61 * u : 0.42;
        return r === 0
          ? [Math.sin(a) * h, Math.cos(a) * h, (u - 0.5) * 0.51]
          : [(u - 0.5) * 1.6, h * Math.cos(a), h * Math.sin(a)];
      });
      line(coil, light, strand, [0.016, 0.031, 0.023], bright, 5, 55);
      for (const [k, p] of strand.entries()) {
        const v = k / 43;
        const h = (r === 0 ? 0.025 + 0.112 * v : r === 2 ? 0.154 : 0.087) * (0.95 + 0.22 * Math.sin(v * PI));
        oval(coil, r === 1 ? ivory : r === 2 ? accent : leaf, p, [h, h, h], glass, 10);
        oval(coil, r === 1 ? body : r === 2 ? accent : leaf, p, [h * 0.64, h * 0.64, h * 0.64], skin, 8);
        if (j && k % 3 === 0)
          line(coil, accent, [p, [p[0], 0, 0], [p[0], -p[1], -p[2]]], [0.023, 0.013, 0.023], skin, 4, 4);
      }
    }
  }
  function brush() {
    const shell = joint(root, [0, 0, 0], (o, t) => {
      o.rotation.x = t * 0.42;
      o.rotation.z = 0.38 * Math.cos(t * 1.86);
    });
    const center = (x: number) => 0.21 * x * x + 0.06 * x;
    const width = (v: number) => 0.42 * (1 - v * 0.4) * Math.sin(PI * v) ** 0.5;
    add(
      shell,
      patch(27, 25, (u, v) => {
        const x = v * 1.31 - 0.7;
        return [x, center(x) + Math.cos(u * TAU) * width(v), Math.sin(u * TAU) * width(v)];
      }),
      r === 0 ? accent : r === 1 ? '#de8dde' : '#f33335',
      [0, 0, 0],
      glass,
    );
    for (let i = 0; i < 32; i++) {
      const u = rng() * 0.76 + 0.12,
        x = u * 1.31 - 0.7,
        y = width(u) * rng() * 0.74,
        k = 0.035 + 0.071 * rng();
      oval(
        shell,
        i % 6 === 0 ? ivory : leaf,
        [x, center(x) + Math.cos(i) * y, Math.sin(i) * y],
        [k * 1.52, k * 0.61, k * 0.8],
        i % 6 === 0 ? bright : skin,
        9,
      ).rotation.z = rng();
    }
    for (let k = 0; k < 4; k++) {
      const tuft = joint(shell, [0.463, 0.116, 0], (o, t) => {
        o.rotation.z = 0.12 * Math.sin(t * 7.85 + k);
        o.rotation.y = 0.11 * Math.cos(t * 7.85 + k);
      });
      for (let i = 0; i < 9; i++) {
        const a = ((i * 4 + k) * TAU) / 36;
        const x = Math.sin(a),
          z = Math.cos(a);
        const tip: P = [0.489 + 0.088 * Math.sin(i), x * 0.396, z * 0.396];
        line(
          tuft,
          r === 2 ? accent : ivory,
          [[0, x * 0.112, z * 0.112], [0.18, x * 0.214, z * 0.214], tip],
          [0.017, 0.009, 0.006],
          skin,
          5,
          6,
        );
        oval(tuft, light, tip, [0.019, 0.021, 0.021], bright, 7);
      }
    }
  }
  function spike() {
    const core = joint(root, [0, 0, 0], (o, t) => {
      o.rotation.z = 0.17 * Math.sin(t * 1.41);
      o.rotation.x = t * 1.94;
    });
    for (let i = 0; i < 6; i++) {
      const x = i * 0.174 - 0.36,
        h = 0.071 + 0.157 * Math.sin(0.63 + i * 0.45);
      oval(core, r === 2 ? accent : body, [x, 0, 0], [0.212, h, h], skin, 18);
      oval(core, light, [x, 0, 0], [0.23, h + 0.026, h + 0.026], glass);
      for (let n = 0; n < 6; n++) {
        const a = (n * TAU) / 6 + i * 0.231;
        const v = Math.cos(a),
          u = Math.sin(a);
        line(
          core,
          ivory,
          [
            [x, v * h * 0.78, u * h * 0.78],
            [x - 0.038, v * h * 1.06, u * h * 1.06],
            [x - 0.149, v * (h + 0.139), u * (h + 0.139)],
          ],
          [0.036, 0.025, 0.002],
          skin,
          5,
          5,
        );
      }
    }
    line(
      core,
      light,
      [
        [0.424, 0, 0],
        [0.669, 0, 0],
        [1.021, 0, 0],
      ],
      [0.117, 0.049, 0.001],
    );
    for (const a of [-1, 1]) {
      let prev = core;
      for (let i = 0; i < 6; i++) {
        const tail = joint(prev, [i ? -0.156 : -0.461, i ? 0 : 0.092 * a, 0], (o, t) => {
          o.rotation.z = a * (0.27 * Math.sin(t * 4.38 - i * 1.04) + (!i ? -0.29 : 0.04));
          o.rotation.y = 0.19 * Math.cos(t * 3.1 - i * 0.61);
        });
        line(
          tail,
          r === 2 ? black : leaf,
          [
            [0.01, 0, 0],
            [-0.086, 0, 0],
            [-0.161, 0, 0],
          ],
          [0.022, 0.019, 0.016],
          skin,
          6,
          3,
        );
        oval(tail, light, [-0.096, 0, 0], [0.021, 0.021, 0.018], bright, 7);
        prev = tail;
      }
    }
  }
  function cage() {
    const core = joint(root, [0, 0, 0], (o, t) => {
      o.scale.setScalar(0.91 + 0.14 * Math.sin(t * 3.04));
      o.rotation.y = t * 0.66;
    });
    oval(core, accent, [0, 0, 0], [0.352, 0.351, 0.352], glass, 24);
    oval(core, light, [0, 0, 0], [0.244, 0.238, 0.244], bright, 18);
    for (let j = 0; j < 20; j++) {
      const a = j * 2.39,
        b = Math.acos(1 - (2 * j + 1) / 20);
      const x = Math.sin(b) * Math.cos(a),
        z = Math.sin(b) * Math.sin(a),
        y = Math.cos(b);
      const tip: P = [0.674 * x, 0.674 * y, 0.674 * z];
      line(
        core,
        r === 2 ? accent : ivory,
        [[0, 0, 0], [0.36 * x - 0.05, 0.36 * y + 0.043, 0.36 * z], tip],
        [0.034, 0.017, 0.002],
        skin,
        5,
        8,
      );
    }
    const hull = joint(root, [0, 0, 0], (o, t) => {
      o.rotation.set(0.13 * t, -0.267 * t, 0.154 * t);
    });
    const scaffold = r === 1 ? new T.DodecahedronGeometry(0.769, 1) : new T.IcosahedronGeometry(0.769, 1);
    const edges = new T.EdgesGeometry(scaffold);
    const points = edges.getAttribute('position');
    for (let k = 0; k < points.count; k += 2) {
      const x = new V().fromBufferAttribute(points, k),
        y = new V().fromBufferAttribute(points, k + 1);
      const m = x
        .clone()
        .lerp(y, 0.5)
        .multiplyScalar(r === 2 ? 0.91 : 1.02);
      line(
        hull,
        r === 1 ? ivory : r === 0 ? leaf : accent,
        [x.toArray(), m.toArray(), y.toArray()],
        [0.017, 0.011, 0.017],
        skin,
        5,
        4,
      );
      if (k % 4 === 0) oval(hull, light, x.toArray(), [0.036, 0.036, 0.036], bright, 7);
    }
    oval(hull, body, [0, 0, 0], [0.741, 0.741, 0.741], glass, 28);
    scaffold.dispose();
    edges.dispose();
  }
  // The three apparitions face the observer. Their faces share a bilateral
  // structure, but their crests, number of eyes and movement are different.
  function apparition() {
    const gold = '#f5cb78',
      fire = '#fff5ba';
    const hide = r === 0 ? '#eadfc5' : r === 1 ? '#698db0' : '#372a36';
    const head = joint(root, [0, 0, 0], (o, t) => {
      o.rotation.x = 0.062 * Math.cos(t * 0.68);
      o.rotation.y = 0.17 * Math.sin(t * 0.51);
    });
    const halo = joint(root, [0, 0.27, -0.32], (o, t) => {
      o.rotation.z = t * 0.062;
    });
    for (const radius of [1.32, 1.43]) {
      add(halo, new T.TorusGeometry(radius, 0.009, 5, 120), radius > 1.4 ? gold : fire, [0, 0, 0], bright);
    }
    for (let j = 0; j < 64; j++) {
      const a = (j * TAU) / 64,
        h = j % 4 ? 0.04 : 0.09;
      oval(halo, light, [1.36 * Math.cos(a), 1.36 * Math.sin(a), 0], [h, 0.009, 0.009], bright, 7).rotation.z = a;
    }
    oval(head, hide, [0, 0.08, 0], [0.664, 0.785, 0.665], skin, 34);
    if (r !== 1) {
      line(
        head,
        hide,
        [
          [0, 0.331, 0.056],
          [0, -0.14, 0.28],
          [0, -0.53, 0.59],
          [0, -0.739, 0.81],
        ],
        [0.469, 0.49, 0.332, 0.216],
        skin,
        21,
        21,
      );
      oval(head, black, [0, -0.737, 0.852], [0.228, 0.154, 0.181]);
    }
    for (const a of [-1, 1]) {
      for (let i = 0; i < [2, 3, 1][r]!; i++) {
        const x = a * (0.317 + 0.114 * i),
          y = 0.118 + (r === 1 ? 0.152 : -0.17) * i,
          z = 0.599 - 0.068 * i;
        oval(head, black, [x, y, z], [0.166, 0.104, 0.074]).rotation.z = 0.39 * a;
        oval(head, light, [x, y, z + 0.046], [0.121, 0.064, 0.056], bright).rotation.z = 0.39 * a;
        oval(head, fire, [x, y, z + 0.091], [0.037, 0.044, 0.023], bright);
        oval(head, black, [x, y, z + 0.115], [0.014, 0.042, 0.012]);
        line(
          head,
          gold,
          [
            [x - 0.165 * a, y - 0.02, z + 0.078],
            [x, y + 0.089, z + 0.085],
            [x + 0.276 * a, y + 0.254, z - 0.04],
          ],
          [0.019, 0.044, 0.003],
        );
      }
      for (let j = 0; j < 8; j++) {
        const h = 0.462 - j * 0.119;
        line(
          head,
          r === 2 ? accent : gold,
          [
            [0, h, 0.687],
            [0.172 * a, h + 0.088, 0.677],
            [0.449 * a, h + 0.45, 0.41],
          ],
          [0.015, 0.019, 0.001],
        );
      }
      if (r === 0) {
        const bough: P[] = [
          [a * 0.33, 0.499, 0.033],
          [a * 0.717, 0.804, 0],
          [a * 1.52, 1.05, -0.067],
          [a * 2.08, 1.784, -0.082],
          [a * 1.96, 2.117, 0],
        ];
        line(head, hide, bough, [0.196, 0.158, 0.092, 0.057, 0.003], skin, 12, 26);
        for (let j = 0; j < 11; j++) {
          const u = 0.06 + 0.076 * j;
          const q = new T.CatmullRomCurve3(bough.map((p) => new V(...p))).getPoint(u);
          const tip = q.clone().add(new V(a * (rng() - 0.3), 0.31 + 0.563 * rng(), 0.13 * rng()));
          const bend = q
            .clone()
            .lerp(tip, 0.5)
            .add(new V(-a * 0.16, 0, 0.048));
          line(head, j % 3 ? hide : gold, [q.toArray(), bend.toArray(), tip.toArray()], [0.068, 0.048, 0.002]);
          for (let l = 0; l < 3; l++) {
            const p = bend.clone().lerp(tip, l * 0.39);
            oval(head, l === 2 ? ivory : leaf, p.toArray(), [0.13, 0.047, 0.069], skin, 8).rotation.z =
              a * (l * 0.78 - 0.23);
          }
        }
      }
      if (r === 2) {
        const horn = Array.from({ length: 39 }, (_, i): P => {
          const v = i / 38,
            h = 0.79 - 0.38 * v,
            b = v * 4.86 + 1.93;
          return [a * (1.34 + 0.109 * v + h * Math.cos(b)), 0.112 + h * Math.sin(b), 0.058 + v * 0.49];
        });
        const arc: P[] = [[0.403 * a, 0.366, 0.022], ...horn];
        line(head, hide, arc, [0.33, 0.293, 0.165, 0.029, 0.002], skin, 15, 51);
        for (let i = 1; i < 34; i += 2) {
          const q = horn[i]!,
            b = (i / 38) * 4.86 + 1.93;
          const h = 0.317 * (1 - i / 39);
          const ridges = Array.from({ length: 17 }, (_, j): P => {
            const c = (j / 16) * TAU;
            return [
              q[0] + a * Math.cos(b) * Math.cos(c) * h,
              q[1] + Math.sin(b) * Math.cos(c) * h,
              q[2] + Math.sin(c) * h,
            ];
          });
          line(
            head,
            i % 4 === 1 ? accent : black,
            ridges,
            [0.017, 0.023, 0.016],
            i % 4 === 1 ? bright : skin,
            5,
            16,
          );
        }
        for (let j = 0; j < 8; j++) {
          const x = a * (0.084 + j * 0.062),
            y = 0.72 + 0.47 * Math.cos(j * 0.92);
          line(
            head,
            gold,
            [
              [0.14 * a, 0.18, 0.61],
              [x, 0.53, 0.49],
              [x * 1.53, y + 0.22, 0.24],
            ],
            [0.057, 0.069, 0.002],
          );
          oval(head, light, [x * 1.53, y + 0.22, 0.24], [0.021, 0.067, 0.024], bright);
        }
      }
      if (r === 1) {
        for (let j = 0; j < 5; j++) {
          const v = j / 5;
          const side = joint(head, [a * (0.09 + 0.107 * j), -0.126, 0.522 - j * 0.064], (o, t) => {
            o.rotation.z = 0.174 * a * Math.cos(t * 1.67 + j * 1.48);
            o.rotation.x = 0.12 * Math.sin(t * 1.45 + j);
          });
          const cord = Array.from({ length: 13 }, (_, i): P => {
            const u = i / 12;
            return [
              a * ((0.41 + v) * u + 0.17 * Math.sin(6 * u)),
              (-1.91 + v * 1.36) * u,
              0.43 * Math.sin(u * PI * 1.5),
            ];
          });
          line(side, body, cord, [0.137, 0.128, 0.081, 0.017, 0.001], skin, 10, 26);
          for (let i = 1; i < 10; i++) {
            const v = cord[i]!,
              k = 0.038 * (1 - i * 0.053);
            oval(side, light, [v[0], v[1], v[2] + k * 2.94], [k, k, 0.021], bright, 8);
          }
        }
      }
      for (let j = 0; j < 15; j++) {
        const u = j / 14,
          x = 0.39 + u * 0.44,
          k = 0.42 + u * 0.52;
        const ribbon = joint(head, [x * a, 0.312 - u * 0.57, -0.153], (o, t) => {
          o.rotation.z = 0.098 * Math.cos(t * 1.21 + j * 0.31) * a;
        });
        line(
          ribbon,
          r === 0 ? (j % 3 ? body : leaf) : r === 1 ? accent : hide,
          [
            [0, 0, 0],
            [0.18 * a, -0.35, 0],
            [a * (0.52 - u * 0.32), -1.11 * k, 0.12],
            [a * (0.6 - u * 0.46), -2.37 * k, -0.23],
          ],
          [0.101, 0.113, 0.048, 0.001],
        );
        if (j % 3 === 0)
          line(
            ribbon,
            r === 1 ? light : gold,
            [
              [0, 0.04, 0.06],
              [0.24 * a, -0.43, 0.123],
              [a * (0.65 - u * 0.45), -2.15 * k, -0.08],
            ],
            [0.014, 0.011, 0.002],
            bright,
            4,
          );
      }
    }
    if (r === 1) {
      const spiral = Array.from({ length: 75 }, (_, n): P => {
        const a = 0.179 * n,
          h = 1.037 - 0.0135 * n;
        return [h * Math.cos(a), 0.73 + h * Math.sin(a), 0.075 + (0.49 * n) / 75];
      });
      line(head, ivory, spiral, [0.211, 0.159, 0.114, 0.071, 0.036], skin, 12, 87);
      for (const [x, y, z] of spiral.filter((_, k) => k % 2 === 0))
        oval(head, light, [x, y, z + 0.115], [0.047, 0.048, 0.021], bright, 8);
    }
  }
  const form = [
    blossom,
    antlers,
    () => ray(false),
    () => ray(true),
    fan,
    crawler,
    moth,
    shell,
    star,
    pod,
    eel,
    jelly,
    helix,
    brush,
    spike,
    cage,
    apparition,
  ][s.local]!;
  form();
  bake(root);
  return () => {
    const group = root.clone();
    const bones = motions.map((_fn, i) => group.getObjectByName('move' + i)!);
    return {
      group,
      pose: (t: number, walk: number, feeding = 0) => motions.forEach((f, i) => f(bones[i]!, t, walk, feeding)),
    };
  };
}
export type Model = ReturnType<ReturnType<typeof design>>;
