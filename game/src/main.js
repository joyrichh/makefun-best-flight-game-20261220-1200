// Night Canyon Rescue — game loop, mission logic and scoring.
// You fly a rescue helicopter up a moonlit canyon: find three stranded
// hikers with the searchlight, winch them up one at a time, and set
// each down gently inside the lit pad ring before the fuel runs dry.

import { SCORE, KEYS_HELP } from './config.js';
import { makeHikers, terrainHeight, centreX, PAD } from './world.js';
import { makeHeli, stepHeli, hookPos, speedOf } from './physics.js';
import { makeCamera, drawSky, drawTerrain, drawPad, drawHiker, drawSearchlight, drawHelicopter } from './render.js';
import { drawHud, buttonRects } from './hud.js';
import { makeInput, readControls } from './input.js';
import { makeAudio } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const audio = makeAudio();
const params = new URLSearchParams(location.search);
const shot = params.get('shot');

let W = 1280, H = 800;
function resize() {
  const dpr = Math.min(1.5, devicePixelRatio || 1);
  W = innerWidth; H = innerHeight;
  canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
addEventListener('resize', resize);
resize();

let state; // title | playing | paused | crashed | complete
let heli, hikers, score, time, delivered, message, lightOn, camMode, bestTouchdown;
// Empty-pad touchdown bonus is paid once per rescue leg: armed at the
// start of the sortie and re-armed only when a hiker is hooked (real
// mission progress), never by lifting off and landing again — so a
// lift-land loop on the pad cannot farm it.
let padBonusArmed = true;
let virtualWinch = false, lastMouse = { x: 0.5, y: 0.55, at: 0 };

function reset(toTitle = true) {
  heli = makeHeli();
  heli.x = centreX(heli.z);
  hikers = makeHikers();
  score = 0; time = 0; delivered = 0; message = null; padBonusArmed = true;
  lightOn = true; camMode = 'chase'; bestTouchdown = null;
  state = toTitle ? 'title' : 'playing';
  announce('Rescue sortie ready. Three hikers are waiting in the canyon.');
}
function announce(text) { statusEl.textContent = text; }
function say(text, secs = 3.2) { message = { text, until: time + secs }; announce(text); }

const input = makeInput(canvas, (nx, ny) => {
  audio.unlock();
  const x = nx * W, y = ny * H;
  if (state === 'title' || state === 'crashed' || state === 'complete') {
    if (x > W / 2 - 130 && x < W / 2 + 130 && y > H * 0.68 && y < H * 0.68 + 56) {
      reset(false); audio.beep();
    }
    return;
  }
  for (const b of buttonRects(W, H)) {
    if (x < b.x || x > b.x + b.w || y < b.y || y > b.y + b.h) continue;
    if (b.id === 'light') { lightOn = !lightOn; audio.beep(); }
    if (b.id === 'cam') { camMode = camMode === 'chase' ? 'cockpit' : 'chase'; audio.beep(); }
    if (b.id === 'pause') togglePause();
    if (b.id === 'winch') virtualWinch = true;
  }
});
addEventListener('mouseup', () => { virtualWinch = false; });
// The winch button can also be pressed by touch (input.js routes
// touchstart to the same handler); without these the virtual winch
// stayed latched on after the finger lifted.
addEventListener('touchend', () => { virtualWinch = false; });
addEventListener('touchcancel', () => { virtualWinch = false; });

function togglePause() {
  if (state === 'playing') state = 'paused';
  else if (state === 'paused') state = 'playing';
}

// Compass word for a world offset (north = +z, east = +x), so pad
// directions stay true wherever the helicopter actually is — the pad
// is only "north" until you overshoot it.
function compassTo(dx, dz) {
  const deg = ((Math.atan2(dx, dz) * 180 / Math.PI) % 360 + 360) % 360;
  return ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'][Math.round(deg / 45) % 8];
}
const padCompass = () => compassTo(PAD.x - heli.x, PAD.z - heli.z);

function objective() {
  if (heli.carrying && heli.aboard) return `Passenger aboard — land gently in the pad ring, ${Math.round(Math.hypot(heli.x - PAD.x, heli.z - PAD.z))} m ${padCompass()}.`;
  if (heli.carrying) return `On the cable — release Space to reel ${heli.carrying.name.split(' ')[0]} up into the cabin.`;
  const next = hikers.find((h) => h.state === 'waiting' || h.state === 'spotted');
  if (!next) return 'All hikers delivered — land in the ring to finish the sortie.';
  const dist = Math.round(Math.hypot(heli.x - next.x, heli.z - next.z));
  return next.state === 'spotted'
    ? `${next.name} spotted, ${dist} m away — hover slow above and hold Space to winch.`
    : `Find the next flare with your searchlight — ${next.name}, about ${dist} m away.`;
}

// Where the searchlight pool lands: mouse aims it, otherwise it sweeps.
function searchlightSpot(t) {
  if (!lightOn) return null;
  const moved = Math.abs(input.mouseX - lastMouse.x) + Math.abs(input.mouseY - lastMouse.y) > 0.002;
  if (moved) lastMouse = { x: input.mouseX, y: input.mouseY, at: t };
  const sweeping = t - lastMouse.at > 4 && !shot;
  const aimX = sweeping ? 0.5 + Math.sin(t * 0.55) * 0.3 : input.mouseX;
  const aimY = sweeping ? 0.52 + Math.sin(t * 0.34) * 0.14 : input.mouseY;
  const fwdDist = 26 + (1 - aimY) * 130;
  const lat = (aimX - 0.5) * 130;
  const fx = Math.sin(heli.yaw), fz = Math.cos(heli.yaw);
  const rx = Math.cos(heli.yaw), rz = -Math.sin(heli.yaw);
  const x = heli.x + fx * fwdDist + rx * lat;
  const z = heli.z + fz * fwdDist + rz * lat;
  return { x, z, y: terrainHeight(x, z) + 0.4 };
}

function handleEvents(events) {
  for (const e of events) {
    if (e.type === 'touchdown') {
      const gentle = e.sink < 2.0;
      if (bestTouchdown === null || e.sink < bestTouchdown) bestTouchdown = e.sink;
      if (e.onPad && heli.carrying && heli.aboard) {
        const passenger = heli.carrying;
        passenger.state = 'delivered';
        heli.carrying = null; heli.aboard = false;
        padBonusArmed = false; // delivery already paid ring/gentle bonuses
        delivered++;
        let gained = SCORE.delivered + (e.inRing ? SCORE.ringBonus : 0) + (gentle ? SCORE.gentleBonus : 0);
        score += gained;
        audio.delivered();
        say(`${passenger.name.split(' ')[0]} delivered safe · +${gained}${gentle ? ' · feather touchdown' : ''}`);
        if (delivered >= hikers.length) finishSortie();
      } else if (e.onPad) {
        // No passenger: refuel, and the precision-touchdown bonus only
        // once per rescue leg (see padBonusArmed) — repeat lift-land
        // cycles on the pad pay nothing.
        if (e.inRing && padBonusArmed) {
          const gained = gentle ? SCORE.gentleBonus : SCORE.ringBonus;
          score += gained; padBonusArmed = false;
          say(`${gentle ? 'Feather touchdown' : 'Touchdown'} in the ring · +${gained}. Pad crew refuelling…`);
        } else {
          say(gentle && e.inRing ? 'Feather touchdown in the ring. Pad crew refuelling…' : 'Down on the pad. Refuelling…');
        }
      } else {
        say(`Touchdown at ${e.sink.toFixed(1)} m/s sink${gentle ? ' — gentle' : ''}.`);
      }
    }
    if (e.type === 'hard-landing') { audio.warn(); say(`Hard landing — airframe damage ${Math.round(heli.damage)}%.`); }
    if (e.type === 'crash') {
      state = 'crashed'; audio.crash();
      say('The helicopter went down in the canyon.');
    }
    if (e.type === 'fuel-empty') { audio.warn(); say('Fuel exhausted — autorotate to a flat spot!'); }
    if (e.type === 'refuelled') { audio.beep(); say('Tanks full. Back into the dark.'); }
    if (e.type === 'liftoff') say('Airborne.');
  }
  if (heli.damage >= 100 && state === 'playing') {
    state = 'crashed'; audio.crash(); say('Airframe written off.');
  }
}

function finishSortie() {
  const fuelBonus = Math.round(heli.fuel) * SCORE.fuelBonusPerPct;
  const timeBonus = Math.max(0, Math.round(SCORE.parSeconds - time)) * SCORE.timeBonusPerSec;
  score += fuelBonus + timeBonus;
  state = 'complete';
  announce(`Sortie complete. Score ${score}.`);
}

function missionLogic(spot, dt) {
  // Searchlight finds people.
  if (spot) {
    for (const h of hikers) {
      if (h.state === 'waiting' && Math.hypot(spot.x - h.x, spot.z - h.z) < 21) {
        h.state = 'spotted'; score += SCORE.spotted; audio.beep();
        say(`${h.name} — spotted in the beam · +${SCORE.spotted}`);
      }
    }
  }
  // Winch hook reaches a spotted hiker.
  if (!heli.carrying && heli.cable > 6) {
    const hook = hookPos(heli, time);
    for (const h of hikers) {
      if (h.state !== 'spotted') continue;
      if (Math.hypot(hook.x - h.x, hook.z - h.z) < 8.5 && hook.y < h.y + 7 && speedOf(heli) < 13) {
        h.state = 'hooked'; heli.carrying = h; heli.aboard = false;
        padBonusArmed = true; // new rescue leg: pad bonus can pay once more
        score += SCORE.hooked; audio.hook();
        say(`Hooked ${h.name.split(' ')[0]} · +${SCORE.hooked} — reel in gently`);
      }
    }
  }
  // Cable fully in with a passenger = aboard.
  if (heli.carrying && !heli.aboard && heli.cable < 1.2) {
    heli.aboard = true; heli.carrying.state = 'aboard';
    audio.hook(); say(`${heli.carrying.name.split(' ')[0]} is aboard. Head ${padCompass()} to the pad ring.`);
  }
  // A passenger dangling into a wall is a bad day: nudge, warn, damage.
  if (heli.carrying && !heli.aboard) {
    const hook = hookPos(heli, time);
    if (hook.y < terrainHeight(hook.x, hook.z) + 0.5 && heli.cable > 8) {
      heli.damage += dt * 6;
      if (Math.random() < dt * 0.7) { audio.warn(); say('Passenger is scraping the canyon — climb!'); }
    }
  }
}

function drawOverlays() {
  if (state === 'playing') return;
  ctx.fillStyle = 'rgba(4,7,20,0.55)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  if (state === 'title') {
    ctx.fillStyle = '#ffd65a'; ctx.font = '800 15px system-ui, sans-serif';
    ctx.fillText('SEARCH · WINCH · DELIVER', W / 2, H * 0.16);
    ctx.fillStyle = '#ffffff'; ctx.font = '900 58px system-ui, sans-serif';
    ctx.fillText('NIGHT CANYON RESCUE', W / 2, H * 0.16 + 62);
    ctx.font = '500 17px system-ui, sans-serif'; ctx.fillStyle = '#c9d8f5';
    ctx.fillText('Three hikers are stranded in a moonlit canyon. Find each flare with your', W / 2, H * 0.16 + 98);
    ctx.fillText('searchlight, winch them up through the gusts, and set them down gently', W / 2, H * 0.16 + 122);
    ctx.fillText('inside the lit pad ring — before the fuel gauge tells its own story.', W / 2, H * 0.16 + 146);
    ctx.font = '600 14.5px system-ui, sans-serif';
    KEYS_HELP.forEach(([k, what], i) => {
      const x = W / 2 + (i % 2 ? 30 : -330), y = H * 0.42 + Math.floor(i / 2) * 27;
      ctx.textAlign = 'left'; ctx.fillStyle = '#ffd65a'; ctx.fillText(k, x, y);
      ctx.fillStyle = '#dbe7ff'; ctx.fillText(what, x + 128, y);
    });
    ctx.textAlign = 'center';
  } else if (state === 'paused') {
    ctx.fillStyle = '#ffffff'; ctx.font = '900 44px system-ui, sans-serif';
    ctx.fillText('PAUSED', W / 2, H * 0.42);
    ctx.font = '500 16px system-ui, sans-serif'; ctx.fillStyle = '#c9d8f5';
    ctx.fillText('Press P or the PAUSE button to keep flying.', W / 2, H * 0.42 + 38);
    return;
  } else {
    ctx.fillStyle = state === 'complete' ? '#7dffb0' : '#ff8a7a';
    ctx.font = '900 48px system-ui, sans-serif';
    ctx.fillText(state === 'complete' ? 'ALL THREE HOME SAFE' : 'HELICOPTER DOWN', W / 2, H * 0.3);
    ctx.fillStyle = '#ffffff'; ctx.font = '800 30px system-ui, sans-serif';
    ctx.fillText(`Score ${score.toLocaleString('en-US')}`, W / 2, H * 0.3 + 56);
    ctx.font = '500 16.5px system-ui, sans-serif'; ctx.fillStyle = '#c9d8f5';
    const mm = String(Math.floor(time / 60)).padStart(2, '0'), ss = String(Math.floor(time % 60)).padStart(2, '0');
    ctx.fillText(`Rescued ${delivered}/${hikers.length} · sortie time ${mm}:${ss} · fuel left ${Math.round(heli.fuel)}%`
      + (bestTouchdown !== null ? ` · softest touchdown ${bestTouchdown.toFixed(1)} m/s` : ''), W / 2, H * 0.3 + 92);
    ctx.fillText(state === 'complete'
      ? 'The canyon goes quiet. Somewhere below, a river keeps the moon.'
      : 'The canyon keeps its secrets tonight. The flares are still burning.', W / 2, H * 0.3 + 122);
  }
  // Start / fly-again button.
  const bx = W / 2 - 130, by = H * 0.68;
  ctx.beginPath(); ctx.roundRect(bx, by, 260, 56, 14);
  ctx.fillStyle = '#ffb52e'; ctx.fill();
  ctx.strokeStyle = '#ffd65a'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = '#241a04'; ctx.font = '900 20px system-ui, sans-serif';
  ctx.fillText(state === 'title' ? '▶  START RESCUE' : '↻  FLY AGAIN', W / 2, by + 36);
  ctx.fillStyle = 'rgba(201,216,245,0.85)'; ctx.font = '500 13px system-ui, sans-serif';
  ctx.fillText('or press Enter', W / 2, by + 82);
}

// Deterministic staged scenes for screenshots (?shot=1..4): the real
// renderer and HUD, parked at four honest moments of a sortie.
function stageShot(n) {
  reset(false);
  const place = (z, alt, opts = {}) => {
    heli.z = z; heli.x = centreX(z) + (opts.dx || 0); heli.y = alt;
    heli.yaw = opts.yaw || 0; heli.vz = opts.speed ?? 16; heli.vx = 0; heli.vy = opts.vy ?? 0;
    heli.pitch = opts.pitch ?? 0.14; heli.roll = opts.roll ?? 0;
    heli.collective = opts.collective ?? 0.58; heli.fuel = opts.fuel ?? 76;
    heli.cable = opts.cable ?? 0;
  };
  // Aim the searchlight pool exactly at a world point (inverse of
  // searchlightSpot), so staged shots put the beam where they claim.
  const aimSpotAt = (x, z) => {
    const relX = x - heli.x, relZ = z - heli.z;
    const fwd = relX * Math.sin(heli.yaw) + relZ * Math.cos(heli.yaw);
    const lat = relX * Math.cos(heli.yaw) - relZ * Math.sin(heli.yaw);
    input.mouseX = Math.max(0.05, Math.min(0.95, 0.5 + lat / 130));
    input.mouseY = Math.max(0.05, Math.min(0.95, 1 - (fwd - 26) / 130));
  };
  if (n === '1') {          // cover: beam pool on Cici's flare, pad ring ahead
    // Low and offset east of her, nose swung north-west: Cici sits
    // clear of the fuselage at lower-left with the pool on her flare,
    // and the pad ring reads whole ahead-right, clear of the rotor hub.
    place(730, 28, { dx: 25, yaw: -0.65, speed: 15, roll: -0.1 });
    hikers[0].state = 'delivered'; hikers[1].state = 'delivered'; delivered = 2;
    hikers[2].state = 'spotted'; score = 2840; time = 197;
    aimSpotAt(hikers[2].x, hikers[2].z);
    say('Cici — spotted in the beam · +150', 99);
  } else if (n === '2') {   // winch: Ana on the cable over the river bend
    const ana = hikers[0];
    place(ana.z - 6, ana.y + 31, { dx: ana.x - centreX(ana.z) + 4, speed: 2, pitch: 0.02, cable: 15, fuel: 88 });
    ana.state = 'hooked'; heli.carrying = ana; score = 400; time = 74;
    input.mouseX = 0.5; input.mouseY = 0.72;
    say('Hooked Ana · +250 — reel in gently', 99);
  } else if (n === '3') {   // fast low run down the canyon, gusting
    place(452, 47, { speed: 34, pitch: 0.3, roll: 0.16, collective: 0.66, fuel: 63 });
    hikers[0].state = 'delivered'; delivered = 1; score = 1490; time = 128;
    input.mouseX = 0.62; input.mouseY = 0.5;
    heli.wind = { x: 7, z: -11, gust: 9 };
  } else {                  // final approach: passenger aboard, ring ahead
    // Low on final, nose swung a touch north-west of the pad: the
    // whole ring sits ahead-right of the airframe, clear of the rotor
    // hub — not large at frame-left, not hidden behind the fuselage.
    place(PAD.z - 210, 28, { dx: PAD.x + 25 - centreX(PAD.z - 210), yaw: -0.45, speed: 11, pitch: 0.06, vy: -0.9, collective: 0.5, fuel: 41 });
    hikers[0].state = 'delivered'; hikers[1].state = 'delivered'; delivered = 2;
    hikers[2].state = 'aboard'; heli.carrying = hikers[2]; heli.aboard = true;
    score = 3560; time = 264;
    input.mouseX = 0.55; input.mouseY = 0.3;
    say('Cici is aboard. Head north to the pad ring.', 99);
  }
  if (!heli.wind.gust) heli.wind = { x: 3.4, z: -5.2, gust: 3.1 };
  lastMouse = { x: input.mouseX, y: input.mouseY, at: 1e9 };
}

reset(true);
if (shot) stageShot(shot);

let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const t = now / 1000;

  for (const k of input.pressed) {
    if (k === 'l' && state === 'playing') lightOn = !lightOn;
    if (k === 'c' && state === 'playing') camMode = camMode === 'chase' ? 'cockpit' : 'chase';
    if (k === 'p') togglePause();
    if (k === 'm') audio.setMuted(!audio.muted);
    if (k === 'enter' && state !== 'playing' && state !== 'paused') { audio.unlock(); reset(false); }
  }
  input.pressed.clear();

  let spot = null;
  if (state === 'playing' && !shot) {
    time += dt;
    const controls = readControls(input);
    controls.winchHeld = controls.winchHeld || virtualWinch;
    const events = [];
    stepHeli(heli, controls, dt, time, events);
    handleEvents(events);
    spot = searchlightSpot(time);
    missionLogic(spot, dt);
    audio.update(heli.rotor, heli.collective, speedOf(heli));
  } else if (shot) {
    spot = searchlightSpot(t);
    if (shot === '3') heli.wind = { x: 7, z: -11, gust: 9 };
  } else if (state === 'title') {
    // Slow cinematic drift behind the title.
    heli.z = 120 + Math.sin(t * 0.05) * 60;
    heli.x = centreX(heli.z);
    heli.y = 72 + Math.sin(t * 0.3) * 4;
    heli.pitch = 0.16; heli.roll = Math.sin(t * 0.22) * 0.1;
    spot = searchlightSpot(t);
  }

  const cam = makeCamera(heli, camMode);
  drawSky(ctx, W, H, cam, t);
  drawTerrain(ctx, W, H, cam, heli, t);
  drawPad(ctx, W, H, cam, t);
  for (const h of hikers) drawHiker(ctx, W, H, cam, h, t);
  drawHelicopter(ctx, W, H, cam, heli, t, camMode);
  drawSearchlight(ctx, W, H, cam, heli, spot, t);
  if (state !== 'title') {
    drawHud(ctx, W, H, {
      heli, hikers, score, time, objective: objective(), message,
      lightOn, delivered, total: hikers.length, t, camMode,
      paused: state === 'paused', winchHeld: virtualWinch || input.keys.has(' '),
    });
  }
  drawOverlays();
}
requestAnimationFrame(frame);
