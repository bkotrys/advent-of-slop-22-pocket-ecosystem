// A colony on a blossom lives in its pollen sac, while the two rays carry it
// on an exposed section of the keel. The last two hosts are the deity and
// the winged courier. Shell dimensions are in the local units of each rig.
export const sites = [
  {
    x: 0,
    y: 0.512,
    z: 0,
    scale: 0.0139,
    hue: 0x9fe470,
    water: 0xffae47,
    tree: 0xf154a8,
    tip: 0xffe6a8,
    family: 3,
    rate: 0.73,
  },
  {
    x: -0.1,
    y: 0,
    z: 0,
    scale: 0.024,
    hue: 0xffffff,
    water: 0x379f91,
    tree: 0x932954,
    tip: 0xffbb60,
    family: 0,
    rate: 1,
  },
  {
    x: -0.074,
    y: 0.074,
    z: 0,
    scale: 0.0107,
    hue: 0x9898ff,
    water: 0x4abdf4,
    tree: 0x3936cf,
    tip: 0x75fbf4,
    family: 6,
    rate: 1.43,
  },
  {
    x: 0.55,
    y: 0.151,
    z: 0,
    scale: 0.0105,
    hue: 0xb8c9cd,
    water: 0xcc99ff,
    tree: 0x187769,
    tip: 0xc9f178,
    family: 1,
    rate: 0.91,
  },
  {
    x: 0,
    y: 0.248,
    z: 0.555,
    scale: 0.016,
    hue: 0xffce81,
    water: 0xffee8f,
    tree: 0xd77932,
    tip: 0xf9ffdc,
    family: 7,
    rate: 0.54,
  },
  {
    x: -0.177,
    y: 0.106,
    z: 0,
    scale: 0.0076,
    hue: 0x6feed3,
    water: 0xec9acd,
    tree: 0x921b56,
    tip: 0xa8c6ff,
    family: 4,
    rate: 1.71,
  },
] as const;
export type HostSite = ReturnType<typeof habitat>;
export function habitat(realm: number, role: number, index: number) {
  const site = sites[role]!;
  const seed = realm * 81 + role * 13 + index;
  const shift = (site.family + index * 4) % 9;
  return { ...site, realm, role, index, seed, shift };
}
