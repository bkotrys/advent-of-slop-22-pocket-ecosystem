import * as T from 'three';
import { V, PI, TAU, texture, random, soft } from './material';
import { terrains, tide, nests, curvature } from './skinland';
import type { HostSite } from './hosts';
import { crowns } from './crowns';
import { orchard } from './orchard';
import { clamp } from './ecology';
const { cos, sin, hypot } = Math;

// The flow runs down both sides of the raised ridge. Small swimmers shelter
// behind the lobes along the waterline and scatter when the host is touched.
function rill(site: HostSite) {
  const { realm } = site;
  const { bed, width } = terrains[site.role]!;
  const geom = new T.PlaneGeometry(1, 1, 18, 292);
  const pos = geom.attributes.position!,
    uv = geom.attributes.uv!;
  const pigment = new T.Color(realm === 2 ? 0xff9637 : realm === 1 ? 0x80e8ff : 0x379f91).lerp(
    new T.Color(site.water),
    realm === 0 ? 0.97 : 0.41,
  );
  for (let i = 0; i < pos.count; i++) {
    const u = uv.getX(i) * 2 - 1;
    const z = (uv.getY(i) - 0.5) * 25.62;
    const x = bed(z) + u * (width(z) + 0.17);
    pos.setXYZ(i, x, tide(x, z) + 0.006 * cos(z * 12 + u * 5), z);
  }
  geom.computeVertexNormals();
  const time = { value: 0 },
    waves = { value: new V(0, 0, 81) },
    flow = { value: 1 };
  const sheet = new T.MeshPhysicalMaterial({
    color: pigment,
    emissive: pigment,
    emissiveIntensity: 0.17,
    map: texture('velvet'),
    roughness: 0.183,
    metalness: 0.24,
    clearcoat: 0.71,
    clearcoatRoughness: 0.22,
    iridescence: 0.24,
    transparent: true,
    opacity: 0.87,
    depthWrite: false,
    side: T.DoubleSide,
  });
  sheet.forceSinglePass = true;
  sheet.onBeforeCompile = (shader) => {
    shader.uniforms.vaFlow = time;
    shader.uniforms.vaSignal = waves;
    shader.uniforms.vaStrength = flow;
    shader.vertexShader =
      'varying vec3 vaRiver;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
       #include <begin_vertex>
       vaRiver=position;
     `,
      );
    shader.fragmentShader =
      'varying vec3 vaRiver; uniform float vaFlow,vaStrength;uniform vec3 vaSignal;\n' +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
         vec2 p=vaRiver.xz;
         float ribbon=2.*vMapUv.x-1.;
         float side=abs(ribbon);
         float current=abs(p.y)*1.51-vaFlow*.81;
         vec2 swash=vec2(ribbon*.26+.108*cos(current*1.41),current*.18);
         vec3 flakes=texture2D(map,fract(swash+vec2(.048*sin(current*5.),.068*sin(ribbon*18.)))).rgb;
         float glint=dot(flakes,vec3(.243,.72,.037));
         float d=length(p-vaSignal.xy);
         float ring=exp(-abs(d-vaSignal.z*6.37)*3.);
         float crest=sin(current*22.+p.x*3.+cos(ribbon*13.+current*1.75)+ring*5.);
         float plait=.5+.5*cos(ribbon*43.+sin(vaRiver.z*7.-current*2.7)*1.371+flakes.b*4.8);
         float line=pow(max(0.,plait),9.)*(.176+glint*3.1+ring);
         vec2 eddy=vec2(4.5*ribbon+sin(current*2.7),current*3.48+sin(p.x*3.65));
         float jet=sin(eddy.x+eddy.y*.46+sin(eddy.y+cos(eddy.x*2.5)));
         line+=.51*pow(abs(jet),13.)*smoothstep(.07,.55,side);
         float edge=smoothstep(.43,.91,side);
         float foam=smoothstep(.646,1.17,side+.093*crest+.122*line+jet*.151);
         diffuseColor.rgb*=.239+.28*edge+glint+line*.33+crest*.061;
         diffuseColor.rgb+=vec3(.39,.75,.73)*foam+vec3(.064,.091,.102)*pow(max(0.,jet),23.);
         diffuseColor.a*=1.-smoothstep(.88,1.,side);
       `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
         #include <normal_fragment_maps>
         normal=normalize(normal+vec3(.076*crest,.041*sin(current*17.+line),.039*plait));
       `,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `
         #include <emissivemap_fragment>
         totalEmissiveRadiance*=vaStrength*(.45+.16*crest+.47*edge+line+foam+.48*ring);
       `,
        );
  };
  const river = new T.Mesh(geom, sheet);
  river.receiveShadow = true;
  const larva = new T.SphereGeometry(1, 9, 7);
  const lp = larva.attributes.position!;
  for (let i = 0; i < lp.count; i++) {
    const z = lp.getZ(i),
      scale = 0.54 + 0.35 * cos(z * 5 + 0.44);
    lp.setXYZ(i, lp.getX(i) * scale + 0.46 * z * z, lp.getY(i) * scale, z * 3.21);
  }
  larva.computeVertexNormals();
  const hatchlings = new T.InstancedMesh(
    larva,
    new T.MeshStandardMaterial({
      color: 0xffe6a3,
      emissive: 0xffb564,
      emissiveIntensity: 0.49,
      metalness: 0.31,
      roughness: 0.27,
    }),
    164,
  );
  hatchlings.frustumCulled = false;
  const spray = new T.Points(
    new T.BufferGeometry().setFromPoints(Array.from({ length: 233 }, () => new V())),
    new T.PointsMaterial({
      color: 0xedfff1,
      transparent: true,
      size: 0.0031,
      map: soft(true),
      opacity: 0.95,
      depthWrite: false,
      blending: T.AdditiveBlending,
    }),
  );
  spray.frustumCulled = false;
  const piece = new T.Object3D();
  const p = spray.geometry.attributes.position!;
  function frame(t: number, signal: T.Vector3, blessed: boolean, nutrient: number) {
    time.value = t;
    waves.value = signal;
    flow.value = 1 + 0.56 * nutrient + (blessed ? 0.479 : 0);
    for (let i = 0; i < hatchlings.count; i++) {
      const school = Math.floor(i / 11);
      const dir = school % 2 ? -1 : 1;
      const speed = 0.56 + 0.25 * sin(school * 5.31);
      const age = (t * speed + school * 2.931 + 0.19 * (i % 11)) % 11.8;
      const z = age * dir;
      const lane = 0.55 * sin(school * 3.7 + t * 0.47) + 0.238 * cos(i * 24 + t * 1.45);
      const x = bed(z) + lane * width(z);
      const response = Math.max(0, 1 - Math.abs(hypot(x - signal.x, z - signal.y) - signal.z * 6.37) * 0.94);
      const s = (0.013 + 0.018 * sin(i * 8.46) ** 2) * clamp(age * 2) * clamp((11.8 - age) * 1.8);
      piece.position.set(x + 0.19 * response * cos(i), tide(x, z) + 0.008 + response * 0.283, z);
      piece.scale.set(s, s, s);
      const step = dir * 0.03;
      piece.rotation.set(
        0.053 * z,
        Math.atan2(bed(z + step) - bed(z), step) + 0.31 * sin(t * 16 + i * 8.7),
        0.12 * sin(t * 7 + i),
      );
      piece.updateMatrix();
      hatchlings.setMatrixAt(i, piece.matrix);
    }
    hatchlings.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < p.count; i++) {
      const z = ((i * 5.917 + t * 1.08) % 12.21) * (i % 2 ? -1 : 1);
      const x = bed(z) + width(z) * sin(i * 0.937 + t * 0.23);
      p.setXYZ(i, x, tide(x, z) + 0.016 + 0.069 * sin(i * 5 + t * 3) ** 8, z);
    }
    p.needsUpdate = true;
  }
  return { river, hatchlings, spray, frame };
}

function reef(site: HostSite) {
  const { realm } = site;
  const { bed, width, bank, contact: shellAt } = terrains[site.role]!;
  const rng = random(0x891fc + realm * 178 + 173 * (site.role - 1) + site.index * 255);
  const group = new T.Group();
  const o = new T.Object3D();
  const stones: T.Matrix4[] = [],
    hues: T.Color[] = [],
    eggs: T.Matrix4[] = [],
    yolks: T.Matrix4[] = [],
    plates: T.Matrix4[] = [],
    fans: T.Matrix4[] = [],
    fronds: T.Matrix4[] = [];
  const shell = texture('dermis'),
    membrane = texture('lamella'),
    mineral = texture('crag');
  const cool = realm === 1,
    hot = realm === 2;
  const glow = cool ? 0x78baff : hot ? 0xff5927 : 0xfab342;
  const base = cool ? 0x9abff3 : hot ? 0xc44424 : 0x378885;
  function put(stack: T.Matrix4[]) {
    o.updateMatrix();
    stack.push(o.matrix.clone());
  }
  const ledges = new T.SphereGeometry(1, 11, 8);
  const surface = ledges.attributes.position!;
  for (let i = 0; i < surface.count; i++) {
    const x = surface.getX(i),
      y = surface.getY(i),
      z = surface.getZ(i);
    const r = 1 + 0.105 * sin(x * 9 + y * 2.3) * cos(z * 6.9);
    surface.setXYZ(i, x * r * (1 - 0.28 * y), y * r, z * r);
  }
  ledges.computeVertexNormals();
  function rock(x: number, z: number, r: number) {
    const y = shellAt(x, z);
    o.position.set(x, y - 0.188 * r - 0.013, z);
    o.rotation.set(0.43 * (rng() - 0.5), rng() * TAU, 0.71 * (rng() - 0.5));
    o.scale.set(r * (0.61 + 0.56 * rng()), r * (0.58 + 0.61 * rng()), r);
    put(stones);
    hues.push(new T.Color(rng() < 0.72 ? base : 0xc2aa78).multiplyScalar(0.78 + 1.15 * rng()));
  }
  for (let i = 0; i < 1073; i++) {
    const z = (rng() - 0.5) * 24.1;
    const shoulder = rng() ** 2 * 0.873 + 0.043;
    const x = bed(z) + (i % 2 ? -1 : 1) * (width(z) + shoulder);
    rock(x, z, 0.018 + 0.16 * rng() ** 3);
  }
  // Tubular nesting cones with a flared lip. Thin, ridged shell panels
  // are laid in a spiral around each colony's brood chamber.
  const tube = new T.LatheGeometry(
    [
      [0.29, -0.18],
      [0.314, 0.03],
      [0.194, 0.25],
      [0.113, 0.62],
      [0.16, 0.83],
      [0.233, 0.93],
      [0.229, 0.964],
      [0.153, 0.98],
      [0.115, 0.88],
      [0.027, 0.69],
    ].map(([r, y]) => new T.Vector2(r!, y!)),
    13,
  );
  const tp = tube.attributes.position!;
  for (let i = 0; i < tp.count; i++) {
    const y = tp.getY(i),
      a = Math.atan2(tp.getZ(i), tp.getX(i));
    tp.setXYZ(i, tp.getX(i) + 0.29 * y * y, y + 0.071 * y * sin(5 * a), tp.getZ(i) + 0.056 * sin(5 * y));
  }
  tube.computeVertexNormals();
  const blade = new T.PlaneGeometry(1, 1, 8, 15);
  const bp = blade.attributes.position!,
    uv = blade.attributes.uv!;
  const colors: number[] = [];
  for (let i = 0; i < bp.count; i++) {
    const v = uv.getY(i),
      u = uv.getX(i) - 0.5;
    const lobe = sin(PI * v) ** 0.47;
    const w = (0.51 + 0.067 * sin(25 * v)) * lobe;
    const bend = v * v * 0.58 + 0.078 * cos(9 * v) * v;
    bp.setXYZ(
      i,
      w * u + 0.091 * sin(v * 5),
      v + 0.08 * u * sin(v * 6),
      bend + 0.13 * lobe * (1 - 2 * Math.abs(u)) + 0.041 * lobe * sin(39 * u),
    );
    colors.push(0.19 + 0.79 * v, 0.165 + 0.61 * v, 0.158 + 0.39 * v);
  }
  blade.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  blade.computeVertexNormals();
  for (let i = 0; i < 193; i++) {
    const a = TAU * rng(),
      d = 0.19 + 0.71 * Math.sqrt(rng());
    const x = cos(a) * d * 24.4,
      z = sin(a) * d * 13.9;
    if (bank(x, z) < 0.18) continue;
    const size = 0.081 + 0.51 * rng() ** 2;
    for (let j = 0; j < 4; j++)
      rock(x + size * cos(j * 2.47), z + size * sin(j * 2.47), size * (0.14 + 0.58 * rng()));
    for (let j = 0; j < 7; j++) {
      const b = j * 2.39;
      const scale = (0.57 + rng() * 0.49) * size * (1.34 + 0.42 * sin(x - 0.731 * z));
      o.position.set(x + 0.17 * size * cos(b), shellAt(x, z) - 0.06, z + 0.17 * size * sin(b));
      o.rotation.set(0.31 + 0.36 * rng(), b, 0.15 * cos(b * 4.2), 'YXZ');
      o.scale.setScalar(scale);
      put(fronds);
    }
  }
  // Long quills grow taller at the rim, preserving the sight line into the
  // stream valley and giving the far side a recognisable profile.
  for (let i = 0; i < (site.role === 3 ? 81 : 39); i++) {
    const a = 2.399963 * i,
      d = 0.37 + 0.47 * rng();
    const x = d * 23 * cos(a),
      z = d * 12.7 * sin(a);
    if (bank(x, z) < 0.49 || curvature(x, z) < 0.3) continue;
    const size = (0.44 + 1.33 * rng() ** 2) * (0.51 + d);
    for (let j = 0; j < 6; j++) {
      const b = j * 2.39;
      const k = size * (1 - j * 0.106);
      const u = x + 0.197 * j * cos(b),
        v = z + 0.194 * j * sin(b);
      o.position.set(u, shellAt(u, v) - 0.11, v);
      o.rotation.set(0.151 * cos(b), b, 0.27 * sin(a + b));
      o.scale.set(k * 0.79, k * 1.344, k * 0.79);
      put(plates);
      if (j % 2 === 0) {
        o.position.set(u, shellAt(u, v) - 0.06, v);
        o.rotation.set(0.37, b + 0.21, 0.16 * cos(b), 'YXZ');
        o.scale.set(0.73 * k, k, 0.73 * k);
        put(fans);
      }
    }
  }
  // Egg clusters nestle beneath each nursery. The yolk and the surrounding
  // membrane occupy distinct depths, so their silhouettes separate up close.
  for (const [x, z] of nests) {
    for (let i = 0; i < 32; i++) {
      const a = i * 2.39;
      const d = 0.49 * Math.sqrt(i / 32);
      const u = x + cos(a) * d,
        v = z + sin(a) * d;
      const r = 0.044 + 0.079 * rng() ** 2;
      o.position.set(u, shellAt(u, v) + r * 0.69, v);
      o.rotation.set(0.155 * sin(i), i * 2.43, 0.213 * cos(i));
      o.scale.set(r, 0.95 * r + r * rng() * 0.53, r);
      put(eggs);
      o.scale.multiplyScalar(0.67);
      put(yolks);
    }
    for (let i = 0; i < 11; i++) {
      const a = (i * TAU) / 11,
        d = 0.54 + rng() * 0.162;
      const u = x + cos(a) * d,
        v = z + sin(a) * d;
      o.position.set(u, shellAt(u, v) - 0.058, v);
      o.rotation.set(0.21 * cos(a), a, -0.25 * cos(a), 'YXZ');
      const k = 0.29 + rng() * 0.43;
      o.scale.set(k * 0.61, k, k * 0.61);
      put(fans);
    }
  }
  function batch(g: T.BufferGeometry, m: T.Material, poses: T.Matrix4[]) {
    const mesh = new T.InstancedMesh(g, m, poses.length);
    for (let i = 0; i < poses.length; i++) mesh.setMatrixAt(i, poses[i]!);
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  }
  const kelp = new T.MeshPhysicalMaterial({
    color: hot ? 0xff9078 : cool ? 0xcafbff : 0xa4dcc7,
    roughness: 0.33,
    metalness: 0.153,
    vertexColors: true,
    map: shell,
    bumpMap: shell,
    bumpScale: 0.0019,
    emissiveMap: shell,
    emissive: base,
    emissiveIntensity: 0.41,
    side: T.DoubleSide,
    clearcoat: 0.31,
  });
  const time = { value: 0 };
  kelp.onBeforeCompile = (s) => {
    s.uniforms.vaBreeze = time;
    s.vertexShader =
      'uniform float vaBreeze;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
       #include <begin_vertex>
       transformed.x+=.171*uv.y*uv.y*sin(vaBreeze*2.1+instanceMatrix[3].x*1.71+uv.y);
    `,
      );
  };
  const stony = batch(
    ledges,
    new T.MeshStandardMaterial({
      map: mineral,
      bumpMap: mineral,
      bumpScale: 0.0021,
      roughness: 0.48,
      emissiveMap: mineral,
      emissive: 0x9abab1,
      emissiveIntensity: 0.21,
      metalness: 0.18,
    }),
    stones,
  );
  hues.forEach((c, i) => stony.setColorAt(i, c));
  batch(blade, kelp, fronds);
  batch(
    blade,
    new T.MeshPhysicalMaterial({
      map: membrane,
      color: cool ? 0x9d97ff : hot ? 0xff8051 : 0xffbf79,
      emissiveMap: membrane,
      emissive: glow,
      emissiveIntensity: 0.64,
      side: T.DoubleSide,
      clearcoat: 0.51,
      iridescence: 0.54,
      vertexColors: true,
    }),
    fans,
  );
  batch(
    tube,
    new T.MeshPhysicalMaterial({
      map: shell,
      bumpMap: shell,
      bumpScale: 0.012,
      roughness: 0.36,
      metalness: 0.21,
      clearcoat: 0.37,
      emissiveMap: shell,
      emissive: base,
      emissiveIntensity: 0.21,
      side: T.DoubleSide,
    }),
    plates,
  );
  const marble = new T.SphereGeometry(1, 10, 7);
  batch(
    marble,
    new T.MeshPhysicalMaterial({
      transparent: true,
      opacity: 0.43,
      depthWrite: false,
      metalness: 0.46,
      roughness: 0.18,
      iridescence: 0.83,
      color: 0xbbf6ff,
      clearcoat: 0.78,
    }),
    eggs,
  );
  const embryo = new T.MeshStandardMaterial({ map: membrane, emissive: glow, emissiveIntensity: 0.36 });
  batch(marble, embryo, yolks);
  return { group, time, embryo };
}
export function delta(site: HostSite) {
  const arches = crowns(site);
  const river = rill(site),
    garden = reef(site);
  const group = new T.Group();
  group.add(arches.group, river.river, river.hatchlings, river.spray, garden.group, orchard(site, garden.time));
  function frame(t: number, signal: T.Vector3, blessed: boolean, nutrient: number) {
    river.frame(t, signal, blessed, nutrient);
    arches.frame(t, signal, blessed);
    garden.time.value = t;
    garden.embryo.emissiveIntensity = 0.33 + 0.24 * sin(t * 3) ** 4 + nutrient * 0.49 + (blessed ? 0.41 : 0);
  }
  return { group, frame };
}
