export interface Block {
  x: number;
  z: number;
  bottom: number;
  top: number;
  radius: number;
}
export interface Position {
  x: number;
  y: number;
  z: number;
}

// Project the eye out of trunks and cliff faces. With the radial part of
// the step removed, the next lateral step slides along the obstacle.
export function skirt(pos: Position, solids: Block[], edge: number) {
  for (let n = 0; n < 3; n++) {
    let hit = false;
    for (const s of solids) {
      if (pos.y < s.bottom || pos.y > s.top) continue;
      const dx = pos.x - s.x,
        dz = pos.z - s.z;
      const d2 = dx * dx + dz * dz;
      if (d2 >= s.radius * s.radius) continue;
      const d = Math.sqrt(d2);
      pos.x = s.x + s.radius * (d ? dx / d : 1);
      pos.z = s.z + s.radius * (d ? dz / d : 0);
      hit = true;
    }
    const distance = Math.hypot(pos.x, pos.z);
    if (distance > edge) {
      pos.x *= edge / distance;
      pos.z *= edge / distance;
      hit = true;
    }
    if (!hit) break;
  }
}

export function approach(progress: number, boarding: boolean, elapsed: number, calm: boolean) {
  const duration = calm ? 0.82 : 3.46;
  return Math.min(1, Math.max(0, progress + ((boarding ? 1 : -1) * elapsed) / duration));
}

// Spend more of the trip in the last few centimetres. Both position and
// velocity agree at the ends, including when a ride is reversed halfway.
export function flight(progress: number, length: number) {
  const eased = progress * progress * (3 - 2 * progress);
  const bend = Math.min(5.3, Math.max(2.84, Math.log(1 + length * 3.4)));
  const along = (1 - Math.exp(-eased * bend)) / (1 - Math.exp(-bend));
  const lift = Math.min(4.35, Math.max(0.3, length * 0.433));
  const rise = Math.max(0, Math.sin(along * Math.PI)) ** 1.17 * lift;
  return { along, rise };
}

// Interpolate the focus point as well as the observer. With a linear pitch
// blend the near landscape drops out of frame halfway through the ascent.
export function ascent(high: number, range: number, pitch: number, inclination: number, focus: number) {
  const arm = range * Math.cos(inclination);
  const height = range * Math.sin(inclination);
  const arc = Math.sin(high * Math.PI) * 13.2;
  const forward = (1 - high) * focus * Math.cos(pitch) + high * arm;
  const vertical = (1 - high) * focus * Math.sin(pitch) - high * height - arc;
  return { arm, height, arc, tilt: Math.atan2(vertical, forward), depth: Math.hypot(vertical, forward) };
}

// A tap on an overhang selects the closest patch of clear ground. Test each
// candidate at its own elevation, particularly on the steep side of a crag.
export function landingSpot(
  pos: Position,
  solids: Block[],
  edge: number,
  elevation: (x: number, z: number) => number,
) {
  const px = pos.x,
    pz = pos.z;
  for (let i = 0; i < 620; i++) {
    const a = 2.39996323 * i,
      d = 0.37 * Math.sqrt(i);
    const x = px + Math.cos(a) * d,
      z = pz + Math.sin(a) * d;
    if (x * x + z * z > (edge - 0.14) ** 2) continue;
    const y = elevation(x, z);
    if (
      solids.some(
        (s) =>
          y >= s.bottom - 0.26 && y <= s.top + 0.36 && (x - s.x) ** 2 + (z - s.z) ** 2 < (s.radius + 0.35) ** 2,
      )
    )
      continue;
    pos.x = x;
    pos.y = y;
    pos.z = z;
    return;
  }
  pos.y = elevation(px, pz);
  skirt(pos, solids, edge);
}

// Preserve angular velocity when the host turns across the ±π seam. Blending
// the two offsets in Cartesian coordinates would pass through the pole and
// invert the horizon when the observer and landing site are on opposite sides.
export function shoulderArc(
  from: Position,
  to: Position,
  forward: Position,
  progress: number,
  lastTurn: number,
  flank: number,
) {
  const d0 = Math.hypot(from.x, from.z);
  const d1 = Math.hypot(to.x, to.z);
  const a = Math.atan2(from.x, from.z);
  const b = Math.atan2(to.x, to.z);
  const err = b - a - lastTurn;
  const turn = lastTurn + Math.atan2(Math.sin(err), Math.cos(err));
  const { along, rise } = flight(progress, Math.hypot(d0, from.y));
  const focus = progress * progress * (3 - 2 * progress);
  const facing = (from.x * forward.x + from.z * forward.z) / Math.max(0.001, d0);
  const dodge = Math.max(0, Math.min(1, facing * 1.41));
  const envelope = 4 * along * (1 - along);
  const around = flank * dodge * 0.984 * envelope * (0.53 + 0.85 * along);
  const angle = a + turn * focus - around;
  const radius = d0 * (1 - along) + d1 * along + 0.37 * dodge * envelope;
  return {
    x: Math.sin(angle) * radius,
    z: Math.cos(angle) * radius,
    y: from.y * (1 - along) + to.y * along + rise + 0.47 * dodge * envelope,
    turn,
  };
}

// For a descent, find an overlook near the tap. A point between two
// boulders can be collision-free while the whole frame is still blocked.
// Test a widening sight line and the terrain beneath it before we commit.
export function overlook(
  pos: Position,
  solids: Block[],
  edge: number,
  elevation: (x: number, z: number) => number,
  bearing: number,
) {
  const px = pos.x,
    pz = pos.z;
  const nearby = solids.filter((s) => (s.x - px) ** 2 + (s.z - pz) ** 2 < (25 + s.radius) ** 2);
  let cost = Infinity,
    yaw = bearing;
  for (let i = 0; i < 270; i++) {
    const a = 2.39996323 * i,
      d = 0.65 * Math.sqrt(i);
    if (d > cost) break;
    const x = px + Math.cos(a) * d,
      z = pz + Math.sin(a) * d;
    if (x * x + z * z > (edge - 0.35) ** 2) continue;
    const y = elevation(x, z);
    if (
      nearby.some(
        (s) =>
          y >= s.bottom - 0.5 &&
          y <= s.top + 1.05 &&
          (x - s.x) ** 2 + (z - s.z) ** 2 < (1.13 * s.radius + 1.65) ** 2,
      )
    )
      continue;
    for (let j = 0; j < 20; j++) {
      const turn = ((j % 2 ? 1 : -1) * Math.ceil(j / 2) * Math.PI) / 10;
      let score = d + Math.abs(turn) * 2.12;
      if (score >= cost) continue;
      const theta = bearing + turn,
        dx = Math.sin(theta),
        dz = -Math.cos(theta);
      // At the rim look back towards the valley.
      score += Math.max(0, Math.hypot(x + dx * 16, z + dz * 16) - edge + 2) * 0.85;
      for (const s of nearby) {
        const u = s.x - x,
          v = s.z - z;
        const along = u * dx + v * dz;
        if (along < 0 || along > 11 + s.radius || y < s.bottom - 0.35 || y - 0.19 * along > s.top + 0.81) continue;
        const side = Math.abs(u * dz - v * dx);
        if (side < 1.17 * s.radius + 0.91 + along * 0.211) score += Math.max(0.5, 12 + s.radius - along);
        if (score >= cost) break;
      }
      if (score >= cost) continue;
      for (const t of [3, 6, 9, 12]) {
        const ground = elevation(x + t * dx, z + t * dz);
        score += Math.max(0, ground - y - 2.37 + t * 0.17) * 1.6;
      }
      if (score >= cost) continue;
      cost = score;
      yaw = theta;
      pos.x = x;
      pos.y = y;
      pos.z = z;
    }
  }
  if (!Number.isFinite(cost)) landingSpot(pos, solids, edge, elevation);
  return yaw;
}
