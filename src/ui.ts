import {
  createElement,
  BookOpen,
  Crown,
  SlidersHorizontal,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  ChevronLeft,
  Compass,
  Orbit,
  Plus,
  Minus,
  Pause,
  Play,
  Hand,
  Mouse,
  Volume2,
  VolumeX,
  Eye,
  EyeOff,
  CircleHelp,
  X,
  Leaf,
  Waves,
  Flame,
  LocateFixed,
  Sparkles,
  Scan,
  Check,
  LockKeyhole,
  TriangleAlert,
  Sun,
  CloudRain,
  Crosshair,
  HeartPulse,
  Dna,
  Droplets,
  History,
  Shield,
  RotateCcw,
  Sprout,
  Microscope,
  Search,
  Mountain,
  Wind,
  Menu,
  Trees,
  SunMoon,
  ZoomIn,
  Activity,
  GitFork,
} from 'lucide';
import { houses, life } from './life';
const icons = {
  book: BookOpen,
  crown: Crown,
  sliders: SlidersHorizontal,
  down: ArrowDown,
  go: ArrowRight,
  up: ArrowUp,
  open: ChevronDown,
  right: ChevronRight,
  left: ChevronLeft,
  compass: Compass,
  orbit: Orbit,
  plus: Plus,
  minus: Minus,
  pause: Pause,
  play: Play,
  hand: Hand,
  mouse: Mouse,
  sound: Volume2,
  muted: VolumeX,
  eye: Eye,
  eyeOff: EyeOff,
  help: CircleHelp,
  x: X,
  leaf: Leaf,
  waves: Waves,
  flame: Flame,
  target: LocateFixed,
  star: Sparkles,
  scan: Scan,
  check: Check,
  lock: LockKeyhole,
  alert: TriangleAlert,
  sun: Sun,
  rain: CloudRain,
  hunt: Crosshair,
  life: HeartPulse,
  dna: Dna,
  drop: Droplets,
  history: History,
  shield: Shield,
  reset: RotateCcw,
  sprout: Sprout,
  micro: Microscope,
  search: Search,
  mountain: Mountain,
  wind: Wind,
  menu: Menu,
  forest: Trees,
  night: SunMoon,
  zoom: ZoomIn,
  activity: Activity,
  tree: GitFork,
};
export type Icon = keyof typeof icons;
export const ico = (id: Icon) => createElement(icons[id], { 'aria-hidden': 'true' }).outerHTML;
export const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
export const fillIcons = () =>
  document
    .querySelectorAll<HTMLElement>('[data-i]')
    .forEach((n) => n.replaceWith(createElement(icons[n.dataset.i as Icon], { 'aria-hidden': 'true' })));
export const label = (el: HTMLElement, s: string) => {
  el.title = s;
  el.setAttribute('aria-label', s);
};
export const fmt = (n: number) => n.toLocaleString('en-US');
export const artCard = (id: number) => {
  const s = life[id]!;
  if (s.role === 4) return '<b class="godface g' + s.realm + '"></b>';
  const sheet = s.layer === 4 ? 'cell' : ['forest', 'estuary', 'steppe'][s.realm];
  return (
    '<span class="portrait" style="background-image:url(./art/' +
    sheet +
    '.webp);background-position:' +
    [0.45, 33.48, 66.52, 99.55][s.role] +
    '% ' +
    [0.65, 50, 99.35][s.layer === 4 ? s.realm : s.layer - 1] +
    '%"></span>'
  );
};
export function regionPins() {
  return houses
    .map(
      (h, r) =>
        '<button class="pin" data-do="land" data-id="' +
        r +
        '" aria-label="Enter ' +
        h.name +
        '" style="--dot:' +
        h.color +
        '"><span class="marker"></span><span class="pinlabel">' +
        ico(h.icon) +
        h.name +
        '</span></button>',
    )
    .join('');
}
export function placePin(el: HTMLElement, x: number, y: number, show: boolean, flip: boolean) {
  if (el.hidden === show) el.hidden = !show;
  if (!show) return;
  el.style.transform = 'translate3d(' + x.toFixed(2) + 'px,' + y.toFixed(2) + 'px,0)';
  el.classList.toggle('flip', flip);
}
