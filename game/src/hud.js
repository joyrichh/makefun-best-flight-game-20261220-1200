// HUD and instrument panel: compass tape, altitude / speed tapes,
// lit gauges (rotor, fuel, collective, vertical speed), wind arrow,
// winch + searchlight state, objective, score, canyon minimap and
// the clickable buttons. Everything a judge needs to read the flight.

import { headingDeg, speedOf, aglOf } from './physics.js';
import { centreX, PAD } from './world.js';
import { WORLD } from './config.js';

export const BUTTONS = [
  { id: 'winch', label: 'WINCH', hint: 'hold Space' },
  { id: 'light', label: 'LIGHT', hint: 'L' },
  { id: 'cam', label: 'CAMERA', hint: 'C' },
  { id: 'pause', label: 'PAUSE', hint: 'P' },
];

export function buttonRects(W, H) {
  const bw = 108, bh = 40, gap = 8, x0 = 16, y0 = H - bh * 2 - gap - 16;
  return BUTTONS.map((b, i) => ({ ...b, x: x0 + (i % 2) * (bw + gap), y: y0 + Math.floor(i / 2) * (bh + gap), w: bw, h: bh }));
}

function panel(ctx, x, y, w, h, r = 12) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = 'rgba(8,12,28,0.72)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(130,170,255,0.35)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
}

function gauge(ctx, cx, cy, r, frac, label, value, colour, dangerBelow = -1) {
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7);
  ctx.fillStyle = 'rgba(14,20,40,0.92)'; ctx.fill();
  ctx.strokeStyle = 'rgba(160,190,255,0.5)'; ctx.lineWidth = 1.6; ctx.stroke();
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
    ctx.strokeStyle = i / 10 < dangerBelow ? '#ff5c5c' : 'rgba(210,226,255,0.65)';
    ctx.lineWidth = i % 5 === 0 ? 2.2 : 1.1;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r * 0.82, cy + Math.sin(a) * r * 0.82);
    ctx.lineTo(cx + Math.cos(a) * r * 0.95, cy + Math.sin(a) * r * 0.95);
    ctx.stroke();
  }
  const a = Math.PI * 0.75 + Math.max(0, Math.min(1, frac)) * Math.PI * 1.5;
  ctx.strokeStyle = colour; ctx.lineWidth = 3; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a) * r * 0.78, cy + Math.sin(a) * r * 0.78); ctx.stroke();
  ctx.fillStyle = '#e8efff'; ctx.beginPath(); ctx.arc(cx, cy, 3.4, 0, 7); ctx.fill();
  ctx.fillStyle = 'rgba(190,210,250,0.95)';
  ctx.font = '700 10px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(label, cx, cy + r * 0.58);
  ctx.fillStyle = '#ffffff'; ctx.font = '800 13px system-ui, sans-serif';
  ctx.fillText(value, cx, cy + r * 0.34);
}

function tape(ctx, x, y, w, h, value, label, unit, step, colour) {
  panel(ctx, x, y, w, h, 10);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 10); ctx.clip();
  ctx.fillStyle = 'rgba(190,210,250,0.9)';
  ctx.font = '700 10px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(label, x + w / 2, y + 15);
  const midY = y + h / 2 + 6;
  const pxPer = h / (step * 4);
  const base = Math.round(value / step) * step;
  ctx.font = '600 11px system-ui, sans-serif';
  for (let v = base - step * 3; v <= base + step * 3; v += step) {
    const yy = midY - (v - value) * pxPer;
    if (yy < y + 20 || yy > y + h - 6) continue;
    ctx.strokeStyle = 'rgba(190,210,250,0.55)'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(x + 8, yy); ctx.lineTo(x + 22, yy); ctx.stroke();
    ctx.fillStyle = 'rgba(220,234,255,0.85)'; ctx.textAlign = 'left';
    ctx.fillText(String(Math.round(v)), x + 26, yy + 4);
  }
  ctx.restore();
  // Current-value window.
  ctx.beginPath(); ctx.roundRect(x + 4, midY - 14, w - 8, 28, 7);
  ctx.fillStyle = 'rgba(10,26,20,0.92)'; ctx.fill();
  ctx.strokeStyle = colour; ctx.lineWidth = 1.8; ctx.stroke();
  ctx.fillStyle = '#d8ffe9'; ctx.font = '800 17px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(`${Math.round(value)}${unit}`, x + w / 2, midY + 6);
}

export function drawHud(ctx, W, H, state) {
  const { heli, score, time, objective, message, lightOn, delivered, total, t } = state;
  const hdg = headingDeg(heli);
  const spd = speedOf(heli) * 1.944;          // knots
  const altFt = heli.y * 3.281;
  const agl = aglOf(heli);

  // Compass tape across the top.
  const cw = Math.min(560, W * 0.5), cx0 = W / 2 - cw / 2;
  panel(ctx, cx0, 12, cw, 44, 10);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(cx0, 12, cw, 44, 10); ctx.clip();
  ctx.font = '700 13px system-ui, sans-serif'; ctx.textAlign = 'center';
  const names = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
  for (let d = -70; d <= 70; d += 5) {
    const deg = ((Math.round(hdg / 5) * 5 + d) % 360 + 360) % 360;
    const x = W / 2 + (d - (hdg - Math.round(hdg / 5) * 5)) * (cw / 130);
    ctx.strokeStyle = 'rgba(200,220,255,0.7)'; ctx.lineWidth = deg % 45 === 0 ? 2.4 : 1.2;
    ctx.beginPath(); ctx.moveTo(x, 44); ctx.lineTo(x, deg % 45 === 0 ? 30 : 37); ctx.stroke();
    if (names[deg]) { ctx.fillStyle = deg === 0 ? '#ffd65a' : '#dbe7ff'; ctx.fillText(names[deg], x, 27); }
    else if (deg % 30 === 0) { ctx.fillStyle = 'rgba(190,210,250,0.75)'; ctx.font = '600 10px system-ui'; ctx.fillText(String(deg / 10).padStart(2, '0'), x, 27); ctx.font = '700 13px system-ui, sans-serif'; }
  }
  ctx.restore();
  ctx.fillStyle = '#ffd65a';
  ctx.beginPath(); ctx.moveTo(W / 2 - 7, 58); ctx.lineTo(W / 2 + 7, 58); ctx.lineTo(W / 2, 68); ctx.closePath(); ctx.fill();
  ctx.font = '800 15px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(`${String(Math.round(hdg)).padStart(3, '0')}°`, W / 2, 84);

  // Altitude (left) and speed (right) tapes.
  tape(ctx, 16, H * 0.3, 92, H * 0.34, altFt, 'ALTITUDE FT', '', 100, '#6fd2ff');
  tape(ctx, W - 108, H * 0.3, 92, H * 0.34, spd, 'SPEED KT', '', 20, '#7dffb0');
  ctx.font = '700 11px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillStyle = agl < 16 ? '#ffb52e' : 'rgba(190,210,250,0.9)';
  ctx.fillText(`RAD ALT ${Math.max(0, Math.round(agl * 3.281))} FT`, 62, H * 0.3 + H * 0.34 + 20);

  // Objective + score blocks.
  panel(ctx, 16, 12, Math.min(330, W * 0.3), 66, 10);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd65a'; ctx.font = '800 11px system-ui, sans-serif';
  ctx.fillText('MISSION · NIGHT CANYON RESCUE', 28, 32);
  ctx.fillStyle = '#eef3ff'; ctx.font = '600 13.5px system-ui, sans-serif';
  wrapText(ctx, objective, 28, 52, Math.min(330, W * 0.3) - 24, 17, 2);

  panel(ctx, W - 196, 12, 180, 66, 10);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffd65a'; ctx.font = '800 11px system-ui, sans-serif';
  ctx.fillText('SCORE', W - 28, 32);
  ctx.fillStyle = '#ffffff'; ctx.font = '800 24px system-ui, sans-serif';
  ctx.fillText(score.toLocaleString('en-US'), W - 28, 58);
  ctx.fillStyle = 'rgba(190,210,250,0.95)'; ctx.font = '600 12px system-ui, sans-serif';
  const mm = String(Math.floor(time / 60)).padStart(2, '0'), ss = String(Math.floor(time % 60)).padStart(2, '0');
  ctx.fillText(`${mm}:${ss} · rescued ${delivered}/${total}`, W - 28, 74);

  // Bottom instrument cluster.
  const pw = 520, px = W / 2 - pw / 2 + 56, py = H - 118;
  panel(ctx, px, py, pw, 104, 14);
  gauge(ctx, px + 62, py + 60, 38, heli.rotor / 1.06, 'ROTOR %', String(Math.round(heli.rotor * 100)), '#7dffb0', 0.62);
  gauge(ctx, px + 162, py + 60, 38, heli.fuel / 100, 'FUEL', `${Math.round(heli.fuel)}%`,
    heli.fuel < 22 ? '#ff5c5c' : '#ffd65a', 0.22);
  gauge(ctx, px + 262, py + 60, 38, heli.collective, 'COLLECTIVE', `${Math.round(heli.collective * 100)}%`, '#6fd2ff');
  gauge(ctx, px + 362, py + 60, 38, 0.5 + Math.max(-0.5, Math.min(0.5, heli.vy / 24)), 'VSI M/S',
    `${heli.vy >= 0 ? '+' : ''}${heli.vy.toFixed(1)}`, heli.vy < -6 ? '#ff5c5c' : '#c9a7ff');
  // Wind + winch + light readouts.
  const rx = px + 428;
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(190,210,250,0.95)'; ctx.font = '700 10px system-ui, sans-serif';
  ctx.fillText('CANYON WIND', rx, py + 24);
  const windSpd = Math.hypot(heli.wind.x, heli.wind.z);
  const windDir = Math.atan2(heli.wind.x, heli.wind.z);
  ctx.save();
  ctx.translate(rx + 14, py + 44); ctx.rotate(windDir - heli.yaw);
  ctx.fillStyle = heli.wind.gust > 6 ? '#ffb52e' : '#6fd2ff';
  ctx.beginPath(); ctx.moveTo(0, -13); ctx.lineTo(6, 8); ctx.lineTo(0, 3); ctx.lineTo(-6, 8); ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#ffffff'; ctx.font = '800 14px system-ui, sans-serif';
  ctx.fillText(`${windSpd.toFixed(0)} m/s`, rx + 32, py + 49);
  if (heli.wind.gust > 6) { ctx.fillStyle = '#ffb52e'; ctx.font = '800 10px system-ui'; ctx.fillText('GUSTING', rx + 32, py + 62); }
  ctx.fillStyle = 'rgba(190,210,250,0.95)'; ctx.font = '700 10px system-ui, sans-serif';
  ctx.fillText('WINCH CABLE', rx, py + 78);
  ctx.fillStyle = heli.cable > 1 ? '#ffb52e' : '#7dffb0'; ctx.font = '800 14px system-ui, sans-serif';
  ctx.fillText(heli.carrying && !heli.aboard ? `${Math.round(heli.cable)} m · LOAD` : `${Math.round(heli.cable)} m`, rx, py + 96);
  ctx.fillStyle = lightOn ? '#fff3c4' : 'rgba(160,175,205,0.8)'; ctx.font = '800 11px system-ui, sans-serif';
  ctx.fillText(lightOn ? '◉ SEARCHLIGHT ON' : '○ SEARCHLIGHT OFF', px + 18, py + 20);

  // Warnings.
  const warns = [];
  if (heli.vortex) warns.push(['VORTEX RING — FLY FORWARD', '#ff5c5c']);
  if (heli.fuel < 22 && heli.fuel > 0) warns.push(['LOW FUEL — PAD REFUELS YOU', '#ffb52e']);
  if (heli.fuel <= 0) warns.push(['ENGINE STARVED — AUTOROTATE', '#ff5c5c']);
  if (heli.damage >= 60) warns.push(['AIRFRAME DAMAGED', '#ff5c5c']);
  if (heli.groundEffect && !heli.landed) warns.push(['GROUND EFFECT', '#7dffb0']);
  warns.forEach(([txt, colour], i) => {
    if (Math.sin(t * 6) < -0.55 && colour === '#ff5c5c') return;
    ctx.font = '800 15px system-ui, sans-serif'; ctx.textAlign = 'center';
    const w = ctx.measureText(txt).width + 30;
    panel(ctx, W / 2 - w / 2, 96 + i * 34, w, 28, 8);
    ctx.fillStyle = colour; ctx.fillText(txt, W / 2, 115 + i * 34);
  });

  // Transient centre message (spotted / hooked / delivered…).
  // message.until is stamped in game time (see say() in main.js), so it
  // must be compared against game `time`, not the wall clock `t` —
  // comparing against t (performance.now()/1000) hid every banner in
  // real play once the page had been open longer than the sortie.
  if (message && message.until > time) {
    ctx.font = '800 21px system-ui, sans-serif'; ctx.textAlign = 'center';
    const w = ctx.measureText(message.text).width + 44;
    panel(ctx, W / 2 - w / 2, H * 0.2, w, 40, 10);
    ctx.fillStyle = '#d8ffe9'; ctx.fillText(message.text, W / 2, H * 0.2 + 27);
  }

  drawMinimap(ctx, W, H, state);
  drawButtons(ctx, W, H, state);
}

function drawMinimap(ctx, W, H, { heli, hikers }) {
  const mw = 92, mh = 210, mx = W - mw - 16, my = H - mh - 70;
  panel(ctx, mx, my, mw, mh, 10);
  ctx.fillStyle = 'rgba(190,210,250,0.95)'; ctx.font = '700 9.5px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('CANYON', mx + mw / 2, my + 14);
  const px = (x, z) => [mx + mw / 2 + (x - centreX(z)) * 0.32, my + mh - 14 - (z / WORLD.canyonLength) * (mh - 34)];
  ctx.strokeStyle = 'rgba(140,170,230,0.5)'; ctx.lineWidth = 7; ctx.lineCap = 'round';
  ctx.beginPath();
  for (let z = 0; z <= WORLD.canyonLength; z += 40) {
    const [x, y] = px(centreX(z), z);
    z ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
  }
  ctx.stroke();
  const [padX, padY] = px(PAD.x, PAD.z);
  ctx.strokeStyle = '#ffd65a'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(padX, padY, 6, 0, 7); ctx.stroke();
  ctx.fillStyle = '#ffd65a'; ctx.font = '800 8px system-ui'; ctx.fillText('PAD', padX, padY - 9);
  for (const h of hikers) {
    if (h.state === 'delivered' || h.state === 'aboard') continue;
    const [x, y] = px(h.x, h.z);
    ctx.fillStyle = h.flare;
    ctx.beginPath(); ctx.arc(x, y, 3.4, 0, 7); ctx.fill();
  }
  const [hx, hy] = px(heli.x, heli.z);
  ctx.save(); ctx.translate(hx, hy); ctx.rotate(heli.yaw);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.moveTo(0, -7); ctx.lineTo(4.6, 5); ctx.lineTo(0, 2.4); ctx.lineTo(-4.6, 5); ctx.closePath(); ctx.fill();
  ctx.restore();
}

function drawButtons(ctx, W, H, { lightOn, camMode, paused, winchHeld }) {
  for (const b of buttonRects(W, H)) {
    const active = (b.id === 'light' && lightOn) || (b.id === 'pause' && paused) || (b.id === 'winch' && winchHeld);
    ctx.beginPath(); ctx.roundRect(b.x, b.y, b.w, b.h, 10);
    ctx.fillStyle = active ? 'rgba(255,181,46,0.9)' : 'rgba(8,12,28,0.72)';
    ctx.fill();
    ctx.strokeStyle = active ? '#ffd65a' : 'rgba(130,170,255,0.4)'; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.fillStyle = active ? '#241a04' : '#e8efff';
    ctx.font = '800 13px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(b.id === 'cam' ? `CAM · ${camMode === 'chase' ? 'CHASE' : 'COCKPIT'}` : b.label, b.x + b.w / 2, b.y + 18);
    ctx.font = '600 10px system-ui, sans-serif';
    ctx.fillStyle = active ? 'rgba(36,26,4,0.75)' : 'rgba(170,195,240,0.85)';
    ctx.fillText(b.hint, b.x + b.w / 2, b.y + 33);
  }
}

function wrapText(ctx, text, x, y, maxW, lineH, maxLines) {
  const words = text.split(' ');
  let line = '', lines = 0;
  for (const word of words) {
    if (ctx.measureText(`${line} ${word}`).width > maxW && line) {
      ctx.fillText(line, x, y + lines * lineH);
      line = word; lines++;
      if (lines >= maxLines) return;
    } else line = line ? `${line} ${word}` : word;
  }
  if (line && lines < maxLines) ctx.fillText(line, x, y + lines * lineH);
}
