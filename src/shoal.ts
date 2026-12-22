import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { PI, texture } from './material';
const { sin, cos } = Math;

// Local +Z points into the current. Torso, paired eyes, fins and split
// caudal lobes use one instance matrix and share a travelling muscle wave.
export function shoal(realm: number, time: { value: number }) {
  const parts: T.BufferGeometry[] = [];
  const head = new T.Color(realm === 2 ? 0xb32819 : realm === 1 ? 0x3e94de : 0xd06829);
  const ivory = new T.Color(realm === 2 ? 0xffdc66 : realm === 1 ? 0xf9fcff : 0xffe6a1);
  function part(g: T.BufferGeometry, shade: (x: number, y: number, z: number) => T.Color) {
    const p = g.attributes.position!,
      c: number[] = [];
    for (let i = 0; i < p.count; i++) {
      c.push(...shade(p.getX(i), p.getY(i), p.getZ(i)).toArray());
    }
    g.setAttribute('color', new T.Float32BufferAttribute(c, 3));
    parts.push(g);
  }
  const body = new T.SphereGeometry(1, 13, 16).rotateX(PI / 2);
  const p = body.attributes.position!;
  for (let i = 0; i < p.count; i++) {
    const s = (1 + p.getZ(i)) * 0.5;
    const width = 0.25 + 0.86 * T.MathUtils.smoothstep(s, 0.19, 0.81);
    p.setXYZ(i, p.getX(i) * width, p.getY(i) * width * 0.79 + 0.13 * sin(s * 4), -2.21 + s * 4.68);
  }
  body.computeVertexNormals();
  part(body, (_, y, z) => head.clone().lerp(ivory, 0.34 + 0.21 * cos(z * 7.9) + 0.17 * (1 - y)));
  for (const sign of [-1, 1]) {
    const eye = new T.SphereGeometry(0.227, 8, 7).translate(0.64 * sign, 0.282, 1.56);
    part(eye, () => new T.Color(0x102126));
    const highlight = new T.SphereGeometry(0.083, 6, 5).translate(0.69 * sign, 0.461, 1.674);
    part(highlight, () => new T.Color(0xd5fffc));
    for (let fin = 0; fin < 2; fin++) {
      const blade = new T.PlaneGeometry(1, 1, 4, 10);
      const points = blade.attributes.position!,
        uv = blade.attributes.uv!;
      for (let i = 0; i < points.count; i++) {
        const u = uv.getX(i) * 2 - 1,
          v = uv.getY(i);
        const flare = sin(PI * v) ** 0.66;
        if (fin === 0)
          points.setXYZ(
            i,
            sign * (0.39 + v * 1.14),
            0.19 * sin(v * 4) + 0.153 * u * flare,
            0.84 - v * 0.93 + 0.36 * u * flare,
          );
        else
          points.setXYZ(
            i,
            sign * (0.69 * v * v + 0.31 * u * flare),
            0.07 * u - 0.19 * v,
            -1.69 - v * 1.9 + 0.16 * flare * u,
          );
      }
      blade.computeVertexNormals();
      part(blade, (x, y, z) => ivory.clone().lerp(head, 0.29 + 0.23 * sin(x * 14 + y * 7 - z * 6)));
    }
  }
  const material = new T.MeshStandardMaterial({
    side: T.DoubleSide,
    roughness: 0.28,
    metalness: 0.18,
    vertexColors: true,
    bumpMap: texture('velvet'),
    bumpScale: 0.00012,
  });
  material.onBeforeCompile = (s) => {
    s.uniforms.vaSeconds = time;
    s.vertexShader =
      'uniform float vaSeconds;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
     #include <begin_vertex>
     float beat=vaSeconds*17.+float(gl_InstanceID)*4.37;
     float bend=1.-smoothstep(-3.5,1.5,position.z);
     transformed.x+=.93*bend*bend*sin(beat+position.z*1.1);
     transformed.y+=.21*smoothstep(.83,1.46,abs(position.x))*cos(beat);
   `,
      );
    s.fragmentShader = s.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `
     #include <emissivemap_fragment>
     totalEmissiveRadiance+=diffuseColor.rgb*.61;
   `,
    );
  };
  const mesh = new T.InstancedMesh(mergeGeometries(parts), material, 164);
  parts.forEach((p) => p.dispose());
  mesh.frustumCulled = false;
  return mesh;
}
