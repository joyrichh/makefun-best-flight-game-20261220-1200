// The canyon itself: a meandering centreline, strata walls, a river,
// the landing pad and the stranded hikers. Pure functions of (x, z)
// so physics, renderer and minimap all agree on the same terrain.

import { WORLD, HIKERS } from './config.js';

// Deterministic hash noise — same canyon every load, no assets needed.
export function hashNoise(a, b) {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

export function centreX(z) {
  return 55 * Math.sin(z * 0.004) + 30 * Math.sin(z * 0.011 + 1.7);
}

export function halfWidth(z) {
  return 56 + 15 * Math.sin(z * 0.006 + 0.5) + 6 * Math.sin(z * 0.017);
}

export function riverOffset(z) {
  return 16 * Math.sin(z * 0.009 + 2.2);
}

export const PAD = (() => {
  const z = WORLD.padZ;
  return { x: centreX(z) + 6, z, y: 7, radius: WORLD.padRadius };
})();

// Terrain height in metres. Flat moonlit floor, then walls that climb
// in benches to a rim; the pad sits on a flattened shelf.
export function terrainHeight(x, z) {
  const c = centreX(z);
  const d = Math.abs(x - c);
  const hw = halfWidth(z);
  let h;
  if (d <= hw) {
    // Canyon floor: gentle undulation, dipping into the river channel.
    const riverD = Math.abs(x - (c + riverOffset(z)));
    h = 2.2 + 1.6 * hashNoise(Math.floor(z / 26), Math.floor(x / 26));
    if (riverD < 9) h -= (9 - riverD) * 0.22;
    h += Math.max(0, d - hw * 0.72) * 0.16; // talus creeping in at the edges
  } else {
    const t = (d - hw) / 95;
    const bench = Math.floor(t * 7) / 7;               // stepped strata benches
    h = 4 + 112 * Math.pow(bench + (t - bench) * 0.35, 1.45);
    h += 9 * hashNoise(Math.floor(z / 34), Math.floor(x / 34));
    h = Math.min(h, 128);
  }
  // Flatten the pad shelf with a smooth blend so approaches read clearly.
  const pd = Math.hypot(x - PAD.x, z - PAD.z);
  if (pd < PAD.radius + 26) {
    const k = Math.max(0, Math.min(1, (pd - PAD.radius) / 26));
    h = PAD.y * (1 - k) + h * k;
  }
  // North end wall closes the canyon; south mouth stays open behind start.
  if (z > WORLD.canyonLength - 40) h += (z - (WORLD.canyonLength - 40)) * 1.4;
  return h;
}

export function makeHikers() {
  return HIKERS.map((h) => {
    const x = centreX(h.z) + h.offset;
    return {
      ...h, x, y: terrainHeight(x, h.z),
      state: 'waiting', // waiting -> spotted -> hooked -> aboard -> delivered
      wavePhase: hashNoise(h.z, h.offset) * Math.PI * 2,
    };
  });
}

// Canyon wind: a slow breathing flow along the walls plus gust fronts
// that roll down the canyon. Returns {x, z, gust} in m/s.
export function windAt(x, z, t) {
  const along = 3.2 * Math.sin(t * 0.11 + z * 0.004);
  const cross = 2.4 * Math.sin(t * 0.07 + 1.3) + 1.6 * Math.sin(z * 0.01 - t * 0.23);
  const gustFront = Math.max(0, Math.sin(t * 0.045 + z * 0.0022) - 0.72) * 26;
  const wallSqueeze = Math.max(0, Math.abs(x - centreX(z)) - halfWidth(z) * 0.8) * 0.05;
  return {
    x: cross + gustFront * 0.35 * Math.sign(Math.sin(t * 0.3)),
    z: along - gustFront,
    gust: gustFront + wallSqueeze,
  };
}

// Strata palette: moonlit rock bands, warm against the blue night.
const STRATA = ['#6a5260', '#7d554e', '#96604a', '#ad7350', '#8a6258', '#71566a'];
export function terrainColour(x, z, h, slope) {
  const d = Math.abs(x - centreX(z));
  let base;
  if (d <= halfWidth(z) && h < 9) {
    base = [122, 110, 88];                       // pale gravel floor
  } else {
    const band = STRATA[Math.abs(Math.floor(h / 15)) % STRATA.length];
    base = [parseInt(band.slice(1, 3), 16), parseInt(band.slice(3, 5), 16), parseInt(band.slice(5, 7), 16)];
  }
  const shade = Math.max(0.45, Math.min(1.25, 1 - slope * 0.55 + (h > 105 ? 0.18 : 0)));
  return base.map((v) => Math.round(v * shade));
}
