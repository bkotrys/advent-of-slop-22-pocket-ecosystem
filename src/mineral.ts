import * as T from 'three';
import { texture, TAU } from './material';
const { sin, cos } = Math;

// Hexagonal ice has narrow bevels and a broken termination. Offset each
// growth band so neighbouring cuts don't catch the sky at the same angle.
export function crystal(arch = false) {
  const shape = new T.CylinderGeometry(1, 1, 1, 12, 10, true);
  const p = shape.attributes.position!,
    uv = shape.attributes.uv!;
  const radii = [0.99, 1.08, 1.01, 1.06, 1.031, 1.092, 1.015, 0.979, 0.913, 0.614, 0];
  for (let i = 0; i < p.count; i++) {
    const u = uv.getX(i),
      y = uv.getY(i);
    const j = Math.round(u * 12);
    const a = (TAU * (Math.floor(j / 2) + (j % 2) * 0.083)) / 6;
    const ring = radii[Math.round(y * 10)]!;
    const size = (arch ? 0.226 : 0.251) * (1 + 0.172 * cos(3 * a) + 0.069 * sin(2 * a)) * ring;
    const irregular =
      (0.015 * cos(a * 3 + 12 * y) + 0.021 * sin(a * 2 + 9 * y) + 0.027 * cos(2 * a)) * sin(Math.PI * y);
    const lean = arch ? 0.206 : 0.131;
    const h = y + irregular + sin(a + 0.72) * 0.32 * size * y;
    p.setXYZ(i, size * sin(a) + 0.082 * y * y, h, size * cos(a) + lean * y * y);
  }
  shape.computeVertexNormals();
  return shape;
}

export function ice() {
  const rock = texture('crag');
  const mat = new T.MeshPhysicalMaterial({
    roughness: 0.199,
    metalness: 0.28,
    clearcoat: 0.71,
    clearcoatRoughness: 0.121,
    color: 0xcaeeff,
    flatShading: true,
    map: rock,
    iridescence: 0.29,
    emissive: 0x326795,
    emissiveIntensity: 0.31,
  });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.vaGlacier = { value: texture('tide') };
    shader.vertexShader =
      'varying vec3 vaCut;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
       #include <begin_vertex>
       float seed=fract(dot(instanceMatrix[3].xz,vec2(.773,.918)));
       vaCut=vec3(uv,seed);
       transformed.x+=.151*seed*position.y*position.y;
       transformed.z+=.094*sin(seed*24.)*position.y;
     `,
      );
    shader.fragmentShader =
      'uniform sampler2D vaGlacier;varying vec3 vaCut;\n' +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
         vec2 p=vaCut.xy+vaCut.z;
         vec3 inclusions=texture2D(map,p).rgb;
         vec3 fine=texture2D(map,p*vec2(2.19,3.8)).rgb;
         float salt=dot(inclusions+fine*.38,vec3(.243,.689,.068));
         float striae=sin(p.y*287.+14.*p.x+salt*13.+sin(p.x*52.));
         float frost=smoothstep(.058,.258,salt+.018*striae);
         float vein=1.-smoothstep(.0,.051,abs(inclusions.g-.054));
         float chip=smoothstep(.68,1.08,vaCut.y)*(.26+.79*frost);
         diffuseColor.rgb*=.114+.337*frost+.44*chip;
         diffuseColor.rgb+=vec3(.071,.107,.18)*frost*vein;
       `,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `
         #include <emissivemap_fragment>
         vec3 r=inverseTransformDirection(refract(-normalize(vViewPosition),normal,.763),viewMatrix);
         vec2 skyUv=vec2(.5+atan(r.x,-r.z)*.47746,.454+.39*r.y);
         vec3 sky=texture2D(vaGlacier,skyUv+vec2(.14*salt,.036*striae*salt)).rgb;
         float lip=pow(1.-abs(dot(normalize(vViewPosition),normal)),2.);
         vec3 brine=vec3(.027,.319,.417);
         float body=.16+.64*vaCut.y;
         totalEmissiveRadiance*=.31+1.48*frost+chip;
         totalEmissiveRadiance+=sky*(.089+.59*body+lip*.48)*vec3(.43,.88,.97);
         totalEmissiveRadiance+=brine*(.14+.27*frost+.57*chip+.49*lip)*body;
       `,
        );
  };
  return mat;
}

// Corroded spires form where the magma has cooled on contact with water.
export function chimney() {
  const shell = new T.CylinderGeometry(0.04, 0.31, 1, 16, 13, true);
  const v = shell.attributes.position!,
    uv = shell.attributes.uv!;
  for (let i = 0; i < v.count; i++) {
    const t = uv.getY(i),
      a = uv.getX(i) * TAU;
    const r =
      (0.067 + 0.238 * (1 - t) ** 2.1) *
      (0.93 + 0.19 * cos(5 * a + 2 * t) + 0.126 * sin(7 * a - 6 * t) + 0.092 * cos(t * 34 + 3 * a));
    v.setXYZ(i, r * sin(a) + 0.116 * t ** 2, t - 0.53 + 0.057 * t * cos(3 * a), r * cos(a) + 0.046 * sin(8 * t));
  }
  shell.computeVertexNormals();
  const rock = texture('crag');
  const material = new T.MeshStandardMaterial({
    map: rock,
    bumpMap: rock,
    bumpScale: 0.061,
    side: T.DoubleSide,
    roughness: 0.45,
    metalness: 0.39,
    color: 0x977776,
    emissive: 0xff510b,
    emissiveIntensity: 0.71,
  });
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `
       #include <emissivemap_fragment>
       vec3 cinder=texture2D(map,vMapUv).rgb;
       float heat=smoothstep(.82,.995,vMapUv.y);
       float trace=.5+.5*cos(vMapUv.x*39.+sin(13.*vMapUv.y)+cinder.g*6.);
       float crack=smoothstep(.892,.99,trace)*(.16+.48*heat+1.81*cinder.r);
       diffuseColor.rgb*=1.83;
       totalEmissiveRadiance*=.033+.21*cinder.r+.58*heat+crack*1.73;
    `,
    );
  };
  return new T.InstancedMesh(shell, material, 622);
}
