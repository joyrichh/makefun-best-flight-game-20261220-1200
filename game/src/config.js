// Night Canyon Rescue — tuning constants and the mission roster.
// One place for every number the flight model, renderer and HUD share,
// so a balance change never has to hunt through three files.

export const WORLD = {
  canyonLength: 1150,        // metres of flyable canyon, south mouth to north wall
  ceiling: 230,              // soft altitude ceiling (thin air, rotor bites less)
  gravity: 9.8,
  padZ: 930,                 // the lit landing pad near the north end
  padRadius: 27,
  startZ: 30,
  startAlt: 58,
};

export const HELI = {
  maxCollective: 1,
  hoverCollective: 0.435,     // collective that holds altitude in still air
  liftAccel: 26,             // m/s^2 at full collective, before gravity
  cyclicAccel: 13,           // pitch / roll authority at full deflection
  yawRate: 1.15,             // rad/s at full pedal
  drag: 0.16,                // quadratic-ish air drag coefficient
  maxSpeed: 62,              // m/s, rotor drag wall
  groundEffectHeight: 14,    // extra lift cushion inside this height AGL
  vortexSinkRate: 7.5,       // descending faster than this, slow, = vortex ring
  vortexSpeed: 9,
  hardTouchdown: 4.2,        // m/s sink that bends skids
  crashTouchdown: 8.5,       // m/s sink that ends the sortie
  fuelCapacity: 100,
  fuelBurnBase: 0.55,        // %/s at hover collective
  fuelBurnLoad: 0.9,         // extra %/s at full collective / winch load
  cableMax: 72,              // winch cable length, metres
  cableRate: 11,             // m/s the winch pays out / reels in
};

// The three stranded parties. Offsets are from the canyon centreline so
// they always sit on the floor or a low bench, never inside a wall.
export const HIKERS = [
  { id: 'ana',  name: 'Ana — sprained ankle',  z: 300, offset: -24, flare: '#ff9a3c' },
  { id: 'bimo', name: 'Bimo — lost the trail', z: 560, offset: 27,  flare: '#ffd23c' },
  { id: 'cici', name: 'Cici — tent flooded',   z: 760, offset: -19, flare: '#ff5c7a' },
];

export const SCORE = {
  spotted: 150,        // searchlight finds a hiker
  hooked: 250,         // winch hook reaches them
  delivered: 600,      // passenger set down on the pad
  gentleBonus: 300,    // touchdown under 1.2 m/s sink inside the ring
  ringBonus: 200,      // touchdown inside the target ring at all
  fuelBonusPerPct: 6,  // unburned fuel at mission end
  timeBonusPerSec: 2,  // beating the 6-minute par
  parSeconds: 360,
};

export const KEYS_HELP = [
  ['W / S', 'cyclic — nose down / back'],
  ['A / D', 'cyclic — slide left / right'],
  ['Q / E', 'pedals — yaw'],
  ['R / F or wheel', 'collective up / down'],
  ['Space (hold)', 'winch — lower, release to reel in'],
  ['Mouse', 'aim the searchlight'],
  ['L', 'searchlight on / off'],
  ['C', 'chase / cockpit camera'],
  ['P', 'pause'],
  ['M', 'mute'],
];
