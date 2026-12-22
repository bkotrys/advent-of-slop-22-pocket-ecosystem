import * as T from 'three';
import { V, PI, TAU, texture, random, soft } from './material';
const { sin, cos } = Math;

// The underside belongs to the terrain. There is no separate map scene.
export function island() {
  const g = new T.Group();
  const skin = new T.PlaneGeometry(1, 1, 199, 47);
  const p = skin.attributes.position!,
    uv = skin.attributes.uv!;
  const colors = [];
  for (let i = 0; i < p.count; i++) {
    const a = uv.getX(i) * TAU,
      t = 1 - uv.getY(i);
    const tooth =
      0.61 * cos(19 * a) + 0.53 * cos(33 * a + 1.6 * t) + 0.26 * sin(56 * a) + 0.37 * sin(7 * a + t * 3);
    const rib = (1 - t) * sin(7 * a + t * 6);
    const r = (62.4 + 3.46 * sin(PI * t) * (tooth + 1.41 * koil(a) + rib)) * cos(PI * 0.5 * t);
    const h = -0.41 - 37.3 * sin(t * PI * 0.52) * (1 + sin(PI * t) * 0.151 * tooth);
    p.setXYZ(i, r * cos(a), h, r * sin(a));
    uv.setXY(i, uv.getX(i) * 15, t);
    const light = 0.15 + 0.85 * (1 - t) ** 3;
    colors.push(light, light, light + 0.091);
  }
  skin.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  skin.computeVertexNormals();
  const crag = texture('crag');
  const dark = new T.MeshStandardMaterial({
    map: crag,
    vertexColors: true,
    bumpMap: crag,
    bumpScale: 0.31,
    side: T.DoubleSide,
  });
  g.add(new T.Mesh(skin, dark));
  const rng = random(771);
  const grit = new T.IcosahedronGeometry(1, 2);
  const rock = grit.attributes.position!;
  for (let i = 0; i < rock.count; i++) {
    const x = rock.getX(i),
      y = rock.getY(i),
      z = rock.getZ(i);
    const f = 1 + 0.168 * sin(x * 11 + y * 7) * cos(z * 13);
    rock.setXYZ(i, x * f * (1 + 0.26 * y), y * f, z * f);
  }
  grit.computeVertexNormals();
  const islands = new T.InstancedMesh(grit, new T.MeshStandardMaterial({ map: crag, roughness: 0.82 }), 310);
  const o = new T.Object3D();
  for (let i = 0; i < islands.count; i++) {
    const a = TAU * rng(),
      d = i < 205 ? 60.5 + 3 * rng() : 69 + 21 * rng();
    const k = i < 205 ? 1.46 + 4.16 * rng() * (0.61 + cos(6 * a) ** 2) : 0.28 + 2.49 * rng() ** 4;
    o.position.set(cos(a) * d, i < 205 ? -1.08 - k * 0.73 + 1.57 * cos(17 * a) : -6.36 - 29 * rng(), sin(a) * d);
    o.scale.set(k, k * (1.49 + 0.72 * cos(a * 7) ** 2), k);
    islands.setColorAt(i, new T.Color(cos(a) < -0.3 ? 0x87c3ea : cos(a) > 0.26 ? 0xbb7658 : 0x728a75));
    o.rotation.set(0.113 * sin(i), i * 1.17, 0.23 * cos(i * 4.76));
    o.updateMatrix();
    islands.setMatrixAt(i, o.matrix);
  }
  g.add(islands);
  const vine = new T.CylinderGeometry(0.56, 0.042, 1, 6, 16);
  const vv = vine.attributes.position!;
  for (let i = 0; i < vv.count; i++) {
    const y = vv.getY(i);
    vv.setX(i, vv.getX(i) + 0.51 * sin(9 * y) + 0.19 * cos(18 * y));
    vv.setZ(i, vv.getZ(i) + 0.41 * sin(y * 13.4));
  }
  vine.computeVertexNormals();
  const roots = new T.InstancedMesh(vine, new T.MeshStandardMaterial({ color: 0x255548, roughness: 0.61 }), 500);
  for (let i = 0; i < roots.count; i++) {
    const a = TAU * rng(),
      d = 54 + 9 * rng();
    const k = 0.29 + 0.89 * rng(),
      length = 7.24 + 39 * rng() ** 2;
    o.position.set(cos(a) * d, -0.584 - length * 0.43, sin(a) * d);
    o.scale.set(k, length, k);
    o.rotation.set(0.113 * sin(i), i * 1.17, 0.23 * cos(i * 4.76));
    o.updateMatrix();
    roots.setMatrixAt(i, o.matrix);
  }
  g.add(roots);
  const pollen = Array.from({ length: 1550 }, () => {
    const a = TAU * rng(),
      d = 62 + 18 * rng();
    return new V(cos(a) * d, -rng() * 43, sin(a) * d);
  });
  const dust = new T.Points(
    new T.BufferGeometry().setFromPoints(pollen),
    new T.PointsMaterial({
      color: 0x5cddec,
      transparent: true,
      size: 0.52,
      map: soft(true),
      blending: T.AdditiveBlending,
      depthWrite: false,
    }),
  );
  g.add(dust);
  const light = { value: 0 };
  // A thin atmosphere refracts starlight along the edge of the biosphere.
  const halo = new T.Mesh(
    new T.SphereGeometry(76.4, 116, 72),
    new T.ShaderMaterial({
      uniforms: { brightness: light },
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
      side: T.FrontSide,
      vertexShader: `
    varying vec3 n;
    varying vec3 pos;
    void main(){
       n=normalMatrix*normal;
       vec4 mv=modelViewMatrix*vec4(position,1.);
       pos=-mv.xyz;
       gl_Position=projectionMatrix*mv;
    }`,
      fragmentShader: `
     varying vec3 pos,n;
     uniform float brightness;
     void main(){
       vec3 v=normalize(pos);
       vec3 a=normalize(n);
       float fr=1.-clamp(dot(a,v),0.,1.);
       vec3 reflected=reflect(-v,a);
       float glint=pow(max(0.,dot(normalize(vec3(-.84,.77,-.7)),reflected)),19.);
       float arc=pow(max(0.,dot(normalize(vec3(-.42,.51,-1.)),reflected)),5.);
       vec3 color=mix(vec3(.096,.35,.64),vec3(.39,.92,1.),pow(fr,3.));
       color+=glint*vec3(1.,.72,.45)*2.1;
       color+=vec3(.149,.138,.119)*cos(fr*42.+vec3(.89,2.,4.))*pow(fr,5.);
       color+=vec3(.11,.47,.69)*pow(fr,11.);
       gl_FragColor=vec4(color,(.27*pow(fr,2.1)+.83*pow(fr,21.)+.071*arc)*brightness);
     }`,
    }),
  );
  halo.renderOrder = 12;
  halo.position.y = -1.52;
  g.add(halo);
  const pearl = new T.Sprite(
    new T.SpriteMaterial({
      map: soft(true),
      transparent: true,
      depthWrite: false,
      color: 0xffe6a3,
      blending: T.AdditiveBlending,
    }),
  );
  pearl.position.set(-49, 54, -7);
  pearl.scale.setScalar(80);
  g.add(pearl);
  function frame(t: number, high: number) {
    g.visible = high > 0.002;
    light.value = high;
    pearl.material.opacity = high * 0.09;
    dust.rotation.y = t * 0.021;
  }
  return { g, frame };
}
function koil(angle: number) {
  return sin(3 * angle) * cos(8 * angle);
}
