import * as T from 'three';
import { PI, TAU, V, texture, random } from './material';
import { height, channel } from './wilderness';
const { sin, cos, hypot } = Math;

// Fiddleheads unfurl into compound fronds. Each leaf has a central keel,
// serrated margins, a dark root and pores in the translucent outer tissue.
export function thicket() {
  const group = new T.Group();
  const rng = random(249099);
  const blade = new T.PlaneGeometry(1, 1, 6, 13);
  const pp = blade.attributes.position!,
    uv = blade.attributes.uv!;
  const colors: number[] = [];
  for (let i = 0; i < pp.count; i++) {
    const u = uv.getX(i) - 0.5,
      v = uv.getY(i);
    const lobe = sin(PI * v) ** 0.721;
    const w = lobe * (0.416 + 0.054 * sin(38 * v) + 0.061 * v);
    pp.setXYZ(
      i,
      u * w + 0.089 * sin(v * 4.68),
      0.109 * sin(27 * v) * u +
        0.089 * sin(6.11 * u) * lobe +
        0.069 * lobe * (1 - Math.abs(u) * 1.81) +
        0.539 * v -
        0.553 * v ** 3,
      v,
    );
    const a = 0.31 + 0.55 * v + 0.37 * Math.abs(u);
    const spine = Math.abs(u) < 0.04 ? 0.29 : 0;
    colors.push(a * (0.43 + 0.67 * v) + spine, a + spine, 0.77 * a + 0.069);
  }
  blade.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  blade.computeVertexNormals();
  const tissue = texture('velvet');
  const leaf = new T.MeshPhysicalMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    roughness: 0.54,
    metalness: 0.029,
    clearcoat: 0.19,
    clearcoatRoughness: 0.35,
    bumpMap: tissue,
    bumpScale: 0.017,
  });
  const time = { value: 0 };
  leaf.onBeforeCompile = (shader) => {
    shader.uniforms.vaWind = time;
    shader.vertexShader =
      'uniform float vaWind; varying vec2 vein;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      vec3 plant=instanceMatrix[3].xyz;
      transformed.y+=.043*position.z*position.z*sin(plant.x+plant.y*.91+vaWind*1.41+position.z);
      vec3 tip=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;
      float pass=1.-smoothstep(.064,.93,distance(cameraPosition,tip));
      transformed.y-=.53*pass*position.z;
      vein=uv;
    `,
      );
    shader.fragmentShader =
      'varying vec2 vein;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
      #include <color_fragment>
      float width=abs(vein.x-.5);
      float pores=texture2D(bumpMap,vBumpMapUv).b;
      float ribs=.21*pow(.5+.5*cos((vein.y-width*.21)*147.),7.);
      float stripe=1.-smoothstep(.0,.013,width);
      diffuseColor.rgb*=.46+pores*1.64+ribs;
      diffuseColor.rgb+=vec3(.11,.094,.035)*stripe;
      diffuseColor.rgb+=vec3(.046,.031,.009)*smoothstep(.46,.51,width);
    `,
      );
  };
  const shaft = new T.CylinderGeometry(0.013, 0.031, 1, 7, 1);
  const stalks: T.Matrix4[] = [],
    leaves: T.Matrix4[] = [],
    pods: T.Matrix4[] = [],
    dewdrops: T.Matrix4[] = [];
  const tints: T.Color[] = [];
  const transform = new T.Object3D();
  const pos = new V();
  function sprig(x: number, z: number, scale: number, yaw: number, age: number) {
    const y = height(x, z) - 0.071;
    if (y < -0.469) return;
    const shift = sin(yaw) * 0.47;
    const axis = new T.Object3D();
    axis.position.set(x, y, z);
    axis.rotation.y = yaw;
    axis.scale.setScalar(scale);
    axis.updateMatrix();
    const point = (v: number) => {
      const bend = v * v;
      return new V(
        shift * v * 0.49,
        0.089 + v * (age ? 1.39 : 1.75) - 0.46 * v ** 4,
        0.027 + bend * (age ? 1.41 : 0.065),
      );
    };
    const tip = point(1);
    const stock = age ? 9 : 13;
    let a = point(-0.19);
    for (let j = 1; j <= stock; j++) {
      const v = j / stock;
      const b = point(v);
      transform.position.lerpVectors(a, b, 0.5);
      transform.quaternion.setFromUnitVectors(new V(0, 1, 0), b.clone().sub(a).normalize());
      transform.scale.set(1.38 - 0.71 * v, b.distanceTo(a) * 1.14, 1.38 - 0.71 * v);
      transform.updateMatrix();
      stalks.push(transform.matrix.clone().premultiply(axis.matrix));
      a = b;
    }
    const tone = new T.Color(x > 16 ? 0xaf5b32 : x < -16 ? 0x297382 : rng() < 0.73 ? 0x39774d : 0x50723d);
    for (let i = 0; i < 14; i++) {
      const v = i / 14;
      const origin = point(0.17 + 0.85 * v);
      for (const side of [-1, 1]) {
        const k = (0.22 + 0.43 * sin(PI * v) ** 0.67) * (0.62 + 0.47 * rng());
        transform.position.copy(origin);
        transform.rotation.set(
          0.11 * v - 0.41 + 0.29 * rng(),
          side * (1.294 - 0.539 * v),
          side * (0.14 + 0.24 * rng()),
          'YXZ',
        );
        transform.scale.set(k * 1.37, k, k);
        transform.updateMatrix();
        const matrix = transform.matrix.clone().premultiply(axis.matrix);
        leaves.push(matrix);
        tints.push(tone.clone().multiplyScalar(0.69 + rng() * 0.49 + 0.21 * v));
        if (rng() < 0.43) {
          const s = 0.008 + rng() * 0.019;
          pos.set(0, 0.01, 1).applyMatrix4(matrix);
          dewdrops.push(new T.Matrix4().makeScale(s * scale, 0.99 * s * scale, s * scale).setPosition(pos));
        }
      }
    }
    if (!age) {
      let prev = tip;
      for (let i = 0; i < 26; i++) {
        const v = (i + 1) / 26,
          angle = TAU * 1.28 * v;
        const d = 0.31 * (1 - v * 0.74);
        const b = tip.clone().add(new V(0, sin(angle) * d, 0.31 - d * cos(angle)));
        transform.position.lerpVectors(prev, b, 0.5);
        transform.quaternion.setFromUnitVectors(new V(0, 1, 0), b.clone().sub(prev).normalize());
        transform.scale.set(1.71 - v, b.distanceTo(prev) * 1.26, 1.71 - v);
        transform.updateMatrix();
        stalks.push(transform.matrix.clone().premultiply(axis.matrix));
        prev = b;
        if (i % 4 === 0) {
          transform.position.copy(b);
          transform.position.y -= 0.069;
          transform.rotation.set(-0.42 + 0.1 * i, 0.31 * i, 0.23 * cos(i * 4.9));
          transform.scale.set(0.041, 0.114 + 0.034 * sin(i), 0.05);
          transform.updateMatrix();
          pods.push(transform.matrix.clone().premultiply(axis.matrix));
        }
      }
    }
  }
  const ring = [
    [-2.9, 3.8, 1.87, 0.93],
    [-3.61, 4.4, 1.36, -0.71],
    [4.29, 1.07, 1.58, -0.54],
    [-5.7, -3.1, 2.52, 1.47],
    [4.45, 7.11, 2.06, 2.69],
    [-2.38, 7.53, 1.06, 1.78],
    [1.02, 5.91, 0.54, 1.4],
    [2.99, 2.73, 0.91, 2.43],
    [-4.78, 1.46, 2.66, -1.7],
  ];
  for (const [x, z, k, angle] of ring as [number, number, number, number][]) sprig(x, z, k, angle, 0);
  for (let i = 0; i < 146; i++) {
    const a = TAU * rng(),
      d = (i < 86 ? 23 : 55) * Math.sqrt(rng());
    const x = d * cos(a),
      z = d * sin(a);
    if (hypot(x, z - 3) < 4.4 || Math.abs(x - channel(z)) < 3.51 || hypot(Math.abs(x) - 31, z - 3) < 4) continue;
    // Low ground cover keeps the path from the encounter to the clearing open.
    const scale = (0.32 + 1.79 * rng() ** 2) * (hypot(x - 0.38, z - 8.3) < 4.2 ? 0.26 : 1);
    sprig(x, z, scale, a + (rng() - 0.5) * 1.2, i % 5);
  }
  const assemble = (geom: T.BufferGeometry, mat: T.Material, poses: T.Matrix4[]) => {
    const mesh = new T.InstancedMesh(geom, mat, poses.length);
    for (let i = 0; i < poses.length; i++) mesh.setMatrixAt(i, poses[i]!);
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };
  const leafage = assemble(blade, leaf, leaves);
  tints.forEach((c, i) => leafage.setColorAt(i, c));
  assemble(shaft, new T.MeshStandardMaterial({ color: 0x475837, roughness: 0.39 }), stalks);
  assemble(
    new T.SphereGeometry(1, 7, 5),
    new T.MeshStandardMaterial({
      map: texture('lamella'),
      emissive: 0xff7c1d,
      emissiveIntensity: 0.46,
      roughness: 0.25,
    }),
    pods,
  );
  assemble(
    new T.SphereGeometry(1, 6, 4),
    new T.MeshPhysicalMaterial({
      color: 0xbeebdf,
      roughness: 0.13,
      metalness: 0.83,
      envMapIntensity: 1.39,
      clearcoat: 0.9,
    }),
    dewdrops,
  );
  return { group, time };
}
