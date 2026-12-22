// The last entry in each house is the god. Every scale has a producer, a grazer,
// a hunter and a warden, in that order. Keep IDs stable for saved discoveries.
export const houses = [
  {
    name: 'Verdant Basin',
    god: 'Elyra',
    title: 'Goddess of roots',
    gift: 'Second spring',
    icon: 'leaf',
    code: 'grove',
    biome: 'Cloud forest',
    color: '#ade5a4',
    lon: -26,
    lat: 15,
    temp: 26,
    rain: 72,
    place: ['High canopy', 'Moss garden', 'Dewdrop', 'Heart cell'],
    legend:
      'Elyra hears through roots. When a tree dies, her antlers grow another tine. The whole valley blooms in the shadow of her crown.',
    boon: 'She doubles the light available to producers until they reach capacity. Their surplus feeds the forest.',
  },
  {
    name: 'Glass Tides',
    god: 'Oryn',
    title: 'God of the deep',
    gift: 'Returning tide',
    icon: 'waves',
    code: 'tide',
    biome: 'Glacial estuary',
    color: '#91ddff',
    lon: 36,
    lat: 30,
    temp: 2,
    rain: 55,
    place: ['Crystal shore', 'Shell pools', 'Brine lens', 'Ice cell'],
    legend:
      'Oryn carries the vanished ocean in his hollow shell. At low tide the shoreward moons sing back every name he has forgotten.',
    boon: 'He opens a second current. Grazers find extra food, easing the strain on their prey.',
  },
  {
    name: 'Cinder Reach',
    god: 'Varkos',
    title: 'God of ash',
    gift: 'Ember truce',
    icon: 'flame',
    code: 'cinder',
    biome: 'Volcanic steppe',
    color: '#ffb383',
    lon: 5,
    lat: -28,
    temp: 44,
    rain: 25,
    place: ['Basalt plain', 'Ember beds', 'Vent mist', 'Fire cell'],
    legend:
      'The first mountain split to give Varkos a voice. A hundred hunting packs fall silent when his burning wings unfold.',
    boon: 'He stills the hunt. Predation falls by half and feeding grounds replenish.',
  },
] as const;

export const layers = ['Orbit', 'Surface', 'Understory', 'Microcosm', 'Intracellular'] as const;
export const roles = ['Producer', 'Grazer', 'Hunter', 'Warden', 'Deity'] as const;
export const honors = ['High sovereign', 'Vassal', 'Keeper', 'First spark'] as const;
export const base = (realm: number, layer = 1) => realm * 17 + (layer - 1) * 4;
export const deity = (realm: number) => realm * 17 + 16;
export const info = (id: number) => {
  const realm = Math.floor(id / 17),
    local = id % 17;
  return { realm, local, layer: local === 16 ? 1 : 1 + Math.floor(local / 4), role: local === 16 ? 4 : local % 4 };
};
export function ruler(id: number): number | null {
  const { realm, layer, role } = info(id);
  if (role === 4) return null;
  if (role === 3) return layer === 1 ? deity(realm) : id - 4;
  return base(realm, layer) + 3;
}
export function subjects(id: number) {
  const { realm, role, layer } = info(id);
  if (role === 4) return [base(realm) + 3];
  if (role < 3) return [];
  return [id - 3, id - 2, id - 1, ...(layer < 4 ? [id + 4] : [])];
}
export function food(id: number) {
  const { role, layer } = info(id);
  if (role === 4) return [id - 13, id - 9, id - 5, id - 1];
  if (role === 3) return [id - 3, id - 1];
  if (role === 0) return layer === 4 ? [] : [id + 4];
  return [id - 1];
}
export const bodies = [
  'bloom',
  'strider',
  'sail',
  'crown',
  'fan',
  'crawler',
  'moth',
  'shell',
  'star',
  'drifter',
  'dart',
  'bell',
  'helix',
  'brush',
  'spike',
  'cage',
  'god',
] as const;
type Line = [name: string, size: string, detail: string];
const catalogue: Line[] = [
  [
    'Sunveil',
    '9.8 m',
    'Its canopy traps fog in thousands of hollow gills. At sunset they open and spill the day’s rain.',
  ],
  [
    'Crownfoot',
    '2.1 m',
    'A second set of knees lets the herd kneel in the canopy without crushing the fragile roots.',
  ],
  [
    'Ribbon kite',
    '3.7 m',
    'It hunts by tracking the warm wake of a running Crownfoot. Twin sails let it hover in a crosswind.',
  ],
  [
    'Vale mother',
    '8.6 m',
    'The oldest mother carries a garden on her back. She marks the limits of each hunting ground with a chord too low to hear.',
  ],
  ['Pearl fern', '68 mm', 'Each blade is a tiny cistern. When it opens, a single dewdrop can seed a whole grove.'],
  [
    'Honeyback',
    '37 mm',
    'It carries amber sap in transparent chambers. Touching antennae lets a colony share one meal.',
  ],
  [
    'Lantern veil',
    '93 mm',
    'Its wings flash a copy of the glow made by Honeyback larvae. Adults follow the light straight into its grasp.',
  ],
  [
    'Spiral reeve',
    '79 mm',
    'This small official divides the forest floor by smell. The spiral of each trail measures the food a colony may take.',
  ],
  [
    'Dawn rosette',
    '24 μm',
    'A ring of living lenses catches the light that passes through two canopies. This is where the forest begins.',
  ],
  [
    'Glass seed',
    '78 μm',
    'Its body splits along a line of blue beads. Half remembers how to float, the other how to dive.',
  ],
  ['Needlefin', '118 μm', 'A flexible spine winds up like a spring before it darts across the drop to feed.'],
  [
    'Vein oracle',
    '206 μm',
    'Each pulse of its bell tells the roots when to open their pores. In a dry year the oracles gather in the last drop.',
  ],
  [
    'Sun thread',
    '520 nm',
    'Its green beads store the last glimmer of light that reaches the cell. The Dawn rosette needs these coils to divide.',
  ],
  [
    'Gilt comb',
    '870 nm',
    'The fan at its mouth combs loose beads from a thread. Whole colonies line up to face a single shaft of light.',
  ],
  [
    'Jade pin',
    '1.6 μm',
    'A twist of its two tails drives the needle through a comb’s outer coat. The tooth is grown anew after every meal.',
  ],
  [
    'Root pearl',
    '2.3 μm',
    'A tiny sun hangs inside its lattice. The first forest grew when a pearl cracked open. Elyra still feels each fracture.',
  ],
  ['Elyra', '84 m', houses[0].legend],
  [
    'Prism kelp',
    '7.3 m',
    'Under the ice its crystal-edged leaves bend stray light into narrow bands. The whole reef feeds on them.',
  ],
  [
    'Pearl walker',
    '3.4 m',
    'Six broad feet spread its weight on thin ice. The herd grazes through holes made by warm breath.',
  ],
  ['Shardwing', '4.9 m', 'Its mirrored fins hide the flock against the water until all of them turn at once.'],
  [
    'Tide regent',
    '11.2 m',
    'The regent measures the tides with a fringe of dark sensory threads. Its song sends the herds inland before a freeze.',
  ],
  ['Moon lace', '42 mm', 'Tiny hollow fronds collect the salts that keep the shell pools liquid.'],
  [
    'Brine jewel',
    '22 mm',
    'Its claws comb crystals from the lace. A tuft of bristles stores just enough air for a dive.',
  ],
  [
    'Frost dancer',
    '65 mm',
    'It drags one tail across the water. A jewel coming to investigate the ripple rarely gets a second look.',
  ],
  [
    'Nacre archivist',
    '85 mm',
    'Each cold season adds a silver ridge to its shell. It keeps a record of the tides for the regent.',
  ],
  [
    'Salt mirror',
    '37 μm',
    'Hinged facets follow the sun. A frozen pool still glows as long as a single mirror survives.',
  ],
  ['Ripple pod', '55 μm', 'Its synchronized fringes set up a current that draws floating mirrors close.'],
  ['Ice lance', '109 μm', 'A thin line of trapped gas makes its spine almost invisible against the ice.'],
  [
    'Chime heart',
    '260 μm',
    'These bells strike the water in unison. Their rhythm stops ice crystals from closing the last open channels.',
  ],
  [
    'Rime braid',
    '460 nm',
    'Two pearl chains twist together to turn the cold light under the ice into sugars. A Salt mirror inherits one braid at birth.',
  ],
  [
    'Pool whisk',
    '760 nm',
    'It stirs a current with a crown of cilia. Broken beads spin down the funnel into its pink twin stomachs.',
  ],
  [
    'Razor frost',
    '1.3 μm',
    'It mimics a splinter of ice until a Pool whisk brushes past. Its twin tails act as a brake in crowded cells.',
  ],
  [
    'Violet vault',
    '2.6 μm',
    'The little cage holds a droplet that never freezes. Oryn keeps his oldest memories in these warm chambers.',
  ],
  ['Oryn', '107 m', houses[1].legend],
  ['Cinder fan', '6.7 m', 'Pores on the underside vent excess heat. The red canopy still feeds in a rain of ash.'],
  [
    'Coalhorn',
    '2.6 m',
    'Kiln-black plates cover its shoulders. A soft copper tongue reaches between the spines of the fans.',
  ],
  ['Cinder hawk', '4.3 m', 'It spirals in warm updrafts, then folds two pairs of wings to pursue a straying calf.'],
  [
    'Furnace heir',
    '9.4 m',
    'Each heir watches over a single fissure. The brightest marks on its back map the safe paths through the lava.',
  ],
  ['Torch comb', '59 mm', 'The comb opens at night, feeding on the faint red light that leaks through the cracks.'],
  ['Coal scarab', '36 mm', 'It polishes its shell with hot dust to reflect the heat of the midday plain.'],
  [
    'Soot lacewing',
    '87 mm',
    'The eyes on its wings brighten as the air cools. Its prey mistakes them for an open vent.',
  ],
  [
    'Basalt steward',
    '98 mm',
    'Melted ash hardens along its spine. The steward signals a change of guard by knocking its shell on the rock.',
  ],
  [
    'Ember wheel',
    '31 μm',
    'Copper spokes catch the glow of the vents. Even buried under ash they store energy for the combs.',
  ],
  ['Cinder pearl', '69 μm', 'A pocket of warm gas lifts it along the edge of a condensing bead of steam.'],
  [
    'Flint eel',
    '152 μm',
    'Silica scales mesh along its sides. The eel glides unhurt through a storm of mineral shards.',
  ],
  [
    'Spark keeper',
    '218 μm',
    'Keepers shelter new wheels inside their bells. The first spark of every future forest passes through them.',
  ],
  [
    'Furnace chain',
    '530 nm',
    'Each copper bead catches the last red light of the vents. The chains feed the first young Ember wheels.',
  ],
  [
    'Ash bellows',
    '940 nm',
    'Flicking its fine orange fringe, it strips the coolest beads from the end of a Furnace chain.',
  ],
  [
    'Obsidian barb',
    '1.8 μm',
    'Its black filaments coil around a passing Ash bellows. A flash of white heat gives away each strike.',
  ],
  [
    'Crucible',
    '2.1 μm',
    'Inside a cage of pulsing veins turns a single spark. As one goes dark, a tiny patch of the great god’s wing cools.',
  ],
  ['Varkos', '91 m', houses[2].legend],
];
export const life = catalogue.map(([name, size, detail], id) => ({
  name,
  size,
  detail,
  id,
  ...info(id),
  body: bodies[id % 17]!,
}));
export function rank(id: number) {
  const s = life[id]!;
  return s.role === 3 ? honors[s.layer - 1]! : s.role === 4 ? houses[s.realm]!.title : roles[s.role]!;
}
export const populationScale = [
  285, 109, 42, 18, 4520, 1640, 562, 170, 81000, 38500, 8200, 1700, 1150000, 684000, 312000, 17700, 1,
];
