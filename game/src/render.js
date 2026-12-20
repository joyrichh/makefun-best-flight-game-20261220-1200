// Renderer: a hand-rolled perspective painter over a real 3D canyon.
// Sky and moon first, then terrain quads far-to-near with night fog,
// river, pad, hikers, the searchlight cone, and the helicopter itself
// drawn as a lit rescue airframe in the chase view.

import { centreX, halfWidth, riverOffset, terrainHeight, terrainColour, hashNoise, PAD } from './world.js';
import { hookPos } from './physics.js';

export function makeCamera(heli, mode) {
  const back = mode === 'cockpit' ? 7 : (heli.cable > 2 ? 43 : 31);
  const up = mode === 'cockpit' ? 4.5 : 8.5;
  const fx = Math.sin(heli.yaw), fz = Math.cos(heli.yaw);
  const pos = { x: heli.x - fx * back, y: heli.y + up, z: heli.z - fz * back };
  // Look slightly down the canyon so the pad / hiker ahead stays in frame.
  const lookDrop = heli.cable > 2 ? Math.min(27, 6 + heli.cable * 0.95) : 1.5;
  const look = { x: heli.x + fx * 52, y: heli.y - lookDrop, z: heli.z + fz * 52 };
  let fwd = norm(sub(look, pos));
  const right = norm(cross({ x: 0, y: 1, z: 0 }, fwd));
  const upv = cross(fwd, right);
  return { pos, fwd, right, up: upv, yaw: heli.yaw };
}

const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const cross = (a, b) => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
const norm = (a) => { const l = Math.hypot(a.x, a.y, a.z) || 1; return { x: a.x / l, y: a.y / l, z: a.z / l }; };
const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;

// Project a world point; null when behind the camera.
export function project(cam, p, W, H) {
  const rel = sub(p, cam.pos);
  const cz = dot(rel, cam.fwd);
  if (cz < 2.5) return null;
  const f = H * 1.02;
  return {
    x: W / 2 + (dot(rel, cam.right) / cz) * f,
    y: H * 0.52 - (dot(rel, cam.up) / cz) * f,
    z: cz, scale: f / cz,
  };
}

function fogMix(rgb, dist) {
  const k = Math.max(0, Math.min(0.82, (dist - 90) / 620));
  const fog = [13, 18, 42];
  return `rgb(${rgb.map((v, i) => Math.round(v * (1 - k) + fog[i] * k)).join(',')})`;
}

export function drawSky(ctx, W, H, cam, t) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#05081c'); g.addColorStop(0.45, '#0d1638');
  g.addColorStop(0.72, '#1d2a52'); g.addColorStop(1, '#2c3358');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // Stars, parallaxed by heading.
  for (let i = 0; i < 260; i++) {
    const sx = ((hashNoise(i, 7) * 1.6 - cam.yaw * 0.14) % 1 + 1) % 1 * W;
    const sy = hashNoise(i, 13) * H * 0.55;
    const tw = 0.45 + 0.55 * Math.abs(Math.sin(t * 0.8 + i));
    ctx.fillStyle = `rgba(220,232,255,${(0.25 + hashNoise(i, 3) * 0.7) * tw})`;
    const s = hashNoise(i, 5) > 0.92 ? 2.2 : 1.2;
    ctx.fillRect(sx, sy, s, s);
  }
  // Moon with halo and maria, drifting against the heading.
  const mx = W * (0.665 - Math.sin(cam.yaw) * 0.22), my = H * 0.135, mr = H * 0.055;
  const halo = ctx.createRadialGradient(mx, my, mr * 0.4, mx, my, mr * 5.2);
  halo.addColorStop(0, 'rgba(210,226,255,0.5)'); halo.addColorStop(1, 'rgba(210,226,255,0)');
  ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(mx, my, mr * 5.2, 0, 7); ctx.fill();
  ctx.fillStyle = '#e9eef7'; ctx.beginPath(); ctx.arc(mx, my, mr, 0, 7); ctx.fill();
  ctx.fillStyle = 'rgba(160,172,196,0.55)';
  for (const [dx, dy, r] of [[-0.3, -0.15, 0.24], [0.25, 0.3, 0.18], [0.4, -0.35, 0.13], [-0.05, 0.45, 0.12]]) {
    ctx.beginPath(); ctx.arc(mx + dx * mr, my + dy * mr, r * mr, 0, 7); ctx.fill();
  }
  // Distant mesa silhouettes on the horizon.
  ctx.fillStyle = 'rgba(24,30,58,0.9)';
  ctx.beginPath(); ctx.moveTo(0, H * 0.52);
  for (let i = 0; i <= 24; i++) {
    const x = (i / 24) * W;
    const hgt = 0.36 + 0.13 * hashNoise(Math.floor(i / 3) + Math.floor(cam.yaw * 4), 21);
    ctx.lineTo(x, H * (0.52 - Math.max(0, hgt - 0.36)));
    ctx.lineTo(x + W / 48, H * (0.52 - Math.max(0, hgt - 0.36)));
  }
  ctx.lineTo(W, H * 0.52); ctx.closePath(); ctx.fill();
  // Thin cloud wisps crossing the moon.
  ctx.fillStyle = 'rgba(150,168,214,0.13)';
  for (let i = 0; i < 5; i++) {
    const cx = ((hashNoise(i, 31) + t * 0.0022 * (i + 1)) % 1.2) * W - W * 0.1;
    const cy = H * (0.1 + hashNoise(i, 37) * 0.3);
    ctx.beginPath(); ctx.ellipse(cx, cy, W * 0.16, H * 0.016, 0, 0, 7); ctx.fill();
  }
}

const X_OFFSETS = [-210, -165, -128, -100, -80, -64, -51, -40, -30, -20, -11, -4, 4, 11, 20, 30, 40, 51, 64, 80, 100, 128, 165, 210];

export function drawTerrain(ctx, W, H, cam, heli, t) {
  const quads = [];
  const zStart = Math.floor((heli.z - 90) / 15) * 15;
  for (let row = 0; row < 40; row++) {
    const z0 = zStart + row * 15, z1 = z0 + 15;
    const c0 = centreX(z0), c1 = centreX(z1);
    for (let i = 0; i < X_OFFSETS.length - 1; i++) {
      const pts = [
        { x: c0 + X_OFFSETS[i], z: z0 }, { x: c0 + X_OFFSETS[i + 1], z: z0 },
        { x: c1 + X_OFFSETS[i + 1], z: z1 }, { x: c1 + X_OFFSETS[i], z: z1 },
      ].map((p) => ({ ...p, y: terrainHeight(p.x, p.z) }));
      const proj = pts.map((p) => project(cam, p, W, H));
      if (proj.some((p) => !p)) continue;
      const midH = pts.reduce((s, p) => s + p.y, 0) / 4;
      const slope = (pts[1].y - pts[0].y) / Math.max(1, X_OFFSETS[i + 1] - X_OFFSETS[i]);
      const dist = proj.reduce((s, p) => s + p.z, 0) / 4;
      quads.push({ proj, dist, colour: terrainColour((pts[0].x + pts[2].x) / 2, (z0 + z1) / 2, midH, slope), midH });
    }
  }
  quads.sort((a, b) => b.dist - a.dist);
  for (const q of quads) {
    ctx.beginPath();
    q.proj.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
    ctx.closePath();
    ctx.fillStyle = fogMix(q.colour, q.dist);
    ctx.fill();
    if (q.midH > 100) { ctx.strokeStyle = 'rgba(190,205,240,0.20)'; ctx.lineWidth = 1; ctx.stroke(); }
  }
  drawRiver(ctx, W, H, cam, heli, t);
}

function drawRiver(ctx, W, H, cam, heli, t) {
  const zStart = Math.floor((heli.z - 90) / 15) * 15;
  for (let row = 39; row >= 0; row--) {
    const z0 = zStart + row * 15, z1 = z0 + 15;
    const pts = [z0, z1].flatMap((z) => {
      const c = centreX(z) + riverOffset(z);
      return [{ x: c - 5.5, z }, { x: c + 5.5, z }];
    }).map((p) => ({ ...p, y: terrainHeight(p.x, p.z) + 0.35 }));
    const order = [pts[0], pts[1], pts[3], pts[2]];
    const proj = order.map((p) => project(cam, p, W, H));
    if (proj.some((p) => !p)) continue;
    const glint = 0.5 + 0.5 * Math.sin(t * 2.4 + z0 * 0.14);
    ctx.beginPath();
    proj.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
    ctx.closePath();
    ctx.fillStyle = `rgba(${26 + glint * 38},${64 + glint * 52},${112 + glint * 56},0.78)`;
    ctx.fill();
  }
}

export function drawPad(ctx, W, H, cam, t) {
  const ring = (r, style, width) => {
    ctx.beginPath();
    for (let i = 0; i <= 40; i++) {
      const a = (i / 40) * Math.PI * 2;
      const p = project(cam, { x: PAD.x + Math.cos(a) * r, y: PAD.y + 0.4, z: PAD.z + Math.sin(a) * r }, W, H);
      if (!p) return;
      i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y);
    }
    ctx.closePath(); ctx.strokeStyle = style; ctx.lineWidth = width; ctx.stroke();
  };
  // Apron disc.
  ctx.beginPath();
  for (let i = 0; i <= 40; i++) {
    const a = (i / 40) * Math.PI * 2;
    const p = project(cam, { x: PAD.x + Math.cos(a) * PAD.radius, y: PAD.y + 0.3, z: PAD.z + Math.sin(a) * PAD.radius }, W, H);
    if (!p) return;
    i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y);
  }
  ctx.closePath(); ctx.fillStyle = 'rgba(72,82,104,0.97)'; ctx.fill();
  const pulse = 0.65 + 0.35 * Math.sin(t * 3.2);
  ring(PAD.radius, `rgba(255,214,90,${pulse})`, 3.5);          // target ring
  ring(PAD.radius * 0.55, 'rgba(120,255,190,0.9)', 2.5);      // gentle zone
  ring(PAD.radius * 0.2, 'rgba(255,255,255,0.75)', 2);
  // Painted H.
  const Hpts = [[-6, -8], [-6, 8], [6, -8], [6, 8], [-6, 0], [6, 0]];
  const hp = Hpts.map(([dx, dz]) => project(cam, { x: PAD.x + dx, y: PAD.y + 0.5, z: PAD.z + dz }, W, H));
  if (hp.every(Boolean)) {
    ctx.strokeStyle = 'rgba(240,246,255,0.92)'; ctx.lineWidth = Math.max(2, hp[0].scale * 1.4); ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(hp[0].x, hp[0].y); ctx.lineTo(hp[1].x, hp[1].y);
    ctx.moveTo(hp[2].x, hp[2].y); ctx.lineTo(hp[3].x, hp[3].y);
    ctx.moveTo(hp[4].x, hp[4].y); ctx.lineTo(hp[5].x, hp[5].y);
    ctx.stroke();
  }
  // Edge lights + windsock.
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + t * 0.0;
    const p = project(cam, { x: PAD.x + Math.cos(a) * (PAD.radius + 2), y: PAD.y + 1, z: PAD.z + Math.sin(a) * (PAD.radius + 2) }, W, H);
    if (!p) continue;
    const on = Math.sin(t * 4 - i * 0.9) > -0.2;
    ctx.fillStyle = on ? '#ffd65a' : 'rgba(255,214,90,0.25)';
    ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(1.6, p.scale * 0.55), 0, 7); ctx.fill();
    if (on) { ctx.fillStyle = 'rgba(255,214,90,0.16)'; ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(4, p.scale * 1.8), 0, 7); ctx.fill(); }
  }
  const sockBase = project(cam, { x: PAD.x + PAD.radius + 7, y: PAD.y, z: PAD.z - 8 }, W, H);
  const sockTop = project(cam, { x: PAD.x + PAD.radius + 7, y: PAD.y + 11, z: PAD.z - 8 }, W, H);
  if (sockBase && sockTop) {
    ctx.strokeStyle = '#cfd8ea'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(sockBase.x, sockBase.y); ctx.lineTo(sockTop.x, sockTop.y); ctx.stroke();
    const flap = Math.sin(t * 6) * sockTop.scale * 0.7;
    ctx.fillStyle = '#ff7a3c';
    ctx.beginPath();
    ctx.moveTo(sockTop.x, sockTop.y);
    ctx.lineTo(sockTop.x + sockTop.scale * 5.2, sockTop.y + sockTop.scale * 0.8 + flap);
    ctx.lineTo(sockTop.x, sockTop.y + sockTop.scale * 1.7);
    ctx.closePath(); ctx.fill();
  }
}

export function drawHiker(ctx, W, H, cam, hiker, t) {
  if (hiker.state === 'aboard' || hiker.state === 'delivered') return;
  const base = project(cam, hiker, W, H);
  if (!base || base.z > 620) return;
  const s = Math.max(0.35, base.scale);
  // Flare glow — the thing you hunt for in the dark.
  const flick = 0.75 + 0.25 * Math.sin(t * 11 + hiker.wavePhase * 7);
  const glow = ctx.createRadialGradient(base.x, base.y, 1, base.x, base.y, s * 16 * flick);
  glow.addColorStop(0, hiker.flare); glow.addColorStop(0.25, 'rgba(255,140,60,0.5)'); glow.addColorStop(1, 'rgba(255,120,40,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(base.x, base.y, s * 16 * flick, 0, 7); ctx.fill();
  // Tent.
  ctx.fillStyle = '#2e5d50';
  ctx.beginPath();
  ctx.moveTo(base.x - s * 5.4, base.y); ctx.lineTo(base.x - s * 2.6, base.y - s * 3.4); ctx.lineTo(base.x + s * 0.2, base.y);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,190,90,0.85)';
  ctx.beginPath();
  ctx.moveTo(base.x - s * 3.4, base.y); ctx.lineTo(base.x - s * 2.6, base.y - s * 2.2); ctx.lineTo(base.x - s * 1.8, base.y);
  ctx.closePath(); ctx.fill();
  // Figure waving both arms.
  const wave = Math.sin(t * 5 + hiker.wavePhase) * s * 0.9;
  ctx.strokeStyle = '#f2e7d5'; ctx.lineWidth = Math.max(1.4, s * 0.55); ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(base.x + s * 2.4, base.y); ctx.lineTo(base.x + s * 2.4, base.y - s * 2.6);           // legs/body
  ctx.moveTo(base.x + s * 2.4, base.y - s * 2.2); ctx.lineTo(base.x + s * 1.2, base.y - s * 3.8 + wave);
  ctx.moveTo(base.x + s * 2.4, base.y - s * 2.2); ctx.lineTo(base.x + s * 3.6, base.y - s * 3.8 - wave);
  ctx.stroke();
  ctx.fillStyle = '#f2c79b';
  ctx.beginPath(); ctx.arc(base.x + s * 2.4, base.y - s * 3.2, Math.max(1.2, s * 0.62), 0, 7); ctx.fill();
  if (hiker.state === 'spotted' || hiker.state === 'hooked') {
    ctx.strokeStyle = 'rgba(120,255,190,0.9)'; ctx.lineWidth = 2;
    ctx.setLineDash([6, 5]); ctx.lineDashOffset = -t * 22;
    ctx.beginPath(); ctx.ellipse(base.x, base.y - s * 0.4, s * 8.5, s * 3.4, 0, 0, 7); ctx.stroke();
    ctx.setLineDash([]);
  }
}

// Searchlight: cone from the belly to a ground spot, additive glow.
export function drawSearchlight(ctx, W, H, cam, heli, spot, t) {
  if (!spot) return;
  const belly = project(cam, { x: heli.x, y: heli.y - 1.8, z: heli.z }, W, H);
  const centre = project(cam, spot, W, H);
  if (!belly || !centre) return;
  const r = Math.max(14, centre.scale * 15);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const cone = ctx.createLinearGradient(belly.x, belly.y, centre.x, centre.y);
  cone.addColorStop(0, 'rgba(255,246,200,0.46)');
  cone.addColorStop(1, 'rgba(255,240,180,0.05)');
  ctx.fillStyle = cone;
  ctx.beginPath();
  ctx.moveTo(belly.x, belly.y);
  ctx.lineTo(centre.x - r, centre.y + r * 0.24);
  ctx.quadraticCurveTo(centre.x, centre.y + r * 0.62, centre.x + r, centre.y + r * 0.24);
  ctx.closePath(); ctx.fill();
  const pool = ctx.createRadialGradient(centre.x, centre.y, 1, centre.x, centre.y, r);
  pool.addColorStop(0, 'rgba(255,250,215,0.75)');
  pool.addColorStop(0.55, 'rgba(255,240,180,0.28)');
  pool.addColorStop(1, 'rgba(255,240,180,0)');
  ctx.fillStyle = pool;
  ctx.beginPath(); ctx.ellipse(centre.x, centre.y, r, r * 0.38, 0, 0, 7); ctx.fill();
  ctx.restore();
}

// The helicopter, drawn big in the chase view: rescue livery, lit
// cockpit, rotor blur, nav lights, winch arm and cable.
export function drawHelicopter(ctx, W, H, cam, heli, t, mode) {
  const p = project(cam, heli, W, H);
  if (!p) return;
  const s = mode === 'cockpit' ? p.scale * 2.6 : p.scale * 1.32;
  const u = Math.max(2.2, s); // one metre in px
  ctx.save();
  ctx.translate(p.x, p.y + (mode === 'cockpit' ? H * 0.34 : 0));
  ctx.rotate(heli.roll * 0.75);
  const pitchSquash = 1 - Math.abs(heli.pitch) * 0.25;
  ctx.scale(1.3, pitchSquash * 0.94);

  // Rotor blur disc + two blade flashes.
  ctx.fillStyle = 'rgba(200,214,240,0.13)';
  ctx.beginPath(); ctx.ellipse(0, -u * 3.55, u * 8.6, u * 1.05, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(225,235,255,0.5)'; ctx.lineWidth = Math.max(1.4, u * 0.16);
  const bladeA = t * 34 * heli.rotor;
  for (const off of [0, Math.PI / 2]) {
    const bx = Math.cos(bladeA + off) * u * 8.6, by = Math.sin(bladeA + off) * u * 1.05;
    ctx.beginPath(); ctx.moveTo(-bx, -u * 3.55 - by); ctx.lineTo(bx, -u * 3.55 + by); ctx.stroke();
  }
  // Mast + hub.
  ctx.strokeStyle = '#39415a'; ctx.lineWidth = u * 0.42;
  ctx.beginPath(); ctx.moveTo(0, -u * 2.2); ctx.lineTo(0, -u * 3.55); ctx.stroke();
  ctx.fillStyle = '#ffd65a'; ctx.beginPath(); ctx.arc(0, -u * 3.55, u * 0.42, 0, 7); ctx.fill();

  // Tail boom (away from viewer, foreshortened) + tail fin + tail rotor.
  ctx.strokeStyle = '#c33d2e'; ctx.lineWidth = u * 0.85; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(0, -u * 1.1); ctx.lineTo(u * 1.7, -u * 2.5); ctx.stroke();
  ctx.fillStyle = '#a93226';
  ctx.beginPath();
  ctx.moveTo(u * 1.7, -u * 2.5); ctx.lineTo(u * 2.5, -u * 4.1); ctx.lineTo(u * 3.0, -u * 2.2); ctx.lineTo(u * 2.2, -u * 1.7);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(230,238,255,0.65)'; ctx.lineWidth = Math.max(1.2, u * 0.14);
  const ta = t * 55 * heli.rotor;
  ctx.beginPath();
  ctx.moveTo(u * 2.35 + Math.cos(ta) * u * 1.15, -u * 2.9 + Math.sin(ta) * u * 1.15);
  ctx.lineTo(u * 2.35 - Math.cos(ta) * u * 1.15, -u * 2.9 - Math.sin(ta) * u * 1.15);
  ctx.stroke();

  // Fuselage: rounded rescue body, white over red with a gold cheatline.
  const body = ctx.createLinearGradient(0, -u * 2.6, 0, u * 1.9);
  body.addColorStop(0, '#f4f6fb'); body.addColorStop(0.52, '#e8ecf4');
  body.addColorStop(0.56, '#d8432f'); body.addColorStop(1, '#9c2b1f');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(-u * 2.9, u * 0.7);
  ctx.quadraticCurveTo(-u * 3.3, -u * 1.7, -u * 1.5, -u * 2.35);
  ctx.quadraticCurveTo(0, -u * 2.85, u * 1.6, -u * 2.3);
  ctx.quadraticCurveTo(u * 3.2, -u * 1.5, u * 2.95, u * 0.55);
  ctx.quadraticCurveTo(u * 2.6, u * 1.75, u * 0.9, u * 1.95);
  ctx.lineTo(-u * 1.1, u * 1.95);
  ctx.quadraticCurveTo(-u * 2.7, u * 1.7, -u * 2.9, u * 0.7);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(20,26,44,0.55)'; ctx.lineWidth = Math.max(1, u * 0.09); ctx.stroke();
  // Gold cheatline + RESCUE titles.
  ctx.fillStyle = '#ffb52e'; ctx.fillRect(-u * 2.98, -u * 0.28, u * 6.0, u * 0.3);
  ctx.fillStyle = '#7e1f14';
  ctx.font = `800 ${Math.max(7, u * 0.78)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText('RESCUE', 0, u * 1.28);

  // Lit cockpit glass with instrument glow + pilot silhouette.
  const glass = ctx.createLinearGradient(-u * 2, -u * 2.2, u * 2, -u * 0.2);
  glass.addColorStop(0, 'rgba(140,220,255,0.95)');
  glass.addColorStop(0.55, 'rgba(46,110,160,0.95)');
  glass.addColorStop(1, 'rgba(20,50,86,0.97)');
  ctx.fillStyle = glass;
  ctx.beginPath();
  ctx.moveTo(-u * 2.05, -u * 0.35);
  ctx.quadraticCurveTo(-u * 2.25, -u * 1.95, -u * 1.05, -u * 2.2);
  ctx.lineTo(u * 1.05, -u * 2.2);
  ctx.quadraticCurveTo(u * 2.25, -u * 1.95, u * 2.05, -u * 0.35);
  ctx.quadraticCurveTo(0, u * 0.12, -u * 2.05, -u * 0.35);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(12,20,38,0.8)'; ctx.lineWidth = Math.max(1.2, u * 0.13); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, -u * 2.2); ctx.lineTo(0, -u * 0.18); ctx.stroke();
  // Instrument panel glow dots inside the glass.
  for (let i = 0; i < 7; i++) {
    ctx.fillStyle = ['#7dffb0', '#ffd65a', '#6fd2ff'][i % 3];
    ctx.beginPath();
    ctx.arc(-u * 1.35 + i * u * 0.45, -u * 0.52 - (i % 2) * u * 0.16, Math.max(1.1, u * 0.11), 0, 7);
    ctx.fill();
  }
  for (const seatX of heli.carrying && heli.aboard ? [-0.85, 0.85] : [-0.85]) {
    ctx.fillStyle = 'rgba(12,20,38,0.92)';
    ctx.beginPath(); ctx.roundRect((seatX - 0.42) * u, -u * 1.95, u * 0.84, u * 1.25, u * 0.3); ctx.fill();
    ctx.fillStyle = '#f2c79b';
    ctx.beginPath(); ctx.arc(seatX * u, -u * 1.52, u * 0.3, 0, 7); ctx.fill();
    ctx.fillStyle = '#ffd65a';
    ctx.beginPath(); ctx.arc(seatX * u, -u * 1.6, u * 0.33, Math.PI, 0); ctx.fill();
  }

  // Engine deck + exhaust shimmer.
  ctx.fillStyle = '#39415a';
  ctx.beginPath(); ctx.ellipse(0, -u * 2.5, u * 1.5, u * 0.42, 0, 0, 7); ctx.fill();
  ctx.fillStyle = 'rgba(190,205,235,0.20)';
  ctx.beginPath(); ctx.ellipse(u * 2.1, -u * 2.55, u * 0.9, u * 0.3, -0.3, 0, 7); ctx.fill();

  // Skids.
  ctx.strokeStyle = '#2b3249'; ctx.lineWidth = u * 0.3; ctx.lineCap = 'round';
  for (const sx of [-1.85, 1.85]) {
    ctx.beginPath(); ctx.moveTo(sx * u, u * 1.8); ctx.lineTo(sx * u, u * 2.75); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(sx * u - u * 1.5, u * 2.85); ctx.lineTo(sx * u + u * 1.5, u * 2.85); ctx.stroke();
  }
  // Nav lights: red port, green starboard, white strobe on the tail.
  const strobe = (t * 1.4) % 1 < 0.07;
  for (const [lx, colour, r] of [[-3.05, '#ff4444', 0.3], [3.05, '#3dff7a', 0.3], [2.35, strobe ? '#ffffff' : 'rgba(255,255,255,0.25)', 0.34]]) {
    ctx.fillStyle = colour;
    ctx.beginPath(); ctx.arc(lx * u, (lx === 2.35 ? -4.05 : 0.35) * u, Math.max(1.6, u * r), 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.beginPath(); ctx.arc(lx * u, (lx === 2.35 ? -4.05 : 0.35) * u, Math.max(4, u * r * 2.6), 0, 7); ctx.fill();
  }
  // Searchlight housing under the nose.
  ctx.fillStyle = '#222a42';
  ctx.beginPath(); ctx.arc(0, u * 1.95, u * 0.52, 0, 7); ctx.fill();
  ctx.fillStyle = '#fff3c4';
  ctx.beginPath(); ctx.arc(0, u * 2.02, u * 0.36, 0, 7); ctx.fill();
  // Winch arm on the starboard side.
  ctx.strokeStyle = '#39415a'; ctx.lineWidth = u * 0.26;
  ctx.beginPath(); ctx.moveTo(u * 2.7, -u * 1.4); ctx.lineTo(u * 3.9, -u * 1.15); ctx.stroke();
  ctx.fillStyle = '#ffb52e'; ctx.beginPath(); ctx.arc(u * 3.9, -u * 1.15, u * 0.3, 0, 7); ctx.fill();
  ctx.restore();

  // Winch cable + hook (+ passenger) in world space.
  if (heli.cable > 0.4) {
    const arm = project(cam, { x: heli.x + Math.cos(heli.yaw) * 3.4, y: heli.y - 0.6, z: heli.z - Math.sin(heli.yaw) * 3.4 }, W, H);
    const hook = hookPos(heli, t);
    const hp = project(cam, hook, W, H);
    if (arm && hp) {
      ctx.strokeStyle = 'rgba(235,242,255,0.9)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(arm.x, arm.y); ctx.lineTo(hp.x, hp.y); ctx.stroke();
      ctx.fillStyle = '#ffb52e';
      ctx.beginPath(); ctx.arc(hp.x, hp.y, Math.max(3, hp.scale * 0.5), 0, 7); ctx.fill();
      if (heli.carrying && !heli.aboard) drawPassengerOnCable(ctx, hp);
    }
  }
}

function drawPassengerOnCable(ctx, hp) {
  const s = Math.max(2.4, hp.scale);
  ctx.strokeStyle = '#f2e7d5'; ctx.lineWidth = Math.max(1.6, s * 0.5); ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(hp.x, hp.y); ctx.lineTo(hp.x, hp.y + s * 2.2);                    // harness strap + body
  ctx.moveTo(hp.x, hp.y + s * 1.1); ctx.lineTo(hp.x - s * 1.1, hp.y + s * 0.2); // arms up to cable
  ctx.moveTo(hp.x, hp.y + s * 1.1); ctx.lineTo(hp.x + s * 1.1, hp.y + s * 0.2);
  ctx.moveTo(hp.x, hp.y + s * 2.2); ctx.lineTo(hp.x - s * 0.8, hp.y + s * 3.8); // legs
  ctx.moveTo(hp.x, hp.y + s * 2.2); ctx.lineTo(hp.x + s * 0.8, hp.y + s * 3.8);
  ctx.stroke();
  ctx.fillStyle = '#f2c79b';
  ctx.beginPath(); ctx.arc(hp.x, hp.y + s * 0.75, Math.max(2, s * 0.62), 0, 7); ctx.fill();
  ctx.fillStyle = '#ff5c7a'; ctx.fillRect(hp.x - s * 0.7, hp.y + s * 1.25, s * 1.4, s * 1.05); // rescue strop vest
}
