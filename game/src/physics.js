// Helicopter flight model: collective + cyclic + pedals, rotor spool,
// ground effect, vortex-ring state, canyon wind, fuel burn, winch.
// Deliberately readable — every force that moves the aircraft is named.

import { HELI, WORLD } from './config.js';
import { terrainHeight, windAt, PAD } from './world.js';

export function makeHeli() {
  return {
    x: 0, y: WORLD.startAlt, z: WORLD.startZ,
    vx: 0, vy: 0, vz: 14,
    yaw: 0, pitch: 0, roll: 0,          // yaw 0 = north (+z)
    collective: HELI.hoverCollective,
    rotor: 1,                            // 0..1 spool
    fuel: HELI.fuelCapacity,
    cable: 0, cableTarget: 0,            // winch length now / commanded
    carrying: null,                      // hiker object on the hook / aboard
    aboard: false,
    landed: false, damage: 0,
    vortex: false, groundEffect: false,
    wind: { x: 0, z: 0, gust: 0 },
    touchdownSink: 0,
  };
}

export function speedOf(h) { return Math.hypot(h.vx, h.vz); }
export function headingDeg(h) { return ((h.yaw * 180 / Math.PI) % 360 + 360) % 360; }
export function aglOf(h) { return h.y - terrainHeight(h.x, h.z); }

// input: {pitch, roll, yaw, collectiveDelta, winchHeld} each -1..1 / bool
// events: array the caller drains for score / sound / messages.
export function stepHeli(h, input, dt, t, events) {
  // --- controls -------------------------------------------------------
  h.collective = clamp(h.collective + input.collectiveDelta * dt * 0.55, 0, 1);
  h.yaw += input.yaw * HELI.yawRate * dt * (0.55 + 0.45 * h.rotor);
  const targetPitch = input.pitch * 0.42 + speedOf(h) * 0.0022;
  const targetRoll = -input.roll * 0.46;
  h.pitch += (targetPitch - h.pitch) * Math.min(1, dt * 3.2);
  h.roll += (targetRoll - h.roll) * Math.min(1, dt * 3.6);

  // Rotor spools toward what the collective demands; a starved rotor
  // (fuel empty) winds down and takes lift with it.
  const rotorTarget = h.fuel > 0 ? 0.72 + h.collective * 0.34 : 0;
  h.rotor += (rotorTarget - h.rotor) * Math.min(1, dt * (h.fuel > 0 ? 1.4 : 0.25));

  // --- forces ---------------------------------------------------------
  const agl = aglOf(h);
  h.groundEffect = agl < HELI.groundEffectHeight && !h.landed;
  const thinAir = h.y > WORLD.ceiling ? Math.max(0.55, 1 - (h.y - WORLD.ceiling) / 160) : 1;
  let lift = h.collective * HELI.liftAccel * h.rotor * thinAir;
  if (h.groundEffect) lift *= 1 + (1 - agl / HELI.groundEffectHeight) * 0.16;

  // Vortex ring: sinking fast with little forward speed, the rotor
  // churns its own downwash and lift collapses until you fly out of it.
  h.vortex = h.vy < -HELI.vortexSinkRate && speedOf(h) < HELI.vortexSpeed && agl > 6;
  if (h.vortex) lift *= 0.62;

  const loadDrag = h.carrying && !h.aboard ? 0.94 : 1; // a body on the cable
  h.vy += (lift * loadDrag - WORLD.gravity) * dt;

  const fwdX = Math.sin(h.yaw), fwdZ = Math.cos(h.yaw);
  const rightX = Math.cos(h.yaw), rightZ = -Math.sin(h.yaw);
  const authority = h.rotor * (h.landed ? 0 : 1);
  h.vx += (fwdX * input.pitch + rightX * input.roll) * HELI.cyclicAccel * authority * dt;
  h.vz += (fwdZ * input.pitch + rightZ * input.roll) * HELI.cyclicAccel * authority * dt;

  // Weathervane + pendulum: a loaded cable swings and tugs the fuselage.
  if (h.carrying && !h.aboard && h.cable > 4) {
    h.vx += Math.sin(t * 1.7) * dt * 1.5;
    h.vz += Math.cos(t * 1.35) * dt * 1.5;
  }

  // Wind pushes the airframe; gusts near the walls shove hardest.
  h.wind = windAt(h.x, h.z, t);
  const windGrip = h.landed ? 0 : 0.05;
  h.vx += (h.wind.x - h.vx) * windGrip * dt * 2.2;
  h.vz += (h.wind.z - h.vz) * windGrip * dt * 2.2;

  // Drag, with a soft wall at max speed.
  const sp = speedOf(h);
  const dragK = HELI.drag * (0.4 + sp / HELI.maxSpeed);
  h.vx -= h.vx * dragK * dt;
  h.vz -= h.vz * dragK * dt;
  h.vy -= h.vy * 0.5 * dt;
  if (h.vy > 15) h.vy -= (h.vy - 15) * 1.6 * dt; // rotor climb ceiling

  // --- integrate ------------------------------------------------------
  if (!h.landed) {
    h.x += h.vx * dt; h.y += h.vy * dt; h.z += h.vz * dt;
  } else {
    h.vx *= Math.max(0, 1 - dt * 4); h.vz *= Math.max(0, 1 - dt * 4); h.vy = 0;
    if (h.collective > HELI.hoverCollective + 0.14 && h.rotor > 0.8) {
      h.landed = false; h.vy = 1.2;
      events.push({ type: 'liftoff' });
    }
  }
  h.z = Math.max(-30, Math.min(WORLD.canyonLength + 30, h.z));

  // --- ground / wall contact ------------------------------------------
  const ground = terrainHeight(h.x, h.z);
  const skid = 2.1;
  if (h.y < ground + skid) {
    const sink = -h.vy;
    const lateral = speedOf(h);
    const onPad = Math.hypot(h.x - PAD.x, h.z - PAD.z) < PAD.radius;
    if (!h.landed) {
      h.touchdownSink = sink;
      if (sink > HELI.crashTouchdown || lateral > 26) {
        events.push({ type: 'crash', sink, lateral });
      } else {
        if (sink > HELI.hardTouchdown) { h.damage += 34; events.push({ type: 'hard-landing', sink }); }
        else events.push({ type: 'touchdown', sink, lateral, onPad,
          inRing: Math.hypot(h.x - PAD.x, h.z - PAD.z) < PAD.radius * 0.55 });
      }
    }
    h.y = ground + skid;
    if (h.vy < 0) h.vy = 0;
    h.landed = true;
  } else if (agl > skid + 1.5) {
    h.landed = false;
  }

  // --- fuel & winch -----------------------------------------------------
  if (h.rotor > 0.15) {
    const burn = HELI.fuelBurnBase + h.collective * HELI.fuelBurnLoad
      + (h.carrying && !h.aboard ? 0.35 : 0);
    h.fuel = Math.max(0, h.fuel - burn * dt);
    if (h.fuel === 0 && !h.fuelWarned) { h.fuelWarned = true; events.push({ type: 'fuel-empty' }); }
  }
  if (h.landed && Math.hypot(h.x - PAD.x, h.z - PAD.z) < PAD.radius && h.fuel < 100) {
    h.fuel = Math.min(100, h.fuel + dt * 14); // pad crew refuels you
    if (h.fuel >= 100 && !h.refuelled) { h.refuelled = true; events.push({ type: 'refuelled' }); }
  } else if (!h.landed) h.refuelled = false;

  h.cableTarget = input.winchHeld && !h.landed ? HELI.cableMax : 0;
  const cableStep = HELI.cableRate * dt * (h.carrying && !h.aboard ? 0.72 : 1);
  if (h.cable < h.cableTarget) h.cable = Math.min(h.cableTarget, h.cable + cableStep);
  else if (h.cable > h.cableTarget) h.cable = Math.max(h.cableTarget, h.cable - cableStep);
  return h;
}

// World position of the winch hook, swinging gently under the belly.
export function hookPos(h, t) {
  const sway = Math.min(6, h.cable * 0.09);
  return {
    x: h.x + Math.sin(t * 1.7) * sway - h.vx * h.cable * 0.012,
    y: h.y - 1.6 - h.cable,
    z: h.z + Math.cos(t * 1.35) * sway - h.vz * h.cable * 0.012,
  };
}

export function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
