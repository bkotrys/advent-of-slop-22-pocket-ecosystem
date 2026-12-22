// Distances on the moving dorsal plate are local to the host's backbone.
const { sqrt, cos, sin, abs, hypot } = Math;
export const radiusX = 25,
  radiusZ = 13.92;
export const nearColony = 1.27,
  farColony = 24.6;
export const nests = [
  [-2.31, 0.26],
  [-13.84, 4.37],
  [15.23, -3.93],
  [4.57, 2.51],
  [-7.61, -4.49],
  [12.68, 5.32],
  [3.36, -5.56],
  [-15.98, -1.62],
  [-4.71, 6.61],
] as const;
export const brood = [4, 5, 2, 1] as const;
export function curvature(x: number, z: number) {
  return sqrt(Math.max(0, 1 - (x / radiusX) ** 2 - (z / radiusZ) ** 2));
}
export function tide(x: number, z: number) {
  return 3.64 + curvature(x, z) * (15.08 + 0.041 * sin(z * 1.43) + 0.029 * cos(0.8 * x - z * 0.45));
}
export function constrain(x: number, z: number) {
  const wall = Math.max(1, hypot(x / 21.4, z / 11.38));
  return { x: x / wall, z: z / wall };
}
// A local feeding cycle. The nursery's warden calls off the dive when the
// host is protected and the young return to the nearest feeding fan.
export function feeding(t: number, nest: number, protectedNest: boolean) {
  const wave = t * 0.53 + nest * 4.85;
  const harvest = (0.5 + 0.5 * cos(wave)) ** 2;
  const strike = protectedNest ? 0 : (0.5 + 0.5 * cos(wave - 3.23)) ** 7;
  const scatter = protectedNest ? 0 : (0.5 + 0.5 * cos(wave - 3.78)) ** 6;
  return { harvest, strike, scatter };
}

// The visible mesh is piecewise planar, especially along a steep riverbank.
// Project a root onto its actual triangle by resolving the angular sector
// first, then the radial band. Heights are shared across all three habitats.
export const segments = 340;
export const bands = (s: number) => Math.round(s * 0.624);
export const sweep = Math.PI * 0.56;
const angular = (2 * Math.PI) / segments,
  polar = sweep / bands(segments);

// The wetter hosts have pools on their crests. The hunter drains a narrow
// gully, while the paired shoulders of a warden funnel a stream to one side.
const channels = [
  {
    bend: (z: number) => 0.7 * cos(z * 0.98) + 0.24 * sin(z * 1.93),
    width: (z: number) => 0.39 + 0.29 * cos(0.76 * z) ** 2 + 0.976 * Math.exp(-0.32 * z * z),
  },
  {
    bend: (z: number) => 0.38 + 1.31 * sin(0.827 * z) + 0.61 * sin(0.431 * z) - 0.185 * sin(1.71 * z),
    width: (z: number) => 0.37 + 0.189 * (1 + sin(z * 1.67)) + 0.676 * Math.exp(-((z + 0.55) ** 2) * 0.49),
  },
  {
    bend: (z: number) => -0.69 - 1.42 * sin(0.61 * z) + 0.253 * sin(1.64 * z),
    width: (z: number) => 0.39 + 0.17 * sin(z * 0.88) ** 2,
  },
  {
    bend: (z: number) => 2.17 * cos(0.45 * z) - 0.69 * sin(0.714 * z),
    width: (z: number) => 0.45 + 0.53 * sin(0.56 * z) ** 2,
  },
  { bend: (z: number) => 0.26 * sin(z * 0.626), width: (z: number) => 0.66 + 0.85 * cos(0.61 * z) ** 4 },
  {
    bend: (z: number) => 1.15 * sin(1.01 * z) + 0.21 * cos(1.66 * z),
    width: (z: number) => 0.33 + 0.36 * sin(z * 0.74) ** 2,
  },
];
function terrain(role: number) {
  const { bend: bed, width } = channels[role]!;
  const bank = (x: number, z: number) => abs(x - bed(z)) - width(z);
  const ridges = [0.68, 1, 1.42, 1.27, 0.53, 0.73][role]!;
  const amplitude = [0.068, 0, 0.261, 0.238, 0.16, 0.22][role]!;
  function shellAt(x: number, z: number) {
    const h = curvature(x, z);
    const grooves =
      0.066 * sin(2.4 * x + z * 0.66) + 0.058 * cos(0.71 * x + 0.49 * z) + 0.105 * sin(3.21 * z - x * 0.191);
    const plates =
      0.43 * cos(0.75 * x + (1.96 * x) / radiusX + 0.63 * (z / radiusZ) ** 2) * (0.51 + 0.49 * sin(0.861 * z));
    const b = bank(x, z);
    const l = Math.max(0, Math.min(1, (b - 0.02) * 1.31));
    const land =
      0.212 +
      grooves +
      ridges * plates +
      amplitude * (0.61 * sin(0.92 * x - 0.41 * z) + cos(x * 1.641 + 0.44 * z)) +
      0.079 * cos(0.61 * x - 1.42 * z) +
      0.34 * sin(x * 0.52) ** 4 * sin(z * 0.58) ** 2;
    const shore = 0.197 * Math.tanh(b * 8) + 0.038 * sin(z * 13 + 2 * x) + 0.046 * cos(x * 8 - z * 4);
    return tide(x, z) + h * (shore * (1 - l) + land * l);
  }
  function seatOf(species: number, index: number, shift = 0, individual = 0) {
    const role = species % 4;
    const size = brood[role]!;
    const nest = (Math.floor(species / 4) * 3 + Math.floor(index / size) + shift) % nests.length;
    const [x, z] = nests[nest]!;
    const i = index % size;
    const phase = 2.399963 * i + nest * 3.351 + role * 0.423 + individual * 1.711;
    const r = role === 0 || role === 1 ? 0.59 + i * 0.431 : role === 2 ? 1.39 : 2.61;
    const at = constrain(x + cos(phase) * r, z + sin(phase) * r * 0.79);
    if (role === 0 && bank(at.x, at.z) < 0.074) at.x = bed(at.z) + Math.sign(x) * (width(at.z) + 0.31);
    return { ...at, nest, i, phase };
  }
  const ridgeHeights = new Float32Array((segments + 1) * (bands(segments) + 1));
  function sample(col: number, row: number) {
    const idx = row * (segments + 1) + col;
    if (ridgeHeights[idx]) return ridgeHeights[idx]!;
    const radius = sin(row * polar),
      a = col * angular;
    ridgeHeights[idx] = shellAt(-radiusX * radius * cos(a), radiusZ * radius * sin(a));
    return ridgeHeights[idx]!;
  }
  function contact(x: number, z: number) {
    const u = -x / radiusX,
      v = z / radiusZ;
    const theta = Math.atan2(v, u);
    const a = theta < 0 ? theta + Math.PI * 2 : theta;
    const col = Math.min(segments - 1, Math.floor(a / angular)),
      delta = a - col * angular;
    // In this sector the two edges form a basis. q measures the component
    // along the right edge, and their sum gives the interpolated ring radius.
    const d = hypot(u, v) / sin(angular);
    const q = d * sin(delta),
      r = q + d * sin(angular - delta);
    if (r >= 0.99) return shellAt(x, z);
    const row = Math.floor(Math.asin(r) / polar),
      low = sin(row * polar),
      high = sin((row + 1) * polar);
    const t = (r - low) / (high - low);
    const b = sample(col, row),
      far = sample(col + 1, row + 1);
    if (q >= t * high && row > 0) {
      const w = (q - t * high) / low;
      return (1 - t - w) * b + w * sample(col + 1, row) + t * far;
    }
    const w = q / high;
    return (1 - t) * b + (t - w) * sample(col, row + 1) + w * far;
  }

  return { bank, bed, width, shellAt, seatOf, contact };
}
export const terrains = channels.map((_, role) => terrain(role));
