import { type Ecology, type Rules } from './ecology';
import { base, deity, food, houses, layers, life, rank, roles, ruler, subjects } from './life';
import { ico, artCard, fmt, $, type Icon } from './ui';

import { chart } from './network';
const titles = {
  web: 'Web of life',
  guide: 'Field guide',
  gods: 'Pantheon',
  court: 'Divine court',
  detail: 'Species profile',
  laws: 'World laws',
  history: 'Timeline',
  help: 'Explorer controls',
  change: 'Choose a region',
  local: 'Local life',
};
export type View = keyof typeof titles;
type Page = { view: View; id: number; offset: number };
const options: [keyof Rules, string, Icon, string][] = [
  ['light', 'Sunlight', 'sun', 'Plants need light to grow. Too much scorches the forest and melts the ice.'],
  ['rain', 'Rainfall', 'rain', 'Drought starves the canopy. Floods cool the volcanic vents.'],
  ['hunt', 'Predation', 'hunt', 'Hunters need prey. With no hunt, their numbers fall to zero.'],
];
const pill = (v: string, t: string) => '<div class="stat"><strong>' + v + '</strong><span>' + t + '</span></div>';
const number = (id: number) => '<span data-pop="' + id + '"></span>';
const stat = (key: string) => '<span data-live="' + key + '"></span>';
const head = (l: string, r = '') => '<h3>' + l + (r ? '<small>' + r + '</small>' : '') + '</h3>';
const group = (label: string, rows: string) => head(label) + '<div class="links">' + rows + '</div>';
const jump = (id: number, label: string, action: string, icon: Icon = 'go', style = 'secondary') =>
  '<button class="' +
  style +
  ' full" data-do="' +
  action +
  '" data-id="' +
  id +
  '">' +
  label +
  ico(icon) +
  '</button>';
const light = (r: number) => ' style="--tint:' + houses[r]!.color + '"';
const face = (r: number) => '<b class="godface g' + r + '"></b>';
const keys = (keys: string, text: string) =>
  '<div class="key"><kbd>' + keys + '</kbd><span>' + text + '</span></div>';
const title = (t: string, m: string = '') =>
  '<div class="txt"><strong>' + t + '</strong><small>' + m + '</small></div>';
const favor = (r: number) =>
  '<div class="favor row">' + ico('star') + 'Favor <b>' + stat('favor' + r) + '</b><span>/100</span></div>';
const all = (n: number, fun: (i: number) => string) => Array.from({ length: n }, (_, i) => fun(i)).join('');
const plot = (points: number[], i: number) => {
  const path = points
    .map(
      (v, k) =>
        (k ? 'L' : 'M') +
        (((k + 48 - points.length) * 340) / 47).toFixed(2) +
        ' ' +
        (72 - (68 * v) / 1.8).toFixed(2),
    )
    .join(' ');
  return (
    '<path d="' +
    path +
    '" stroke="' +
    houses[i]!.color +
    '" fill="none" stroke-width="2" vector-effect="non-scaling-stroke" />'
  );
};
const trend = (body: string) =>
  '<svg class="trend" viewBox="0 0 340 78" preserveAspectRatio="none" aria-hidden="true">' +
  '<path d="M0 5H340 M0 39H340 M0 73H340" fill="none" stroke="#ffffff26" stroke-dasharray="3,4"/>' +
  body +
  '</svg>';
export class Panels {
  stack: Page[] = [];
  transfers = false;
  web(id: number) {
    return chart(id, this.planet, this.transfers);
  }
  planet: Ecology;
  lastFocus: HTMLElement | null = null;
  get current() {
    return this.stack.at(-1);
  }
  get visible() {
    return !!this.current;
  }
  constructor(planet: Ecology) {
    this.planet = planet;
  }
  open(view: View, id = -1) {
    if (this.current) this.current.offset = $('content').scrollTop;
    else {
      this.lastFocus = document.activeElement as HTMLElement;
      $('panel').hidden = false;
      $('shade').hidden = false;
      for (const el of $('app').children)
        if (!['shade', 'panel', 'toast'].includes(el.id)) (el as HTMLElement).inert = true;
    }
    this.stack.push({ view, id, offset: 0 });
    this.draw();
  }
  close() {
    if (!this.visible) return;
    this.stack = [];
    $('panel').hidden = true;
    $('shade').hidden = true;
    for (const el of $('app').children) (el as HTMLElement).inert = false;
    $('content').replaceChildren();
    this.lastFocus?.focus({ preventScroll: true });
  }
  previous() {
    if (this.stack.length < 2) {
      this.close();
      return;
    }
    this.stack.pop();
    this.draw();
  }
  choose(r: number) {
    if (!this.current) return;
    this.current.id = r;
    this.current.offset = 0;
    this.draw();
  }
  draw(keep = false) {
    const page = this.current;
    if (!page) return;
    const { view, id } = page;
    if (keep) page.offset = $('content').scrollTop;
    const r = view === 'detail' || view === 'local' ? life[id]!.realm : id;
    $('panel').style.setProperty('--tint', houses[r]?.color ?? '#efce96');
    $('panel').dataset.view = view;
    $('heading').textContent = titles[view];
    $('previous').hidden = this.stack.length < 2;
    $('content').innerHTML = this[view](id);
    this.refresh();
    $('content').scrollTop = page.offset;
    $('panel').focus({ preventScroll: true });
  }
  row(id: number, reveal = false) {
    const s = life[id]!,
      p = this.planet;
    const god = s.role === 4,
      seen = p.seen(id) || god,
      gone = !p.count[id];
    const act = god ? 'court' : seen || gone ? 'detail' : reveal ? 'scan' : 'track';
    const name = seen || gone ? s.name : 'Unknown ' + roles[s.role]!.toLowerCase();
    const sub = god
      ? rank(id)
      : !seen && !gone
        ? (reveal ? 'Identify' : 'Locate') + ' · ' + layers[s.layer]
        : rank(id) + ' · ' + (gone ? 'Extinct' : number(id));
    return (
      '<button class="creature ' +
      (seen || gone ? '' : 'unknown') +
      '" data-do="' +
      act +
      '" data-id="' +
      (god ? s.realm : id) +
      '">' +
      artCard(id) +
      title(name, sub) +
      ico(god ? 'crown' : seen ? 'right' : gone ? 'alert' : 'scan') +
      '</button>'
    );
  }
  guide(filter: number) {
    const p = this.planet;
    const tabs = ['All', 'Forest', 'Tides', 'Cinder']
      .map(
        (t, i) =>
          '<button data-do="filter" data-id="' +
          (i - 1) +
          '" aria-pressed="' +
          (filter === i - 1) +
          '">' +
          t +
          '</button>',
      )
      .join('');
    return (
      '<div class="stats">' +
      pill(p.known + '/48', 'Identified') +
      pill(stat('alive'), 'Living species') +
      pill(p.gods + '/3', 'Gods met') +
      '</div>' +
      (p.known === 48
        ? '<p class="award">' + ico('star') + ' Every species on Vaelis has a name.</p>'
        : '<p class="muted">Pick an unknown species to locate it, then tap it in the wild to record it here.</p>') +
      '<div class="tabs">' +
      tabs +
      '</div>' +
      houses
        .map((h, r) => {
          if (filter !== -1 && filter !== r) return '';
          const found = p.discoveries.filter((i) => life[i]!.realm === r && life[i]!.role !== 4).length;
          return (
            '<section' +
            light(r) +
            '>' +
            head(h.name, found + ' / 16') +
            all(
              4,
              (i) =>
                '<div class="over scale">' +
                layers[i + 1] +
                ' · ' +
                h.place[i] +
                '</div><div class="links">' +
                all(4, (j) => this.row(base(r, i + 1) + j)) +
                '</div>',
            ) +
            '</section>'
          );
        })
        .join('')
    );
  }
  local(id: number) {
    const s = life[id]!,
      h = houses[s.realm]!;
    return (
      '<div class="over">' +
      h.name +
      ' · ' +
      layers[s.layer] +
      '</div>' +
      head(h.place[s.layer - 1]!) +
      '<div class="links">' +
      all(4, (j) => this.row(id + j, true)) +
      '</div>' +
      group('Divine court', this.row(deity(s.realm))) +
      jump(s.realm, 'View hierarchy & food web', 'web', 'tree') +
      jump(
        s.layer === 4 ? 0 : s.layer + 1,
        s.layer === 4 ? 'Return to orbit' : 'Descend to ' + h.place[s.layer]!,
        'layer',
        'down',
      )
    );
  }
  detail(id: number) {
    const s = life[id]!,
      p = this.planet;
    const h = houses[s.realm]!,
      boss = ruler(id),
      prey = food(id),
      staff = subjects(id);
    const desc =
      s.role === 3
        ? 'Governs the hunt and helps producers recover.'
        : s.role === 1
          ? 'Feeds on producers and sustains the hunters.'
          : s.role === 2
            ? 'Keeps grazing pressure in check.'
            : 'Turns light and water into food.';
    const seen = p.seen(id);
    return (
      '<div class="cover">' +
      artCard(id) +
      '<div class="caption"><div class="over">' +
      h.name +
      ' · ' +
      layers[s.layer] +
      '</div><h4>' +
      s.name +
      '</h4></div></div>' +
      '<div class="tags"><span>' +
      ico(s.role === 3 ? 'shield' : 'dna') +
      rank(id) +
      '</span><span>' +
      s.size +
      '</span><span>' +
      number(id) +
      '</span></div>' +
      '<p>' +
      (seen ? s.detail : 'Lost before you could identify it. Bring it back to observe it in its own habitat.') +
      '</p>' +
      '<div data-alive="' +
      id +
      '">' +
      jump(id, 'Follow in ' + h.place[s.layer - 1], 'track', 'target', 'primary') +
      '</div>' +
      '<div data-missing="' +
      id +
      '"><p class="warn">Extinct · Check the world laws before reintroducing this species.</p>' +
      favor(s.realm) +
      '<button class="primary full" id="revive" data-do="restore" data-id="' +
      id +
      '">Restore from vault · 15 favor ' +
      ico('sprout') +
      '</button></div>' +
      head('Population', stat('growth')) +
      '<div id="chart"></div><p class="muted">' +
      desc +
      '</p>' +
      (boss !== null ? group('Answers to', this.row(boss)) : '') +
      (staff.length ? group('Direct subjects', staff.map((i) => this.row(i)).join('')) : '') +
      jump(s.realm, 'View hierarchy & food web', 'web', 'tree') +
      (prey.length
        ? group(
            s.role === 0 ? 'Seeded by' : s.role === 3 ? 'Sustained by' : 'Feeds on',
            prey.map((i) => this.row(i)).join(''),
          )
        : head('Sustained by') + '<p class="muted">Light, water and dissolved minerals.</p>') +
      (s.layer < 4 ? jump(s.layer + 1, 'Explore ' + h.place[s.layer], 'sublayer', 'down') : '')
    );
  }
  gods() {
    const p = this.planet;
    return (
      '<p>Three gods share Vaelis. Identify a species at each of a god’s four scales to earn an audience.</p>' +
      houses
        .map((h, r) => {
          const met = p.seen(deity(r)),
            n = p.seals(r).filter(Boolean).length;
          return (
            '<button class="deity" data-do="court" data-id="' +
            r +
            '"' +
            light(r) +
            '>' +
            face(r) +
            '<div class="txt"><span class="over">' +
            h.name +
            '</span><strong>' +
            h.god +
            '</strong><small>' +
            h.title +
            '</small><span class="status">' +
            ico(met ? 'check' : n === 4 ? 'star' : 'lock') +
            (met ? 'Met · ' + stat('favor' + r) + ' favor' : n === 4 ? 'Summon now' : n + ' / 4 scales') +
            '</span></div>' +
            ico('right') +
            '</button>'
          );
        })
        .join('') +
      head('Order of the courts') +
      '<p class="muted">Each god rules through a high sovereign, a vassal, a keeper and a first spark. These wardens keep hunters in check. If a warden dies, the next court below it loses protection.</p>'
    );
  }
  court(r: number) {
    const h = houses[r]!,
      p = this.planet;
    const met = p.seen(deity(r)),
      seals = p.seals(r);
    const condition = seals.every(Boolean);
    return (
      '<div class="cover god"><b class="godface g' +
      r +
      '"></b><div class="caption"><div class="over">' +
      h.title +
      '</div><h4>' +
      h.god +
      '</h4></div></div>' +
      '<p>' +
      h.legend +
      '</p>' +
      jump(r, 'View hierarchy & food web', 'web', 'tree') +
      (met
        ? '<section class="blessing">' +
          favor(r) +
          head(h.gift, '16 days') +
          '<p>' +
          h.boon +
          '</p><button id="invoke" class="primary full" data-do="invoke" data-id="' +
          r +
          '"></button></section>'
        : head('Earn an audience', seals.filter(Boolean).length + ' / 4') +
          '<p class="muted">Identify one species at each scale of ' +
          h.name +
          '.</p><div class="links">' +
          seals
            .map(
              (v, l) =>
                '<button data-do="visit" data-id="' +
                base(r, l + 1) +
                '">' +
                ico(v ? 'check' : 'target') +
                title(h.place[l]!, layers[l + 1]!) +
                ico('go') +
                '</button>',
            )
            .join('') +
          '</div>' +
          (condition ? jump(r, 'Summon ' + h.god, 'summon', 'star', 'primary') : '')) +
      head('Line of command') +
      '<div class="links court">' +
      all(4, (j) => this.row(base(r, j + 1) + 3)) +
      '</div>' +
      '<p class="muted">Every discovery earns 8 favor. Healthy producers and wardens replenish it faster. You can spend it on a blessing or bring a lost species back from the vault.</p>'
    );
  }
  change() {
    return houses
      .map(
        (h, r) =>
          '<button class="regionRow ' +
          h.code +
          '" data-do="land" data-id="' +
          r +
          '"' +
          light(r) +
          '>' +
          '<span class="over">' +
          h.biome +
          '</span><strong>' +
          h.name +
          '</strong><small>' +
          stat('climate' + r) +
          '</small></button>',
      )
      .join('');
  }

  laws() {
    const p = this.planet;
    return (
      '<p>Change the conditions across all three regions. The effects travel up the food web over several days.</p>' +
      options
        .map(
          ([key, name, icon, copy]) =>
            '<label class="rule"><span class="row">' +
            ico(icon) +
            name +
            '<output id="out-' +
            key +
            '" for="rule-' +
            key +
            '">' +
            p.rules[key] +
            '%</output></span>' +
            '<input type="range" min="0" max="200" value="' +
            p.rules[key] +
            '" step="5" data-rule="' +
            key +
            '" id="rule-' +
            key +
            '" aria-label="' +
            name +
            '"/>' +
            '<span class="muted">' +
            copy +
            '</span></label>',
        )
        .join('') +
      jump(-1, 'Restore natural laws', 'usual', 'reset') +
      head('Regional health', stat('alive') + ' / 48 alive') +
      all(
        3,
        (r) =>
          '<div class="health"' +
          light(r) +
          '><div class="row">' +
          ico(houses[r]!.icon) +
          houses[r]!.name +
          stat('health' + r) +
          '</div><meter value="0" max="100" aria-label="' +
          houses[r]!.name +
          ' health" data-health="' +
          r +
          '"></meter></div>',
      ) +
      '<p class="muted">Restoring the laws leaves extinct species in the seed vault. Reintroduce them below, starting with the smallest producers.</p>' +
      '<div id="vault"></div>' +
      jump(-1, 'Open timeline', 'history', 'history')
    );
  }
  history() {
    return (
      '<div class="stats">' +
      pill(stat('day'), 'Local day') +
      pill(stat('alive') + '/48', 'Species alive') +
      pill(stat('known') + '/48', 'Recorded') +
      '</div>' +
      head('Regional abundance', 'Last 48 days') +
      '<div id="chart"></div>' +
      '<div class="legend">' +
      houses.map((h, r) => '<span' + light(r) + '>' + h.name + '</span>').join('') +
      '</div>' +
      '<p class="muted">The curves show the average abundance of all sixteen species in each region. History starts when you open the planet.</p>' +
      head('Recent events') +
      '<div id="events"></div>'
    );
  }
  help() {
    return (
      '<p>Start in orbit. Choose a glowing region, then tap a creature or its portrait to identify it.</p>' +
      group(
        'Explore',
        keys('Drag', 'Rotate the planet or look around') +
          keys('Scroll / pinch', 'Travel across scales') +
          keys('+ / −', 'Zoom in or out') +
          keys('0 – 4', 'Orbit, surface, understory, microcosm, cell') +
          keys('↑ ↓ ← →', 'Rotate the view') +
          keys('C', 'Recenter the camera') +
          keys('Esc', 'Back one step'),
      ) +
      group(
        'Time and sound',
        keys('Space', 'Pause or resume the simulation') +
          keys('T', 'Cycle through 1×, 4× and 12×') +
          keys('M', 'Toggle ambient sound') +
          keys('H', 'Hide or show the interface'),
      ) +
      head('A living world') +
      '<p class="muted">A day lasts five seconds at normal speed. The planet pauses when its tab is hidden. Discoveries, populations and laws are saved on this browser when local storage is available.</p>' +
      head('Meet the gods') +
      '<p class="muted">Find a species at all four scales in one region. Open the Pantheon to summon its god and spend favor on a blessing.</p>'
    );
  }
  refresh() {
    const page = this.current;
    if (!page) return;
    const { id, view } = page,
      p = this.planet,
      root = $('content');
    function live(key: string, text: string) {
      root.querySelectorAll<HTMLElement>('[data-live="' + key + '"]').forEach((el) => {
        if (el.textContent !== text) el.textContent = text;
      });
    }
    for (const el of root.querySelectorAll<HTMLElement>('[data-pop]')) {
      const n = p.population(Number(el.dataset.pop));
      el.textContent = n ? fmt(n) + ' alive' : 'Extinct';
    }
    live('day', fmt(p.day));
    live('alive', String(p.alive));
    live('known', String(p.known));
    for (let r = 0; r < 3; r++) {
      live('favor' + r, String(Math.floor(p.favor[r]!)));
      live('health' + r, p.health(r) + '%');
      const c = p.climate(r);
      live('climate' + r, c.temperature + '°C · ' + c.weather + ' · ' + p.health(r) + '% health');
    }
    if (view === 'web') {
      for (const btn of root.querySelectorAll<HTMLElement>('.node'))
        if (btn.classList.contains('gone') === !!p.count[Number(btn.dataset.id)]) {
          this.draw(true);
          break;
        }
      return;
    }
    if (view === 'laws') {
      for (const m of root.querySelectorAll<HTMLMeterElement>('meter'))
        m.value = p.health(Number(m.dataset.health));
      const missing = life.filter((s) => !p.count[s.id]).sort((a, b) => b.layer - a.layer || a.role - b.role);
      const vault = $('vault'),
        key = missing.map((s) => s.id).join('-');
      if (vault.dataset.prev !== key) {
        vault.dataset.prev = key;
        vault.innerHTML = missing.length ? group('Seed vault', missing.map((s) => this.row(s.id)).join('')) : '';
      }
      return;
    }
    if (view === 'detail') {
      const alive = !!p.count[id];
      root.querySelector<HTMLElement>('[data-alive]')!.hidden = !alive;
      root.querySelector<HTMLElement>('[data-missing]')!.hidden = alive;
      $<HTMLButtonElement>('revive').disabled = p.favor[life[id]!.realm]! < 15;
      const change = p.delta[id]!;
      live(
        'growth',
        !alive ? 'Extinct' : Math.abs(change) < 0.00025 ? 'Stable' : change > 0 ? 'Increasing' : 'Declining',
      );
      $('chart').innerHTML = trend(
        plot(
          [...p.history.slice(-47), p.count].map((a) => a[id]!),
          life[id]!.realm,
        ),
      );
    }
    if (view === 'court' && p.seen(deity(id))) {
      const action = $<HTMLButtonElement>('invoke');
      action.disabled = p.active(id) || p.favor[id]! < 45;
      action.textContent = p.active(id) ? 'Active · ' + p.left(id) + ' days left' : 'Invoke · 45 favor';
    }
    if (view === 'history') {
      $('chart').innerHTML = trend(
        all(3, (r) =>
          plot(
            [...p.history.slice(-47), p.count].map(
              (row) => row.slice(base(r), deity(r)).reduce((acc, q) => acc + q, 0) / 16,
            ),
            r,
          ),
        ),
      );
      $('events').innerHTML =
        p.events
          .map(
            (a) =>
              '<div class="entry"' + light(a.realm) + '><span>Day ' + fmt(a.day) + '</span>' + a.text + '</div>',
          )
          .join('') || '<p class="muted">The first observations will appear here.</p>';
    }
  }
}
