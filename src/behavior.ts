import { clamp } from './ecology.ts';

// A hunt takes place after the grazing window. Body movement is independent
// of display frame rate. Hunger and predation affect the duration of a chase.
function windowAt(t: number, start: number, peak: number, leave: number, end: number) {
  const u = clamp(Math.min((t - start) / (peak - start), (end - t) / (end - leave)));
  return u * u * (3 - 2 * u);
}
export function activity(t: number, grazer: number, producer: number, hunter: number, hunt: number, ward: number) {
  const f = t % 37;
  const grazing = grazer > 0 && producer > 0 ? windowAt(f, 5, 11, 15, 20) : 0;
  const pressure = hunter > 0 && grazer > 0 ? clamp(hunt * (1.28 - 0.29 * clamp(ward))) : 0;
  const pursuit = windowAt(f, 19, 24, 24.7, 30) * pressure;
  const escape = windowAt(f, 22.9, 25.9, 27, 34) * pressure;
  return { grazing, pursuit, escape };
}
