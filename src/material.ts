import * as T from 'three';
export const art = (id: string) => new URL('./art/' + id + '.webp', document.baseURI).href;
const textures = new Map<string, T.Texture>();
const essential = new Set(
  document.documentElement?.classList.contains('from-orbit')
    ? ['cloud', 'crag', 'map', 'sky', 'moss', 'mantle', 'velvet']
    : ['hollow', 'ocellus', 'velvet', 'lamella', 'dermis', 'chitin', 'fronds', 'moss'],
);
export const visibleTexturesReady = () => !essential.size;
export function texture(id: string) {
  let map = textures.get(id);
  if (!map) {
    const done = () => {
      essential.delete(id);
    };
    map = new T.TextureLoader().load(art(id), done, undefined, done);
    map.wrapS = T.RepeatWrapping;
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = 4;
    textures.set(id, map);
  }
  return map;
}
// A shared reflection probe, including broad sky light and narrow strips of
// sunlight. Cached so changing layers does not resample a new environment.
export function probe() {
  const map = stamp(
    'environment',
    (c, s) => {
      const g = c.createLinearGradient(0, 0, 0, s);
      g.addColorStop(0, '#a8c6df');
      g.addColorStop(0.31, '#def7fa');
      g.addColorStop(0.49, '#496061');
      g.addColorStop(0.58, '#172221');
      g.addColorStop(1, '#040706');
      c.fillStyle = g;
      c.fillRect(0, 0, s, s);
      const rng = random(803);
      for (let i = 0; i < 36; i++) {
        c.fillStyle = i % 3 ? '#1e2c34b3' : '#fcf1cbba';
        c.fillRect(s * rng(), s * (0.22 + 0.22 * rng()), s * (0.01 + 0.08 * rng()), s * (0.07 + 0.22 * rng()));
      }
      c.fillStyle = '#fff9f5';
      c.fillRect(35, 57, 79, 31);
      c.fillRect(174, 35, 23, 60);
    },
    256,
  );
  map.mapping = T.EquirectangularReflectionMapping;
  return map;
}
export function random(seed: number) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function stamp(name: string, draw: (g: CanvasRenderingContext2D, s: number) => void, s = 128) {
  const found = textures.get(name);
  if (found) return found;
  const c = document.createElement('canvas');
  c.width = c.height = s;
  draw(c.getContext('2d')!, s);
  const map = new T.CanvasTexture(c);
  map.colorSpace = T.SRGBColorSpace;
  textures.set(name, map);
  return map;
}
export function soft(light = false) {
  return stamp(light ? 'light' : 'shadow', (g, s) => {
    const h = s / 2,
      d = g.createRadialGradient(h, h, 0, h, h, h);
    const color = light ? '255,255,255' : '0,0,0';
    for (const [k, a] of [
      [0, 1],
      [0.21, 0.72],
      [0.58, 0.22],
      [1, 0],
    ] as const)
      d.addColorStop(k, 'rgba(' + color + ',' + a + ')');
    g.fillStyle = d;
    g.fillRect(0, 0, s, s);
  });
}
export function dispose(group: T.Object3D) {
  const geometries = new Set<T.BufferGeometry>(),
    mats = new Set<T.Material>();
  group.traverse((o) => {
    if (o instanceof T.InstancedMesh || o instanceof T.DirectionalLight) o.dispose();
    if (o instanceof T.Mesh || o instanceof T.Points || o instanceof T.Line) geometries.add(o.geometry);
    if ('material' in o) {
      const mat = o.material as T.Material | T.Material[];
      if (Array.isArray(mat)) mat.forEach((m) => mats.add(m));
      else mats.add(mat);
    }
  });
  geometries.forEach((g) => g.dispose());
  mats.forEach((m) => m.dispose());
  group.clear();
}
export const mix = T.MathUtils.lerp;
export const PI = Math.PI,
  TAU = PI * 2;
export const V = T.Vector3;
export const damp = (a: number, b: number, dt: number, rate = 6) => T.MathUtils.damp(a, b, rate, dt);
export const ease = (v: number) => v * v * (3 - 2 * v);
