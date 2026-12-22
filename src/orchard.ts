import * as T from 'three';
import type { HostSite } from './hosts';
import { PI, TAU, random, texture } from './material';
import { terrains, nests, curvature } from './skinland';
const { sin, cos, hypot, abs } = Math;

// Ribbed filter trees from the skin's sheltered folds. The entire profile
// returns along the inside of the cup so a low camera can see the gills.
function chalice(site: HostSite) {
  const { realm, role } = site;
  const shape = [
    [0.069, -0.124],
    [0.099, 0.02],
    [0.052, 0.128],
    [0.033, 0.32],
    [0.021, 0.48],
    [0.035, 0.64],
    [0.071, 0.71],
    [0.112, 0.765],
    [0.174, 0.797],
    [0.246, 0.812],
    [0.327, 0.817],
    [0.395, 0.856],
    [0.41, 0.888],
    [0.39, 0.908],
    [0.353, 0.88],
    [0.29, 0.841],
    [0.229, 0.834],
    [0.171, 0.837],
    [0.118, 0.846],
    [0.083, 0.886],
    [0.068, 0.94],
    [0.019, 0.961],
    [0.002, 0.96],
  ] as const;
  const spokes = role === 1 ? (realm === 1 ? 8 : realm === 2 ? 11 : 7) : [5, 7, 9, 13, 16, 6][role]!;
  const g = new T.LatheGeometry(
    shape.map(([x, y]) => new T.Vector2(x, y)),
    spokes * 6,
  );
  const p = g.attributes.position!,
    uv = g.attributes.uv!;
  const colors: number[] = [];
  for (let i = 0; i < p.count; i++) {
    const u = uv.getX(i),
      v = uv.getY(i);
    const a = TAU * u,
      t = p.getY(i),
      rad = hypot(p.getX(i), p.getZ(i));
    const crest = rad / 0.41;
    const rib = sin(a * spokes + crest * 2.7),
      lace = cos(a * spokes * 3 + crest * 4.76);
    const cup = T.MathUtils.smoothstep(t, 0.61, 0.8);
    const width = [1.11, 1, 0.62, 0.86, 1.3, 0.73][role]!;
    const flare = (1 + cup * (0.117 * rib + 0.034 * lace + 0.062 * sin(a * 3))) * width;
    const x = sin(a) * rad * flare + (role === 2 ? -0.426 : 0.122) * t * t - 0.041 * sin(6.7 * t);
    const z = cos(a) * rad * flare + 0.09 * sin(3.41 * t);
    const y =
      t +
      cup * crest * (0.069 * rib + 0.011 * lace + 0.056 * cos(a * 3)) +
      (realm === 1 ? 0.121 * crest * crest : realm === 2 ? -0.118 * crest : 0) +
      [0.19, 0, -0.28, 0.14, -0.121, 0.213][role]! * cup * crest ** 2;
    p.setXYZ(i, x, y, z);
    const shade = (0.17 + 0.54 * Math.max(0, t) + 0.27 * cup) * (0.92 + 0.17 * rib + 0.137 * lace);
    const rim = crest ** 8;
    colors.push(
      shade * (0.31 + 0.69 * cup + 0.57 * rim),
      shade * (0.31 + 0.38 * cup + 0.7 * rim),
      shade * (0.36 + 0.19 * cup + 0.43 * rim),
    );
    uv.setXY(i, u * 3, v);
  }
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  g.computeVertexNormals();
  return g;
}

function moss() {
  const g = new T.PlaneGeometry(1, 1, 4, 9);
  const p = g.attributes.position!,
    uv = g.attributes.uv!;
  const c: number[] = [];
  for (let i = 0; i < p.count; i++) {
    const u = uv.getX(i) * 2 - 1,
      v = uv.getY(i);
    const w = 0.001 + 0.084 * sin(v * PI) ** 0.68;
    p.setXYZ(
      i,
      u * w + 0.14 * v * v,
      v - 0.16,
      0.39 * v * v + 0.036 * sin(PI * v) * (1 - abs(u)) + 0.014 * sin(PI * v * 2 + u * 5.31),
    );
    c.push(0.046 + 0.88 * v ** 2, 0.137 + 0.82 * v, 0.121 + 0.69 * v * v);
  }
  g.setAttribute('color', new T.Float32BufferAttribute(c, 3));
  g.computeVertexNormals();
  return g;
}

export function orchard(site: HostSite, wind: { value: number }) {
  const { realm, role } = site;
  const group = new T.Group();
  const { bed, width, bank, contact: shellAt } = terrains[site.role]!;
  const tree = new T.MeshPhysicalMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    roughness: 0.378,
    metalness: 0.09,
    clearcoat: 0.4,
    clearcoatRoughness: 0.29,
    bumpMap: texture('lamella'),
    bumpScale: 0.0018,
    iridescence: 0.29,
  });
  tree.onBeforeCompile = (s) => {
    s.uniforms.vaWind = wind;
    s.vertexShader =
      'uniform float vaWind;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
    #include <begin_vertex>
    float phase=vaWind*1.41+instanceMatrix[3].x*1.09+instanceMatrix[3].z*.641;
    float swaying=sin(phase)+.36*cos(phase*1.568);
    transformed.x+=.057*swaying*position.y*position.y;
    transformed.z+=.029*sin(phase+.62)*position.y*position.y;
    transformed.y+=.045*sin(phase+uv.x*6.283)*smoothstep(.76,.88,position.y);
   `,
      );
    s.fragmentShader = s.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `
     #include <emissivemap_fragment>
     vec3 sheet=texture2D(bumpMap,vBumpMapUv).rgb;
     float veins=sin(vBumpMapUv.x*94.2478+sheet.g*3.9+vBumpMapUv.y*5.61);
     float vein=pow(.5+.5*veins,8.);
     float seam=1.-smoothstep(.009,.058,abs(vBumpMapUv.y-.584));
     float cap=smoothstep(.316,.49,vBumpMapUv.y);
     float thin=pow(1.-clamp(abs(dot(normal,normalize(vViewPosition))),0.,1.),2.);
     diffuseColor.rgb*=.62+.64*sheet.r+vein*.52;
     totalEmissiveRadiance+=diffuseColor.rgb*(.026+cap*(.13+sheet.r*.12+seam*.78+.23*vein+thin*.89));
   `,
    );
  };
  const leaf = new T.MeshStandardMaterial({
    roughness: 0.39,
    bumpMap: texture('velvet'),
    bumpScale: 0.0013,
    metalness: 0.104,
    vertexColors: true,
    side: T.DoubleSide,
  });
  leaf.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `
        #include <emissivemap_fragment>
        vec2 leaf=vBumpMapUv;
        float fibre=texture2D(bumpMap,leaf).g;
        float rib=exp(-abs(leaf.x-.5)*68.);
        diffuseColor.rgb*=.57+fibre*1.95+.41*rib+.107*sin(leaf.x*58.+leaf.y*11.);
        totalEmissiveRadiance+=diffuseColor.rgb*(.079+.34*rib+.34*fibre);
      `,
    );
    s.uniforms.vaWind = wind;
    s.vertexShader =
      'uniform float vaWind;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
     #include <begin_vertex>
     vec2 site=instanceMatrix[3].xz;
     transformed.x+=uv.y*uv.y*(.084*sin(vaWind*2.7+site.y*.91+site.x*2.9)+.064*cos(vaWind*4.71+site.y*3.1));
   `,
      );
  };
  const rng = random(0xd405f + realm * 641 + (site.role - 1) * 223 + site.index * 318);
  const stem = new T.Object3D();
  const positions: T.Matrix4[] = [],
    hues: T.Color[] = [];
  const stems: T.Matrix4[] = [],
    tints: T.Color[] = [];
  const color = (warm: number, ice: number, hot: number) =>
    new T.Color(realm === 1 ? ice : realm === 2 ? hot : warm);
  const dark = color(0x39715d, 0x5966c5, 0xa4482c),
    light = color(0xc8ee89, 0x9fe5f6, 0xffd675);
  const fire = color(site.tree, 0x514bb7, 0x911d16).lerp(new T.Color(site.tree), role === 1 ? 0 : 0.62),
    sun = color(site.tip, 0xeaafff, 0xffdc5d).lerp(new T.Color(site.tip), role === 1 ? 0 : 0.62);
  function tuft(x: number, z: number, r: number, n: number) {
    const shade = dark.clone().lerp(light, rng() ** 2 * 0.79);
    for (let i = 0; i < n; i++) {
      const a = i * 2.399963,
        d = r * (0.14 + 1.66 * rng());
      const u = x + d * cos(a),
        v = z + d * sin(a);
      if (bank(u, v) < 0.089) continue;
      const h = r * (0.41 + rng() * 0.91);
      stem.position.set(u, shellAt(u, v) - 0.016, v);
      stem.scale.set(h * (0.51 + rng() * 0.89), h, h);
      stem.rotation.set(0.63 * rng() - 0.18, a, 0.381 * sin(i), 'YXZ');
      stem.updateMatrix();
      stems.push(stem.matrix.clone());
      tints.push(shade.clone().multiplyScalar(0.56 + rng() * 0.82));
    }
  }
  function grove(x: number, z: number, h: number, n: number) {
    const bright = rng() * 0.69;
    for (let i = 0; i < n; i++) {
      const a = 2.399963 * i + x * 0.74;
      const d = h * 0.294 * Math.sqrt(i);
      const u = x + cos(a) * d,
        v = z + sin(a) * d;
      if (bank(u, v) < 0.26 || curvature(u, v) < 0.37) continue;
      const size = h * (role === 2 ? 1.32 : role === 0 ? 0.82 : 1) * (1 - 0.114 * i) * (0.84 + 0.27 * rng());
      const w = size * (0.38 + 0.57 * rng());
      stem.position.set(u, shellAt(u, v) - 0.042, v);
      stem.scale.set(w, size, w);
      stem.rotation.set(0.167 * sin(a), a, 0.23 * cos(a), 'ZXY');
      stem.updateMatrix();
      positions.push(stem.matrix.clone());
      hues.push(
        fire
          .clone()
          .lerp(sun, (bright + rng() * 0.31) ** 2)
          .multiplyScalar(0.286 + 0.45 * rng()),
      );
      tuft(u, v, 0.086 + size * 0.116, 13);
    }
  }
  for (const [x, z, r] of [
    [-4.9, -2.61, 1.98],
    [3.68, -3.39, 2.52],
    [7.69, -0.61, 2.39],
    [-8.75, 2.11, 2.18],
    [-3.63, -6.11, 2.86],
    [5.16, -7.39, 3.55],
    [8.2, 5.1, 1.84],
    [-5.46, 3.8, 1.27],
  ] as const)
    grove(
      role === 1 ? x : x * (role % 2 ? -1 : 1) + 0.93 * cos(site.seed + x),
      z + 0.49 * sin(site.seed + z) * (role === 1 ? 0 : 1),
      r,
      role === 3 ? 3 : 5,
    );
  for (let i = 0; i < 64; i++) {
    const a = TAU * rng(),
      d = 0.3 + 0.59 * Math.sqrt(rng());
    const x = d * 22.3 * cos(a),
      z = d * 12.69 * sin(a);
    if (hypot(x / 9.81, z / 6.81) < 1 || nests.some(([u, v]) => hypot(u - x, v - z) < 1.86)) continue;
    grove(x, z, 0.63 + 2.64 * rng() ** 1.18, 3 + Math.floor(4 * rng()));
  }
  for (let i = 0; i < 327; i++) {
    const a = rng() * TAU,
      d = 0.88 * Math.sqrt(rng());
    const x = d * 24 * cos(a),
      z = d * 13.4 * sin(a);
    tuft(x, z, 0.106 + 0.319 * rng() ** 1.5, 12);
  }
  for (let i = 0; i < 238; i++) {
    const z = (rng() - 0.5) * 23;
    tuft(bed(z) + (i % 2 ? -1 : 1) * (width(z) + 0.16 + 1.21 * rng() ** 2), z, 0.072 + 0.193 * rng() ** 2, 11);
  }
  function install(geo: T.BufferGeometry, mat: T.Material, poses: T.Matrix4[], tint: T.Color[]) {
    const mesh = new T.InstancedMesh(geo, mat, poses.length);
    for (let i = 0; i < poses.length; i++) {
      mesh.setMatrixAt(i, poses[i]!);
      mesh.setColorAt(i, tint[i]!);
    }
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  install(chalice(site), tree, positions, hues);
  install(moss(), leaf, stems, tints);
  return group;
}
