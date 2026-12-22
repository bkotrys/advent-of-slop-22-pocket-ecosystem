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
  const duration = calm ? 0.82 : boarding ? 3.46 : 2.84;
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
