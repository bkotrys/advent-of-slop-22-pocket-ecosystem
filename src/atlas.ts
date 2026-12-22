import { art, PI, TAU, damp, texture, mix } from './material';
import { base, houses } from './life';
import type { Planet } from './orbit';
import type { Ecology } from './ecology';

// Keep the field guide, rules and discoveries available on machines whose
// browser cannot create a WebGL context. This lens shows photographic plates.
const photos = new Map<string, HTMLImageElement>();
function plate(key: string) {
  let img = photos.get(key);
  if (!img) {
    img = new Image();
    img.src = art(key);
    photos.set(key, img);
  }
  return img.naturalWidth ? img : null;
}
export function atlasOrbit(g: CanvasRenderingContext2D, p: Planet) {
  const img = texture('map').image as HTMLImageElement | null;
  if (!img?.width) return;
  const d = p.radius;
  g.save();
  g.translate(p.cx, p.cy);
  g.rotate(-0.11);
  g.beginPath();
  g.arc(0, 0, d, 0, TAU);
  g.shadowColor = '#88cfff';
  g.shadowBlur = 23;
  g.fillStyle = '#063452';
  g.fill();
  g.shadowBlur = 0;
  g.clip();
  const ox = img.width * (0.5 - (p.angle + 0.031 * Math.sin(p.clock * 0.09)) / TAU);
  const oy = img.height * (0.5 - p.pitch / PI);
  const w = 4 * d,
    h = 2 * d,
    start = -(((((ox / img.width) * w) % w) + w) % w);
  for (const x of [start - w, start, start + w])
    for (const y of [-h, 0, h]) g.drawImage(img, x, y - (oy / img.height) * h, w, h);
  const shade = g.createLinearGradient(-d, -d, d, d);
  shade.addColorStop(0, '#eadebf52');
  shade.addColorStop(0.4, '#1c5f8c11');
  shade.addColorStop(0.88, '#000616ed');
  g.fillStyle = shade;
  g.fillRect(-d, -d, d * 2, d * 2);
  const edge = g.createRadialGradient(0, 0, d * 0.8, 0, 0, d);
  edge.addColorStop(0, '#67b6ff00');
  edge.addColorStop(0.9, '#67b6ff4f');
  edge.addColorStop(1, '#cff1ffcc');
  g.fillStyle = edge;
  g.fillRect(-d, -d, d * 2, d * 2);
  g.restore();
}
export class Atlas {
  realm: number;
  layer: number;
  follow = -1;
  aim = 0;
  pan = 0;
  primary: {
    id: number;
    span: number;
    screen: { x: number; y: number; z: number };
    role: number;
    group: { visible: boolean };
  }[];
  constructor(r: number, l: number) {
    this.realm = r;
    this.layer = l;
    this.primary = Array.from({ length: 4 }, (_, i) => ({
      id: base(r, l) + i,
      role: i,
      span: 0,
      screen: { x: 0, y: 0, z: 0.5 },
      group: { visible: true },
    }));
  }
  drag(dx: number) {
    this.aim += dx;
  }
  reset() {
    this.aim = 0;
    this.follow = -1;
  }
  nearest(x: number, y: number, strict = false) {
    let best = Infinity,
      match = -1;
    for (const a of this.primary) {
      const d = Math.hypot(x - a.screen.x, y - a.screen.y);
      if (a.group.visible && d < best && (!strict || d < a.span)) {
        best = d;
        match = a.id;
      }
    }
    return match;
  }
  destroy() {
    this.primary.length = 0;
  }
  draw(g: CanvasRenderingContext2D, w: number, h: number, dt: number, zoom: number, e: Ecology, overlay: boolean) {
    const code = houses[this.realm]!.code;
    const photo = plate(code),
      portraits = plate(this.layer === 4 ? 'cell' : ['forest', 'estuary', 'steppe'][this.realm]!);
    this.pan = damp(this.pan, this.aim, dt, 9);
    if (photo) {
      const size = Math.max(w / photo.width, h / photo.height) * (1.2 + zoom * 0.4);
      g.globalAlpha = this.layer > 2 ? 0.24 : 0.74;
      g.drawImage(
        photo,
        (w - photo.width * size) / 2 + w * 0.09 * Math.sin(this.pan * 0.004),
        (h - photo.height * size) / 2,
        photo.width * size,
        photo.height * size,
      );
      g.globalAlpha = 1;
    }
    const small = w < h;
    const span = Math.min(w * (small ? 0.147 : 0.087), h * (small ? 0.084 : 0.17));
    const width = w - (overlay && w > 780 ? Math.min(450, w * 0.415) : 0);
    for (const a of this.primary) {
      const i = a.role;
      const active = this.follow === a.id;
      const show = !e.count[a.id] || (this.follow !== -1 && !active && zoom > 0.46);
      a.group.visible = !show;
      if (show) continue;
      const x = small ? (i % 2 ? 0.678 : 0.322) : 0.5 + (i - 1.5) * 0.212;
      const y = small ? (i > 1 ? 0.584 : 0.39) : 0.48;
      const scale = active ? zoom : 0;
      a.span = mix(span, Math.min(width * 0.41, h * 0.32), scale);
      const cx = (a.screen.x = width * mix(x, 0.5, scale)),
        cy = (a.screen.y = h * mix(y, 0.475, scale));
      g.save();
      g.beginPath();
      g.arc(cx, cy, a.span, 0, TAU);
      g.fillStyle = '#0a181d';
      g.fill();
      g.strokeStyle = houses[this.realm]!.color;
      g.lineWidth = 3;
      g.stroke();
      g.clip();
      if (portraits) {
        const sw = portraits.width / 4,
          sh = portraits.height / 3,
          row = this.layer === 4 ? this.realm : this.layer - 1;
        g.drawImage(
          portraits,
          i * sw + 1,
          row * sh + 1,
          sw - 2,
          sh - 2,
          cx - a.span,
          cy - a.span,
          a.span * 2,
          a.span * 2,
        );
      }
      g.restore();
    }
  }
}
