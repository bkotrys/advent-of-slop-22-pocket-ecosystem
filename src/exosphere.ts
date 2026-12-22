import * as T from 'three';
import { cascades } from './falls';
import { PI, TAU, random, texture, V, soft } from './material';
const { cos, sin, hypot } = Math;

// The orbital view resolves stands of vegetation and eroded peaks. They
// register to the same river and ground heights used for landing.
export function highlands(height: (x: number, z: number) => number) {
  const rng = random(0x7365b);
  const group = new T.Group();
  const obj = new T.Object3D();
  const crag = texture('crag'),
    velvet = texture('velvet');
  const time = { value: 0 },
    visible = { value: 0 };
  function set(geo: T.BufferGeometry, mat: T.Material, poses: T.Matrix4[], tints: T.Color[]) {
    const mesh = new T.InstancedMesh(geo, mat, poses.length);
    for (let i = 0; i < poses.length; i++) {
      mesh.setMatrixAt(i, poses[i]!);
      mesh.setColorAt(i, tints[i]!);
    }
    mesh.userData.always = true;
    mesh.receiveShadow = true;
    mesh.castShadow = true;
    group.add(mesh);
    return mesh;
  }
  const peaks: T.Matrix4[] = [],
    hues: T.Color[] = [];
  const trees: T.Matrix4[] = [],
    leaves: T.Color[] = [];
  const buds: T.Vector3[] = [];
  const mountain = new T.PlaneGeometry(1, 1, 37, 23);
  const xyz = mountain.attributes.position!,
    uv = mountain.attributes.uv!;
  const tones = [];
  for (let i = 0; i < xyz.count; i++) {
    const h = uv.getY(i),
      a = uv.getX(i) * TAU;
    const folds =
      0.18 * sin(a * 7 + h * 4.5) +
      0.095 * cos(a * 13 - h * 8) +
      0.065 * sin(a * 19 + cos(h * 3)) +
      0.11 * sin(a * 4 + h * 1.6);
    const rad = (1.03 - h) ** 0.81 * (1 + folds + 0.102 * sin(a * 5 + h * 9));
    const ridge = (1 - h) * h;
    xyz.setXYZ(
      i,
      cos(a) * rad + 0.28 * h * h,
      h - 0.121 + 0.213 * ridge * sin(13 * a + h * 11),
      sin(a) * rad + 0.171 * h,
    );
    const gain = (0.29 + 1.6 * h) * (0.82 + 0.61 * folds);
    tones.push(gain, gain, gain * (0.81 + 0.35 * h));
    uv.setXY(i, 3 * uv.getX(i), h);
  }
  mountain.setAttribute('color', new T.Float32BufferAttribute(tones, 3));
  mountain.computeVertexNormals();
  const earth = new T.MeshStandardMaterial({
    map: crag,
    bumpMap: crag,
    bumpScale: 0.21,
    roughness: 0.791,
    side: T.DoubleSide,
    vertexColors: true,
  });
  earth.onBeforeCompile = (s) => {
    s.vertexShader =
      'varying vec3 vaCrags;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
     #include <begin_vertex>
     vaCrags=vec3(instanceMatrix[3].xz,uv.y);`,
      );
    s.fragmentShader =
      'varying vec3 vaCrags;\n' +
      s.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `
     #include <emissivemap_fragment>
     float v=vaCrags.z;
     float lum=texture2D(map,vMapUv*1.81).g;
     float ice=smoothstep(.39,.78,v+lum*.71+.113*cos(vMapUv.x*21.73))*smoothstep(14.,25.,-vaCrags.x);
     float vein=abs(cos(vMapUv.x*31.+4.9*v+lum*4.3));
     float fire=smoothstep(22.,39.,vaCrags.x)*smoothstep(.631,1.,v);
     diffuseColor.rgb*=1.68;
     diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.31,.52,.721)*(.43+lum*1.67),ice);
     totalEmissiveRadiance+=vec3(.051,.26,.43)*ice;
     totalEmissiveRadiance+=vec3(1.,.139,.009)*fire*(.146+pow(vein,13.)*1.87);
   `,
      );
  };
  const ridges = [
    [-46, -22, 27],
    [-52, 9, 21],
    [-31, 39, 12],
    [-49, 29, 17],
    [12, -51, 18],
    [42, 26, 17],
    [36, -37, 22],
    [55, -4, 12],
    [4, 53, 11],
  ] as const;
  for (const [x, z, rise] of ridges) {
    for (let j = 0; j < 21; j++) {
      const a = TAU * rng(),
        d = j ? Math.sqrt(rng()) * 13 : 0;
      const u = x + d * cos(a),
        v = z + d * sin(a);
      if (hypot(u, v) > 62.3) continue;
      const top = rise * (1 - d * 0.041) * (j ? 0.391 + rng() * 0.49 : 1);
      const width = top * (0.31 + 0.319 * rng());
      obj.position.set(u, height(u, v) - 1.1, v);
      obj.scale.set(width, top, width * (0.72 + 0.57 * rng()));
      obj.rotation.set(0, TAU * rng(), (rng() - 0.5) * 0.24);
      obj.updateMatrix();
      peaks.push(obj.matrix.clone());
      hues.push(new T.Color(u < -15 ? 0x73c0f1 : u > 17 ? 0xa64a30 : 0x5da782).multiplyScalar(0.69 + rng() * 0.68));
    }
  }
  const outcrops = set(mountain, earth, peaks, hues);
  const leaf = new T.IcosahedronGeometry(1, 1);
  const pos = leaf.attributes.position!;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      y = pos.getY(i),
      z = pos.getZ(i);
    const width = (1 - 0.39 * y) * (0.85 + 0.26 * sin(x * 24 + y * 14 + z * 6.37));
    pos.setXYZ(i, x * width, y + 0.19 * cos(x * 21 + z * 12), z * width);
  }
  leaf.computeVertexNormals();
  const moss = new T.MeshStandardMaterial({ bumpMap: velvet, bumpScale: 0.091, roughness: 0.81 });
  moss.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `
     #include <emissivemap_fragment>
     float g=texture2D(bumpMap,vBumpMapUv).g;
     diffuseColor.rgb*=.437+g*1.61;
     totalEmissiveRadiance+=diffuseColor.rgb*.109;`,
    );
  };
  for (let i = 0; i < 570; i++) {
    const a = TAU * rng(),
      d = 4 + 55 * Math.sqrt(rng());
    const x = d * cos(a),
      z = d * sin(a);
    const cold = x < -16,
      hot = x > 16;
    const shade = new T.Color(cold ? 0x146f88 : hot ? 0x782d2c : 0x07645d).lerp(
      new T.Color(cold ? 0x96edff : hot ? 0xf9a441 : 0xc9dc53),
      rng() ** 2 * 0.86,
    );
    const h = 0.77 + 1.54 * rng();
    for (let j = 0; j < 12; j++) {
      const b = rng() * TAU,
        r = rng() * 4;
      const u = x + r * cos(b),
        v = z + r * sin(b),
        y = height(u, v);
      if (y < -0.31 || hypot(u, v) > 60.8) continue;
      const k = h * (0.41 + 0.84 * rng());
      const tall = k * (cold ? 2.36 : 1.04) * (0.55 + 0.85 * rng());
      obj.position.set(u, y + tall * 0.48, v);
      obj.scale.set(k, tall, k * 0.86);
      obj.rotation.set(0.24 * cos(a), b, 0.26 * sin(a));
      obj.updateMatrix();
      trees.push(obj.matrix.clone());
      leaves.push(shade.clone().multiplyScalar(0.51 + 0.83 * rng()));
      if (j % 5 === 0) buds.push(new V(u, y + tall * 1.51, v));
    }
  }
  set(leaf, moss, trees, leaves);
  const sparks = new T.Points(
    new T.BufferGeometry().setFromPoints(buds),
    new T.PointsMaterial({
      map: soft(true),
      size: 1.26,
      opacity: 0.71,
      color: 0xffe399,
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
    }),
  );
  group.add(sparks);
  const cloud = new T.Mesh(
    new T.SphereGeometry(66.3, 96, 44, 0, TAU, 0, PI * 0.49),
    new T.ShaderMaterial({
      uniforms: { cloud: { value: texture('cloud') }, clock: time, alpha: visible },
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      vertexShader: `
    varying vec3 place;
    void main(){place=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
  `,
      fragmentShader: `
    varying vec3 place;
    uniform sampler2D cloud;
    uniform float clock,alpha;
    void main(){
      vec2 uv=place.xz/148.+.5;
      float c=texture2D(cloud,fract(uv+vec2(.0016,.00051)*clock)).r;
      float lace=texture2D(cloud,fract(uv*1.74-vec2(clock*.0024,0.))).r;
      float cover=smoothstep(.001,.136,pow(c,.63)*.91+pow(lace,.67)*.71)*smoothstep(.0,.32,place.y/66.);
      float edge=smoothstep(12.,57.,length(place.xz));
      vec3 white=mix(vec3(.32,.54,.73),vec3(.96,.91,.719),smoothstep(-52.,76.,-place.x-place.z));
      gl_FragColor=vec4(white,alpha*cover*(.124+.38*edge));
    }`,
    }),
  );
  cloud.material.forceSinglePass = true;
  cloud.scale.y = 0.672;
  cloud.position.y = -1.42;
  cloud.renderOrder = 8;
  group.add(cloud, cascades(time, visible));
  function frame(t: number, high: number) {
    time.value = t;
    visible.value = high;
    group.visible = high > 0.014;
    group.scale.y = Math.max(0.001, T.MathUtils.smoothstep(high, 0.02, 0.78));
    cloud.rotation.y = 0.008 * t;
    sparks.material.opacity = high * 0.91;
  }
  return { group, frame, outcrops };
}
