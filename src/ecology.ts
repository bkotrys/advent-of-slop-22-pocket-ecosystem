import { base, deity, houses, life, populationScale } from './life.ts';

export const clamp = (n: number, lo = 0, hi = 1) => Math.max(lo, Math.min(n, hi));
export type LogEvent = { day: number; realm: number; text: string };
export type Rules = { light: number; rain: number; hunt: number };
export const usual = (): Rules => ({ light: 100, rain: 100, hunt: 100 });
export const recordKey = 'vaelis.2';
export const daySeconds = 5;
const weather = ['Clear', 'Spore drift', 'Dry winds', 'Rainfall', 'Eclipse'] as const;
export type Weather = (typeof weather)[number];
export const season = (day: number) => ['Bloom', 'High sun', 'Fading', 'Long night'][Math.floor(day / 10) % 4]!;
const interval = 0.25;
export class Ecology {
  tick = 0;
  rules = usual();
  count = life.map((s) => (s.role === 4 ? 1 : 0.72 + 0.12 * Math.cos((s.id + 1) * 3.76)));
  delta = life.map(() => 0);
  favor = [35, 35, 35];
  // Nutrient pulses run in the opposite direction to the commands of the
  // wardens. A tended cell feeds its host first, then the host's whole colony.
  sap = Array.from({ length: 12 }, () => 0);
  nutrient(r: number, l: number) {
    return this.sap[r * 4 + l - 1] ?? 0;
  }
  tend(id: number) {
    const s = life[id];
    if (!s || s.role === 4 || !(this.count[id]! > 0)) return false;
    const i = s.realm * 4 + s.layer - 1;
    if (this.sap[i]! > 0.92) return false;
    this.sap[i] = 1;
    this.favor[s.realm] = Math.min(100, this.favor[s.realm]! + 2);
    return true;
  }
  until = [0, 0, 0];
  discoveries: number[] = [];
  events: LogEvent[] = [];
  history: number[][] = [];
  born = 0;
  lost = 0;
  get day() {
    return 1 + Math.floor(this.tick * interval);
  }
  get alive() {
    return life.filter((s) => s.role !== 4 && this.count[s.id]! > 0).length;
  }
  population(i: number) {
    return Math.ceil(this.count[i]! * populationScale[i % 17]!);
  }
  active(r: number) {
    return this.until[r]! > this.tick;
  }
  left(r: number) {
    return Math.max(0, Math.ceil((this.until[r]! - this.tick) * interval));
  }
  get known() {
    return this.discoveries.filter((i) => life[i]!.role !== 4).length;
  }
  get gods() {
    return this.discoveries.length - this.known;
  }
  seen(i: number) {
    return this.discoveries.includes(i);
  }
  seals(r: number) {
    return [1, 2, 3, 4].map((l) =>
      this.discoveries.some((i) => life[i]!.realm === r && life[i]!.layer === l && life[i]!.role < 4),
    );
  }
  discover(i: number) {
    if (!life[i] || this.seen(i) || this.count[i] === 0) return false;
    const r = life[i]!.realm;
    if (i === deity(r) && !this.seals(r).every(Boolean)) return false;
    this.discoveries.push(i);
    this.favor[r] = Math.min(100, this.favor[r]! + 8);
    this.note(r, life[i]!.name + (life[i]!.role === 4 ? ' answered your call.' : ' entered the field guide.'));
    return true;
  }
  note(realm: number, text: string) {
    this.events.unshift({ realm, text, day: this.day });
    this.events.length = Math.min(36, this.events.length);
  }
  // Favor belongs to one court. Returning a lineage costs less than changing a law.
  invoke(r: number) {
    if (!this.seen(deity(r)) || this.active(r) || this.favor[r]! < 45) return false;
    this.favor[r] = this.favor[r]! - 45;
    this.until[r] = this.tick + 16 / interval;
    this.note(r, houses[r]!.god + ' granted ' + houses[r]!.gift + ' for 16 days.');
    return true;
  }
  restore(i: number) {
    const s = life[i];
    if (!s || s.role === 4 || this.count[i] !== 0 || this.favor[s.realm]! < 15) return false;
    this.favor[s.realm] = this.favor[s.realm]! - 15;
    this.count[i] = 0.38;
    this.note(s.realm, s.name + ' returned from the seed vault.');
    return true;
  }
  climate(r: number) {
    const t = this.tick * interval,
      h = houses[r]!;
    const cycle = Math.sin(((t - 4) * Math.PI) / 20 + r * 0.9);
    const period = Math.floor((t + r * 5) / 8);
    const index = [0, 1, 0, 2, 3, 0, 4, 0, 3, 1, 0, 2][(period + r * 4) % 12]!;
    const light = clamp(
      ((1 + 0.21 * cycle + (index === 4 ? -0.48 : index === 2 ? 0.08 : 0)) * this.rules.light) / 100,
      0,
      2.1,
    );
    const rain = clamp(
      ((1 - 0.18 * cycle + (index === 2 ? -0.4 : index === 3 ? 0.43 : 0)) * this.rules.rain) / 100,
      0,
      2.4,
    );
    return {
      light,
      rain,
      weather: weather[index] as Weather,
      temperature: Math.round(h.temp + (light - 1) * 23 - (rain - 1) * 5),
      humidity: Math.min(99, Math.round(h.rain * rain)),
    };
  }
  health(r: number) {
    const n = base(r);
    let total = 0;
    for (let i = n; i < n + 16; i++) total += clamp(this.count[i]! / 1.08);
    return Math.round((total * 100) / 16);
  }
  private growth(i: number, g: number) {
    // Extinct populations stay extinct until the player spends favor.
    const n = this.count[i]!;
    this.delta[i] = n === 0 ? 0 : clamp(n * Math.exp(interval * g), 0, 1.8) - n;
  }
  advance() {
    // The dependency reads the *previous* concentration downstream. A
    // change cannot skip a layer or cross from one realm to its neighbour.
    for (let r = 0; r < 3; r++)
      for (let l = 1; l <= 4; l++) {
        const i = r * 4 + l - 1;
        const arriving = l === 4 ? 0 : this.sap[i + 1]! * clamp(this.count[base(r, l + 1)]! * 1.7);
        this.sap[i] = clamp(this.sap[i]! * 0.978 + 0.114 * arriving * (1 - this.sap[i]!));
        if (this.sap[i]! < 0.0001) this.sap[i] = 0;
      }
    // Simultaneous updates avoid a built-in advantage for the upper levels.
    const p = this.count,
      t = this.tick;
    for (let r = 0; r < 3; r++) {
      const climate = this.climate(r),
        house = houses[r]!,
        awake = this.active(r);
      const hunt = (this.rules.hunt / 100) * (r === 2 && awake ? 0.5 : 1);
      const rain = climate.rain,
        sun = climate.light;
      const moisture =
        r === 2
          ? Math.min(1.13, 0.62 + 0.41 * rain) - 0.52 * Math.max(0, rain - 1.22)
          : r === 1
            ? Math.min(1.18, 0.37 + 0.68 * rain) - 0.54 * Math.max(0, sun - 1.15)
            : Math.min(1.3, 1.07 * rain);
      const shade = r === 0 ? Math.max(0, sun - 1.42) * 0.65 : 0;
      const energy =
        Math.min(1.36, Math.max(0, moisture) * Math.min(1.25, sun * (r === 0 && awake ? 2 : 1))) - shade;
      let offerings = 0;
      for (let layer = 1; layer <= 4; layer++) {
        const i = base(r, layer);
        const a = p[i]!,
          b = p[i + 1]!,
          c = p[i + 2]!,
          d = p[i + 3]!;
        const nursery = layer === 4 ? 1 : clamp(p[i + 4]! / 0.72);
        const decree = layer === 1 ? 1 : clamp(p[i - 1]! / 0.64);
        const speed = 0.93 + layer * 0.23,
          shelter = clamp(d * 1.35);
        const local = energy * (0.27 + 0.73 * nursery) * (1 + 0.284 * this.nutrient(r, layer));
        const draw = r === 1 && awake ? 0.64 : 1;
        const feast = climate.weather === 'Spore drift' ? 0.13 : 0;
        // Producers require viable colonies from the smaller world. The wardens
        // seed new colonies and temper the hunters, but need food of their own.
        this.growth(i, speed * 0.18 * (1.18 * local + 0.2 * shelter + feast - 0.26 * b * draw - 0.23 - a));
        this.growth(i + 1, speed * 0.15 * (1.62 * a - 0.19 - 0.31 * hunt * c - 0.78 * b + (1 - draw) * 0.65));
        this.growth(i + 2, speed * 0.13 * (1.34 * b * Math.sqrt(hunt) - 0.23 - 0.13 * shelter - 0.87 * c));
        this.growth(i + 3, speed * 0.09 * (0.59 * a + 0.41 * c + 0.21 * decree - 0.25 - 0.9 * d));
        offerings += Math.sqrt(Math.min(1, a) * Math.min(1, d)) * (0.5 + 0.5 * decree);
      }
      this.favor[r] = clamp(this.favor[r]! + interval * (0.17 + 0.435 * offerings), 0, 100);
      if (this.until[r] === t + 1) this.note(r, house.gift + ' has ended.');
      if (t > 0 && t % 4 === 0) {
        const prev = (t * interval + r * 5) % 8;
        if (!prev) this.note(r, house.name + ' · ' + climate.weather + ' · ' + climate.temperature + '°C');
      }
    }
    for (const s of life) {
      if (s.role === 4) continue;
      const i = s.id,
        before = this.population(i);
      if (!before) continue;
      p[i] = p[i]! + this.delta[i]!;
      if (p[i]! < 0.024) {
        p[i] = 0;
        this.note(s.realm, s.name + ' went extinct in ' + houses[s.realm]!.name + '.');
      }
      const diff = this.population(i) - before;
      if (diff > 0) this.born += diff;
      else this.lost -= diff;
    }
    this.tick++;
    if (this.tick % 4 === 0) {
      this.history.push(this.count.slice());
      if (this.history.length > 48) this.history.shift();
    }
  }
  // Only game data is persisted. Rebuild the trends after a new visit.
  save() {
    const { tick, count, rules, favor, until, discoveries, born, lost } = this;
    return JSON.stringify({ tick, count, rules, favor, until, discoveries, born, lost, sap: this.sap });
  }
  static load(raw: string | null) {
    const e = new Ecology();
    if (!raw) return e;
    try {
      const data = JSON.parse(raw);
      const valid = (a: unknown, n: number, max: number) =>
        Array.isArray(a) && a.length === n && a.every((v) => Number.isFinite(v) && v >= 0 && v <= max);
      if (
        !valid(data.count, life.length, 1.8) ||
        !valid(data.favor, 3, 100) ||
        !valid(data.until, 3, 1e10) ||
        !Number.isSafeInteger(data.tick) ||
        data.tick < 0 ||
        !Array.isArray(data.discoveries) ||
        !valid([data.rules.light, data.rules.rain, data.rules.hunt], 3, 200) ||
        !valid([data.born, data.lost], 2, 1e15)
      )
        return e;
      e.rules = { light: data.rules.light, rain: data.rules.rain, hunt: data.rules.hunt };
      e.count = data.count;
      if (valid(data.sap, 12, 1)) e.sap = data.sap;
      e.favor = data.favor;
      for (let r = 0; r < 3; r++) e.count[deity(r)] = 1;
      e.until = data.until;
      e.tick = data.tick;
      e.discoveries = Array.from(
        new Set<number>(data.discoveries.filter((i: number) => Number.isInteger(i) && !!life[i])),
      );
      e.discoveries = e.discoveries.filter((i) => life[i]!.role !== 4 || e.seals(life[i]!.realm).every(Boolean));
      e.born = data.born;
      e.lost = data.lost;
    } catch {
      /* Start a new planet if storage was interrupted. */
    }
    return e;
  }
}
