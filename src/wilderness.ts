import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { V, PI, TAU, mix, random, texture } from './material';
import { cosmos } from './cosmos';
import { highlands } from './exosphere';
import { island } from './island';
import { shallows } from './stream';
import { springs } from './springs';
import { thicket } from './thicket';
import type { Block } from './travel';
import { landmarks } from './landmarks';
import { houses } from './life';
import { clamp } from './ecology';
const { sin, cos, hypot } = Math;
const swatch = [
  {
    stone: 0x566351,
    grass: 0xa2c984,
    ground: 0x99a87e,
    shade: 0x22585a,
    sky: 0xebe2b6,
    mist: 0x8cafa1,
    water: 0x145661,
    bloom: 0xe9a758,
  },
  {
    stone: 0xa4b9d1,
    grass: 0x94c4ee,
    ground: 0x839cbd,
    shade: 0x414588,
    sky: 0xffe6f4,
    mist: 0x92adcf,
    water: 0x317698,
    bloom: 0x95edff,
  },
  {
    stone: 0x483633,
    grass: 0xc55334,
    ground: 0x9b563c,
    shade: 0x5c253a,
    sky: 0xffc383,
    mist: 0xb8603e,
    water: 0x971c06,
    bloom: 0xff5b18,
  },
];
export const boundary = 54;
export const channel = (z: number) => -9.7 - 3.1 * cos(z * 0.24) + 1.8 * sin(z * 0.56);
export function height(x: number, z: number) {
  const n = 0.113 * sin(x * 1.03 + z * 0.44) + 0.108 * cos(z * 0.62 - x * 0.82) + 0.209 * sin(z * 0.32 + x * 0.26);
  const d = hypot(x, z);
  const hills = 2.53 * sin(0.116 * x - 0.061 * z) + 1.34 * cos(0.198 * z) + 0.61 * sin(0.382 * x + sin(0.178 * z));
  const b = Math.abs(x - channel(z));
  const y = n + clamp((d - 7) / 27) * (1.8 + hills) + 0.061 * sin(x * 3.1) * cos(z * 2.7);
  const k = clamp((b - 2.2) / 5.8);
  return mix(-0.63 + 0.119 * sin(z) + n * 0.24, y, k * k * (3 - 2 * k));
}
function groundMesh(r: number, l: number) {
  const colors = swatch[r]!,
    map = texture('moss');
  map.wrapS = map.wrapT = T.MirroredRepeatWrapping;
  const g = new T.PlaneGeometry(126, 126, 176, 176);
  g.rotateX(-PI / 2);
  const positions = g.attributes.position!,
    uv = g.attributes.uv!;
  const col: number[] = [];
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i),
      z = positions.getZ(i),
      y = height(x, z);
    const d = hypot(x, z);
    positions.setY(i, y - clamp((d - 60) / 3) * 8.71);
    if (d > 62.16) positions.setXYZ(i, (62.16 * x) / d, -3.12, (62.16 * z) / d);
    const f = l === 2 ? 4.7 : 8.1;
    uv.setXY(i, (x + 0.31 * sin(0.47 * z)) / f, (z + 0.24 * cos(x * 0.51)) / f);
    const c = new T.Color(colors.ground);
    if (x < -10) c.lerp(new T.Color(0x9fbdde), clamp((-10 - x) / 17));
    if (x > 12) c.lerp(new T.Color(0xcf7550), clamp((x - 12) / 17));
    const path = Math.abs(x - 2.01 * sin(z * 0.26) - 3.36 * sin(z * 0.1));
    const trail = clamp((1.85 + cos(2 * z) * 0.16 - path) * 1.25);
    c.lerp(new T.Color(colors.stone), 0.28 + 0.28 * sin(z * 0.74 + x * 0.31) * cos(0.19 * z - 0.27 * x));
    c.lerp(new T.Color(r === 0 ? 0xc1ac80 : r === 1 ? 0xdecfe5 : 0xb19778), trail * 0.8);
    c.multiplyScalar((r === 0 ? 1.13 : 1.55) * (0.81 + 0.19 * cos(z * 0.31) * sin(x * 0.83)));
    col.push(c.r, c.g, c.b);
  }
  g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  const mat = new T.MeshStandardMaterial({
    map,
    bumpMap: map,
    bumpScale: 0.061,
    roughness: 0.8,
    vertexColors: true,
  });
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec3 vaGround;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvaGround=position;');
    shader.fragmentShader =
      'varying vec3 vaGround;\n' +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `
      vec4 field=texture2D(map,vMapUv);
      float lum=dot(field.rgb,vec3(.2126,.7152,.0722));
      vec3 grit=texture2D(map,vMapUv*3.6+vec2(.884)).rgb;
      vec3 scanned=mix(field.rgb,vec3(lum),${r === 0 ? '.48' : '.96'});
      diffuseColor.rgb*=scanned*(1.85+1.6*grit);
      float ice=smoothstep(14.,25.,-vaGround.x+3.*sin(vaGround.z*.35));
      float crust=smoothstep(.04,.31,lum+.31*grit.g+vaGround.y*.058+.044*cos(vaGround.x*.53));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.387,.561,.76)*(.53+1.7*lum+grit.r),ice*(.13+.84*crust));
      float ash=smoothstep(14.,26.,vaGround.x-2.*cos(vaGround.z*.49));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.146,.059,.042)*(.34+3.1*lum+1.27*grit.r),ash*.64);
    `,
      );
  };
  const land = new T.Mesh(g, mat);
  land.receiveShadow = true;
  return land;
}

function water(r: number) {
  const palette = swatch[r]!;
  const geo = new T.CircleGeometry(62.49, 192);
  geo.rotateX(-PI / 2);
  const t = { value: 0 };
  const mat = new T.MeshStandardMaterial({
    color: palette.water,
    metalness: 0.27,
    transparent: true,
    opacity: 0.655,
    roughness: 0.19,
    emissive: r === 2 ? 0x902109 : 0x03100e,
  });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.vaTime = t;
    shader.vertexShader =
      'varying vec3 vaRiver;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
       #include <begin_vertex>
       vaRiver=(modelMatrix*vec4(position,1.)).xyz;
    `,
      );
    shader.fragmentShader =
      'varying vec3 vaRiver;uniform float vaTime;\n' +
      shader.fragmentShader.replace(
        '#include <normal_fragment_maps>',
        `
      float tt=vaTime*.74;
      float farWater=smoothstep(45.,115.,length(cameraPosition));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.024,.319,.399),farWater);
      diffuseColor.a+=.25*farWater;
      vec2 river=vaRiver.xz;
      float bed=river.x+9.7+3.1*cos(river.y*.24)-1.8*sin(river.y*.56);
      float rim=abs(bed)+.153*sin(3.2*river.y+tt*1.7)+.073*cos(river.y*4.3+river.x*16.);
      float froth=smoothstep(2.28,3.8,rim)*(1.-smoothstep(3.8,5.,rim));
      diffuseColor.rgb+=vec3(.31,.48,.54)*froth;
      diffuseColor.a+=.135*froth;
      float c=sin(river.y*8.+river.x*.7+tt*2.3)+sin(19.*river.y+sin(river.x*6.+tt)+tt);
      float d=cos(3.*river.y-river.x*1.1+tt)*.5+cos(29.*river.y+river.x*4.+tt);
      normal=normalize(normal+vec3(c*.029,d*.038,d*.04)*(1.-.74*farWater));
      roughnessFactor+=.39*farWater;
      diffuseColor.rgb+=vec3(.06,.08,.063)*smoothstep(1.43,2.,c);
    `,
      );
  };
  const mesh = new T.Mesh(geo, mat);
  mesh.position.y = -0.306;
  mesh.receiveShadow = true;
  return { mesh, t };
}
function scatter(
  geometry: T.BufferGeometry,
  material: T.Material,
  n: number,
  place: (o: T.Object3D, index: number) => T.Color,
) {
  const mesh = new T.InstancedMesh(geometry, material, n);
  const dummy = new T.Object3D();
  for (let i = 0; i < n; i++) {
    const color = place(dummy, i);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    mesh.setColorAt(i, color);
  }
  mesh.receiveShadow = true;
  return mesh;
}
function cliff(r: number, obstacles: Block[]) {
  const shape = new T.IcosahedronGeometry(1, 1);
  const pos = shape.attributes.position!;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      y = pos.getY(i),
      z = pos.getZ(i);
    const k = 1 + 0.193 * sin(7 * x + y * 5) * cos(3 * y - z * 4);
    pos.setXYZ(i, x * k * (y > 0 ? 1 - y * 0.26 : 1), y * k, z * k);
  }
  shape.computeVertexNormals();
  const map = texture('moss');
  const material = new T.MeshStandardMaterial({ map, bumpMap: map, bumpScale: 0.096, roughness: 0.84 });
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      `
      vec3 dark=texture2D(map,vMapUv*1.62).rgb;
      float value=dot(dark,vec3(.21,.72,.07));
      diffuseColor.rgb*=.21+vec3(value)*1.85;
   `,
    );
  };
  const rng = random(r + 281);
  return scatter(shape, material, 997, (o, i) => {
    const x = (rng() - 0.5) * 122,
      z = (rng() - 0.5) * 122,
      d = hypot(x, z);
    let s = 0.016 + 0.45 * rng() ** 4;
    if (d < 6) s *= 0.25;
    if (i < 230 && d > 9) s += clamp((d - 13) / 20) * 2.67 * rng();
    const tall = i < 36 && d > 18 && hypot(Math.abs(x) - 31.4, z - 1.6) > 10;
    if (d > 58) s = 0.0001;
    // Open the grazing trails through the talus around the two outer herds.
    const path = hypot(Math.abs(x) - 31.4, (z - 1.6) * 0.61);
    s *= 0.057 + 0.943 * clamp((path - 4.9) / 4.3);
    o.scale.set(s * (1 + rng()), s * (tall ? 3.26 : 0.74 + rng() * 0.51), s * (1 + 0.97 * rng()));
    o.position.set(x, height(x, z) - s * 0.219, z);
    if (o.scale.y > 1.92)
      obstacles.push({
        x,
        z,
        bottom: o.position.y - 2,
        top: o.position.y + o.scale.y * 1.1,
        radius: 0.9 * Math.max(o.scale.x, o.scale.z),
      });
    o.rotation.set(0.19 * rng(), rng() * TAU, 0.36 * rng() - 0.18);
    return new T.Color(swatch[r]!.stone).multiplyScalar(0.69 + rng() * 0.76);
  });
}

function ribbons(r: number, l: number) {
  const rng = random(863 + r);
  const g = new T.PlaneGeometry(1, 1, 1, 3);
  const pos = g.attributes.position!;
  const col: number[] = [];
  for (let k = 0; k < pos.count; k++) {
    const x = pos.getX(k),
      y = pos.getY(k) + 0.5;
    pos.setXYZ(k, x * (0.004 + 0.113 * sin(y * PI)), y - 0.045, y * y * 0.57);
    col.push(0.16 + 0.96 * y, 0.169 + 0.81 * y, 0.12 + 0.68 * y);
  }
  g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  const mat = new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide });
  const time = { value: 0 };
  mat.onBeforeCompile = (s) => {
    s.uniforms.vaTime = time;
    s.vertexShader =
      'uniform float vaTime;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
       #include <begin_vertex>
       vec3 base=instanceMatrix[3].xyz;
       transformed.x+=.145*sin(.99*vaTime+1.2*base.x+base.z*1.51)*position.y*position.y;
    `,
      );
  };
  const mesh = scatter(g, mat, 5600, (o, i) => {
    const theta = rng() * TAU,
      radius = (i < 4750 ? 55 : 16) * Math.sqrt(rng());
    const x = radius * sin(theta),
      z = radius * cos(theta);
    const h = height(x, z),
      size = (0.083 + 0.66 * rng() ** 2) * (0.72 + 0.37 * cos(z + x * 1.291)) * (l === 2 ? 3.5 : 1);
    const k = h < -0.23 ? 0.014 : size * clamp((hypot(x, z - 9) - 1.12) / 2.86, 0.13, 1);
    o.scale.set(k, k, k);
    o.position.set(x, h - 0.046, z);
    o.rotation.set(0.27 * rng(), rng() * TAU, 0.51 * rng() - 0.21);
    return new T.Color(i % 17 ? swatch[r]!.grass : swatch[r]!.bloom).multiplyScalar(0.28 + 0.6 * rng());
  });
  return { mesh, time };
}
function foliage(r: number, l: number) {
  // Crossed planes in small clusters make up the fine undergrowth. The larger
  // stalks and traversable crowns are curved meshes.
  const quad = new T.PlaneGeometry(1, 1, 1, 1);
  quad.translate(0, 0.456, 0);
  const g = mergeGeometries([quad, quad.clone().rotateY(PI * 0.48)]);
  const uv = g.attributes.uv!;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.492 + 0.004, uv.getY(i) * 0.492 + 0.004);
  const mat = new T.MeshStandardMaterial({
    map: texture('fronds'),
    alphaTest: 0.47,
    side: T.DoubleSide,
    roughness: 0.81,
  });
  const rng = random(7761 + r);
  const tile: number[] = [];
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'attribute vec2 tile;\n' +
      shader.vertexShader.replace(
        '#include <uv_vertex>',
        `
      #include <uv_vertex>
      vMapUv+=tile;
    `,
      );
    if (r > 0)
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <map_fragment>',
        `
      #include <map_fragment>
      float lum=dot(diffuseColor.rgb,vec3(.21,.72,.07));
      diffuseColor.rgb=mix(diffuseColor.rgb,lum*vec3(${r === 1 ? '.71,1.3,1.95' : '1.4,.51,.37'}),.78);
    `,
      );
  };
  mat.customProgramCacheKey = () => String(r);
  const mesh = scatter(g, mat, 2400, (o, i) => {
    const a = TAU * rng(),
      d = Math.sqrt(rng()) * (i < 710 ? 19 : 56);
    const x = sin(a) * d,
      z = cos(a) * d,
      h = height(x, z),
      side = hypot(x, z - 9);
    const clear = Math.abs(x - 2.01 * sin(z * 0.26) - 3.36 * sin(z * 0.1));
    const kind = i % 4;
    const size = (0.26 + 1.41 * rng() ** 2) * (kind === 1 ? 0.96 : 1.21) * (l === 2 ? 2.16 : 1);
    const k = h < -0.29 || side < 2.1 || clear < 1.53 || (Math.abs(x) < 4 && z < 10 && z > -6) ? size * 0.22 : size;
    o.scale.set(k, k * (0.8 + 0.65 * rng()), k);
    o.rotation.set(0, TAU * rng(), 0);
    o.position.set(x, h - 0.063, z);
    tile.push((kind % 2) * 0.5, kind < 2 ? 0.5 : 0);
    return new T.Color(x < -16 ? 0x97e2ff : x > 16 ? 0xff844a : kind === 1 ? 0x96bf8d : 0xddfff1).multiplyScalar(
      0.49 + 0.49 * rng(),
    );
  });
  g.setAttribute('tile', new T.InstancedBufferAttribute(new Float32Array(tile), 2));
  mesh.castShadow = true;
  return mesh;
}

// Reinforced flutes run all the way from the roots to a pleated crown. Their
// profile, color and ring count differ between the three climates.
function canopy(r: number, l: number, obstacles: Block[], wind: { value: number }) {
  const group = new T.Group(),
    rng = random(r * 317 + l * 12);
  const organic = r !== 1;
  const rings = 10,
    ribs = organic ? 24 : 12;
  const surface = new T.PlaneGeometry(1, 1, ribs, rings);
  const v = surface.attributes.position!,
    uv = surface.attributes.uv!;
  const colors: number[] = [];
  for (let i = 0; i < v.count; i++) {
    const u = uv.getX(i),
      t = uv.getY(i),
      a = u * TAU;
    let radius = 0.239 + 0.061 * cos(9 * a + t * 3) + 0.86 * (1 - t) ** 9 + 0.526 * t ** 7;
    if (r === 1) radius = (0.181 + 0.57 * (1 - t) ** 0.5) * (1 + 0.137 * cos(6 * a));
    radius *= 1 + 0.081 * sin(t * 4.9 + a * 2);
    const x = cos(a) * radius + sin(t * 3.1) * 0.409,
      y = t * 6.38 - 0.38,
      z = sin(a) * radius + sin(5 * t) * 0.371;
    v.setXYZ(i, x, y, z);
    const light = 0.68 + 0.23 * cos(a * 8 - t * 5) + t * 0.81;
    colors.push(light, light, 0.87 * light);
  }
  surface.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  surface.computeVertexNormals();
  const cap = new T.PlaneGeometry(1, 1, 126, 16),
    pos = cap.attributes.position!,
    cu = cap.attributes.uv!,
    capCol: number[] = [];
  for (let i = 0; i < pos.count; i++) {
    const a = cu.getX(i) * TAU,
      t = cu.getY(i);
    const lobe = 1 + 0.22 * cos(a * 5) + 0.07 * sin(13 * a);
    const rad = 0.016 + t * 2.83 * lobe;
    const y = 6.11 + 1.311 * t - 1.566 * t * t + t * t * 0.18 * sin(7 * a) + 0.063 * sin(26 * a) * t;
    pos.setXYZ(i, cos(a) * rad, y, sin(a) * rad - 0.32);
    capCol.push(0.59 + t * 0.76, 0.45 + t * 0.66, 0.33 + t * 0.56);
  }
  cap.setAttribute('color', new T.Float32BufferAttribute(capCol, 3));
  cap.computeVertexNormals();
  const wood = texture('crag'),
    silk = texture('mantle');
  const trunk = new T.MeshStandardMaterial({
    color: r === 0 ? 0xc1ac80 : r === 1 ? 0x95c6ee : 0x794534,
    map: r === 1 ? null : wood,
    bumpMap: wood,
    bumpScale: 0.061,
    side: T.DoubleSide,
    roughness: r === 1 ? 0.14 : 0.74,
    metalness: r === 1 ? 0.48 : 0.19,
    vertexColors: true,
  });
  const crown = new T.MeshStandardMaterial({
    map: silk,
    bumpMap: silk,
    bumpScale: 0.036,
    color: r === 2 ? 0xd06344 : 0xffe6c6,
    side: T.DoubleSide,
    vertexColors: true,
    transparent: false,
    emissiveMap: silk,
    emissiveIntensity: 0.29,
    emissive: 0xffbb60,
  });
  // Copper gills in the forest become ridged ice-blue combs in the
  // estuary. Read instance coordinates before the wind transforms them.
  crown.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying float cold,bud,hotCap;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        cold=smoothstep(12.,24.,-instanceMatrix[3].x);
        hotCap=smoothstep(9.,31.,instanceMatrix[3].x);
        bud=.5+.5*cos(instanceMatrix[3].x*.887+instanceMatrix[3].z*2.311);
        float edge=length(transformed.xz);
        transformed.xz*=1.-cold*.26;
        float altitude=smoothstep(52.,109.,length(cameraPosition));
        float a=atan(transformed.x,transformed.z);
        transformed.xz*=1.+altitude*(-.26+.26*bud+.136*sin(a*8.+bud*9.));
        transformed.y+=altitude*(.18*cos(9.*a+bud*5.)+.26*sin(a*3.))*edge;
        transformed.y+=cold*edge*(.31+.46*pow(abs(sin(atan(transformed.x,transformed.z)*7.)),4.));
     `,
      );
    shader.fragmentShader =
      'varying float cold,bud,hotCap;\n' +
      shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `
        #include <emissivemap_fragment>
        float kelvin=dot(texture2D(map,vMapUv).rgb,vec3(.21,.72,.07));
        float distanceFactor=smoothstep(52.,109.,length(cameraPosition));
        float veins=sin(vMapUv.x*289.+cos(vMapUv.y*7.7)+5.7*kelvin);
        float petal=sin(vMapUv.x*31.416+.17*cos(vMapUv.y*19.));
        vec3 canopyColor=mix(vec3(.156,.032,.027),vec3(.953,.489,.129),clamp(.17+.224*petal+.119*veins+kelvin*.79,0.,1.));
        vec3 viridian=mix(vec3(.021,.11,.053),vec3(.39,.66,.129),clamp(.17+.224*petal+.119*veins+kelvin*.79,0.,1.));
        canopyColor=mix(viridian,canopyColor*(vec3(.66,.65,.36)+vec3(.28,-.46,-.21)*hotCap),smoothstep(.08,.81,bud+hotCap));
        canopyColor*=.57+.56*vMapUv.y;
        canopyColor+=vec3(.56,.23,.031)*smoothstep(.931,1.,vMapUv.y)*pow(.5+.5*veins,2.);
        diffuseColor.rgb=mix(diffuseColor.rgb,canopyColor,distanceFactor*(1.-cold));
        totalEmissiveRadiance*=1.-.63*distanceFactor;
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.159,.58,.833)*(.27+1.27*kelvin),cold);
        totalEmissiveRadiance=mix(totalEmissiveRadiance,vec3(.051,.29,.45)*kelvin,cold);
     `,
      );
  };
  const points = [
    [-6, 4, 1.42],
    [8, -1, 1.08],
    [5.3, 5, 1.31],
    [-12.3, -6.3, 1.69],
    [12, 16, 1.74],
    [5.93, -28, 3.7],
  ];
  for (let i = 0; i < 58; i++) {
    const a = rng() * TAU,
      d = 16 + rng() * 45;
    if (cos(a) < 0.09 && cos(a) > -0.75 && sin(a) < 0) continue;
    const x = cos(a) * d,
      z = sin(a) * d;
    const ratio = 1 - 0.39 * clamp((d - 22) / 29);
    const k = (0.55 + 2.53 * rng()) * ratio;
    if (Math.abs(Math.abs(x) - 31.4) < 5.4 && z < 10 && z > -8) continue;
    points.push([x, z, k]);
  }
  function plant(o: T.Object3D, i: number) {
    const [x, z, s] = points[i] as [number, number, number];
    o.position.set(x, height(x, z) - 0.1, z);
    const scale = s * (l === 2 ? 1.86 : 1);
    o.scale.setScalar(scale);
    o.rotation.set(0, i * 3.691, 0);
    return new T.Color(
      x < -15 ? 0x69beff : x > 14 ? 0xff7350 : i % 3 === 0 ? 0xc0ad83 : i % 3 === 1 ? 0x929d78 : 0xc2a570,
    ).multiplyScalar(0.7 + 0.26 * cos(i));
  }
  for (const entry of points) {
    const [x, z, k] = entry as [number, number, number];
    const y = height(x, z);
    obstacles.push({
      x: x + k * 0.26,
      z: z + k * 0.18,
      bottom: y - 0.51,
      top: y + 6.32 * k,
      radius: 0.62 * k + 0.15,
    });
  }
  const trunks = scatter(surface, trunk, points.length, plant);
  trunks.castShadow = true;
  group.add(trunks);
  if (organic) {
    const caps = scatter(cap, crown, points.length, plant);
    caps.castShadow = true;
    group.add(caps);
    // Each tendril starts at a point on the warped underside of its cap.
    const vines = new T.CylinderGeometry(0.019, 0.007, 1, 6, 16, true);
    const vp = vines.attributes.position!;
    for (let i = 0; i < vp.count; i++) {
      const length = 0.5 - vp.getY(i);
      const nodule = 1 + 3.41 * Math.exp(-(((length - 0.94) / 0.038) ** 2)) + 0.83 * sin(length * 17) ** 6;
      vp.setXYZ(
        i,
        vp.getX(i) * nodule + 0.042 * length * sin(11 * length),
        -length,
        vp.getZ(i) * nodule + 0.069 * length * cos(11 * length),
      );
    }
    vines.computeVertexNormals();
    const hair = new T.MeshStandardMaterial({ color: 0xb8a57b, map: wood, roughness: 0.43, metalness: 0.19 });
    hair.onBeforeCompile = (s) => {
      s.uniforms.vaWind = wind;
      s.vertexShader =
        'uniform float vaWind; varying float vaEnd;\n' +
        s.vertexShader.replace(
          '#include <begin_vertex>',
          `
        #include <begin_vertex>
        float sway=vaWind*.91+instanceMatrix[3].x*1.72+instanceMatrix[3].z*.61;
        float fall=-position.y;
        transformed.x+=.103*fall*fall*sin(sway+fall*2.7);
        transformed.z+=.123*fall*fall*cos(1.13*sway+fall*1.4);
        vaEnd=smoothstep(.856,.94,fall)*(1.-smoothstep(.96,1.,fall));
      `,
        );
      s.fragmentShader =
        'varying float vaEnd;\n' +
        s.fragmentShader.replace(
          '#include <emissivemap_fragment>',
          `
        #include <emissivemap_fragment>
        totalEmissiveRadiance+=vColor.rgb*(.032+vaEnd*.84);
      `,
        );
    };
    group.add(
      scatter(vines, hair, points.length * 32, (o, i) => {
        const [x, z, s] = points[i % points.length] as [number, number, number];
        const k = s * (l === 2 ? 1.86 : 1),
          a = rng() * TAU,
          len = 0.32 + 3.46 * rng() ** 2;
        const fraction = 0.47 + 0.21 * (1 + sin(i * 4.812));
        const lobe = 1 + 0.22 * cos(a * 5) + 0.07 * sin(13 * a);
        const rad = 0.016 + fraction * 2.83 * lobe;
        let y =
          6.11 +
          1.311 * fraction -
          1.566 * fraction * fraction +
          fraction * fraction * 0.18 * sin(7 * a) +
          0.063 * sin(26 * a) * fraction;
        let dx = cos(a) * rad,
          dz = sin(a) * rad - 0.32;
        const cold = T.MathUtils.smoothstep(-x, 12, 24);
        const edge = hypot(dx, dz);
        y += cold * edge * (0.31 + 0.46 * Math.abs(sin(Math.atan2(dx, dz) * 7)) ** 4);
        dx *= 1 - cold * 0.26;
        dz *= 1 - cold * 0.26;
        const angle = (i % points.length) * 3.691;
        o.position.set(
          x + k * (dx * cos(angle) + dz * sin(angle)),
          height(x, z) - 0.1 + (y + 0.011) * k,
          z + k * (dz * cos(angle) - dx * sin(angle)),
        );
        o.scale.set(k, len * k, k);
        o.rotation.set(0.041 * cos(a), a, 0.061 * sin(a));
        return new T.Color(x < -15 ? 0x77cffa : x > 15 ? 0xf8813c : 0x9ea661).multiplyScalar(0.44 + rng() * 0.51);
      }),
    );
  }
  return group;
}
function skyDome(r: number) {
  const env = texture(r === 0 ? 'hollow' : houses[r]!.code);
  const high = { value: 0 },
    west = { value: texture('tide') },
    east = { value: texture('cinder') },
    longitude = { value: 0 },
    space = { value: texture('sky') },
    ephemeris = { value: 0 },
    aspectRatio = { value: 1 };
  east.value.wrapS = west.value.wrapS = T.MirroredRepeatWrapping;
  env.wrapS = T.MirroredRepeatWrapping;
  const exposure = { value: 1 },
    night = { value: 0 },
    glory = { value: 0 };
  const mat = new T.ShaderMaterial({
    uniforms: {
      photo: { value: env },
      exposure,
      night,
      glory,
      space,
      high,
      west,
      east,
      longitude,
      ephemeris,
      aspectRatio,
      continents: { value: texture('map') },
      cloudMask: { value: texture('cloud') },
    },
    side: T.BackSide,
    depthWrite: false,
    vertexShader: `
    varying vec3 dir;
    varying vec2 halfView;
    void main(){
      dir=position;
      halfView=1./vec2(projectionMatrix[0][0],projectionMatrix[1][1]);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }
    `,
    fragmentShader: `
    varying vec3 dir;
    uniform sampler2D photo,space,west,east;
    uniform float longitude;
    uniform float high;
    uniform float exposure,night,glory;
    ${cosmos}
    void main(){
      vec3 v=normalize(dir);
      float a=atan(v.x,-v.z);
      float y=asin(v.y);
      vec2 uv=vec2(.5+a*.4774648,.455+.54*tanh(y*1.78));
      uv=clamp(uv,vec2(-2.,.006),vec2(2.,.995));
      float zone=longitude+v.x*9.;
      vec3 c=texture2D(photo,uv).rgb;
      float cold=smoothstep(12.,29.,-zone),hot=smoothstep(13.,29.,zone);
      c=mix(c,texture2D(west,uv).rgb,cold);
      c=mix(c,texture2D(east,uv).rgb,hot);
      float p=smoothstep(.41,1.26,y);
      vec3 zenith=mix(vec3(.113,.263,.335),vec3(.061,.201,.48),cold);
      c=mix(c,mix(zenith,vec3(.386,.117,.071),hot),p*.93);
      c=mix(c,vec3(.082,.156,.223),smoothstep(.26,.66,-y));
      vec3 sun=normalize(vec3(-.72,.59,-.76));
      c+=vec3(1.,.64,.35)*pow(max(0.,dot(v,sun)),24.)*.37;
      c*=exposure;
      c=mix(c,c*vec3(.085,.176,.43)+vec3(.004,.012,.037),night);
      float curtain=pow(.5+.5*sin(a*22.+y*4.+cos(a*13.)*2.),4.);
      c+=vec3(.071,.32,.28)*curtain*smoothstep(-.1,.64,y)*glory;
      // Passing through the cloud layer obscures the local horizon
      // before the stars appear over the edge of the island.
      if(high>.001){
        vec3 veil=mix(vec3(.135,.26,.34),vec3(.048,.105,.147),smoothstep(-.55,.18,v.y));
        c=mix(c,veil*(1.-.7*night),smoothstep(.0,.27,high));
        if(high>.16)c=mix(c,heavens(v),smoothstep(.16,.59,high));
      }
      gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
    }`,
  });
  const mesh = new T.Mesh(new T.SphereGeometry(533, 72, 48), mat);
  mesh.renderOrder = -50;
  return { mesh, exposure, night, glory, high, longitude, ephemeris, aspectRatio };
}
function air(r: number) {
  const g = new T.Group(),
    rng = random(77 + r);
  const p = new Float32Array(2900 * 3);
  for (let i = 0; i < p.length; i += 3) {
    p[i] = (rng() - 0.5) * 68;
    p[i + 1] = rng() * 22 - 5;
    p[i + 2] = (rng() - 0.5) * 68;
  }
  const geom = new T.BufferGeometry();
  geom.setAttribute('position', new T.BufferAttribute(p, 3));
  const time = { value: 0 },
    center = { value: new V() },
    rain = { value: 0 },
    storm = { value: 0 };
  const mat = new T.ShaderMaterial({
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    uniforms: {
      time,
      center,
      rain,
      storm,
      hue: { value: new T.Color(r === 1 ? 0x91eaff : r === 2 ? 0xff6342 : 0xffcf73) },
    },
    vertexShader: `
      uniform float time,rain,storm;
      uniform vec3 center;
      varying float strength;
      void main(){
        vec3 p=position;
        p.y+=mix(.53*sin(time*.8+p.z),-time*9.,rain);
        p.x+=time*.29+.86*sin(time*.49+p.y);
        p=mod(p-center+vec3(34.,11.,34.),vec3(68.,22.,68.))-vec3(34.,11.,34.);
        strength=clamp(1.0-length(p)/29.,0.,1.)*(.46+.45*sin(position.x*63.+1.9*time));
        vec4 mv=modelViewMatrix*vec4(p+center,1.);
        gl_Position=projectionMatrix*mv;
        gl_PointSize=clamp((92.+storm*80.)/max(2.,-mv.z),2.,24.);
      }`,
    fragmentShader: `
      varying float strength;
      uniform float rain;
      uniform vec3 hue;
      void main(){
        vec2 p=gl_PointCoord-.5;
        p.x*=1.+5.*rain;
        float falloff=pow(max(0.,1.-length(p)*2.),2.);
        gl_FragColor=vec4(mix(hue,vec3(.57,.74,.92),rain),falloff*strength*1.94);
      }`,
  });
  const drift = new T.Points(geom, mat);
  drift.frustumCulled = false;
  g.add(drift);
  return { g, time, center, rain, storm };
}
export function wilderness(r: number, l: number, scene: T.Scene) {
  const palette = swatch[r]!;
  const group = new T.Group();
  const obstacles: Block[] = [],
    approaches: Block[] = [];
  const sky = skyDome(r),
    river = water(r),
    shoals = shallows(),
    floor = groundMesh(r, l),
    pocket = island(),
    reliefMap = highlands(height),
    relief = landmarks(obstacles, approaches),
    vents = springs(obstacles, approaches),
    fronds = thicket(),
    grass = ribbons(r, l),
    weather = air(r);
  group.add(
    pocket.g,
    reliefMap.group,
    vents.group,
    fronds.group,
    relief.group,
    shoals.group,
    sky.mesh,
    floor,
    river.mesh,
    cliff(r, obstacles),
    grass.mesh,
    foliage(r, l),
    canopy(r, l, obstacles, grass.time),
    weather.g,
  );
  const sun = new T.DirectionalLight(palette.sky, 3.6);
  sun.castShadow = true;
  sun.shadow.autoUpdate = false;
  let previous = -20;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.normalBias = 0.027;
  sun.shadow.bias = -0.00043;
  Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, near: 0.5, far: 90 });
  sun.shadow.camera.updateProjectionMatrix();
  const fill = new T.HemisphereLight(0xffefd8, palette.shade, 1.45);
  const moon = new T.DirectionalLight(r === 1 ? 0xc6f5ff : 0x99dbeb, 1.37);
  moon.position.set(3, 2, 1);
  group.add(sun, sun.target, fill, moon);
  const mist = new T.FogExp2(palette.mist, 0.027);
  scene.fog = mist;
  const dawn = new T.Color(palette.mist),
    dark = new T.Color(0x102642);
  const ice = new T.Color(0x74d3fa),
    copper = new T.Color(0xf6945a),
    shine = new T.Color(0xa6ecff);
  const sunColor = new T.Color(palette.sky),
    moonColor = new T.Color(0x889afa);
  function frame(
    t: number,
    eye: T.Vector3,
    energy: number,
    rain: boolean,
    drift: boolean,
    gift: boolean,
    dusk: number,
    moisture: number,
    skin: number,
    tide: number,
    ember: number,
  ) {
    const high = Math.max(T.MathUtils.smoothstep(eye.y, 17, 61), T.MathUtils.smoothstep(eye.length(), 68, 122));
    reliefMap.frame(t, high);
    sky.high.value = high;
    sky.ephemeris.value = t;
    sky.aspectRatio.value = innerWidth / innerHeight;
    sky.longitude.value = eye.x;
    const west = clamp((-eye.x - 12) / 17) * (1 - high);
    const east = clamp((eye.x - 13) / 16) * (1 - high);
    pocket.frame(t, high);
    shoals.frame(t, eye);
    relief.frame(t, moisture);
    vents.frame(t, tide, ember);
    if (high < 0.18 && skin < 0.46 && (t - previous > 0.13 || eye.distanceToSquared(sky.mesh.position) > 0.221)) {
      sun.shadow.needsUpdate = true;
      previous = t;
    }
    sky.mesh.position.copy(eye);
    sky.exposure.value = 0.19 + energy * 1.03;
    sky.night.value = dusk;
    scene.userData.daylight = clamp(energy) * (1 - dusk * 0.96);
    sky.glory.value = gift ? 1 : dusk * 0.47;
    mist.density = (0.011 + moisture * 0.0032 + (rain ? 0.006 : 0)) * (1 - 0.968 * high);
    mist.color
      .copy(dawn)
      .lerp(ice, west * 0.86)
      .lerp(copper, east * 0.77)
      .multiplyScalar(0.36 + 0.24 * energy)
      .lerp(dark, dusk);
    river.t.value = t;
    grass.time.value = t;
    fronds.time.value = t;
    (grass.mesh.material as T.MeshStandardMaterial).color.setScalar(0.54 + 0.46 * clamp(moisture));
    const orbit = high > 0.48;
    if (orbit !== sun.shadow.camera.right > 20) {
      const radius = orbit ? 75 : 14;
      Object.assign(sun.shadow.camera, {
        left: -radius,
        right: radius,
        top: radius,
        bottom: -radius,
        near: 0.5,
        far: orbit ? 281 : 90,
      });
      sun.shadow.camera.updateProjectionMatrix();
      sun.shadow.needsUpdate = true;
    }
    if (orbit) {
      sun.target.position.set(0, 0, 0);
      if (t - previous > 0.44) {
        previous = t;
        sun.shadow.needsUpdate = true;
      }
    } else if (sun.shadow.needsUpdate)
      sun.target.position.set(Math.round(eye.x * 6) / 6, eye.y, Math.round(eye.z * 6) / 6);
    sun.position.copy(sun.target.position).add(new V(-18, 19, -14).multiplyScalar(orbit ? 4.21 : 1));
    sun.intensity = mix((1.61 + energy * 4.62) * (1 - 0.83 * dusk), 5.87 + energy * 1.67, high);
    sun.color
      .copy(sunColor)
      .lerp(shine, west * 0.72)
      .lerp(copper, east * 0.69)
      .lerp(moonColor, dusk * (1 - 0.79 * high));
    moon.intensity = mix(gift ? 3.47 : 2.35, 2.88, high);
    fill.intensity = mix(1.6 - 0.99 * dusk, 2.16, high);
    weather.g.visible = high < 0.51;
    weather.time.value = t;
    weather.center.value.copy(eye);
    weather.rain.value = rain ? 1 : 0;
    weather.storm.value = gift || drift ? 1 : 0;
  }
  return {
    group,
    frame,
    obstacles,
    approaches: obstacles.concat(approaches),
    landscape: [floor, reliefMap.outcrops],
  };
}
