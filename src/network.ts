import type { Ecology } from './ecology';
import { base, food, houses, life, rank, roles, subjects } from './life';
import { artCard, ico } from './ui';

const cols = [3, 0, 1, 2];
const point = (id: number) => {
  const s = life[id]!;
  return { x: 12.5 + 25 * cols.indexOf(s.role), y: 12.5 + (s.layer - 1) * 25 };
};
function arrow(from: number, to: number) {
  const u = point(from),
    v = point(to);
  const x = v.x - u.x,
    y = v.y - u.y;
  if (y !== 0) {
    const direction = Math.sign(y);
    return 'M' + u.x + ',' + (u.y + 5 * direction) + ' V' + (v.y - 6 * direction);
  }
  if (Math.abs(x) < 26) return 'M' + (u.x + Math.sign(x) * 6.7) + ',' + u.y + ' H' + (v.x - Math.sign(x) * 7.5);
  const y2 = u.y - 8.6;
  return (
    'M' +
    u.x +
    ',' +
    (u.y - 4.8) +
    ' Q' +
    u.x +
    ',' +
    y2 +
    ' ' +
    (u.x + Math.sign(x) * 4) +
    ',' +
    y2 +
    ' H' +
    (v.x - Math.sign(x) * 4) +
    ' Q' +
    v.x +
    ',' +
    y2 +
    ' ' +
    v.x +
    ',' +
    (v.y - 5.8)
  );
}
const node = (id: number, p: Ecology) => {
  const s = life[id]!,
    alive = p.count[id]! > 0,
    seen = p.seen(id);
  const text = seen || !alive ? s.name : rank(id);
  const title =
    houses[s.realm]!.place[s.layer - 1] + ' · ' + text + (seen ? '' : alive ? ' · Locate' : ' · Extinct');
  return (
    '<button class="node ' +
    (seen ? '' : 'unknown') +
    (!alive ? ' gone' : '') +
    '" data-do="' +
    (seen || !alive ? 'detail' : 'track') +
    '" data-id="' +
    id +
    '" aria-label="' +
    title +
    '" title="' +
    title +
    '">' +
    '<b>' +
    artCard(id) +
    (!alive ? ico('alert') : seen ? '' : '<i>?</i>') +
    '</b><span>' +
    text +
    '</span></button>'
  );
};
export function chart(r: number, p: Ecology, transfer: boolean) {
  const h = houses[r]!;
  const count = p.discoveries.filter((i) => life[i]!.role !== 4 && life[i]!.realm === r).length;
  const rows = h.place.map((_place, l) => cols.map((i) => base(r, l + 1) + i));
  const links = rows
    .flatMap((row) =>
      row.map((id) => {
        const connections = transfer ? food(id) : subjects(id);
        return connections
          .map((other) => {
            const strong = p.seen(id) && p.seen(other),
              lost = !p.count[id] || !p.count[other];
            const d = transfer ? arrow(other, id) : arrow(id, other);
            return (
              '<path class="' +
              (lost ? 'missing' : strong ? 'known' : '') +
              '" d="' +
              d +
              '" marker-end="url(#flow)"/>'
            );
          })
          .join('');
      }),
    )
    .join('');
  const portrait =
    '<section class="lineage"><div class="cover god"><b class="godface g' +
    r +
    '"></b><div class="caption"><div class="over">' +
    h.title +
    '</div><h4>' +
    h.god +
    '</h4></div></div>' +
    '<div class="mapStats"><strong>' +
    h.name +
    '</strong><span>' +
    count +
    ' / 16 identified</span></div>' +
    '<p class="muted">' +
    (transfer
      ? 'Arrows follow energy from food to feeder. The smallest producers also seed the scale above.'
      : 'Arrows run from a ruler to its subjects. ' +
        h.god +
        ' commands the high sovereign at the top left. Each warden protects the court below.') +
    '</p>' +
    '<div class="chartKey">' +
    h.place.map((place, i) => '<div><span>0' + (i + 1) + '</span>' + place + '</div>').join('') +
    '</div></section>';
  const web =
    '<section class="mesh"><div class="tabs"><button data-do="chain" data-id="0" aria-pressed="' +
    !transfer +
    '">' +
    ico('crown') +
    'Hierarchy</button><button data-do="chain" data-id="1" aria-pressed="' +
    transfer +
    '">' +
    ico('tree') +
    'Food web</button></div>' +
    '<div class="columnHeads">' +
    cols.map((i) => '<small>' + roles[i] + '</small>').join('') +
    '</div>' +
    '<div class="constellation"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><defs><marker id="flow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="4" markerHeight="4" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10Z" fill="currentColor" /></marker></defs>' +
    links +
    '</svg>' +
    rows
      .map(
        (row, i) =>
          '<div class="networkRow"><span>0' +
          (i + 1) +
          '</span>' +
          row.map((id) => node(id, p)).join('') +
          '</div>',
      )
      .join('') +
    '</div></section>';
  return '<div class="network">' + portrait + web + '</div>';
}
