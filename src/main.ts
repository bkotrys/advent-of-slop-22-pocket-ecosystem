import './style.css';
import * as T from 'three';
import { Lens } from './lens';
import { Atlas } from './atlas';
import { Habitat } from './habitat';
import { Ecology, clamp, daySeconds, recordKey, usual } from './ecology';
import { moveKeys } from './navigation';
import { art, damp, visibleTexturesReady } from './material';
import { Soundscape } from './sound';
import { nearColony, farColony } from './skinland';

const canvas = document.querySelector<HTMLCanvasElement>('#world')!;
const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' });
const renderer = gl ? new T.WebGLRenderer({ canvas, context: gl, alpha: false, antialias: false }) : null;
const flat = renderer ? null : canvas.getContext('2d');
const lens = renderer ? new Lens(renderer) : undefined;
const sound = new Soundscape();
const opening = document.getElementById('first-light');
const orbitalEntry = document.documentElement.classList.contains('from-orbit');
if (orbitalEntry && opening) opening.style.backgroundImage = "url('" + art('sky') + "')";
// Let the small still from the same camera paint before constructing the island.
if (opening && !document.hidden)
  await new Promise<void>((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)));
const site = renderer ? new Habitat() : new Atlas(0, 1);
if (site instanceof Habitat && orbitalEntry) {
  site.pilot.opening = false;
  site.pilot.lift = site.pilot.sky = 1;
}
let e = new Ecology();
try {
  e = Ecology.load(localStorage.getItem(recordKey));
  e.rules = usual();
  for (let i = 0; i < e.count.length; i++) if (!e.count[i]) e.count[i] = 0.42;
} catch {
  /* Local saves are optional. */
}
function save() {
  try {
    localStorage.setItem(recordKey, e.save());
  } catch {
    /* Ephemeral world. */
  }
}
let paused = false,
  moving = false,
  zoom = 0,
  goal = 0;
function free() {
  goal = 0;
  if (site instanceof Habitat) site.release();
}
function back() {
  if (site instanceof Habitat) {
    if (site.immersed) site.leave();
    else if (site.guide) site.release();
    else {
      site.pilot.above = 0;
      site.pilot.lift = 0;
      site.pilot.targetLook = 0;
    }
  } else site.reset();
  goal = 0;
}
function deeper() {
  if (site instanceof Habitat) {
    if (site.immersed) {
      back();
      return;
    }
    site.enter(e);
    goal = 0;
    sound.ring([2, 4, 6]);
  } else {
    site.reset();
    site.visit(site.layer === 4 ? (site.realm + 1) % 3 : site.realm, (site.layer % 4) + 1);
    goal = 0;
  }
}
function magnify(amount: number, x: number, y: number) {
  if (!amount) return;
  if (site instanceof Habitat) {
    site.pilot.opening = false;
    if (site.immersed) {
      if (!site.onboard) {
        if (amount < -0.17) site.leave();
        return;
      }
      const c = site.colony!;
      if (amount > 0 && c.toRange > 10 && !c.target && !pair) c.pick(x, y, innerWidth, innerHeight, true);
      c.toRange = Math.max(nearColony, c.toRange * Math.exp(-amount * 0.98));
      if (c.toRange > farColony) {
        c.toRange = farColony;
        back();
      }
      return;
    }
    if (site.pilot.lift > 0) {
      site.pilot.lift = clamp(site.pilot.lift - amount * 0.34);
      return;
    }
    if (amount > 0 && goal < 0.1 && !site.guide) {
      const a = site.nearest(x, y, true);
      if (a) site.track(a, e);
    }
    if (amount < 0 && goal <= 0) {
      site.release();
      site.pilot.lift = clamp(site.pilot.lift - amount * 0.34);
      return;
    }
    if (amount > 0 && site.pilot.above > 0.03 && !site.guide) {
      site.pilot.above = Math.max(0, site.pilot.above - amount * 6.38);
      site.pilot.targetLook = -0.044 - site.pilot.above * 0.025;
      return;
    }
  }
  goal = Math.max(0, goal + amount);
  if (goal > 1.08) {
    if (site instanceof Habitat && !site.guide?.back && !site.focus?.back) {
      goal = 1;
      if (!site.guide) site.go(x, y, innerWidth, innerHeight);
    } else deeper();
  }
}
function tap(x: number, y: number, double: boolean) {
  if (site instanceof Habitat) {
    if (site.immersed) {
      if (!site.onboard) return;
      if (double) {
        back();
        return;
      }
      site.go(x, y, innerWidth, innerHeight);
      const tiny = site.colony?.target;
      if (tiny) {
        e.tend(tiny.id);
        e.discover(tiny.id);
        save();
      }
      return;
    }
    if (site.pilot.sky > 0.07) {
      site.go(x, y, innerWidth, innerHeight);
      return;
    }
    const a = site.nearest(x, y, true);
    if (a) {
      if (a.back && (a === site.guide || a === site.courier || double || a.distance < a.scale * 4.92)) {
        site.enter(e, a);
        goal = 0;
        return;
      }
      site.track(a, e);
      goal = a.back ? 0.17 : 0.32;
      sound.ring([3, 5, 7]);
      save();
    } else {
      site.go(x, y, innerWidth, innerHeight);
      goal = 0;
    }
  } else {
    const id = site.nearest(x, y, true);
    if (id === site.follow || double) {
      deeper();
      return;
    }
    if (id !== -1) {
      site.follow = id;
      goal = 0.73;
      e.discover(id);
    } else back();
  }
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
    site.colony?.key.clear();
  }
  moving = pair = false;
}
canvas.onpointerdown = (ev) => {
  if (ev.button !== 0) return;
  if (site instanceof Habitat) site.pilot.opening = false;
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
  const p = fingers.get(ev.pointerId);
  const x = ev.clientX,
    y = ev.clientY;
  if (!p) {
    if (ev.pointerType === 'mouse')
      canvas.classList.toggle(
        'over',
        site instanceof Habitat
          ? site.onboard || (!site.immersed && site.pilot.sky < 0.07 && !!site.nearest(x, y, false))
          : site.nearest(x, y, true) >= 0,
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
      if (site instanceof Habitat && site.onboard && Math.hypot(dx, dy) > 0)
        site.colony!.pan(dx / 2, dy / 2, innerHeight);
      magnify(Math.log(spread() / r) * 1.31, (a!.x + b!.x) / 2, (a!.y + b!.y) / 2);
    }
  } else if (moving || Math.hypot(x - p.x0, y - p.y0) > 4) {
    moving = true;
    if (site instanceof Habitat && site.onboard && ev.shiftKey) site.colony!.pan(dx, dy, innerHeight);
    else if (site instanceof Habitat) site.drag(dx, dy);
    else site.drag(dx);
  }
};
function lift(ev: PointerEvent) {
  const p = fingers.get(ev.pointerId);
  if (!p) return;
  fingers.delete(ev.pointerId);
  if (!fingers.size) {
    if (site instanceof Habitat) site.pilot.stick.set(0, 0);
    if (!moving && !pair && ev.type === 'pointerup') {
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
  back();
};
addEventListener('keydown', (ev) => {
  if (ev.metaKey || ev.altKey || ev.ctrlKey || (ev.target !== canvas && ev.target !== document.body)) return;
  const key = ev.key.toLowerCase();
  if (site instanceof Habitat && moveKeys.has(key)) {
    ev.preventDefault();
    if (site.immersed) {
      if (site.onboard) site.colony!.key.add(key);
    } else {
      free();
      site.pilot.lift = 0;
      site.pilot.keys.add(key);
    }
    return;
  }
  if (key === '+' || key === '=' || key === '-') {
    ev.preventDefault();
    magnify(key === '-' ? -0.26 : 0.26, innerWidth * 0.5, innerHeight * 0.5);
    return;
  }
  if (ev.repeat) return;
  if (site instanceof Atlas && ['1', '2', '3'].includes(key)) {
    goal = 0;
    site.visit(Number(key) - 1, 1);
    return;
  }
  if (key === 'escape' || key === 'backspace') {
    ev.preventDefault();
    back();
  } else if (key === 'enter') deeper();
  else if (key === 'c') {
    free();
    site.reset();
  } else if (key === ' ') {
    ev.preventDefault();
    paused = !paused;
  } else if (key === 'm' && typeof AudioContext !== 'undefined') {
    void sound.toggle(site.realm, site instanceof Habitat ? (site.onboard ? 2 : 1) : site.layer).catch(() => {
      sound.enabled = false;
    });
  }
});
addEventListener('keyup', (ev) => {
  if (site instanceof Habitat) {
    site.pilot.keys.delete(ev.key.toLowerCase());
    site.colony?.key.delete(ev.key.toLowerCase());
  }
});
addEventListener('blur', gestureEnd);
function start() {
  if (renderer) {
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFShadowMap;
  } else if (!flat) return;
  let pt = 0,
    elapsed = 0,
    seconds = 0,
    frames = 0;
  const limit = () => Math.min(1.47, devicePixelRatio, Math.sqrt(2350000 / (innerWidth * innerHeight)));
  let dpr = limit();
  let w = 0,
    h = 0;
  // Prepare one species per idle period so that a first tap on a grazer
  // rarely needs to construct the entire symbiont colony synchronously.
  const ready = new Set<number>();
  let warming = false;
  function warm(world: Habitat) {
    if (warming || ready.has(world.realm) || world.clock < 0.41 || world.immersed || world.pilot.sky > 0.12) return;
    warming = true;
    const work = () => {
      warming = false;
      if (document.hidden || world.immersed) return;
      if (world.prepare()) ready.add(world.realm);
    };
    if (typeof requestIdleCallback === 'function') requestIdleCallback(work, { timeout: 230 });
    else setTimeout(work, 43);
  }
  function size() {
    w = innerWidth;
    h = innerHeight;
    dpr = Math.min(dpr, limit());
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
  // Compile the initial scene while the first textures arrive. Hold the
  // encounter at its initial pose so slow connections see the entire visit.
  const loadingSince = performance.now();
  let active = !renderer || !opening;
  let still = opening;
  let primed = false;
  function animate(t: number) {
    requestAnimationFrame(animate);
    if (document.hidden || gl?.isContextLost()) return;
    if (!active && site instanceof Habitat) {
      active =
        visibleTexturesReady() ||
        t - loadingSince > 5200 ||
        fingers.size > 0 ||
        site.pilot.destination !== undefined ||
        !!site.guide ||
        site.immersed ||
        site.pilot.keys.size > 0;
      if (!active) {
        if (!primed) {
          site.update(w, h, 0, 0, e, false);
          lens!.draw(site.scene, site.camera, 0, site.focusDistance, 0, 0);
          primed = true;
        }
        return;
      }
    }
    const raw = pt ? Math.min(0.4, (t - pt) / 1000) : 0.016;
    pt = t;
    const dt = Math.min(0.18, raw);
    if (w !== innerWidth || h !== innerHeight) size();
    zoom = damp(zoom, clamp(goal), dt, 6.42);
    if (!paused) elapsed += raw;
    while (elapsed >= daySeconds / 4) {
      e.advance();
      elapsed -= daySeconds / 4;
      if (e.tick % 8 === 0) save();
    }
    if (site instanceof Atlas) {
      flat!.clearRect(0, 0, w, h);
      site.draw(flat!, w, h, dt, zoom, e, false);
    } else {
      const contact = fingers.values().next().value;
      if (
        fingers.size === 1 &&
        contact &&
        !pair &&
        !moving &&
        !site.immersed &&
        performance.now() - contact.t > 335
      ) {
        free();
        site.pilot.stick.y = -1;
        moving = true;
      }
      site.update(w, h, dt, zoom, e, !paused);
      warm(site);
      if (sound.enabled) sound.change(site.realm, site.onboard ? 2 : 1);
      lens!.draw(site.scene, site.camera, dt, site.focusDistance, site.skin, site.order);
    }
    if (still) {
      const first = still;
      still = null;
      first.classList.add('ready');
      setTimeout(() => first.remove(), 240);
    }
    frames++;
    seconds += raw;
    if (seconds > 2.6) {
      const fps = frames / seconds;
      const next =
        fps < 28 ? Math.max(Math.min(0.92, limit()), dpr * 0.84) : fps > 52 ? Math.min(limit(), dpr + 0.1) : dpr;
      if (Math.abs(dpr - next) > 0.05) {
        dpr = next;
        size();
      }
      frames = seconds = 0;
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
