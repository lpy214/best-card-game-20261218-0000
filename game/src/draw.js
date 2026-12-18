// Canvas drawing helpers for Lanternfall: all art is vector shapes drawn in code.
import { SUITS, cardTitle, cardCost, cardRule } from './cards.js';

export const W = 1280;
export const H = 720;

export function rr(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

export function text(ctx, str, x, y, size, color, opts = {}) {
  ctx.save();
  ctx.font = `${opts.weight || 600} ${size}px ${opts.font || '"Segoe UI", system-ui, sans-serif'}`;
  ctx.fillStyle = color;
  ctx.textAlign = opts.align || 'center';
  ctx.textBaseline = opts.baseline || 'middle';
  if (opts.shadow) { ctx.shadowColor = 'rgba(0,0,0,.55)'; ctx.shadowBlur = 6; ctx.shadowOffsetY = 2; }
  if (opts.spacing) {
    // manual letter-spacing for display titles
    const widths = [...str].map((ch) => ctx.measureText(ch).width + opts.spacing);
    const total = widths.reduce((a, b) => a + b, 0) - opts.spacing;
    let cx = opts.align === 'left' ? x : opts.align === 'right' ? x - total : x - total / 2;
    ctx.textAlign = 'left';
    [...str].forEach((ch, i) => { ctx.fillText(ch, cx, y); cx += widths[i]; });
  } else {
    ctx.fillText(str, x, y);
  }
  ctx.restore();
}

// Original suit glyphs, drawn as paths centred on (x, y) with radius r.
export function suitGlyph(ctx, suit, x, y, r, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  if (suit === 'ember') { // flame
    ctx.beginPath();
    ctx.moveTo(r * 0.28, -r);
    ctx.bezierCurveTo(r * 0.30, -r * 0.45, r * 0.85, -r * 0.30, r * 0.78, r * 0.28);
    ctx.bezierCurveTo(r * 0.72, r * 0.78, r * 0.34, r * 1.0, -r * 0.05, r * 0.98);
    ctx.bezierCurveTo(-r * 0.55, r * 0.95, -r * 0.85, r * 0.55, -r * 0.72, r * 0.10);
    ctx.bezierCurveTo(-r * 0.62, -r * 0.22, -r * 0.30, -r * 0.28, -r * 0.34, -r * 0.62);
    ctx.bezierCurveTo(-r * 0.10, -r * 0.42, r * 0.10, -r * 0.66, r * 0.28, -r);
    ctx.fill();
    ctx.fillStyle = 'rgba(20,16,40,.22)';
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.15);
    ctx.bezierCurveTo(r * 0.34, r * 0.25, r * 0.3, r * 0.62, 0, r * 0.8);
    ctx.bezierCurveTo(-r * 0.3, r * 0.62, -r * 0.34, r * 0.25, 0, -r * 0.15);
    ctx.fill();
  } else if (suit === 'tide') { // droplet over a wave
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.bezierCurveTo(r * 0.62, -r * 0.18, r * 0.72, r * 0.28, r * 0.5, r * 0.6);
    ctx.bezierCurveTo(r * 0.28, r * 0.92, -r * 0.28, r * 0.92, -r * 0.5, r * 0.6);
    ctx.bezierCurveTo(-r * 0.72, r * 0.28, -r * 0.62, -r * 0.18, 0, -r);
    ctx.fill();
    ctx.fillStyle = 'rgba(20,16,40,.22)';
    ctx.beginPath();
    ctx.arc(-r * 0.18, r * 0.35, r * 0.16, 0, Math.PI * 2);
    ctx.fill();
  } else if (suit === 'gale') { // swirling wind arcs
    ctx.lineWidth = r * 0.26;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-r * 0.95, -r * 0.52); ctx.lineTo(r * 0.30, -r * 0.52);
    ctx.arc(r * 0.30, -r * 0.24, r * 0.28, -Math.PI / 2, Math.PI * 0.9);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-r * 0.95, r * 0.08); ctx.lineTo(r * 0.62, r * 0.08);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-r * 0.95, r * 0.66); ctx.lineTo(r * 0.05, r * 0.66);
    ctx.arc(r * 0.05, r * 0.40, r * 0.26, Math.PI / 2, Math.PI * 1.9, true);
    ctx.stroke();
  } else { // stone: twin peaks
    ctx.beginPath();
    ctx.moveTo(-r, r * 0.85);
    ctx.lineTo(-r * 0.28, -r * 0.55);
    ctx.lineTo(r * 0.12, r * 0.05);
    ctx.lineTo(r * 0.48, -r * 0.9);
    ctx.lineTo(r, r * 0.85);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(20,16,40,.22)';
    ctx.beginPath();
    ctx.moveTo(r * 0.48, -r * 0.9);
    ctx.lineTo(r * 0.66, -r * 0.42);
    ctx.lineTo(r * 0.48, -r * 0.55);
    ctx.lineTo(r * 0.34, -r * 0.4);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function lantern(ctx, x, y, s, hue, flicker) {
  ctx.save();
  ctx.translate(x, y);
  const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, s * 3.4);
  glow.addColorStop(0, `hsla(${hue},95%,68%,${0.34 * flicker})`);
  glow.addColorStop(1, 'hsla(40,95%,60%,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(0, 0, s * 3.4, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = `hsl(${hue},88%,${58 + 8 * flicker}%)`;
  ctx.beginPath(); ctx.ellipse(0, 0, s * 0.82, s, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(90,30,10,.55)';
  ctx.lineWidth = Math.max(1, s * 0.07);
  for (const k of [-0.5, 0, 0.5]) {
    ctx.beginPath(); ctx.ellipse(0, 0, s * 0.82 * Math.cos(k * 1.1), s, 0, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.fillStyle = '#5a2c14';
  ctx.fillRect(-s * 0.34, -s * 1.16, s * 0.68, s * 0.2);
  ctx.fillRect(-s * 0.34, s * 0.98, s * 0.68, s * 0.2);
  ctx.strokeStyle = 'rgba(255,210,130,.8)';
  ctx.lineWidth = Math.max(1, s * 0.06);
  ctx.beginPath(); ctx.moveTo(0, s * 1.18); ctx.lineTo(0, s * 1.55); ctx.stroke();
  ctx.restore();
}

// Night river backdrop: gradient sky, stars, moon, hills, floating lanterns.
export function background(ctx, t, lanternSeed) {
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#0b1026');
  sky.addColorStop(0.45, '#16204a');
  sky.addColorStop(0.78, '#1d2c56');
  sky.addColorStop(1, '#101a3a');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);

  // stars (fixed pseudo-random field)
  ctx.fillStyle = 'rgba(255,255,255,.8)';
  for (let i = 0; i < 130; i++) {
    const sx = ((i * 379) % 1280) + ((i * 37) % 23);
    const sy = ((i * 211) % 380) + 8;
    const tw = 0.35 + 0.65 * Math.abs(Math.sin(t * 0.7 + i * 1.7));
    ctx.globalAlpha = tw * (sy < 300 ? 0.9 : 0.4);
    ctx.beginPath(); ctx.arc(sx % W, sy, i % 9 === 0 ? 1.8 : 1.1, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;

  // moon
  const moonGlow = ctx.createRadialGradient(1135, 92, 8, 1135, 92, 130);
  moonGlow.addColorStop(0, 'rgba(255,244,200,.5)');
  moonGlow.addColorStop(1, 'rgba(255,244,200,0)');
  ctx.fillStyle = moonGlow;
  ctx.beginPath(); ctx.arc(1135, 92, 130, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#fdf3cf';
  ctx.beginPath(); ctx.arc(1135, 92, 40, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(220,200,150,.5)';
  for (const [cx, cy, cr] of [[1122, 80, 7], [1148, 104, 5], [1138, 74, 4]]) {
    ctx.beginPath(); ctx.arc(cx, cy, cr, 0, Math.PI * 2); ctx.fill();
  }

  // far hills + pagoda silhouette
  ctx.fillStyle = '#131c3d';
  ctx.beginPath();
  ctx.moveTo(0, 430);
  ctx.bezierCurveTo(180, 340, 320, 400, 520, 368);
  ctx.bezierCurveTo(760, 332, 940, 402, 1280, 352);
  ctx.lineTo(1280, 720); ctx.lineTo(0, 720);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#0d1430';
  const px = 96;
  for (let tier = 0; tier < 4; tier++) {
    const tw = 96 - tier * 17;
    const ty = 428 - tier * 42;
    ctx.beginPath();
    ctx.moveTo(px - tw / 2 - 14, ty);
    ctx.quadraticCurveTo(px, ty - 20, px + tw / 2 + 14, ty);
    ctx.lineTo(px + tw / 2, ty + 10);
    ctx.lineTo(px - tw / 2, ty + 10);
    ctx.closePath(); ctx.fill();
    ctx.fillRect(px - tw / 2 + 8, ty + 10, tw - 16, 30);
  }
  ctx.fillRect(px - 2, 428 - 4 * 42 - 26, 4, 30);

  // river sheen at the bottom
  const river = ctx.createLinearGradient(0, 600, 0, 720);
  river.addColorStop(0, 'rgba(40,70,140,0)');
  river.addColorStop(1, 'rgba(30,55,115,.55)');
  ctx.fillStyle = river;
  ctx.fillRect(0, 600, W, 120);
  ctx.strokeStyle = 'rgba(160,195,255,.16)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 9; i++) {
    const y = 622 + i * 12;
    const off = Math.sin(t * 0.8 + i * 2.1) * 26;
    ctx.beginPath();
    ctx.moveTo(60 + ((i * 173) % 900) + off, y);
    ctx.lineTo(190 + ((i * 173) % 900) + off, y);
    ctx.stroke();
  }

  // drifting lanterns
  for (let i = 0; i < lanternSeed.length; i++) {
    const L = lanternSeed[i];
    const bob = Math.sin(t * L.speed + L.phase) * 7;
    const flicker = 0.82 + 0.18 * Math.sin(t * 3.1 + L.phase * 3);
    lantern(ctx, L.x, L.y + bob, L.s, L.hue, flicker);
  }
}

// A face-up card. (x, y) is the top-left; w/h its size.
export function drawCard(ctx, card, x, y, w, h, opts = {}) {
  const suit = SUITS[card.suit];
  ctx.save();
  if (opts.alpha !== undefined) ctx.globalAlpha = opts.alpha;
  // shadow + body
  ctx.shadowColor = 'rgba(0,0,0,.5)';
  ctx.shadowBlur = opts.lift ? 26 : 12;
  ctx.shadowOffsetY = opts.lift ? 14 : 6;
  const body = ctx.createLinearGradient(x, y, x, y + h);
  body.addColorStop(0, '#fffaf0');
  body.addColorStop(1, suit.pale);
  ctx.fillStyle = body;
  rr(ctx, x, y, w, h, w * 0.09);
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.lineWidth = opts.selected ? 4 : 2;
  ctx.strokeStyle = opts.selected ? '#ffd166' : suit.deep;
  rr(ctx, x, y, w, h, w * 0.09);
  ctx.stroke();
  // inner frame
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = suit.color;
  rr(ctx, x + w * 0.055, y + h * 0.04, w * 0.89, h * 0.92, w * 0.07);
  ctx.stroke();
  // suit-coloured header band
  ctx.save();
  rr(ctx, x + w * 0.055, y + h * 0.04, w * 0.89, h * 0.92, w * 0.07);
  ctx.clip();
  const band = ctx.createLinearGradient(x, y, x + w, y);
  band.addColorStop(0, suit.deep);
  band.addColorStop(1, suit.color);
  ctx.fillStyle = band;
  ctx.fillRect(x, y, w, h * 0.30);
  // big glyph watermark
  ctx.globalAlpha *= 0.16;
  suitGlyph(ctx, card.suit, x + w / 2, y + h * 0.60, w * 0.34, suit.deep);
  ctx.globalAlpha = opts.alpha !== undefined ? opts.alpha : 1;
  ctx.restore();

  // value + suit in header
  text(ctx, String(card.value), x + w * 0.20, y + h * 0.175, w * 0.34, '#ffffff', { weight: 800, shadow: true });
  suitGlyph(ctx, card.suit, x + w * 0.74, y + h * 0.175, w * 0.17, '#ffffff');
  // title + suit name
  text(ctx, cardTitle(card), x + w / 2, y + h * 0.43, Math.min(w * 0.135, 19), suit.deep, { weight: 800 });
  text(ctx, `${suit.name.toUpperCase()} · POWER ${card.value}`, x + w / 2, y + h * 0.545, w * 0.082, '#5a4a3a', { weight: 700, spacing: 1 });
  // kindle cost pips
  const cost = cardCost(card);
  if (cost === 0) {
    text(ctx, 'FREE', x + w / 2, y + h * 0.68, w * 0.095, '#2e7d4f', { weight: 800, spacing: 2 });
  } else {
    for (let i = 0; i < 3; i++) {
      const px = x + w / 2 + (i - 1) * w * 0.17;
      ctx.beginPath();
      ctx.arc(px, y + h * 0.68, w * 0.055, 0, Math.PI * 2);
      ctx.fillStyle = i < cost ? '#ff9d2e' : 'rgba(120,100,80,.25)';
      ctx.fill();
      if (i < cost) { ctx.strokeStyle = '#b45f06'; ctx.lineWidth = 1.2; ctx.stroke(); }
    }
    text(ctx, 'KINDLE', x + w / 2, y + h * 0.775, w * 0.07, '#8a6a45', { weight: 700, spacing: 2 });
  }
  const rule = cardRule(card);
  if (rule) {
    ctx.fillStyle = 'rgba(255,209,102,.35)';
    rr(ctx, x + w * 0.10, y + h * 0.845, w * 0.80, h * 0.105, h * 0.05);
    ctx.fill();
    text(ctx, rule, x + w / 2, y + h * 0.90, w * 0.098, '#6b4a12', { weight: 800 });
  }
  if (opts.dim) {
    ctx.fillStyle = 'rgba(16,20,40,.55)';
    rr(ctx, x, y, w, h, w * 0.09);
    ctx.fill();
    text(ctx, 'NEED KINDLE', x + w / 2, y + h * 0.5, w * 0.11, '#ffd166', { weight: 800, spacing: 1, shadow: true });
  }
  ctx.restore();
}

export function drawCardBack(ctx, x, y, w, h, opts = {}) {
  ctx.save();
  if (opts.alpha !== undefined) ctx.globalAlpha = opts.alpha;
  ctx.shadowColor = 'rgba(0,0,0,.5)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 5;
  const body = ctx.createLinearGradient(x, y, x + w, y + h);
  body.addColorStop(0, '#2a3568');
  body.addColorStop(1, '#141d42');
  ctx.fillStyle = body;
  rr(ctx, x, y, w, h, w * 0.09);
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#c9a45c';
  rr(ctx, x, y, w, h, w * 0.09);
  ctx.stroke();
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = 'rgba(201,164,92,.6)';
  rr(ctx, x + w * 0.07, y + h * 0.05, w * 0.86, h * 0.90, w * 0.07);
  ctx.stroke();
  lantern(ctx, x + w / 2, y + h * 0.46, w * 0.20, 36, 0.95);
  text(ctx, 'LANTERNFALL', x + w / 2, y + h * 0.82, Math.min(13, w * 0.085), '#e8cf96', { weight: 700, spacing: w > 110 ? 2 : 0.5 });
  ctx.restore();
}

export function button(ctx, x, y, w, h, label, opts = {}) {
  ctx.save();
  const enabled = opts.enabled !== false;
  ctx.shadowColor = 'rgba(0,0,0,.45)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 4;
  const grad = ctx.createLinearGradient(x, y, x, y + h);
  if (!enabled) { grad.addColorStop(0, '#3a415e'); grad.addColorStop(1, '#272e47'); }
  else if (opts.primary) { grad.addColorStop(0, '#ffb347'); grad.addColorStop(1, '#f07f1e'); }
  else { grad.addColorStop(0, '#33406e'); grad.addColorStop(1, '#222c50'); }
  ctx.fillStyle = grad;
  rr(ctx, x, y, w, h, h / 2);
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.lineWidth = 2;
  ctx.strokeStyle = enabled ? (opts.primary ? '#ffe1ae' : '#7d8fc4') : '#4a5170';
  rr(ctx, x, y, w, h, h / 2);
  ctx.stroke();
  if (opts.hover && enabled) {
    ctx.fillStyle = 'rgba(255,255,255,.14)';
    rr(ctx, x, y, w, h, h / 2);
    ctx.fill();
  }
  text(ctx, label, x + w / 2, y + h / 2 + 1, opts.size || 19, enabled ? (opts.primary ? '#4a2403' : '#eef2ff') : '#8b93ad', { weight: 800, spacing: 1 });
  ctx.restore();
}

export function hpBar(ctx, x, y, w, hp, maxHp, shield, flip = false) {
  ctx.save();
  ctx.fillStyle = 'rgba(10,14,32,.75)';
  rr(ctx, x, y, w, 22, 11);
  ctx.fill();
  const frac = Math.max(0, Math.min(1, hp / maxHp));
  const grad = ctx.createLinearGradient(x, y, x + w, y);
  grad.addColorStop(0, frac > 0.3 ? '#ffb347' : '#ff5d5d');
  grad.addColorStop(1, frac > 0.3 ? '#ff7a3c' : '#c92a2a');
  ctx.fillStyle = grad;
  const fw = Math.max(0, (w - 4) * frac);
  if (fw > 4) {
    rr(ctx, flip ? x + w - 2 - fw : x + 2, y + 2, fw, 18, 9);
    ctx.fill();
  }
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = 'rgba(255,225,174,.75)';
  rr(ctx, x, y, w, 22, 11);
  ctx.stroke();
  text(ctx, `${Math.max(0, hp)} / ${maxHp}`, x + w / 2, y + 12, 14, '#ffffff', { weight: 800, shadow: true });
  if (shield > 0) {
    const sx = flip ? x + 20 : x + w - 20;
    ctx.fillStyle = '#3fa9e0';
    ctx.beginPath();
    ctx.moveTo(sx, y - 4);
    ctx.quadraticCurveTo(sx + 15, y + 1, sx + 14, y + 10);
    ctx.quadraticCurveTo(sx + 13, y + 22, sx, y + 29);
    ctx.quadraticCurveTo(sx - 13, y + 22, sx - 14, y + 10);
    ctx.quadraticCurveTo(sx - 15, y + 1, sx, y - 4);
    ctx.fill();
    ctx.strokeStyle = '#cfeaff';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    text(ctx, String(shield), sx, y + 12, 14, '#ffffff', { weight: 800, shadow: true });
  }
  ctx.restore();
}

export function kindlePips(ctx, x, y, kindle, max = 6, alignRight = false) {
  for (let i = 0; i < max; i++) {
    const px = alignRight ? x - i * 21 : x + i * 21;
    ctx.beginPath();
    ctx.arc(px, y, 7.5, 0, Math.PI * 2);
    ctx.fillStyle = i < kindle ? '#ffb347' : 'rgba(255,255,255,.14)';
    ctx.fill();
    if (i < kindle) {
      ctx.strokeStyle = '#ffdf9e';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,.85)';
      ctx.beginPath(); ctx.arc(px - 2, y - 2, 2, 0, Math.PI * 2); ctx.fill();
    }
  }
}
