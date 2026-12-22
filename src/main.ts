import './style.css';
import * as T from 'three';
import { Atlas, atlasOrbit } from './atlas';
import { Planet } from './orbit';
import { Habitat } from './habitat';
import { Ecology, clamp, daySeconds, recordKey, usual } from './ecology';
import { deity, life } from './life';
import { art, damp, ease, texture } from './material';
import { Passage } from './passage';
import { arrival, moveKeys, type Coordinate } from './navigation';
import { Soundscape } from './sound';

const canvas = document.querySelector<HTMLCanvasElement>('#world')!;
const app = document.querySelector<HTMLElement>('#app')!;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, powerPreference: 'high-performance' });
const renderer = gl ? new T.WebGLRenderer({ canvas, context: gl, alpha: true, antialias: true }) : null;
const flat = renderer ? null : canvas.getContext('2d');
const sound = new Soundscape();
const passage = new Passage();
let planet: Planet | undefined, site: Habitat | Atlas | undefined;
let realm = 0,
  layer = 1,
  paused = false;
let zoom = 0,
  goal = 0,
  descent = 0,
  retreat = 0;
let moving = false;
type Crossing = {
  realm: number;
  layer: number;
  location?: Coordinate;
  time: number;
  duration: number;
  up: boolean;
  air: boolean;
  switched: boolean;
  sideways: boolean;
};
let crossing: Crossing | undefined;
const positions = new Map<number, Coordinate>();
const hosts = new Map<number, number>();
const address = (r: number, l: number) => r * 10 + l;
let e = new Ecology();
try {
  e = Ecology.load(localStorage.getItem(recordKey));
  // Migrate gardens left in perpetual drought by the previous sandbox.
  e.rules = usual();
  for (const s of life) if (!e.count[s.id]) e.count[s.id] = 0.42;
} catch {
  /* Storage is optional. */
}
function save() {
  try {
    localStorage.setItem(recordKey, e.save());
  } catch {
    /* Ephemeral world. */
  }
}
function notice(id: number) {
  if (e.discover(id)) {
    save();
    sound.ring(life[id]!.role === 3 ? [2, 3, 6, 9] : [3, 4, 6]);
  }
}
function summon() {
  // Every depth must have been visited in this realm. Its god can then follow
  // the observer back out of the cell and into all the larger worlds.
  notice(deity(realm));
  if (e.invoke(realm)) {
    sound.ring([1, 0.5, 1.5, 2, 3, 4.5, 6]);
    save();
  }
}
function allocate(r: number, l: number, where?: Coordinate) {
  const previous = site;
  realm = r;
  layer = l;
  if (l) {
    site = renderer ? new Habitat(r, l, hosts.get(address(r, l)) ?? 0) : new Atlas(r, l);
    if (site instanceof Habitat) {
      const position = where ?? positions.get(address(r, l));
      if (position) site.pilot.restore(position);
      else site.reset();
    }
  } else {
    site = undefined;
    planet ??= new Planet();
    planet.pointAt(realm);
    planet.angle = planet.aim;
    planet.pitch = planet.tilt;
    app.style.backgroundImage = 'url("' + art('sky') + '")';
  }
  previous?.destroy();
  gestureEnd();
  zoom = goal = retreat = 0;
  sound.change(r, l);
}
function visit(r: number, l: number, where?: Coordinate) {
  if (crossing || r < 0 || r > 2 || l < 0 || l > 4 || (l === layer && r === realm)) return;
  const sideways = l === layer;
  if (site instanceof Habitat) {
    if (!sideways) positions.set(address(realm, layer), site.pilot.location);
    site.pilot.stop();
  }
  if (!site) planet!.pointAt(r);
  if (l === 0) {
    texture('map');
    texture('cloud');
  }
  const air = !l || !layer || sideways;
  crossing = {
    realm: r,
    layer: l,
    location: where,
    time: 0,
    duration: still ? 0.38 : sideways ? 1.39 : air ? 2.54 : 1.94,
    up: l < layer,
    switched: false,
    air,
    sideways,
  };
  sound.ring(l < layer ? [4, 3, 2, 1] : [1, 2, 3, 6]);
}
function transit(dt: number) {
  const c = crossing;
  if (!c) return;
  c.time += dt;
  // Give each side a full frame under the most opaque part of the shell.
  if (!c.switched && c.time >= c.duration * 0.5) {
    c.switched = true;
    c.time = c.duration * 0.5;
    allocate(c.realm, c.layer, c.location);
  }
  const progress = clamp(c.time / c.duration);
  const strength = ease(1 - Math.abs(2 * progress - 1));
  descent = still || c.sideways ? 0 : !layer ? strength : strength * (c.switched === c.up ? 1 : -1);
  if (progress >= 1) {
    crossing = undefined;
    descent = 0;
  }
}
function toward(x: number, y: number) {
  if (!planet) return realm;
  let best = Infinity,
    r = realm;
  planet.points.forEach((v, i) => {
    const d = Math.hypot(x - v.x, y - v.y) + (v.z < 0 ? planet!.radius * 2 : 0);
    if (d < best) {
      best = d;
      r = i;
    }
  });
  return r;
}
function gateHere(s: Habitat, x: number, y: number) {
  const p = s.gateVec;
  return p.z > 0 && p.z < 1 && Math.hypot(p.x - x, p.y - y) < Math.max(14, (innerHeight * 0.87) / s.gateDistance);
}
function deeper(x = innerWidth * 0.5, y = innerHeight * 0.5) {
  if (crossing) return;
  if (site instanceof Habitat) {
    if (!site.guide && !site.toGate) {
      const id = site.nearest(x, y, true);
      if (id !== -1) site.track(id);
    }
    const subject = site.guide ?? site.focus;
    if (layer < 4) {
      const key = address(realm, layer + 1),
        host = subject?.role ?? 0;
      if (hosts.get(key) !== host) positions.delete(key);
      hosts.set(key, host);
    }
    if (subject && subject.distance < Math.max(10, subject.scale * 4.9)) {
      e.tend(subject.id);
      notice(subject.id);
    }
  } else if (site instanceof Atlas && site.follow !== -1) notice(site.follow);
  if (layer === 4) {
    summon();
    visit(realm, 1);
    return;
  }
  visit(layer ? realm : toward(x, y), layer + 1);
}
function magnify(amount: number, x: number, y: number) {
  if (crossing || !amount) return;
  if (amount > 0) {
    retreat = 0;
    if (site instanceof Habitat && goal < 0.1 && !site.guide && !site.toGate) {
      const id = site.nearest(x, y, true);
      if (id !== -1) site.track(id);
    }
    goal += amount;
    if (goal > 1.085) {
      goal = 1;
      deeper(x, y);
    }
  } else {
    if (goal > 0) {
      goal = Math.max(0, goal + amount);
      retreat = 0;
    } else if (layer) {
      if (site instanceof Habitat) site.release();
      retreat -= amount;
      if (retreat > 0.49) visit(realm, layer - 1);
    }
  }
}
function tap(x: number, y: number, double: boolean) {
  if (!site) {
    visit(toward(x, y), 1);
    return;
  }
  if (site instanceof Habitat && gateHere(site, x, y)) {
    site.findGate();
    goal = 0;
    return;
  }
  const id = site.nearest(x, y, true);
  if (id >= 0) {
    if (site instanceof Habitat) {
      if ((site.picked === site.guide && site.guide) || double) {
        deeper(x, y);
        return;
      }
      site.track(id);
      site.touch(e);
      sound.ring([2.5, 4, 7]);
      save();
      goal = 0.23;
    } else {
      if (double || site.follow === id) {
        deeper(x, y);
        return;
      }
      site.follow = id;
      goal = 0.69;
      notice(id);
    }
  } else if (site instanceof Habitat) {
    if (double) {
      deeper(x, y);
      return;
    }
    site.go(x, y, innerWidth, innerHeight);
    goal = 0;
  } else deeper(x, y);
}
function free() {
  goal = retreat = 0;
  if (site instanceof Habitat) site.release();
}
type Contact = { x: number; y: number; x0: number; y0: number; t: number };
const fingers = new Map<number, Contact>();
let pair = false,
  lastTap = -1000,
  tapX = 0,
  tapY = 0;
const spread = () => {
  const [a, b] = [...fingers.values()];
  return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
};
function gestureEnd() {
  fingers.clear();
  if (site instanceof Habitat) {
    site.pilot.stick.set(0, 0);
    site.pilot.keys.clear();
  }
  moving = pair = false;
}
canvas.onpointerdown = (ev) => {
  if (crossing || ev.button !== 0) return;
  canvas.setPointerCapture(ev.pointerId);
  const x = ev.clientX,
    y = ev.clientY;
  fingers.set(ev.pointerId, { x, y, x0: x, y0: y, t: performance.now() });
  if (fingers.size > 1) {
    pair = true;
    if (site instanceof Habitat) site.pilot.stick.set(0, 0);
  }
};
canvas.onpointermove = (ev) => {
  if (crossing) return;
  const p = fingers.get(ev.pointerId);
  const x = ev.clientX,
    y = ev.clientY;
  if (!p) {
    if (ev.pointerType === 'mouse')
      canvas.classList.toggle(
        'over',
        site ? site.nearest(x, y, true) >= 0 || (site instanceof Habitat && gateHere(site, x, y)) : true,
      );
    return;
  }
  const r = spread(),
    dx = x - p.x,
    dy = y - p.y;
  p.x = x;
  p.y = y;
  if (pair) {
    if (fingers.size === 2 && r > 12) {
      const [a, b] = [...fingers.values()];
      magnify(Math.log(spread() / r) * 1.31, (a!.x + b!.x) / 2, (a!.y + b!.y) / 2);
    }
  } else if (moving || Math.hypot(x - p.x0, y - p.y0) > 4) {
    moving = true;
    if (site instanceof Habitat) site.drag(dx, dy);
    else if (site) site.drag(dx);
    else planet!.drag(dx, dy);
  }
};
function lift(ev: PointerEvent) {
  const p = fingers.get(ev.pointerId);
  if (!p) return;
  fingers.delete(ev.pointerId);
  if (!fingers.size) {
    if (site instanceof Habitat) site.pilot.stick.set(0, 0);
    if (!moving && !pair && !crossing && ev.type === 'pointerup') {
      const now = performance.now();
      const double = now - lastTap < 349 && Math.hypot(tapX - p.x, tapY - p.y) < 41;
      tap(p.x, p.y, double);
      lastTap = double ? -1000 : now;
      tapX = p.x;
      tapY = p.y;
    }
    moving = pair = false;
  }
}
canvas.onpointercancel = canvas.onpointerup = lift;
canvas.addEventListener(
  'wheel',
  (ev) => {
    ev.preventDefault();
    const delta = ev.deltaY * (ev.deltaMode === 1 ? 22 : ev.deltaMode === 2 ? innerHeight : 1);
    magnify(-clamp(delta * (ev.ctrlKey ? 0.014 : 0.0023), -0.44, 0.44), ev.clientX, ev.clientY);
  },
  { passive: false },
);
canvas.oncontextmenu = (ev) => {
  ev.preventDefault();
  if (layer > 0) visit(realm, layer - 1);
};
addEventListener('keydown', (ev) => {
  if (ev.metaKey || ev.altKey || ev.ctrlKey || crossing || (ev.target !== canvas && ev.target !== document.body))
    return;
  const key = ev.key.toLowerCase();
  if (site instanceof Habitat && moveKeys.has(key)) {
    ev.preventDefault();
    free();
    site.pilot.keys.add(key);
    return;
  }
  if (key === '+' || key === '=' || key === '-') {
    ev.preventDefault();
    magnify(key === '-' ? -0.26 : 0.26, innerWidth / 2, innerHeight / 2);
    return;
  }
  if (ev.repeat) return;
  if (key === 'escape' || key === 'backspace') {
    ev.preventDefault();
    if (layer) visit(realm, layer - 1);
  } else if (key === 'enter') deeper();
  else if (key === 'c') {
    free();
    if (site) site.reset();
    else planet!.reset();
  } else if (key === 'm') {
    if (typeof AudioContext !== 'undefined')
      void sound.toggle(realm, layer).catch(() => {
        sound.enabled = false;
      });
  } else if (key === ' ') {
    ev.preventDefault();
    paused = !paused;
  } else if (key === 'f' && site instanceof Habitat) site.scan();
  else if (/^[123]$/.test(key)) visit(Number(key) - 1, layer || 1);
});
addEventListener('keyup', (ev) => {
  if (site instanceof Habitat) site.pilot.keys.delete(ev.key.toLowerCase());
});
addEventListener('blur', gestureEnd);

function explore(s: Habitat) {
  if (crossing) return;
  if (s.nextRealm !== -1) {
    visit(s.nextRealm, s.layer, arrival(s.pilot.location));
    return;
  }
  const subject = s.guide ?? s.focus;
  if (subject && subject.distance < Math.max(7.5, subject.scale * 4.38) && subject.screen.z < 1) {
    notice(subject.id);
    if (layer === 4 && e.seals(realm).every(Boolean) && !e.active(realm)) summon();
  }
  if (s.gateArmed && s.gateDistance < (s.toGate ? 2.91 : 1.55)) {
    s.release();
    if (layer < 4) deeper();
    else {
      summon();
      visit(realm, 1);
    }
  }
}
function start() {
  if (renderer) {
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFShadowMap;
  } else if (!flat) return;
  allocate(0, 1);
  let pt = 0,
    elapsed = 0,
    frames = 0,
    seconds = 0;
  let dpr = Math.min(1.55, devicePixelRatio);
  let w = 0,
    h = 0;
  function size() {
    w = innerWidth;
    h = innerHeight;
    if (renderer) {
      renderer.setPixelRatio(dpr);
      renderer.setSize(w, h, false);
    } else {
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      flat!.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  }
  size();
  addEventListener('resize', size);
  function animate(t: number) {
    requestAnimationFrame(animate);
    if (document.hidden || gl?.isContextLost()) return;
    const raw = pt ? Math.min(0.4, (t - pt) / 1000) : 0.016;
    pt = t;
    const dt = Math.min(0.09, raw);
    if (w !== innerWidth || h !== innerHeight) size();
    zoom = damp(zoom, clamp(goal), dt, still ? 28 : 6.4);
    transit(Math.min(0.132, raw));
    if (!paused) elapsed += raw;
    while (elapsed >= daySeconds / 4) {
      e.advance();
      elapsed -= daySeconds / 4;
      if (e.tick % 8 === 0) save();
    }
    flat?.clearRect(0, 0, w, h);
    if (!site && planet) {
      planet.update(w, h, dt, zoom, descent, fingers.size > 0, paused || still, e);
      if (flat) atlasOrbit(flat, planet);
      else renderer!.render(planet.scene, planet.camera);
    } else if (site instanceof Atlas) site.draw(flat!, w, h, dt, zoom, e, false);
    else if (site) {
      const contact = fingers.values().next().value;
      if (fingers.size === 1 && contact && !pair && !moving && performance.now() - contact.t > 335) {
        free();
        site.pilot.stick.y = -1;
        moving = true;
      }
      site.update(w, h, dt, zoom, descent, e, paused ? 0 : 1, !!crossing);
      renderer!.render(site.scene, site.camera);
      explore(site);
    }
    const c = crossing;
    if (c && renderer) passage.draw(renderer, c.time / c.duration, c.realm, c.up, c.air, still);
    if (!c) {
      frames++;
      seconds += raw;
      if (seconds > 2.6) {
        const fps = frames / seconds;
        const next =
          fps < 28 ? Math.max(0.78, dpr * 0.82) : fps > 52 ? Math.min(devicePixelRatio, 1.55, dpr + 0.12) : dpr;
        if (Math.abs(dpr - next) > 0.05) {
          dpr = next;
          size();
        }
        frames = seconds = 0;
      }
    }
  }
  document.addEventListener('visibilitychange', () => {
    pt = 0;
    gestureEnd();
    if (document.hidden) {
      save();
      void sound.ctx?.suspend();
    } else if (sound.enabled) void sound.ctx?.resume();
  });
  addEventListener('pagehide', save);
  canvas.addEventListener('webglcontextlost', (ev) => {
    ev.preventDefault();
    save();
  });
  requestAnimationFrame(animate);
}
start();
