import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { TAU, PI, V, stamp, texture, random, mix } from './material';
import { simplify } from './detail';
import { articulated } from './hinges';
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
  const normals = geo.attributes.normal!;
  const n = new V();
  for (let i = 0; i < normals.count; i++) {
    n.fromBufferAttribute(normals, i);
    if (n.lengthSq() < 0.001) {
      const fallback = i <= cols ? i + cols + 1 : i - cols - 1;
      n.fromBufferAttribute(normals, fallback);
      if (n.lengthSq() < 0.001) n.set(0, 1, 0);
      normals.setXYZ(i, n.x, n.y, n.z);
    }
  }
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
// Fit each knee to two fixed lengths and the sampled footfall. A lateral
// pole keeps the knee outside the body, even on a steep riverbank.
function footSolver(hip: T.Object3D) {
  const [index, side] = hip.userData.leg as [number, number];
  const knee = hip.children.find((o) => o instanceof T.Group)!;
  const foot = knee.children.find((o) => o instanceof T.Group)!;
  const fore = index === 2 ? 1 : index === 0 ? -1 : 0.32;
  const phase = index * PI + (side === 1 ? PI : 0);
  const a = 0.478,
    b = 0.684;
  const down = new V(0, -1, 0),
    d = new V(),
    pole = new V(),
    joint = new V(),
    shin = new V();
  const inv = new T.Quaternion();
  return (cycle: number, amount: number, surface: (x: number, z: number) => number) => {
    const step = cycle + phase;
    const swing = amount * Math.max(0, Math.sin(step));
    const dx = 0.258 * fore - 0.179 * amount * Math.cos(step),
      dz = side * (0.379 - 0.042 * swing);
    const y = surface(hip.position.x + dx, hip.position.z + dz) + 0.053 + 0.149 * swing;
    d.set(dx, y - hip.position.y, dz);
    const length = T.MathUtils.clamp(d.length(), b - a + 0.003, a + b - 0.002);
    d.normalize();
    const along = (length * length + a * a - b * b) / (2 * length);
    pole
      .set(fore * 0.676, 0.194, side)
      .addScaledVector(d, -pole.dot(d))
      .normalize();
    joint
      .copy(d)
      .multiplyScalar(along)
      .addScaledVector(pole, Math.sqrt(Math.max(0, a * a - along * along)));
    shin.copy(d).multiplyScalar(length).sub(joint).normalize();
    hip.quaternion.setFromUnitVectors(down, joint.normalize());
    inv.copy(hip.quaternion).invert();
    knee.quaternion.setFromUnitVectors(down, shin.applyQuaternion(inv));
    foot.quaternion.copy(knee.quaternion).invert().multiply(inv);
  };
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
  // The organisms on the skin have pigment cells under a wet outer lens.
  // Leave the large-scale beacons legible over longer distances.
  const bright =
    s.layer === 1
      ? new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide })
      : new T.MeshStandardMaterial({
          vertexColors: true,
          side: T.DoubleSide,
          roughness: 0.245,
          metalness: 0.26,
          bumpMap: texture('velvet'),
          bumpScale: 0.00125,
        });
  if (s.layer > 1)
    bright.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
       float facing=abs(dot(normal,normalize(vViewPosition)));
       float cell=texture2D(bumpMap,vBumpMapUv).g;
       outgoingLight*=.36+.19*facing;
       outgoingLight+=diffuseColor.rgb*(.138+.64*facing*facing+cell*.97);
       #include <opaque_fragment>
     `,
      );
    };
  const glass = new T.MeshPhysicalMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    roughness: 0.12,
    bumpMap: texture('mantle'),
    bumpScale: 0.0018,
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
    float shellEdge=pow(max(0.,1.0-abs(dot(normal,normalize(vViewPosition)))),2.4);
    outgoingLight+=shellEdge*(vec3(.32)+diffuseColor.rgb);
    float caustic=texture2D(bumpMap,vBumpMapUv).g;
    outgoingLight+=vec3(.09,.31,.38)*caustic;
    diffuseColor.a=clamp(.084+.51*shellEdge+caustic*.26,.08,.75);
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
  const pearl = texture('chitin'),
    flare = texture('mantle');
  const shellMaterial = new T.MeshStandardMaterial({
    map: pearl,
    bumpMap: pearl,
    bumpScale: 0.013,
    emissiveMap: pearl,
    emissive: 0x9feef4,
    emissiveIntensity: 0.42,
    roughness: 0.34,
    metalness: 0.27,
    side: T.DoubleSide,
  });
  const sail = new T.MeshStandardMaterial({
    map: flare,
    bumpMap: flare,
    bumpScale: 0.006,
    emissiveMap: flare,
    emissive: 0xffe6b9,
    emissiveIntensity: 0.39,
    roughness: 0.38,
    side: T.DoubleSide,
  });
  const moonlight = ['#8afaff', '#d6ffff', '#ffad58'][r]!;
  const ash = ['#6c939a', '#e4d7fa', '#bb7757'][r]!;
  const dark = ['#12283a', '#2c536f', '#3a1824'][r]!;
  // Reuse the microstructure, with a different pigment response in each biome.
  for (const [m, isWing] of [
    [shellMaterial, false],
    [sail, true],
  ] as const) {
    const shift = isWing
      ? r === 1
        ? 'vec3(lum*.49,lum*1.17,lum*1.93)'
        : r === 2
          ? 'texel.rgb*vec3(1.,.51,.18)'
          : 'texel.rgb'
      : r === 2
        ? 'vec3(lum*1.2,lum*.4,lum*.23)'
        : r === 1
          ? 'vec3(lum*.68,lum*1.47,lum*2.08)'
          : 'texel.rgb';
    m.customProgramCacheKey = () => shift;
    m.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
        vec4 texel=texture2D(map,vMapUv);
        float lum=dot(texel.rgb,vec3(.21,.72,.07));
        vec3 pigment=${shift};
        diffuseColor.rgb*=pigment*.97+vec3(.02);
      `,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `
        totalEmissiveRadiance*=pigment*1.33;
      `,
        );
    };
  }
  function eye(g: T.Group, x: number, y: number, z: number, k: number) {
    for (const a of [-1, 1])
      for (let i = 0; i < 3; i++) {
        const n = k * (1 - i * 0.173);
        const ox = x - i * 0.94 * k,
          oy = y + i * 0.63 * k;
        oval(g, dark, [ox, oy, z * a], [n * 1.28, n * 0.79, n * 0.63], skin, 11).rotation.z = -0.42;
        oval(
          g,
          moonlight,
          [ox + 0.11 * n, oy, z * a + n * 0.39 * a],
          [n * 0.821, n * 0.42, n * 0.42],
          bright,
          9,
        ).rotation.z = -0.42;
        oval(
          g,
          '#091625',
          [ox + 0.15 * n, oy, z * a + n * 0.76 * a],
          [n * 0.54, n * 0.347, n * 0.2],
          skin,
          9,
        ).rotation.z = -0.46;
      }
  }
  // An axial body of varying elliptical sections. The two sides of the belly
  // meet on a reinforced ridge, with branchial slits behind the head.
  function carapace(g: T.Group, length: number, width: number, depth: number, curve: number) {
    const mesh = patch(31, 39, (u, v) => {
      const theta = u * TAU;
      const ridge = 1 + 0.047 * Math.sin(theta * 8 + v * 1.61) + 0.024 * Math.sin(91 * v);
      const bulge = Math.pow(Math.sin(v * PI), 0.62) * (0.68 + 0.49 * v);
      const h = depth * bulge * ridge;
      return [
        (v - 0.5) * length,
        h * Math.cos(theta) + curve * Math.sin(v * PI) - curve * 0.47,
        width * bulge * Math.sin(theta) * ridge,
      ];
    });
    add(g, mesh, '#ffffff', [0, 0, 0], shellMaterial);
  }
  function antlers() {
    const velvet = texture('velvet');
    velvet.wrapS = velvet.wrapT = T.MirroredRepeatWrapping;
    velvet.anisotropy = 8;
    const flesh = new T.MeshPhysicalMaterial({
      map: velvet,
      bumpMap: velvet,
      bumpScale: 0.0054,
      clearcoat: 0.39,
      clearcoatRoughness: 0.201,
      roughness: 0.37,
      metalness: 0.09,
      iridescence: 0.29,
      side: T.DoubleSide,
      color: r === 1 ? 0xc0eaff : r === 2 ? 0xf88153 : 0xffffff,
      emissiveMap: velvet,
      emissive: 0x9de6f8,
      emissiveIntensity: 0.39,
    });
    flesh.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
        #include <map_fragment>
        vec3 pore=texture2D(map,vMapUv*4.18).rgb;
        diffuseColor.rgb*=1.24+.92*pore;
      `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
        float fres=1.-clamp(abs(dot(normal,normalize(vViewPosition))),0.,1.);
        float glow=pow(fres,2.1)*max(.0,dot(normal,normalize(vec3(-.69,.67,.1))));
        outgoingLight+=vec3(.71,.64,.31)*glow*.92;
        #include <opaque_fragment>
      `,
        );
    };
    const bodyRig = joint(root, [0, 0.884, 0], (o, t, w, feed) => {
      o.position.y = 0.883 + 0.024 * Math.sin(2 * w) + 0.013 * Math.sin(t * 1.87) - 0.083 * feed;
      o.rotation.z = 0.049 * Math.sin(w + 1) - 0.113 * feed;
    });
    carapace(bodyRig, 1.58, 0.266, 0.28, 0.181);
    for (const a of [-1, 1]) {
      for (let j = 0; j < 12; j++) {
        const s = j / 12,
          x = 0.484 - s * 1.037,
          y = 0.103 * Math.cos(PI * s - 0.7),
          z = a * (0.234 + 0.046 * Math.sin(s * PI));
        line(
          bodyRig,
          j % 3 === 0 ? accent : ash,
          [
            [x + 0.08, y + 0.203, 0.1 * a],
            [x, y + 0.095, z],
            [x - 0.185, y - 0.11, z * 0.87],
            [x - 0.209, y - 0.159, z * 0.47],
          ],
          [0.018, 0.036, 0.022, 0.003],
          skin,
          6,
          7,
        );
        oval(bodyRig, moonlight, [x - 0.02, y + 0.049, z * 1.079], [0.018, 0.022, 0.014], bright, 7);
      }
    }
    const neck = joint(bodyRig, [0.44, 0.115, 0], (o, t, _w, feed) => {
      o.rotation.z = -0.02 + 0.061 * Math.cos(t * 1.59) - 1.27 * feed;
      o.rotation.y = 0.114 * Math.sin(t * 0.813);
    });
    line(
      neck,
      ivory,
      [
        [-0.137, -0.047, 0],
        [0.151, 0.14, 0],
        [0.236, 0.491, 0],
        [0.467, 0.664, 0],
      ],
      [0.248, 0.208, 0.188, 0.225],
      flesh,
      32,
      24,
    );
    const head = joint(neck, [0.467, 0.65, 0], (o, t, _w, feed) => {
      o.rotation.z = -0.18 + 0.07 * Math.sin(t * 2.1) - feed * 0.41;
      o.rotation.y = -0.209 + 0.153 * Math.cos(t * 0.98);
    });
    // A broad skull with fleshy orbital ridges narrows into a beak.
    // Parametric skin follows the cheek and extends underneath the lower jaw.
    const mantle = (u: number, v: number): P => {
      const a = u * TAU,
        f = Math.sin(v * PI) ** 0.49;
      const ridge = 0.013 * Math.sin(13 * a + 0.66 * Math.cos(8 * v)) + 0.018 * Math.sin(46 * v);
      const q = 1 - 0.32 * Math.exp(-((v - 0.9) ** 2) / 0.015);
      const span = (0.254 + 0.068 * v) * f * q;
      const upper = Math.cos(a);
      return [
        v * 0.957 - 0.384,
        0.041 - 0.075 * v + 0.06 * f + upper * span * (0.88 + ridge) + 0.017 * Math.cos(4 * a) * f,
        Math.sin(a) * span * (1 + ridge),
      ];
    };
    add(head, patch(66, 57, mantle), '#ffffff', [0, 0, 0], flesh);
    const jaw = joint(head, [0.083, -0.085, 0], (o, t, _w, feed) => {
      o.rotation.z = -0.071 - 0.047 * Math.sin(2.4 * t) - feed * (0.21 + 0.171 * Math.sin(t * 5));
    });
    oval(jaw, '#ffffff', [0.184, -0.068, 0], [0.274, 0.113, 0.201], flesh, 34);
    const irisMap = texture('ocellus');
    const pigment = new T.MeshStandardMaterial({
      map: irisMap,
      emissiveMap: irisMap,
      emissive: 0xffcf88,
      emissiveIntensity: 0.39,
      side: T.DoubleSide,
      roughness: 0.56,
    });
    pigment.onBeforeCompile = (shader) => {
      shader.uniforms.vaCanopy = { value: texture('hollow') };
      shader.fragmentShader =
        'uniform sampler2D vaCanopy;\n' +
        shader.fragmentShader.replace(
          '#include <opaque_fragment>',
          `
        vec2 d=vMapUv-.5;
        float falloff=smoothstep(.15,.472,length(d));
        float shade=smoothstep(.06,.327,d.y);
        vec3 ray=reflect(-normalize(vViewPosition),normal);
        vec3 leaves=texture2D(vaCanopy,vec2(.46,.51)+vec2(.236,.392)*ray.xy).rgb;
        outgoingLight*=.92*(1.-.81*falloff)*(1.-.83*shade);
        outgoingLight+=leaves*(.15+.46*shade);
        #include <opaque_fragment>
      `,
        );
    };
    const tissue = texture('lamella');
    const crest = new T.MeshPhysicalMaterial({
      map: tissue,
      bumpMap: tissue,
      bumpScale: 0.0018,
      roughness: 0.41,
      metalness: 0.097,
      side: T.DoubleSide,
      transparent: true,
      depthWrite: true,
      opacity: 0.91,
      emissive: 0xf39448,
      emissiveMap: tissue,
      emissiveIntensity: 0.59,
    });
    crest.forceSinglePass = true;
    crest.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
          float u=vMapUv.x,v=vMapUv.y;
          float stain=texture2D(map,vMapUv*vec2(1.7,1.8)).r;
          vec3 colour=mix(vec3(.146,.119,.086),vec3(1.,.714,.48),smoothstep(.0,.79,v));
          outgoingLight*=colour*(.66+.48*stain);
          outgoingLight+=vec3(.59,.172,.028)*pow(v,3.)*pow(stain,2.);
          diffuseColor.a=.69+.21*stain;
          #include <opaque_fragment>
       `,
      );
    };
    const lens = new T.MeshPhysicalMaterial({
      color: 0x9acae3,
      opacity: 0.102,
      transparent: true,
      metalness: 0.08,
      roughness: 0.066,
      clearcoat: 1,
      clearcoatRoughness: 0.047,
      envMapIntensity: 2,
      depthWrite: false,
      side: T.DoubleSide,
    });
    lens.forceSinglePass = true;
    const grain = random(5193 + r);
    for (const sign of [-1, 1]) {
      const root = joint(head, [0.217, 0.058, 0.241 * sign], (o, t) => {
        o.scale.set(0.912, 0.889, 0.893);
        o.rotation.y = 0.35 * sign;
        o.rotation.z = -0.143 + 0.006 * Math.cos(t * 1.7);
      });
      // Surrounding folds stay fixed as the cornea follows the observer.
      const orbit = (u: number, v: number): P => {
        const a = u * TAU;
        const k = 1 + 0.184 * v + 0.026 * Math.sin(16 * a) * v;
        return [
          0.167 * k * Math.cos(a),
          0.149 * k * Math.sin(a),
          sign * (0.063 - 0.128 * v * v + 0.013 * Math.cos(3 * a) * v),
        ];
      };
      add(root, patch(58, 12, orbit), '#ffffff', [0, 0, 0], flesh);
      const eye = joint(root, [0, 0, 0], (o, t) => {
        o.rotation.y = 0.101 * sign * Math.tanh(4 * Math.sin(t * 0.92 + 0.53));
        o.rotation.x = 0.066 * sign * Math.sin(t * 1.82);
      });
      oval(eye, '#02131b', [0, 0, 0.033 * sign], [0.173, 0.152, 0.093], skin, 35);
      const curved = (u: number, v: number, extra = 0): P => {
        const phi = TAU * u;
        const w = 0.179 * v;
        return [
          w * Math.cos(phi),
          0.89 * w * Math.sin(phi),
          sign * (0.149 + extra - 0.079 * v ** 2 - 0.012 * v ** 5),
        ];
      };
      const disc = patch(64, 18, curved);
      const uv = disc.attributes.uv!;
      for (let i = 0; i < uv.count; i++) {
        const a = uv.getX(i) * TAU,
          v = uv.getY(i);
        uv.setXY(i, 0.5 + 0.483 * v * Math.cos(a), 0.5 + 0.483 * v * Math.sin(a));
      }
      add(eye, disc, '#ffffff', [0, 0, 0], pigment);
      add(
        eye,
        patch(56, 16, (u, v) => curved(u, v, 0.005 + 0.011 * (1 - v * v))),
        '#ffffff',
        [0, 0, 0],
        lens,
      );
      for (const half of [-1, 1]) {
        const lid = joint(root, [0, 0, 0], (o, t) => {
          const close = Math.pow(Math.max(0, Math.cos(t * 1.41 + 1.39 + 0.031 * sign)), 76);
          o.rotation.x = sign * half * (close * (half > 0 ? 0.9 : 1.06) + 0.024 * Math.sin(t * 1.74));
        });
        const edge = (u: number, v: number): P => {
          const theta = (u - 0.5) * PI;
          const arc = (half > 0 ? 0.847 : 0.927) + v * 1.08 + 0.096 * Math.cos(u * 6.44);
          const q = Math.cos(theta);
          return [
            0.198 * Math.sin(theta),
            half * 0.181 * q * Math.sin(arc),
            sign * (0.202 * q * Math.cos(arc) + 0.023),
          ];
        };
        add(lid, patch(37, 13, edge), '#ffffff', [0, 0, 0], flesh);
        const fold = Array.from({ length: 25 }, (_, i) => edge(i / 24, 0));
        line(lid, '#304443', fold, [0.004, 0.012, 0.014, 0.006, 0.003], skin, 7, 26);
      }
      for (const [x, y, size] of [
        [-0.068, 0.058, 0.009],
        [-0.086, 0.049, 0.004],
        [0.096, -0.059, 0.002],
      ] as const) {
        const d = Math.hypot(x / 0.179, y / 0.159);
        const z = curved(0, d, 0.012 + 0.009 * (1 - d * d))[2];
        oval(eye, '#ecffff', [x, y, z], [size, size * 0.63, size * 0.51], bright, 10).rotation.z = 0.73 * sign;
      }
      for (let i = 0; i < 3; i++) {
        const arc = Array.from({ length: 24 }, (_, j): P => {
          const v = j / 23,
            a = PI * (v * 1.37 - 0.13);
          return [
            (0.172 + i * 0.02) * Math.cos(a) - i * 0.019,
            0.158 * Math.sin(a) + i * 0.019,
            sign * (0.06 + i * 0.003 + 0.013 * Math.sin(v * 9)),
          ];
        });
        line(root, ash, arc, [0.003, 0.015, 0.022 - i * 0.005, 0.013, 0.001], i === 1 ? skin : flesh, 7, 26);
      }
      // Fine backward-facing barbels are rooted in the brow, each with a
      // clear dew bead or a copper-tipped photoreceptor at its base.
      for (let i = 0; i < 27; i++) {
        const a = 0.27 + i * 0.097;
        const x = 0.191 * Math.cos(a),
          y = 0.182 * Math.sin(a),
          z = 0.059 * sign;
        const size = 0.009 + 0.028 * grain() ** 3;
        line(
          root,
          ash,
          [
            [x, y, z],
            [x - size * 0.54, y + 0.024, z + 0.022 * sign],
            [x - size * 1.47, y + 0.039 + size, z + 0.023 * sign],
          ],
          [0.004, 0.003, 0.0004],
          flesh,
          4,
          5,
        );
        if (i % 3 === 0)
          oval(root, i % 2 ? ivory : moonlight, [x, y, z + sign * 0.011], [0.007, 0.006, 0.005], bright, 7);
      }
      // Nasal slits and a double ridge along the mandible.
      const slit = oval(head, '#020a0b', [0.475, 0.014, 0.091 * sign], [0.069, 0.023, 0.021], skin, 18);
      slit.rotation.y = 0.41 * sign;
      line(
        head,
        ivory,
        [
          [0.399, 0.047, 0.155 * sign],
          [0.484, 0.034, 0.099 * sign],
          [0.533, 0.016, 0.047 * sign],
        ],
        [0.007, 0.013, 0.004],
        flesh,
        8,
        11,
      );
      for (let j = 0; j < 2; j++) {
        line(
          jaw,
          j ? ash : dark,
          [
            [0.448, 0.014 - 0.028 * j, 0.047 * sign],
            [0.361, 0.038 - 0.028 * j, 0.131 * sign],
            [0.251, 0.039 - 0.028 * j, 0.205 * sign],
            [0.043, 0.081 - 0.028 * j, 0.214 * sign],
          ],
          [0.008, 0.015, 0.013, 0.003],
          flesh,
          7,
          13,
        );
      }
      for (let j = 0; j < 6; j++) {
        const x = -0.009 - 0.056 * j;
        const y = 0.058 + 0.036 * Math.sin(j * 0.91);
        const p = joint(head, [x, y, 0.242 * sign], (o, t) => {
          o.rotation.x = sign * (0.139 * Math.sin(t * 2.39 - j * 0.61) + 0.057);
        });
        line(
          p,
          ash,
          [
            [0, 0.087, -0.106 * sign],
            [-0.086, 0.079, 0.011 * sign],
            [-0.097, -0.058, 0.061 * sign],
            [-0.021, -0.177, 0.043 * sign],
          ],
          [0.021, 0.039, 0.037, 0.002],
          flesh,
          9,
          12,
        );
        line(
          p,
          moonlight,
          [
            [-0.055, 0.052, 0.041 * sign],
            [-0.079, -0.026, 0.061 * sign],
            [-0.061, -0.099, 0.054 * sign],
          ],
          [0.001, 0.008, 0.001],
          bright,
          5,
          8,
        );
      }
      for (let j = 0; j < 143; j++) {
        const u = (0.052 + 0.377 * grain()) * sign,
          v = 0.09 + 0.84 * grain();
        const point = mantle(u, v);
        const k = 0.003 + 0.014 * grain() ** 4;
        oval(
          head,
          j % 13 === 0 ? moonlight : ash,
          point,
          [1.34 * k, k * 0.94, k * 0.73],
          j % 13 === 0 ? bright : flesh,
          6,
        );
      }
      for (let j = 0; j < 7; j++) {
        const x = 0.033 - 0.051 * j;
        line(
          neck,
          ivory,
          [
            [0.317 + x, 0.559 - 0.045 * j, 0],
            [0.332 + x, 0.516 - 0.041 * j, 0.174 * sign],
            [0.231 + x, 0.474 - 0.057 * j, 0.221 * sign],
            [0.154 + x, 0.534 - 0.064 * j, 0.216 * sign],
          ],
          [0.033, 0.054, 0.03, 0.002],
          flesh,
          10,
          9,
        );
      }
    }
    for (const a of [-1, 1]) {
      // An arched resonator with a luminous living membrane stretched between its ribs.
      const fan = joint(head, [-0.134, 0.079, 0.102 * a], (o, t, _w, feed) => {
        o.rotation.x = a * (0.041 * Math.sin(t * 1.53) - 0.28 * feed);
        o.rotation.z = 0.37 + 0.113 * Math.cos(t * 1.41);
        o.scale.set(0.92, 0.93, 0.91);
      });
      const edge = (u: number, v: number): P => {
        const blade = 0.63 + 0.159 * Math.cos(u * 5.73) + 0.16 * Math.sin(u * PI) + 0.028 * Math.cos(63 * u);
        const b = v * blade;
        return [
          b * (0.39 - 1.36 * u) - 0.062 * v * v,
          b * (0.28 + Math.sin(PI * u) * 0.61) + 0.059 * v * Math.sin(u * 16),
          a * b * (0.48 + 0.38 * u + 0.053 * Math.sin(77 * u)),
        ];
      };
      if (r === 2) {
        const horn = Array.from({ length: 29 }, (_, i): P => {
          const u = i / 28,
            h = 0.41 - 0.287 * u,
            phi = u * TAU * 1.11;
          return [-0.32 + h * Math.cos(phi), 0.14 + h * Math.sin(phi), a * (0.113 + 0.39 * u)];
        });
        line(fan, ivory, [[0, 0, 0], ...horn], [0.116, 0.107, 0.041, 0.002], shellMaterial, 12, 34);
        for (let i = 0; i < 26; i += 2) {
          const p = horn[i]!;
          line(
            fan,
            accent,
            [p, [p[0] - 0.05, p[1] + 0.09, p[2] + a * 0.085], [p[0] - 0.149, p[1] + 0.141, p[2] + a * 0.129]],
            [0.05, 0.03, 0.002],
            sail,
            5,
            4,
          );
        }
      } else if (r === 1) {
        // The glacial strain feeds on mist. Radial combs drain into the
        // paired head sacs, with separate feelers sampling the air ahead.
        for (let lobe = 0; lobe < 4; lobe++) {
          const base = 0.27 + 0.091 * lobe;
          const tail = 0.21 + lobe * 0.17;
          const point = (v: number): P => [
            (0.24 - 0.32 * lobe) * v - 0.12 * Math.sin(v * PI),
            (0.91 - 0.18 * lobe) * v + 0.091 * Math.sin(v * TAU),
            a * (base * v + 0.21 * Math.sin(v * PI)),
          ];
          const stalk = Array.from({ length: 15 }, (_, i) => point(i / 14));
          line(fan, ivory, stalk, [0.047, 0.034, 0.016, 0.005], shellMaterial, 9, 16);
          for (let k = 2; k < 14; k++) {
            const start = stalk[k]!,
              size = 0.041 + 0.217 * Math.sin((PI * k) / 14);
            const end: P = [start[0] - size * tail, start[1] + size * 0.92, start[2] + a * 0.44 * size];
            const mid: P = [start[0] - size * 0.69, start[1] + 0.051, start[2] + a * size * 0.43];
            line(fan, light, [start, mid, end], [0.014, 0.024, 0.002], k % 3 ? glass : skin, 5, 6);
            if (k % 2 === 0) oval(fan, moonlight, end, [0.009, 0.012, 0.007], bright, 7);
          }
          oval(fan, '#91d5ea', point(1), [0.023, 0.053, 0.019], bright, 10);
        }
        oval(fan, '#c7ffff', [-0.081, 0.067, 0.145 * a], [0.146, 0.17, 0.086], glass, 16);
      } else {
        add(fan, patch(86, 23, edge), '#ffffff', [0, 0, 0], crest);
        for (let k = 0; k <= 14; k++) {
          const u = k / 14;
          line(
            fan,
            k % 4 === 0 ? ivory : dark,
            [edge(u, 0.06), edge(u, 0.51), edge(u, 0.9), edge(u, 1.06 + 0.042 * Math.cos(u * 54))],
            [0.017, 0.0087, 0.0049, 0.0006],
            flesh,
            7,
            14,
          );
          const tip = edge(u, 0.911);
          oval(fan, light, tip, [0.009, 0.019, 0.012], bright, 7);
        }
      }
      for (let j = 0; j < 5; j++) {
        const phase = j * 1.75;
        const feel = joint(jaw, [0.219, -0.083, a * (0.076 + j * 0.017)], (o, t, _w, feed) => {
          o.rotation.z = 0.14 * Math.sin(t * (1.36 + feed * 2.47) + phase);
          o.rotation.x = a * (0.21 * Math.sin(t * 1.13 + phase) + 0.17 * feed);
        });
        const tip: P = [0.364 + 0.081 * j, -0.396 + 0.061 * j, a * (0.162 + j * 0.067)];
        line(
          feel,
          ivory,
          [[0, 0, 0], [0.144, -0.016, 0.071 * a], [0.265, -0.157, 0.112 * a], tip],
          [0.043, 0.021, 0.009, 0.001],
          flesh,
          8,
          16,
        );
        oval(feel, moonlight, tip, [0.011, 0.012, 0.011], bright, 7);
      }
      // Two rigid segments and a separate foot. The final pose is solved
      // against the height of the ground, after moving the body.
      for (let i = 0; i < 3; i++) {
        const forward = i === 2 ? 1 : i === 0 ? -1 : 0.32;
        const z = 0.194 * a;
        const hip = joint(root, [(i - 1) * 0.422, 0.818, z], () => {});
        hip.userData.leg = [i, a];
        const elbow: P = [0, -0.478, 0];
        line(
          hip,
          ivory,
          [[0, 0.047, 0], [0.063 * forward, -0.19, 0.041 * a], [0.061 * forward, -0.32, 0.019 * a], elbow],
          [0.145, 0.141, 0.09, 0.062],
          shellMaterial,
          13,
          16,
        );
        for (let j = 0; j < 4; j++) {
          const t = j / 4;
          const y = -0.131 - j * 0.072;
          oval(
            hip,
            ash,
            [forward * 0.051, y, 0.037 * a],
            [0.142 - t * 0.061, 0.083, 0.145 - t * 0.061],
            shellMaterial,
            13,
          ).rotation.z = forward * 0.39;
          oval(hip, moonlight, [forward * 0.05, y, 0.177 * a - a * 0.058 * t], [0.031, 0.007, 0.023], bright, 9);
        }
        const shin = joint(hip, elbow, () => {});
        oval(shin, dark, [0, 0, 0], [0.086, 0.072, 0.077], shellMaterial, 15);
        for (let j = 0; j < 3; j++) {
          const p = -0.021 * j;
          line(
            shin,
            ash,
            [
              [0.07, p, 0.041 * a],
              [0.014, p + 0.017, 0.079 * a],
              [-0.061, p + 0.039, 0.079 * a],
              [-0.103, p + 0.116, 0.083 * a],
            ],
            [0.015, 0.026, 0.018, 0.002],
            j === 1 ? skin : shellMaterial,
            7,
            9,
          );
        }
        line(
          shin,
          ash,
          [
            [0, 0.024, 0],
            [-forward * 0.081, -0.218, 0.031 * a],
            [-forward * 0.041, -0.482, 0.017 * a],
            [0, -0.684, 0],
          ],
          [0.065, 0.079, 0.049, 0.026],
          shellMaterial,
          11,
          15,
        );
        for (let j = 0; j < 6; j++) {
          const t = j / 6,
            y = -0.099 - t * 0.49;
          line(
            shin,
            ash,
            [
              [-forward * 0.057, y, 0.051 * a],
              [-forward * 0.111, y - 0.028, 0.09 * a],
              [-forward * (0.174 - 0.046 * t), y + 0.061, 0.125 * a],
            ],
            [0.038, 0.022, 0.002],
            j % 3 ? shellMaterial : sail,
            6,
            6,
          );
        }
        const toes = joint(shin, [0, -0.684, 0], () => {});
        oval(toes, ivory, [0.037, -0.017, 0], [0.093, 0.043, 0.071], shellMaterial, 13);
        for (let j = -1; j <= 1; j++) {
          line(
            toes,
            ash,
            [
              [0.011, 0.013, 0],
              [0.118, 0.014, 0.078 * j],
              [0.173, -0.007, 0.106 * j],
              [0.205, -0.056, 0.144 * j],
            ],
            [0.036, 0.031, 0.023, 0.003],
            shellMaterial,
            8,
            7,
          );
          line(
            toes,
            accent,
            [
              [0.143, 0.007, 0.096 * j],
              [0.182, -0.006, 0.113 * j],
              [0.212, -0.058, 0.145 * j],
            ],
            [0.016, 0.01, 0.001],
            sail,
            6,
            4,
          );
        }
      }
    }
    // Long, forked balancing vane counter-rotates with the gait.
    let prev = bodyRig;
    for (let i = 0; i < 8; i++) {
      const u = i / 8;
      const seg = joint(prev, [i ? -0.127 : -0.591, i ? 0 : 0.061, 0], (o, t, w) => {
        o.rotation.y = 0.121 * Math.sin(t * 2.23 + w * 0.13 - i * 0.49);
        o.rotation.z = 0.12 * Math.sin(t * 1.71 - i * 0.74) + 0.05;
      });
      line(
        seg,
        ivory,
        [
          [0.057, 0, 0],
          [-0.046, 0, 0],
          [-0.146, 0, 0],
        ],
        [0.144 * (1 - u), 0.128 * (1 - u), 0.117 * (1 - u)],
        shellMaterial,
        9,
        4,
      );
      if (i > 4)
        for (const a of [-1, 1]) {
          line(
            seg,
            accent,
            [
              [0, 0, 0],
              [-0.112, 0.116, 0.099 * a],
              [-0.329, 0.172, 0.131 * a],
            ],
            [0.041, 0.024, 0.002],
            sail,
            5,
            6,
          );
        }
      prev = seg;
    }
  }

  function blossom() {
    line(
      root,
      ivory,
      [
        [0, -0.17, 0],
        [-0.074, 0.44, 0.049],
        [0.131, 0.98, -0.051],
        [0, 1.44, 0.02],
      ],
      [0.229, 0.101, 0.063, 0.133],
      shellMaterial,
      17,
      17,
    );
    for (let i = 0; i < 13; i++) {
      const a = (i / 13) * TAU,
        x = Math.cos(a),
        z = Math.sin(a);
      line(
        root,
        ash,
        [
          [0, 0.373, 0],
          [0.178 * x, 0.13, 0.178 * z],
          [0.362 * x, 0.038, 0.362 * z],
          [0.719 * x, -0.058, 0.719 * z],
        ],
        [0.079, 0.066, 0.029, 0.001],
        skin,
        7,
        9,
      );
    }
    const flower = joint(root, [0, 1.39, 0], (o, t) => {
      o.rotation.z = 0.064 * Math.cos(t * 1.013);
      o.rotation.y = 0.218 * Math.cos(t * 0.32);
      o.scale.y = 1 + 0.082 * Math.cos(t * 2.35);
    });
    // The ovary carries the miniature garden above the petal bases.
    line(
      flower,
      ash,
      [
        [0, 0, 0],
        [0.04, 0.24, 0],
        [0, 0.46, 0],
        [0, 0.54, 0],
      ],
      [0.109, 0.064, 0.14, 0.212],
      shellMaterial,
      15,
      14,
    );
    oval(flower, ivory, [0, 0.519, 0], [0.29, 0.109, 0.18], shellMaterial, 22);
    const petals = r === 1 ? 10 : 17;
    for (let i = 0; i < petals; i++) {
      const theta = i * 2.399,
        x = Math.cos(theta),
        z = Math.sin(theta);
      const h = r === 1 ? 1.16 : 0.48 + rng() * 0.52;
      const shape = (u: number, v: number): P => {
        const w = Math.sin(PI * v) ** 0.59 * (u - 0.5) * 0.49;
        const q = h * v * (i % 3 === 0 ? 0.73 : 1);
        const d = q * (r === 1 ? 0.53 : 1) + 0.057 * Math.sin(v * TAU);
        return [
          x * d - z * w,
          0.38 * Math.sin(PI * v) +
            0.28 * w * w +
            q * (i % 3 === 0 ? 0.91 : -0.14) +
            0.04 * Math.sin(12 * u + 4 * v),
          z * d + x * w,
        ];
      };
      add(flower, patch(7, 13, shape), '#ffffff', [0, 0, 0], sail);
      const edge = Array.from({ length: 11 }, (_, i) => shape(0.5, i / 10));
      line(flower, ivory, edge, [0.019, 0.011, 0.003], skin, 5, 11);
      const end = shape(0.5, 1);
      const bulb: P = [end[0], end[1] - 0.421 * h, end[2]];
      line(flower, light, [end, [end[0], end[1] - 0.26 * h, end[2]], bulb], [0.006, 0.003, 0.001], bright, 4, 4);
      oval(flower, moonlight, bulb, [0.012, 0.03, 0.012], bright, 7);
    }
    for (let k = 0; k < 8; k++) {
      const a = k * 2.41;
      line(
        root,
        ash,
        [
          [0.084, 0.71, 0],
          [0.561 * Math.cos(a), 0.88, 0.561 * Math.sin(a)],
          [0.787 * Math.cos(a), 0.53, 0.787 * Math.sin(a)],
        ],
        [0.031, 0.109, 0.002],
        shellMaterial,
        8,
        7,
      );
    }
  }
  function ray(royal: boolean) {
    const keel = joint(root, [0, 0, 0], (o, t) => {
      o.rotation.x = 0.183 * Math.cos(t * 0.81);
      o.rotation.z = 0.104 * Math.sin(t * 1.47);
    });
    carapace(keel, royal ? 1.69 : 1.47, royal ? 0.43 : 0.234, royal ? 0.23 : 0.155, 0.046);
    for (const a of [-1, 1]) {
      for (let j = 0; j < 3; j++) {
        const tip: P = [1.11 - j * 0.034, 0.089 - 0.089 * j, (0.118 + 0.127 * j) * a];
        line(
          keel,
          ivory,
          [[0.351, 0.044, 0.142 * a], [0.673, 0.094 - 0.053 * j, 0.23 * a], tip],
          [0.116, 0.054, 0.001],
          shellMaterial,
          10,
          12,
        );
        oval(
          keel,
          moonlight,
          [0.596, 0.084 - j * 0.033, (0.242 + j * 0.021) * a],
          [0.043, 0.014, 0.026],
          bright,
          7,
        );
      }
      for (let j = 0; j < 2; j++) {
        const wing = joint(keel, [0.189 - 0.546 * j, 0.032, 0.159 * a], (o, t) => {
          o.rotation.x = a * ((royal ? 0.29 : 0.69) * Math.sin(t * (royal ? 1.45 : 3.71) - j * 0.67) + 0.075);
        });
        const edge = (u: number, v: number): P => {
          const width = Math.sin(PI * Math.pow(v, 0.65)) ** 0.61;
          const notch = 1 - 0.16 * Math.cos(39 * v) * v;
          const taper = 1 - j * 0.39;
          return [
            (0.517 - 0.88 * v - 0.63 * Math.pow(v, 3) + (0.15 - u) * width * 0.974 * notch) * taper,
            0.174 * Math.sin(PI * u) * Math.sin(PI * v) + 0.293 * v * v + 0.036 * Math.sin(15 * u + 11 * v) * width,
            a * v * taper * (royal ? 1.55 : 1.21),
          ];
        };
        add(wing, patch(15, 35, edge), '#ffffff', [0, 0, 0], j || !royal ? sail : shellMaterial);
        line(
          wing,
          ivory,
          Array.from({ length: 11 }, (_, i) => edge(0, i / 10)),
          [0.074, 0.053, 0.019, 0.001],
          shellMaterial,
          7,
          14,
        );
        for (let l = 0; l < 14; l++) {
          const v = (l + 1) / 15;
          line(
            wing,
            l % 4 ? dark : moonlight,
            [edge(0.043, v * 0.53), edge(0.343, v * 0.74), edge(0.77, v * 0.923), edge(1, v)],
            [0.012, 0.007, 0.004, 0.001],
            l % 4 ? skin : bright,
            4,
            7,
          );
          if (l % 2 === 0) oval(wing, light, edge(0.827, v), [0.018, 0.021, 0.037], bright, 7);
        }
      }
      for (let j = 0; j < (royal ? 9 : 3); j++) {
        const phase = rng() * TAU;
        const stem = joint(
          keel,
          [-0.629 + (royal ? j * 0.116 : 0.016), -0.035, (0.075 + rng() * 0.116) * a],
          (o, t) => {
            o.rotation.y = 0.184 * Math.cos(t * 2.17 + phase);
            o.rotation.z = 0.15 * Math.cos(t * 1.79 + phase);
          },
        );
        const len = 0.82 + 0.73 * rng();
        const trail = Array.from({ length: 13 }, (_, k): P => {
          const u = k / 12;
          return [
            -(royal ? 0.62 : 1.29) * u * len,
            -(royal ? 0.93 : 0.25) * u * len + 0.13 * Math.sin(u * 6.66),
            u * a * (0.176 + 0.19 * Math.sin(u * 6.65)),
          ];
        });
        line(
          stem,
          j % 3 ? body : light,
          trail,
          [0.052, 0.028, 0.008, 0.001],
          j % 3 ? shellMaterial : bright,
          6,
          14,
        );
      }
    }
    if (royal)
      for (let i = 0; i < 23; i++) {
        const a = i * 2.399,
          rad = 0.376 * Math.sqrt(i / 23),
          x = rad * Math.cos(a) - 0.194,
          z = rad * 0.62 * Math.sin(a);
        const y = 0.819 - rad * 1.33 + rng() * 0.146;
        line(
          keel,
          ivory,
          [
            [x, 0.08, z],
            [x - 0.081, 0.32, z],
            [x - 0.178, y, z],
          ],
          [0.079, 0.066, 0.002],
          sail,
          6,
          8,
        );
        oval(keel, light, [x - 0.139, y * 0.94, z], [0.02, 0.051, 0.02], bright, 7);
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
        [0, 0, 0],
        i % 4 ? shellMaterial : sail,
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
    oval(shell, black, [-0.09, 0, 0], [0.59, 0.281, 0.359], shellMaterial, 26);
    oval(shell, body, [0.442, -0.035, 0], [0.283, 0.21, 0.23], shellMaterial, 21);
    eye(shell, 0.57, 0.055, 0.16, 0.069);
    for (const a of [-1, 1]) {
      oval(shell, accent, [-0.23, 0.106, 0.134 * a], [0.477, 0.28, 0.266], sail, 26);
      oval(shell, ivory, [0.18, 0.043, 0.125 * a], [0.175, 0.257, 0.231], shellMaterial, 17);
      for (let j = 0; j < 7; j++) {
        const h = j / 7;
        oval(shell, body, [0.062 - h * 0.65, 0.337 - h * h * 0.135, 0.203 * a], [0.053, 0.046, 0.048]);
        oval(shell, light, [0.073 - h * 0.658, 0.354 - h * h * 0.135, 0.215 * a], [0.022, 0.03, 0.021], bright);
      }
      for (let j = 0; j < 9; j++) {
        const u = j / 9,
          x = 0.131 - u * 0.815;
        const span = 0.187 + 0.148 * Math.sin(u * PI),
          back = 0.216 + 0.11 * Math.cos(PI * u - 0.86);
        line(
          shell,
          ivory,
          [
            [x + 0.042, back + 0.08, 0.086 * a],
            [x, back + 0.076, span * a],
            [x - 0.03, 0.205, (span + 0.113) * a],
            [x - 0.113, 0.022, (span + 0.068) * a],
            [x - 0.201, -0.046, span * 0.86 * a],
          ],
          [0.031, 0.057, 0.033, 0.026, 0.004],
          shellMaterial,
          8,
          10,
        );
        oval(shell, moonlight, [x - 0.02, 0.241, (span + 0.125) * a], [0.026, 0.041, 0.018], bright, 8);
        if (j % 2 === 0)
          line(
            shell,
            accent,
            [
              [x, back, 0.14 * a],
              [x - 0.11, back + 0.28, 0.248 * a],
              [x - 0.315, back + 0.43, 0.248 * a],
            ],
            [0.055, 0.046, 0.001],
            shellMaterial,
            6,
            9,
          );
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
          shellMaterial,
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
    oval(root, black, [0, 0, 0], [0.48, 0.104, 0.097], shellMaterial);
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
        add(wing, patch(17, 29, shape), i ? body : accent, [0, 0, 0], i ? shellMaterial : sail);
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
    oval(beast, accent, [-0.087, 0.45, 0], [0.481, 0.5, 0.37], shellMaterial, 32);
    for (const a of [-1, 1]) {
      const spiral = Array.from({ length: 56 }, (_, i): P => {
        const t = i * 0.211,
          h = 0.493 - i * 0.0086;
        return [-0.094 + h * Math.cos(t), 0.45 + h * Math.sin(t), a * (0.07 + 0.316 * Math.sin((i / 41) * 1.57))];
      });
      line(beast, ivory, spiral, [0.115, 0.09, 0.04, 0.018], sail, 9, 55);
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
    oval(disc, accent, [0, 0, 0], [0.271, 0.271, 0.22], sail, 26);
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
    oval(sack, accent, [0.23, 0, 0], [0.232, 0.24, 0.254], sail, 24);
    for (let i = 0; i < 7; i++) {
      const path = Array.from({ length: 24 }, (_, j): P => {
        const u = j / 23,
          a = TAU * (u + i / 7);
        const width = 0.388 * Math.sin(PI * u) ** 0.47;
        return [u * 1.41 - 0.72, width * Math.cos(a), width * Math.sin(a)];
      });
      line(sack, ivory, path, [0.008, 0.022, 0.027, 0.014, 0.002], shellMaterial, 7, 23);
      for (let j = 4; j < 20; j += 4) oval(sack, moonlight, path[j]!, [0.017, 0.024, 0.021], bright, 6);
    }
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
      oval(
        part,
        i % 2 ? body : accent,
        [0, 0, 0],
        [w * 0.67 + 0.055, w, w * 0.84],
        i % 3 ? shellMaterial : sail,
        15,
      );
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
    oval(bell, accent, [0, 0.1, 0], [0.334, 0.35, 0.321], sail, 29);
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
      line(arm, i % 2 ? body : accent, cord, [0.038, 0.022, 0.004], shellMaterial, 5, 21);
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
        oval(
          coil,
          r === 1 ? body : r === 2 ? accent : leaf,
          p,
          [h * 0.78, h * 0.73, h * 0.72],
          k % 3 ? shellMaterial : sail,
          9,
        );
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
        i % 6 === 0 ? bright : i % 2 ? shellMaterial : sail,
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
      oval(core, r === 2 ? accent : body, [x, 0, 0], [0.212, h, h], i % 3 ? shellMaterial : sail, 18);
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
    oval(core, light, [0, 0, 0], [0.244, 0.238, 0.244], sail, 23);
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
        shellMaterial,
        5,
        4,
      );
      if (k % 4 === 0) oval(hull, light, x.toArray(), [0.036, 0.036, 0.036], bright, 7);
    }
    oval(hull, body, [0, 0, 0], [0.741, 0.741, 0.741], glass, 28);
    scaffold.dispose();
    edges.dispose();
  }
  // Three very old, radial animals. The eye is suspended in a crown of
  // independently breathing vanes. Under it a chain of vertebrae trails roots,
  // then divides into long feeding ribbons.
  function apparition() {
    const n = [11, 16, 7][r]!;
    const sun = ['#ffdc84', '#98fdff', '#ff872d'][r]!;
    const fire = ['#fff5cd', '#e5ffff', '#fff197'][r]!;
    const bell = joint(root, [0, 0, 0], (o, t) => {
      o.rotation.z = 0.074 * Math.sin(0.84 * t);
      o.rotation.x = 0.062 * Math.cos(t * 0.68);
      o.rotation.y = 0.27 * Math.sin(t * 0.51);
      o.position.y = 0.069 * Math.sin(t * 1.12);
    });
    const chamber = joint(bell, [0, 0, 0.056], (o, t) => {
      o.scale.setScalar(0.966 + 0.064 * Math.sin(t * 1.46));
      o.rotation.z = t * 0.147;
    });
    // The pupil is a deep, concave funnel. Flashes move down the pleats as the
    // eye opens. Rings of teeth pick up the light on either side of the slit.
    add(
      chamber,
      patch(78, 20, (u, v) => {
        const a = u * TAU,
          rr = 0.056 + v * 0.49 + 0.022 * Math.sin(a * 19) * v;
        return [Math.cos(a) * rr, Math.sin(a) * rr, 0.07 + 0.412 * Math.sin(PI * 0.57 * v)];
      }),
      sun,
      [0, 0, 0],
      sail,
    );
    oval(chamber, dark, [0, 0, 0.216], [0.552, 0.526, 0.27], shellMaterial, 32);
    oval(bell, moonlight, [0, 0, 0.568], [0.326, 0.322, 0.11], bright, 26);
    oval(bell, '#101427', [0, 0, 0.61], [0.241, 0.256, 0.14], skin, 26);
    oval(bell, fire, [0, 0, 0.723], [0.044, 0.194, 0.058], bright, 22);
    oval(bell, light, [0, 0, 0.454], [0.407, 0.416, 0.348], glass, 32);
    for (let i = 0; i < 34; i++) {
      const a = (i / 34) * TAU,
        ka = Math.cos(a),
        kb = Math.sin(a);
      const b = 0.44 + 0.057 * Math.cos(a * 7);
      line(
        chamber,
        i % 2 ? sun : ash,
        [
          [0.549 * ka, 0.549 * kb, 0.095],
          [b * ka, b * kb, 0.49],
          [0.376 * ka, 0.376 * kb, 0.598],
          [0.297 * ka, 0.297 * kb, 0.583],
        ],
        [0.053, 0.052, 0.019, 0.001],
        shellMaterial,
        7,
        8,
      );
      oval(chamber, fire, [0.374 * ka, 0.374 * kb, 0.604], [0.013, 0.018, 0.015], bright, 6);
    }
    const crown = joint(bell, [0, 0, -0.091], (o, t) => {
      o.rotation.z = 0.13 * Math.sin(0.17 * t);
    });
    for (let j = 0; j < n; j++) {
      const a = (j * TAU) / n + PI * 0.5,
        ca = Math.cos(a),
        sa = Math.sin(a);
      const vane = joint(crown, [ca * 0.31, sa * 0.31, 0], (o, t) => {
        o.rotation.order = 'ZYX';
        o.rotation.z = a + 0.051 * Math.sin(t * 1.18 + a * 3);
        o.rotation.y = 0.36 + 0.23 * Math.cos(t * 1.616 + a * 4);
        o.rotation.x = 0.24 * Math.sin(t * 1.152 + a * 5);
      });
      const extent =
        r === 1
          ? 1.07 + 0.17 * Math.sin(a * 6)
          : r === 2
            ? 1.81 + 0.62 * Math.cos(a * 5)
            : 1.47 + 0.47 * Math.sin(a * 3);
      const plume = (u: number, v: number): P => {
        const half = (u - 0.5) * 2;
        const k = 0.74 + 0.26 * Math.cos(21 * v);
        const width = r === 0 ? 0.365 : r === 1 ? 0.343 : 0.291;
        const h = width * (0.241 + Math.pow(Math.sin(v * PI), 0.64)) * half;
        const sweep = r === 1 ? 0.38 * v * v : r === 0 ? 0.16 * Math.sin(v * 5.31) : 0.36 * v ** 3;
        return [
          v * extent + sweep * (1 - half * half),
          sweep + h * (0.86 + 0.25 * k),
          0.42 * Math.sin(PI * v) + 0.106 * half * half + 0.028 * Math.sin(38 * u) * v - 0.24 * v,
        ];
      };
      add(vane, patch(22, 28, plume), sun, [0, 0, 0], j % 3 === 0 && r !== 1 ? sail : shellMaterial);
      for (let k = 0; k < 8; k++) {
        const u = (k + 0.5) / 8;
        const path = Array.from({ length: 12 }, (_, b) => plume(u, b / 11));
        line(
          vane,
          k % 3 ? sun : fire,
          path,
          k % 3 ? [0.012, 0.006, 0.003] : [0.022, 0.013, 0.001],
          k % 3 ? skin : bright,
          4,
          13,
        );
      }
      const tip = plume(0.5, 1);
      const stem: P[] = [
        plume(0.5, 0),
        plume(0.5, 0.32),
        plume(0.5, 0.76),
        tip,
        [tip[0] + 0.31, tip[1] + 0.146, tip[2] - 0.191],
      ];
      line(vane, ivory, stem, [0.118, 0.083, 0.061, 0.041, 0.002], sail, 10, 15);
      for (let k = 0; k < 6; k++) {
        const p = plume(0.5, 0.15 + k * 0.138);
        oval(vane, moonlight, [p[0], p[1], p[2] + 0.066], [0.035, 0.035, 0.041], bright, 7);
      }
      const branch = joint(vane, tip, (o, t) => {
        o.rotation.z = 0.19 * Math.sin(t * 1.53 + a);
        o.rotation.y = 0.26 * Math.cos(t * 1.1 + a);
      });
      if (r === 0) {
        line(
          branch,
          ash,
          [
            [0, 0, 0],
            [0.21, 0.117, 0],
            [0.47, 0.05, 0.106],
            [0.641, 0.23, 0.26],
          ],
          [0.033, 0.022, 0.011, 0.002],
          shellMaterial,
          6,
          9,
        );
        for (let i = 1; i < 6; i++)
          for (const side of [-1, 1]) {
            const u = i / 5;
            oval(
              branch,
              leaf,
              [0.49 * u + 0.03, 0.07 + side * 0.071, 0.144 * u],
              [0.126, 0.049, 0.016],
              i % 2 ? sail : shellMaterial,
              8,
            ).rotation.z = side * 0.755;
          }
      } else if (r === 1) {
        oval(branch, light, [0.042, 0, 0], [0.198, 0.14, 0.133], glass, 18);
        oval(branch, light, [0.08, 0, 0], [0.082, 0.04, 0.05], bright, 12);
      } else {
        const spike = Array.from({ length: 13 }, (_, b): P => {
          const u = b / 12;
          return [0.61 * u, 0.19 * Math.sin(u * 4.32), 0.43 * u * u];
        });
        line(branch, black, spike, [0.126, 0.092, 0.03, 0.002], shellMaterial, 8, 14);
      }
    }
    // A long siphon trails the crown. Each of its armoured segments moves
    // relative to the preceding one, letting waves travel down to the tail.
    let prev = bell;
    for (let i = 0; i < 12; i++) {
      const u = i / 12,
        k = 0.427 * (1 - u * 0.94);
      const b = joint(prev, [0, i ? -0.19 : -0.181, i ? -0.026 : -0.528], (o, t) => {
        o.rotation.x = 0.093 * Math.cos(t * 1.62 - i * 0.45) + 0.048;
        o.rotation.z = 0.117 * Math.sin(t * 1.38 - i * 0.46);
      });
      oval(b, ivory, [0, 0, 0], [k, 0.207, k * 0.87], i % 4 ? shellMaterial : sail, 17);
      for (const side of [-1, 1]) {
        oval(b, sun, [k * 0.58 * side, -0.04, k * 0.69], [k * 0.186, 0.033, 0.031], bright, 9);
        if (i > 2 && i % 2) {
          const x = side * (0.78 - u * 0.52);
          line(
            b,
            accent,
            [
              [0, 0, 0],
              [x, -0.12, -0.11],
              [x * 1.58, -0.54, -0.22],
              [x * 1.39, -1.016, -0.68],
            ],
            [0.096, 0.078, 0.031, 0.001],
            sail,
            8,
            10,
          );
        }
      }
      prev = b;
    }
    for (let i = 0; i < 18; i++) {
      const a = (i * TAU) / 18,
        k = Math.cos(a),
        z = Math.sin(a);
      const ribbon = joint(bell, [k * 0.69, -0.27, -0.55 + z * 0.371], (o, t) => {
        o.rotation.x = 0.16 * Math.sin(t * 1.1 + a) - 0.167;
        o.rotation.z = 0.15 * Math.cos(t * 1.51 + a * 2);
      });
      const length = (r === 1 ? 3.91 : 2.84) * (0.68 + 0.33 * Math.cos(a * 4));
      const cord = Array.from({ length: 19 }, (_, j): P => {
        const v = j / 18;
        return [
          k * (0.596 * v + 0.31 * Math.sin(v * 5.8)) + v * 0.13 * Math.cos(a + v * 14),
          -length * v,
          z * (v + 0.095 * Math.sin(v * 10)),
        ];
      });
      line(ribbon, sun, cord, [0.058, 0.031, 0.018, 0.006, 0.001], i % 2 ? sail : shellMaterial, 6, 25);
      for (let j = 3; j < cord.length; j += 4) oval(ribbon, fire, cord[j]!, [0.021, 0.031, 0.02], bright, 6);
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
  // Distant animals keep their actual silhouettes. Batch the pose by
  // material so a distant herd doesn't submit every joint on every frame.
  let resting: T.Group | undefined;
  function distant() {
    if (resting) return resting;
    const pose = root.clone();
    motions.forEach((fn, i) => fn(pose.getObjectByName('move' + i)!, 1.21, 0.55, 0));
    pose.traverse((o) => {
      if (o.userData.leg) footSolver(o)(0, 0, () => 0);
    });
    pose.updateMatrixWorld(true);
    resting = new T.Group();
    pose.traverse((obj) => {
      if (!(obj instanceof T.Mesh)) return;
      const geom = obj.geometry.clone().applyMatrix4(obj.matrixWorld);
      resting!.add(new T.Mesh(geom, obj.material));
    });
    bake(resting);
    for (const obj of resting.children)
      if (obj instanceof T.Mesh) {
        const full = obj.geometry;
        obj.geometry = simplify(full, 18);
        full.dispose();
      }
    return resting;
  }
  const rig = articulated(root);
  return (far = false) => {
    const close = rig();
    const group = new T.Group();
    const compact = far ? distant().clone() : undefined;
    group.add(close);
    if (compact) group.add(compact);
    const bones = motions.map((_fn, i) => close.getObjectByName('move' + i)!);
    const stance = bones.filter((o) => o.userData.leg).map(footSolver);
    return {
      group,
      step: (walk: number, amount: number, ground: (x: number, z: number) => number) => {
        for (const adjust of stance) adjust(walk, amount, ground);
      },
      pose: (t: number, walk: number, feeding = 0, remote = false) => {
        if (compact) {
          compact.visible = remote;
          close.visible = !remote;
          if (remote) {
            compact.rotation.z = 0.046 * Math.sin(t * 1.41);
            return;
          }
        }
        motions.forEach((f, i) => f(bones[i]!, t, walk, feeding));
      },
    };
  };
}
export type Model = ReturnType<ReturnType<typeof design>>;
