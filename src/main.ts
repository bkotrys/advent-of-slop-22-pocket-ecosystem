import './style.css';
import './journal.css';
import './explore.css';
import * as T from 'three';
import { Atlas, atlasOrbit } from './atlas';
import { Planet } from './orbit';
import { Habitat } from './habitat';
import { Ecology, clamp, daySeconds, recordKey, season, usual, type Rules } from './ecology';
import { base, deity, houses, life, layers, roles } from './life';
import { art, damp, ease, texture } from './material';
import { fillIcons, regionPins, placePin, $, ico, artCard, fmt, label } from './ui';
import { Panels, type View } from './panels';
import { Soundscape } from './sound';

for (const name of ['sky', 'divine', ...houses.map((h) => h.code)]) {
  document.documentElement.style.setProperty(
    '--' + (name === 'divine' ? 'god' : name) + '-photo',
    'url("' + art(name) + '")',
  );
}
fillIcons();
const canvas = $<HTMLCanvasElement>('world');
const app = $('app'),
  pins = $('pins'),
  flash = $('flash');
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const rates = [1, 4, 12];
let speed = 0,
  paused = reduced,
  immersive = false;
let e = new Ecology();
try {
  e = Ecology.load(localStorage.getItem(recordKey));
} catch {
  /* Ephemeral world in a private window. */
}
const book = new Panels(e),
  sound = new Soundscape();
const planet = new Planet();
const context = canvas.getContext('webgl2', { alpha: true, antialias: true });
let site: Habitat | Atlas | undefined,
  realm = 0,
  layer = 0;
let intended = 0,
  zoom = 0,
  descent = 0,
  aimId = -1;
let crossing: { realm: number; layer: number; id: number; time: number; switched: boolean } | undefined;
let toastTimer: number | undefined;
let previousDay = -1,
  previousAlive = e.alive;
const rate = () => (paused ? 0 : rates[speed]!);
const first = () => base(realm, layer || 1);
const mobileHint = matchMedia('(pointer:coarse)').matches;
function notify(msg: string) {
  const el = $('toast');
  el.hidden = false;
  el.textContent = msg;
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => (el.hidden = true), 3200);
}
function save() {
  try {
    localStorage.setItem(recordKey, e.save());
  } catch {
    /* Storage is optional. */
  }
}
function displayTime() {
  const button = $('pause');
  button.innerHTML = ico(paused ? 'play' : 'pause');
  label(button, (paused ? 'Resume' : 'Pause') + ' time (Space)');
  $('rate').textContent = rates[speed] + '×';
}
function displayWorld() {
  const land = layer > 0,
    h = houses[realm]!;
  app.classList.toggle('land', land);
  app.style.setProperty('--tint', h.color);
  $('intro').hidden = land;
  $('site').hidden = $('species').hidden = !land;
  $('rail').innerHTML = layers
    .map(
      (s, i) =>
        '<button data-do="layer" data-id="' +
        i +
        '" class="' +
        (i === layer ? 'on' : '') +
        '" aria-label="' +
        s +
        '" aria-current="' +
        (i === layer ? 'step' : 'false') +
        '"><span>' +
        s +
        '</span></button>',
    )
    .join('');
  $('hint').innerHTML = land
    ? ico('scan') + 'Tap a creature to identify it'
    : ico('hand') + 'Drag to rotate<b>·</b>' + ico('mouse') + (mobileHint ? 'Pinch' : 'Scroll') + ' to zoom';
  if (!land) {
    pins.innerHTML = regionPins();
    $('next').hidden = true;
  } else {
    $('region').innerHTML = h.name + ico('open');
    $('where').innerHTML = '<span>' + layers[layer] + '</span> · ' + h.place[layer - 1];
    const creatures = life.slice(first(), first() + 4);
    pins.innerHTML = creatures
      .map(
        (s) =>
          '<button class="pin alien" data-do="scan" data-id="' +
          s.id +
          '"><span class="marker"></span><span class="pinlabel"></span></button>',
      )
      .join('');
    $('thumbnails').innerHTML = creatures
      .map((s) => '<button data-do="scan" data-id="' + s.id + '">' + artCard(s.id) + '<b></b></button>')
      .join('');
    $('next').hidden = false;
    const god = layer === 4;
    $('next').innerHTML =
      '<button data-do="' +
      (god ? 'court' : 'layer') +
      '" data-id="' +
      (god ? realm : layer + 1) +
      '">' +
      (god ? ico('crown') + h.god + '’s court' : ico('down') + h.place[layer]) +
      '</button>';
  }
  updateZoomKeys();
  refresh(true);
}
function updateZoomKeys() {
  $<HTMLButtonElement>('farther').disabled = !layer && intended === 0;
  $<HTMLButtonElement>('closer').disabled = layer === 4 && intended === 1;
}
function discoveries() {
  const p = e.known;
  $('known').textContent = p + '/48';
  label($('known').parentElement!, 'Field guide · ' + p + ' of 48 species');
  if (!site) return;
  const list = life.slice(first(), first() + 4);
  $('encounter').innerHTML =
    ico('book') + '<span>Local life</span><em>' + list.filter((s) => e.seen(s.id)).length + '/4</em>';
  list.forEach((s, i) => {
    const seen = e.seen(s.id),
      lost = e.count[s.id] === 0;
    const btn = $('thumbnails').children[i] as HTMLElement,
      pin = pins.children[i] as HTMLElement;
    const name = seen || lost ? s.name : 'Identify ' + roles[i]!.toLowerCase();
    btn.classList.toggle('unseen', !seen);
    btn.classList.toggle('lost', lost);
    pin.classList.toggle('found', seen);
    btn.querySelector('b')!.innerHTML = lost ? ico('alert') : seen ? ico('check') : '?';
    pin.querySelector('.pinlabel')!.textContent = name;
    label(btn, lost ? name + ' · extinct' : name);
    label(pin, name);
  });
}
function refresh(full = false) {
  if (e.day !== previousDay || full) {
    previousDay = e.day;
    $('day').innerHTML = '<span>Day ' + fmt(e.day) + '</span><small>' + season(e.day - 1) + '</small>';
    const c = e.climate(realm);
    $('climate').innerHTML =
      '<span>' +
      ico(c.weather === 'Rainfall' ? 'rain' : c.weather === 'Eclipse' ? 'night' : 'sun') +
      c.temperature +
      '°C</span><span>' +
      ico('drop') +
      c.humidity +
      '%</span><span>' +
      c.weather +
      '</span>' +
      (e.active(realm)
        ? '<button data-do="court" data-id="' +
          realm +
          '">' +
          ico('star') +
          houses[realm]!.gift +
          ' · ' +
          e.left(realm) +
          'd</button>'
        : '');
    planet.params.life.value = 0.2 + (0.8 * e.alive) / 48;
    planet.params.clouds.value = 0.18 + (0.82 * e.rules.rain) / 100;
    planet.params.light.value = 0.27 + (0.73 * e.rules.light) / 100;
  }
  if (full || previousAlive !== e.alive) {
    if (previousAlive > e.alive && !book.visible)
      notify('A species went extinct · Open World laws to see the seed vault');
    previousAlive = e.alive;
    discoveries();
  }
  book.refresh();
}
function closestRegion(x = planet.cx, y = planet.cy) {
  let r = realm,
    dist = Infinity;
  planet.points.forEach((v, i) => {
    const d = Math.hypot(v.x - x, v.y - y);
    if (v.z > 0 && d < dist) {
      dist = d;
      r = i;
    }
  });
  return r;
}
function target(id: number) {
  aimId = id;
  if (site) site.follow = id;
}
function recenter() {
  if (site) site.reset();
  else planet.reset();
  target(-1);
  intended = 0;
  updateZoomKeys();
}
function follow(id: number) {
  book.close();
  if (!e.count[id]) {
    book.open('detail', id);
    return;
  }
  const s = life[id]!;
  if (realm !== s.realm || layer !== s.layer) {
    travel(s.realm, s.layer, id);
    return;
  }
  target(id);
  intended = 0.77;
  updateZoomKeys();
  if (!e.seen(id)) notify('Tap the creature to identify it');
}
function travel(r: number, l: number, id = -1) {
  if (crossing) return;
  book.close();
  if (toastTimer) clearTimeout(toastTimer);
  $('toast').hidden = true;
  if (l === layer && (r === realm || !l)) {
    if (id >= 0) follow(id);
    else recenter();
    return;
  }
  if (l > 0 && l < 3) texture(houses[r]!.code);
  if (!layer) planet.pointAt(r);
  crossing = { realm: r, layer: l, id, time: 0, switched: false };
  app.classList.add('crossing');
}
function transit(dt: number) {
  if (!crossing) return;
  const c = crossing;
  c.time += dt / (reduced ? 0.16 : 1.04);
  const x = clamp(c.time),
    out = x < 0.5;
  if (!out && !c.switched) {
    c.switched = true;
    site?.destroy();
    realm = c.realm;
    layer = c.layer;
    site = layer ? (context ? new Habitat(realm, layer) : new Atlas(realm, layer)) : undefined;
    zoom = 0;
    intended = c.id === -1 ? 0 : 0.77;
    target(c.id);
    if (!layer) planet.reset();
    displayWorld();
    sound.change(realm, layer);
  }
  const phase = ease(out ? x * 2 : (1 - x) * 2);
  descent = reduced ? 0 : phase * (layer < c.layer || (!out && layer === 0) ? 1 : out ? -0.36 : -0.46);
  flash.style.opacity = String(ease(clamp((phase - 0.34) * 1.57)));
  if (x === 1) {
    crossing = undefined;
    app.classList.remove('crossing');
    if (c.id !== -1 && !e.seen(c.id)) notify('Tap the creature to identify it');
  }
}
function changeZoom(delta: number, x = innerWidth / 2, y = innerHeight / 2) {
  if (crossing || book.visible) return;
  if (delta > 0 && intended < 0.24) {
    if (site && aimId < 0) target(site.nearest(x, y));
    if (!site) {
      realm = closestRegion(x, y);
      planet.pointAt(realm);
    }
  }
  const next = intended + delta;
  if (next > 1 && layer < 4) travel(realm, layer + 1);
  else if (next < -0.03 && layer > 0 && intended === 0) travel(realm, layer - 1);
  else {
    intended = clamp(next);
    if (intended === 0) target(-1);
    updateZoomKeys();
  }
}
function identify(id: number) {
  if (!e.count[id]) {
    book.open('detail', id);
    return;
  }
  const s = life[id]!;
  if (layer !== s.layer || realm !== s.realm) {
    follow(id);
    return;
  }
  if (e.discover(id)) {
    const msg =
      e.known === 48
        ? 'Field guide complete · 48 species'
        : e.seals(realm).every(Boolean) && !e.seen(deity(realm))
          ? 'All four scales found · Summon ' + houses[realm]!.god + ' in the Pantheon'
          : s.name + ' recorded · ' + e.known + ' / 48';
    notify(msg);
    sound.ring([3, 4, 6]);
    save();
    discoveries();
  }
  target(id);
  intended = 0.69;
  updateZoomKeys();
  book.open('detail', id);
}
function toggleFocus() {
  if (book.visible) book.close();
  immersive = !immersive;
  app.classList.toggle('immersive', immersive);
  $('show').hidden = !immersive;
}
async function toggleSound() {
  try {
    await sound.toggle(realm, layer);
    $('sound').innerHTML = ico(sound.enabled ? 'sound' : 'muted');
    label($('sound'), (sound.enabled ? 'Mute' : 'Enable') + ' sound (M)');
  } catch {
    notify('Audio is unavailable in this browser');
  }
}
function act(action: string, id = -1) {
  if (crossing) return;
  switch (action) {
    case 'enter':
      travel(0, 1);
      break;
    case 'land':
      travel(id, 1);
      break;
    case 'visit':
      travel(life[id]!.realm, life[id]!.layer);
      break;
    case 'orbit':
      travel(realm, 0);
      break;
    case 'layer':
      travel(layer ? realm : closestRegion(), id);
      break;
    case 'sublayer':
      travel(life[book.current!.id]!.realm, id);
      break;
    case 'scan':
      identify(id);
      break;
    case 'track':
      follow(id);
      break;
    case 'in':
      changeZoom(0.54);
      break;
    case 'out':
      changeZoom(-0.54);
      break;
    case 'pause':
      paused = !paused;
      displayTime();
      break;
    case 'speed':
      speed = (speed + 1) % rates.length;
      paused = false;
      displayTime();
      break;
    case 'sound':
      void toggleSound();
      break;
    case 'focus':
      toggleFocus();
      break;
    case 'center':
      recenter();
      break;
    case 'help':
    case 'guide':
    case 'laws':
    case 'gods':
    case 'change':
    case 'history':
    case 'detail':
    case 'court':
      book.open(action as View, id);
      break;
    case 'web':
      book.transfers = false;
      book.open('web', id);
      break;
    case 'chain':
      book.transfers = !!id;
      book.draw(true);
      break;
    case 'local':
      book.open('local', first());
      break;
    case 'filter':
      book.choose(id);
      break;
    case 'prev':
      book.previous();
      break;
    case 'close':
      book.close();
      break;
    case 'usual':
      e.rules = usual();
      e.note(realm, 'Natural laws restored.');
      book.draw(true);
      refresh(true);
      save();
      break;
    case 'restore':
      if (e.restore(id)) {
        save();
        book.draw(true);
        refresh(true);
        notify(life[id]!.name + ' returned to the wild');
        sound.ring([1, 3, 4]);
      }
      break;
    case 'summon':
      if (e.discover(deity(id))) {
        save();
        book.draw();
        sound.ring([1, 2, 3, 4, 6, 8]);
        notify(houses[id]!.god + ' answered your call');
      }
      break;
    case 'invoke':
      if (e.invoke(id)) {
        save();
        refresh(true);
        sound.ring([1, 2, 4, 3, 6, 8]);
        book.close();
        if (id !== realm || layer !== 1) travel(id, 1);
        else recenter();
        notify(houses[id]!.gift + ' · 16 days');
      }
      break;
  }
}
app.addEventListener('click', (event) => {
  const el = event.target as Element;
  if (el.id === 'shade') {
    book.close();
    return;
  }
  const btn = el.closest<HTMLButtonElement>('[data-do]');
  if (btn && btn.dataset.do) act(btn.dataset.do, Number(btn.dataset.id ?? -1));
});
$('content').addEventListener('input', (event) => {
  const el = event.target as HTMLInputElement;
  const key = el.dataset.rule as keyof Rules;
  if (!key) return;
  e.rules[key] = el.valueAsNumber;
  $('out-' + key).textContent = el.value + '%';
  refresh(true);
  save();
});

type Touch = { x: number; y: number; marker: HTMLButtonElement | null };
const touches = new Map<number, Touch>();
let travelPx = 0,
  lastTouch = 0,
  touchLevel = 0;
function drag(dx: number, dy: number) {
  if (site) site.drag(dx, dy);
  else planet.drag(dx, dy);
}
function spread() {
  const [a, b] = [...touches.values()] as [Touch, Touch];
  return Math.max(12, Math.hypot(a.x - b.x, a.y - b.y));
}
app.addEventListener('pointerdown', (ev) => {
  const marker = (ev.target as Element).closest<HTMLButtonElement>('.pin');
  if (ev.target !== canvas && !marker) return;
  if (book.visible || crossing || ev.button !== 0) return;
  if (!touches.size) {
    travelPx = 0;
    touchLevel = layer;
  }
  touches.set(ev.pointerId, { x: ev.clientX, y: ev.clientY, marker });
  canvas.setPointerCapture(ev.pointerId);
  if (touches.size > 1) travelPx = 100;
});
canvas.addEventListener('pointermove', (ev) => {
  const old = touches.get(ev.pointerId);
  if (!old || crossing || touchLevel !== layer) return;
  const deltaX = ev.clientX - old.x,
    deltaY = ev.clientY - old.y;
  travelPx += Math.hypot(deltaX, deltaY);
  const a = touches.size === 2 ? spread() : 0;
  old.x = ev.clientX;
  old.y = ev.clientY;
  if (a) {
    const [p, q] = [...touches.values()] as [Touch, Touch];
    changeZoom(Math.log(spread() / a) * 1.66, (p.x + q.x) / 2, (p.y + q.y) / 2);
  } else if (travelPx > 4) drag(deltaX, deltaY);
});
canvas.addEventListener('pointercancel', (ev) => touches.delete(ev.pointerId));
canvas.addEventListener('lostpointercapture', (ev) => touches.delete(ev.pointerId));
canvas.addEventListener('pointerup', (ev) => {
  const point = touches.get(ev.pointerId);
  if (!touches.delete(ev.pointerId) || travelPx > 6 || crossing || book.visible || touchLevel !== layer) return;
  if (point?.marker) {
    point.marker.click();
    return;
  }
  const x = ev.clientX,
    y = ev.clientY;
  if (site) {
    const id = site.nearest(x, y, true);
    if (id !== -1) identify(id);
    else if (intended > 0.4) recenter();
    else if (ev.timeStamp - lastTouch < 350) changeZoom(0.56, x, y);
  } else if (Math.hypot(x - planet.cx, y - planet.cy) < planet.radius) travel(closestRegion(x, y), 1);
  lastTouch = ev.timeStamp;
});
app.addEventListener(
  'wheel',
  (ev) => {
    if (book.visible) return;
    ev.preventDefault();
    changeZoom(
      clamp(-ev.deltaY * (ev.ctrlKey ? 0.016 : ev.deltaMode === 1 ? 0.036 : 0.0027), -0.38, 0.38),
      ev.clientX,
      ev.clientY,
    );
  },
  { passive: false },
);
addEventListener('keydown', (ev) => {
  if (ev.ctrlKey || ev.altKey || ev.metaKey) return;
  if (book.visible) {
    if (ev.key === 'Escape') book.previous();
    if (ev.key === 'Tab') {
      const items = Array.from($('panel').querySelectorAll<HTMLElement>('button:not(:disabled),input')).filter(
        (v) => v.getClientRects().length,
      );
      const focus = document.activeElement;
      if (ev.shiftKey && (focus === items[0] || focus === $('panel'))) {
        items.at(-1)?.focus();
        ev.preventDefault();
      } else if (!ev.shiftKey && focus === items.at(-1)) {
        items[0]?.focus();
        ev.preventDefault();
      }
    }
    return;
  }
  if (ev.key === ' ' && document.activeElement?.matches('button:focus-visible')) return;
  const shortcuts: Record<string, string> = {
    '+': 'in',
    '=': 'in',
    '-': 'out',
    _: 'out',
    ' ': 'pause',
    m: 'sound',
    t: 'speed',
    c: 'center',
    h: 'focus',
    '?': 'help',
  };
  const key = ev.key.toLowerCase(),
    op = shortcuts[key];
  if (op) act(op);
  else if (/^[0-4]$/.test(key)) act('layer', Number(key));
  else if (key === 'escape') {
    if (immersive) toggleFocus();
    else if (intended > 0) recenter();
    else if (layer) travel(realm, layer - 1);
  } else if (key.startsWith('arrow'))
    drag(
      (Number(key === 'arrowright') - Number(key === 'arrowleft')) * 36,
      (Number(key === 'arrowdown') - Number(key === 'arrowup')) * 34,
    );
  else return;
  ev.preventDefault();
});

function markers(w: number, h: number) {
  if (immersive || crossing) return;
  if (!site) {
    planet.points.forEach((v, i) => {
      const show = v.z > 0.1 && v.x > 12 && v.x < w - 12 && v.y > 42 && v.y < h - 20;
      const el = pins.children[i] as HTMLElement;
      placePin(el, v.x, v.y, show, v.x > planet.cx + planet.radius * 0.79 || (i === 0 && v.x > 182));
    });
  } else {
    site.primary.forEach((a, i) => {
      const el = pins.children[i] as HTMLElement,
        v = a.screen;
      const y = v.y - Math.min(a.span * (a.role === 2 ? 0.37 : 0.76), h * 0.29) - 10;
      const visible = a.group.visible && v.z > 0 && v.z < 1 && v.x > 18 && v.x < w - 26 && y > 95 && y < h - 110;
      placePin(el, v.x, y, visible, v.x > w * 0.58);
    });
  }
}
function start(render: T.WebGLRenderer | null) {
  const fallback = render ? null : canvas.getContext('2d');
  if (render) {
    render.shadowMap.enabled = true;
    render.shadowMap.type = T.PCFShadowMap;
  } else if (fallback) {
    app.classList.add('atlas');
    notify('WebGL unavailable · Using the illustrated atlas');
  } else {
    $('fallback').hidden = false;
    return;
  }
  let pt = 0,
    elapsed = 0,
    frames = 0,
    seconds = 0;
  let dpr = Math.min(1.7, devicePixelRatio);
  let displayWidth = 0,
    displayHeight = 0;
  function size() {
    displayWidth = innerWidth;
    displayHeight = innerHeight;
    if (render) {
      render.setPixelRatio(dpr);
      render.setSize(innerWidth, innerHeight, false);
    } else {
      canvas.width = innerWidth * dpr;
      canvas.height = innerHeight * dpr;
      fallback!.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  }
  size();
  addEventListener('resize', size);
  function animate(t: number) {
    requestAnimationFrame(animate);
    if (document.hidden) return;
    const raw = pt ? Math.min(0.4, (t - pt) / 1000) : 0.016;
    pt = t;
    const dt = Math.min(0.09, raw);
    if (zoom !== intended) zoom = damp(zoom, intended, dt, reduced ? 40 : 6.4);
    transit(Math.min(0.16, raw));
    const w = innerWidth,
      h = innerHeight;
    if (w !== displayWidth || h !== displayHeight) size();
    elapsed += raw * rate();
    if (elapsed >= daySeconds / 4) {
      while (elapsed >= daySeconds / 4) {
        e.advance();
        elapsed -= daySeconds / 4;
      }
      refresh();
      if (e.tick % 8 === 0) save();
    }
    fallback?.clearRect(0, 0, w, h);
    if (!site) {
      planet.update(w, h, dt, zoom, descent, touches.size > 0, paused || reduced);
      if (fallback) atlasOrbit(fallback, planet);
      else render!.render(planet.scene, planet.camera);
    } else if (site instanceof Atlas) {
      site.draw(fallback!, w, h, dt, zoom, e, book.current?.view === 'detail');
    } else {
      site.update(w, h, dt, zoom, descent, e, rate(), book.current?.view === 'detail');
      render!.render(site.scene, site.camera);
    }
    markers(w, h);
    if (!crossing) {
      frames++;
      seconds += raw;
      if (seconds > 2.6) {
        const fps = frames / seconds;
        const next =
          fps < 24 ? Math.max(0.82, dpr * 0.8) : fps > 52 ? Math.min(devicePixelRatio, 1.7, dpr + 0.12) : dpr;
        if (Math.abs(dpr - next) > 0.05) {
          dpr = next;
          size();
        }
        frames = 0;
        seconds = 0;
      }
    }
  }
  document.addEventListener('visibilitychange', () => {
    pt = 0;
    touches.clear();
    if (document.hidden) {
      save();
      void sound.ctx?.suspend();
    } else if (sound.enabled) void sound.ctx?.resume();
  });
  addEventListener('pagehide', save);
  canvas.addEventListener('webglcontextlost', (ev) => {
    ev.preventDefault();
    save();
    notify('Graphics paused · Waiting for the browser to recover');
  });
  canvas.addEventListener('webglcontextrestored', () => notify('Graphics restored'));
  requestAnimationFrame(animate);
}
displayTime();
displayWorld();
start(context ? new T.WebGLRenderer({ canvas, context, alpha: true, antialias: true }) : null);
