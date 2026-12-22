import * as T from 'three';
import { V, PI, TAU, texture, random, soft } from './material';
import { height, channel } from './wilderness';
import type { Block } from './travel';
const { sin, cos } = Math;

// A spring spills from the hollow in a suspended island into the river.
// The sheet widens and breaks into droplets as its vertical speed increases.
function cataract() {
  const group = new T.Group();
  const riverZ = -22.9,
    riverX = channel(riverZ);
  const t = { value: 0 },
    rain = { value: 1 };
  const strips = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    uniforms: { t, rain },
    vertexShader: `
    varying vec2 off;
    uniform float t;
    void main(){
      off=uv;
      vec3 p=position;
      float fall=1.-uv.y;
      p.x+=.124*fall*fall*sin(t*1.41+position.y*1.07);
      p.z+=.028*sin(uv.x*56.+t*1.67);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
    }`,
    fragmentShader: `
    varying vec2 off;
    uniform float t,rain;
    float hash(vec2 p){
      vec3 v=fract(p.xyx*vec3(.1031,.103,.0973));
      v+=dot(v,v.yzx+33.33);
      return fract((v.x+v.z)*v.y);
    }
    float noise(vec2 p){
      vec2 f=fract(p);
      f=f*f*(3.-2.*f);
      p=floor(p);
      return mix(mix(hash(p),hash(p+vec2(1,0)),f.x),mix(hash(p+vec2(0,1)),hash(p+1.),f.x),f.y);
    }
    void main(){
      float y=sqrt(1.-off.y+.061);
      float x=off.x+.021*y*sin(y*13.+t*1.27);
      float spread=smoothstep(.04,.31,x)*(1.-smoothstep(.72,.963,x));
      float a=noise(vec2(19.*x,1.3*y-t*.5));
      float b=noise(vec2(53.*x,24.1*y-t*13.4));
      float mist=noise(vec2(131.*x,49.*y-t*25.9));
      float hair=smoothstep(.04,.62,a*.81+mist*.36);
      float opacity=clamp(.38+a-.46*y+b*.54,0.,1.)*spread*(.31+.46*rain)*hair;
      vec3 c=mix(vec3(.124,.329,.417),vec3(.828,.98,1.),.234+.316*a+.28*b+.23*mist);
      gl_FragColor=vec4(c,opacity);
    }`,
  });
  strips.forceSinglePass = true;
  for (let j = 0; j < 5; j++) {
    const geo = new T.PlaneGeometry(1, 1, 7, 41),
      v = geo.attributes.position!,
      uv = geo.attributes.uv!;
    for (let i = 0; i < v.count; i++) {
      const u = uv.getX(i) - 0.5,
        h = uv.getY(i),
        f = 1 - h;
      const x = u * (j ? 0.63 : 1.72) * (0.63 + 0.64 * f) + (j - 2) * 0.507;
      v.setXYZ(i, x + 0.156 * sin(j + f * 6.37), h * 12.98 - 0.451, -0.54 + 1.26 * Math.sqrt(f) + 0.31 * cos(j));
    }
    const sheet = new T.Mesh(geo, strips);
    sheet.renderOrder = 2;
    group.add(sheet);
  }
  const rng = random(88533);
  const points = Array.from({ length: 1230 }, () => new V((rng() - 0.5) * 3.1, rng(), (rng() - 0.5) * 2.1));
  const spray = new T.Points(
    new T.BufferGeometry().setFromPoints(points),
    new T.ShaderMaterial({
      uniforms: { t },
      depthWrite: false,
      transparent: true,
      blending: T.AdditiveBlending,
      vertexShader: `
      uniform float t;
      varying float a;
      void main(){
        float u=fract(t*.41+position.y);
        vec3 p=vec3(position.x*(.72+u*.64),-.28+2.37*u*(1.-u)*abs(position.x),position.z*2.7*u+.73);
        vec4 mv=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*mv;
        a=.37*(1.-u);
        gl_PointSize=clamp(54./max(.7,-mv.z),1.,13.);
      }`,
      fragmentShader: `
      varying float a;
      void main(){
        float r=length(gl_PointCoord-.5);
        gl_FragColor=vec4(.71,.93,1.,a*max(0.,1.-r*2.));
      }`,
    }),
  );
  spray.frustumCulled = false;
  group.add(spray);
  const mist = new T.Sprite(
    new T.SpriteMaterial({
      map: soft(true),
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
      color: 0xbbf9fe,
      blending: T.AdditiveBlending,
    }),
  );
  mist.scale.set(10, 4.2, 1);
  mist.position.set(0, 0.35, 1.3);
  group.add(mist);
  group.position.set(riverX, 0, riverZ);
  return { group, t, rain, riverX, riverZ };
}

function crags(x: number, z: number, obstacles: Block[]) {
  const group = new T.Group(),
    rng = random(77217);
  const surface = texture('crag');
  surface.wrapS = surface.wrapT = T.MirroredRepeatWrapping;
  const rock = new T.MeshStandardMaterial({ map: surface, bumpMap: surface, bumpScale: 0.127, roughness: 0.84 });
  const column = new T.CylinderGeometry(1, 1, 1, 38, 19);
  const v = column.attributes.position!,
    uv = column.attributes.uv!;
  for (let i = 0; i < v.count; i++) {
    const x = v.getX(i),
      z = v.getZ(i),
      h = v.getY(i) + 0.5;
    const a = Math.atan2(z, x);
    const k =
      (0.61 + 0.473 * h) *
      (0.941 + 0.127 * cos(a * 7) + 0.133 * sin(a * 4 + h * 1.04) + 0.061 * sin(31 * a + h * 3));
    const yaw = 0.184 * sin(h * 5.36);
    v.setXYZ(
      i,
      x * k + 0.34 * h * h,
      h + 0.024 * cos(5 * a) + 0.038 * sin(x * 11 + z * 14) * h + 0.015 * sin(23 * a),
      z * k + yaw,
    );
    uv.setXY(i, uv.getX(i) * 3, uv.getY(i));
  }
  column.computeVertexNormals();
  const boulders = new T.InstancedMesh(column, rock, 30);
  const stone = new T.Object3D();
  const peaks = [
    [x - 0.87, 7.61, z - 3.63, 3.8, 4.91],
    [x - 3.21, 6.69, z - 2.67, 1.93, 6.11],
    [x + 2.31, 9.37, z - 2.91, 2.1, 3.71],
    [-24, -2, -27, 6.4, 29],
    [-1, -1.7, -47, 5.3, 17],
    [16, -1.4, -29, 3.69, 18],
    [21.4, -2, -24.3, 2.31, 26],
    [-17, -1, 22.4, 4.1, 23],
    [16.4, 10, 26, 6.2, 8.8],
    [-34, -1.1, 21, 5.4, 19],
  ];
  for (let i = 0; i < boulders.count; i++) {
    const a = rng() * TAU,
      d = 51 + 7.61 * rng();
    const [u, h, w, k, scale] = (peaks[i] ?? [
      d * cos(a),
      -2,
      d * sin(a),
      1.74 + 4.46 * rng(),
      4.31 + 12.1 * rng(),
    ]) as [number, number, number, number, number];
    stone.position.set(u, h, w);
    stone.scale.set(k, scale, k * (0.73 + rng() * 0.49));
    if (i > 9) stone.scale.y *= 0.63 + 0.55 * Math.abs(sin(a));
    stone.rotation.set(0.061 * sin(i), i * 0.967, 0.107 * cos(i * 2.87));
    if (i === 0) {
      stone.rotation.set(0, 0, 0);
      stone.scale.z = 3.18;
    }
    stone.updateMatrix();
    boulders.setMatrixAt(i, stone.matrix);
    obstacles.push({ x: u, z: w, bottom: h - 0.51, top: h + 1.05 * stone.scale.y, radius: 1.04 * k });
    boulders.setColorAt(
      i,
      new T.Color(u > 25 ? 0xffbe88 : u < -25 ? 0xb7e2ff : 0xffffff).multiplyScalar(0.8 + 0.34 * rng()),
    );
  }
  boulders.receiveShadow = true;
  group.add(boulders);
  const root = new T.CylinderGeometry(0.037, 0.004, 1, 4, 9);
  const p = root.attributes.position!;
  for (let i = 0; i < p.count; i++) {
    p.setX(i, p.getX(i) + 0.052 * cos(p.getY(i) * 7));
  }
  const roots = new T.InstancedMesh(root, new T.MeshStandardMaterial({ color: 0x426b4c }), 182);
  for (let i = 0; i < roots.count; i++) {
    const a = rng() * TAU,
      d = 1.3 + 1.24 * rng(),
      length = 1.7 + 5.1 * rng() ** 2;
    stone.position.set(x - 0.87 + cos(a) * d, 8.67 - length * 0.5, z - 3.61 + sin(a) * d);
    stone.scale.set(1, length, 1);
    stone.rotation.set(0, 2 * a, 0.072 * cos(i));
    stone.updateMatrix();
    roots.setMatrixAt(i, stone.matrix);
  }
  group.add(roots);
  return group;
}

function fields() {
  const group = new T.Group();
  const rng = random(13728);
  const quartz = new T.CylinderGeometry(0.028, 0.247, 1, 6, 6);
  const points = quartz.attributes.position!;
  for (let i = 0; i < points.count; i++) {
    const x = points.getX(i),
      y = points.getY(i),
      z = points.getZ(i);
    const k = 1 + 0.741 * sin((y + 0.5) * PI);
    points.setXYZ(i, x * k, y + 0.5, z * k);
  }
  quartz.computeVertexNormals();
  const stones = new T.InstancedMesh(
    quartz,
    new T.MeshPhysicalMaterial({
      color: 0xeeffff,
      roughness: 0.19,
      metalness: 0.61,
      iridescence: 0.46,
      clearcoat: 0.71,
      flatShading: true,
      emissive: 0x184463,
      emissiveIntensity: 0.31,
    }),
    871,
  );
  const fire = new T.InstancedMesh(
    new T.ConeGeometry(0.26, 1, 7, 3),
    new T.MeshStandardMaterial({
      color: 0x973724,
      emissive: 0xe75d21,
      emissiveIntensity: 0.51,
      emissiveMap: texture('mantle'),
      map: texture('crag'),
      roughness: 0.27,
      metalness: 0.51,
    }),
    622,
  );
  const stem = new T.Object3D();
  for (const mesh of [stones, fire]) {
    for (let i = 0; i < mesh.count; i++) {
      const sector = i % 58;
      const a = sector * 2.39,
        d = 5 + 16 * Math.sqrt((sector + 1) / 58);
      const x = (mesh === stones ? -32 : 32) + d * cos(a) + 2.21 * (rng() - 0.5),
        z = d * sin(a) + 1.71 * (rng() - 0.5);
      const k = (0.21 + 0.85 * rng() ** 3) * (0.72 + 3.46 * sin(sector * 2.78) ** 2);
      const h = height(x, z);
      stem.position.set(x, h + (mesh === stones ? -0.1 : k * 0.49), z);
      stem.rotation.set(rng() * 0.72 - 0.36, a, 0.69 * rng() - 0.345);
      stem.scale.set(k * 0.37, k, k * 0.37);
      stem.updateMatrix();
      mesh.setMatrixAt(i, stem.matrix);
      mesh.setColorAt(
        i,
        new T.Color(mesh === stones ? (i % 3 ? 0x90eeff : 0x6378a7) : i % 2 ? 0xc47837 : 0xffcb82),
      );
    }
    group.add(mesh);
  }
  return group;
}
export function landmarks(obstacles: Block[]) {
  const group = new T.Group(),
    falls = cataract();
  group.add(falls.group, crags(falls.riverX, falls.riverZ, obstacles), fields());
  function frame(t: number, moisture: number) {
    falls.t.value = t;
    falls.rain.value = moisture;
  }
  return { group, frame };
}
