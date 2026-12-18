// Lanternfall — an original card duel of ember and tide.
// You and Mira the Tidekeeper each hold five cards from one 36-card deck.
// Every round you both reveal a card: value + suit advantage + momentum decides
// the clash, and the loser takes damage. Burn a card for Kindle to afford the
// great cards. First lantern to gutter out loses.
//
// Controls: mouse (hover / click), 1-5 select, Enter play, B burn, H help, M mute.
// URL params: ?seed=N for a reproducible shuffle,
//             ?shot=title|table|win|loss for deterministic screenshot states.
import { makeRng, shuffle } from './random.js';
import { SUITS, SUIT_KEYS, buildDeck, cardCost, cardTitle, clashPower } from './cards.js';
import { W, H, rr, text, suitGlyph, background, drawCard, drawCardBack, button, hpBar, kindlePips } from './draw.js';
import { sfx, setMuted, isMuted } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const params = new URLSearchParams(location.search);
const shot = params.get('shot');
const shotMode = { title: 'title', start: 'title', table: 'table', play: 'table', win: 'win', loss: 'loss', end: 'win' }[shot] || null;
const seedParam = parseInt(params.get('seed') || '', 10);
const seed = Number.isFinite(seedParam) ? seedParam : Math.floor(Math.random() * 1e9);

const MAX_HP = 24;
const HAND_SIZE = 5;
const MAX_KINDLE = 6;

let rng;
let S; // game state
let mouse = { x: -99, y: -99 };
let hits = [];
let lift = [0, 0, 0, 0, 0, 0];
let shake = 0;
let view = { scale: 1, ox: 0, oy: 0, dpr: 1 };

const lanterns = [];
{
  const lr = makeRng(4242);
  for (let i = 0; i < 16; i++) {
    lanterns.push({
      x: 40 + lr() * 1200, y: 60 + lr() * 520, s: 7 + lr() * 13,
      hue: [32, 40, 18, 48][i % 4], phase: lr() * 6.28, speed: 0.25 + lr() * 0.4,
    });
  }
}

function freshSide() {
  return { hand: [], hp: MAX_HP, shield: 0, kindle: 3, momentum: 0, burned: false };
}

function newGame() {
  rng = makeRng(seed);
  const deck = shuffle(rng, buildDeck());
  S = {
    phase: 'title', round: 1, deck,
    player: freshSide(), ai: freshSide(),
    selected: -1, hover: -1, help: false,
    revealed: null, revealAt: 0, impacted: false, result: null,
    log: [], floaters: [], particles: [],
    lastPlayerSuit: null, lastAiSuit: null,
    winner: null, endReason: '',
    stats: { dealt: 0, taken: 0, best: 0, burned: 0, clashesWon: 0 },
    banner: '', bannerUntil: 0,
  };
  for (let i = 0; i < HAND_SIZE; i++) {
    S.player.hand.push(S.deck.pop());
    S.ai.hand.push(S.deck.pop());
  }
  sortHand(S.player.hand);
  announce('Lanternfall. Press Enter or click Begin the duel.');
}

function sortHand(hand) {
  hand.sort((a, b) => SUIT_KEYS.indexOf(a.suit) - SUIT_KEYS.indexOf(b.suit) || a.value - b.value);
}

function announce(msg) { if (statusEl) statusEl.textContent = msg; }

function logLine(str) {
  S.log.unshift(str);
  S.log = S.log.slice(0, 5);
}

function drawUpTo(side) {
  while (side.hand.length < HAND_SIZE && S.deck.length) side.hand.push(S.deck.pop());
}

function affordable(side, card) { return cardCost(card) <= side.kindle; }
function anyAffordable(side) { return side.hand.some((c) => affordable(side, c)); }
function canBurn(side) {
  return side.hand.length > 1 && (!side.burned || !anyAffordable(side));
}

// ---------- AI ----------
function aiTakeTurn() {
  const ai = S.ai;
  // Burn a weak card for Kindle when poor and holding something great.
  const sorted = [...ai.hand].sort((a, b) => a.value - b.value);
  const wantsGreat = ai.hand.some((c) => c.value >= 7 && !affordable(ai, c));
  if (canBurn(ai) && sorted[0].value <= 3 && (wantsGreat || (ai.kindle <= 1 && rng() < 0.65))) {
    burnCard('ai', ai.hand.indexOf(sorted[0]), true);
  }
  if (!anyAffordable(ai) && canBurn(ai)) {
    const lowest = [...ai.hand].sort((a, b) => a.value - b.value)[0];
    burnCard('ai', ai.hand.indexOf(lowest), true);
  }
  let best = null;
  let bestScore = -Infinity;
  for (const card of ai.hand) {
    if (!affordable(ai, card)) continue;
    let score = card.value - cardCost(card) * 0.7 + rng() * 1.7;
    if (S.lastPlayerSuit) {
      if (SUITS[card.suit].beats === S.lastPlayerSuit) score += 1.3;
      if (SUITS[S.lastPlayerSuit].beats === card.suit) score -= 1.3;
    }
    if (card.value === 1 && ai.hp <= 14) score += 2.2;          // heal
    if (card.value === 5) score += ai.shield < 4 ? 1.1 : 0.3;   // shield
    if (card.value === 9 && ai.hp <= 8) score += 1.0;           // backfire insurance
    if (S.round <= 2 && card.value >= 8) score -= 1.6;          // save the crowns
    if (card.value + 3 >= S.player.hp + S.player.shield) score += 6; // lethal
    if (score > bestScore) { bestScore = score; best = card; }
  }
  return best || ai.hand[0];
}

function burnCard(who, index, silent = false) {
  const side = who === 'player' ? S.player : S.ai;
  const [card] = side.hand.splice(index, 1);
  side.kindle = Math.min(MAX_KINDLE, side.kindle + 2);
  side.burned = true;
  if (S.deck.length) side.hand.push(S.deck.pop());
  if (who === 'player') {
    sortHand(side.hand);
    S.selected = -1;
    S.stats.burned++;
    logLine(`You burn ${cardTitle(card)} for +2 Kindle.`);
    burst(640, 560, '#ffb347', 16);
    if (!silent) sfx.burn();
  } else {
    logLine(`Mira burns a card for Kindle.`);
  }
  return card;
}

// ---------- clash resolution ----------
function applyDamage(side, amount) {
  const absorbed = Math.min(side.shield, amount);
  side.shield -= absorbed;
  const hpLoss = amount - absorbed;
  side.hp -= hpLoss;
  return { absorbed, hpLoss };
}

function playSelected() {
  const idx = S.selected;
  if (idx < 0 || idx >= S.player.hand.length) { sfx.denied(); return; }
  const pCard = S.player.hand[idx];
  if (!affordable(S.player, pCard)) {
    sfx.denied();
    S.banner = 'Not enough Kindle — burn a card (B) first!';
    S.bannerUntil = performance.now() + 1800;
    return;
  }
  const aCard = aiTakeTurn();
  S.player.hand.splice(idx, 1);
  S.ai.hand.splice(S.ai.hand.indexOf(aCard), 1);
  S.player.kindle -= cardCost(pCard);
  S.ai.kindle -= cardCost(aCard);
  S.selected = -1;

  const pPow = clashPower(pCard, aCard, S.player.momentum);
  const aPow = clashPower(aCard, pCard, S.ai.momentum);
  S.revealed = { pCard, aCard, pPow, aPow };
  S.result = { pPow, aPow, applied: false };
  S.phase = 'reveal';
  S.revealAt = performance.now();
  S.impacted = false;
  sfx.flip();
  announce(`You play ${cardTitle(pCard)}, Mira plays ${cardTitle(aCard)}.`);
}

function resolveClash() {
  const { pCard, aCard, pPow, aPow } = S.revealed;
  const events = [];
  const hurt = (who, amount, why) => {
    const side = who === 'player' ? S.player : S.ai;
    const { absorbed, hpLoss } = applyDamage(side, amount);
    events.push({ who, amount, absorbed, hpLoss, why });
    if (who === 'ai') { S.stats.dealt += hpLoss; S.stats.best = Math.max(S.stats.best, hpLoss); }
    else S.stats.taken += hpLoss;
  };

  if (pPow === aPow) {
    hurt('player', 2, 'tie');
    hurt('ai', 2, 'tie');
    S.player.momentum = 0;
    S.ai.momentum = 0;
    logLine(`Clash tied ${pPow}–${aPow}: both lanterns gutter.`);
    sfx.tie();
  } else {
    const playerWon = pPow > aPow;
    const winner = playerWon ? S.player : S.ai;
    const loser = playerWon ? S.ai : S.player;
    const winCard = playerWon ? pCard : aCard;
    const loseCard = playerWon ? aCard : pCard;
    const dmg = Math.min(10, 2 + Math.abs(pPow - aPow));
    hurt(playerWon ? 'ai' : 'player', dmg, 'clash');
    winner.momentum = Math.min(2, winner.momentum + 1);
    loser.momentum = 0;
    if (playerWon) S.stats.clashesWon++;
    logLine(`${cardTitle(winCard)} (${Math.max(pPow, aPow)}) beats ${cardTitle(loseCard)} (${Math.min(pPow, aPow)}) for ${dmg}.`);
    if (winCard.value === 1) {
      winner.hp = Math.min(MAX_HP, winner.hp + 4);
      events.push({ who: playerWon ? 'player' : 'ai', heal: 4 });
      logLine(`${playerWon ? 'You' : 'Mira'} relight the wick: +4 life.`);
      sfx.heal();
    }
    if (loseCard.value === 9) {
      hurt(playerWon ? 'player' : 'ai', 3, 'crown');
      logLine(`The fallen Crown flares back for 3!`);
    }
    sfx.hit(dmg >= 7);
  }
  for (const [who, card] of [['player', pCard], ['ai', aCard]]) {
    if (card.value === 5) {
      const side = who === 'player' ? S.player : S.ai;
      side.shield = Math.min(10, side.shield + 3);
      events.push({ who, shield: 3 });
      logLine(`${who === 'player' ? 'Your' : "Mira's"} Warden raises +3 shield.`);
      sfx.shield();
    }
  }
  S.lastPlayerSuit = pCard.suit;
  S.lastAiSuit = aCard.suit;

  // floaters + particles at the portraits
  for (const e of events) {
    const x = e.who === 'player' ? 120 : 356;
    const y = e.who === 'player' ? 580 : 64;
    if (e.heal) addFloater(x, y, `+${e.heal} life`, '#7be495');
    else if (e.shield) addFloater(x, y - 30, `+${e.shield} shield`, '#7cc7ff');
    else if (e.hpLoss > 0) addFloater(x, y, `-${e.hpLoss}`, '#ff7a6b');
    else if (e.absorbed > 0) addFloater(x, y, `blocked ${e.absorbed}`, '#7cc7ff');
  }
  burst(640, 332, pPow >= aPow ? SUITS[pCard.suit].color : SUITS[aCard.suit].color, 34);
  shake = Math.min(10, 3 + Math.abs(pPow - aPow));
  S.result.applied = true;
}

function nextRound() {
  drawUpTo(S.player);
  drawUpTo(S.ai);
  sortHand(S.player.hand);
  S.revealed = null;
  S.result = null;
  if (S.player.hp <= 0 || S.ai.hp <= 0) return endGame();
  if (!S.player.hand.length || !S.ai.hand.length || S.round >= 30) {
    return endGame(S.player.hp > S.ai.hp ? 'player' : 'ai',
      S.player.hp === S.ai.hp ? 'The deck is spent and the lanterns burn equal — Mira keeps the river.' : 'The deck is spent; the brighter lantern wins.');
  }
  S.round++;
  for (const side of [S.player, S.ai]) {
    side.kindle = Math.min(MAX_KINDLE, side.kindle + 1);
    side.burned = false;
  }
  S.phase = 'choose';
  announce(`Round ${S.round}. Choose a card.`);
}

function endGame(winner, reason) {
  S.winner = winner || (S.ai.hp <= 0 && S.player.hp > 0 ? 'player' : 'ai');
  S.endReason = reason || (S.winner === 'player'
    ? "Mira's lantern gutters out over the dark river."
    : 'Your lantern gutters out over the dark river.');
  S.phase = 'over';
  if (!shotMode) (S.winner === 'player' ? sfx.win : sfx.lose)();
  burst(640, 300, S.winner === 'player' ? '#ffd166' : '#5a6a9a', 70);
  announce(S.winner === 'player' ? 'You win the duel.' : 'Mira wins the duel.');
}

function addFloater(x, y, str, color) {
  S.floaters.push({ x, y, str, color, born: performance.now() });
}

function burst(x, y, color, n) {
  for (let i = 0; i < n; i++) {
    const a = rng() * Math.PI * 2;
    const sp = 40 + rng() * 190;
    S.particles.push({
      x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 60,
      life: 0, ttl: 0.6 + rng() * 0.8, color, r: 2 + rng() * 3.4,
    });
  }
}

// ---------- layout ----------
function playerCardRect(i, n) {
  const w = 120, h = 182, gap = 130;
  const total = gap * (n - 1) + w;
  const x = 640 - total / 2 + i * gap;
  const y = 516 - lift[i];
  return { x, y, w, h };
}
function aiCardRect(i, n) {
  const w = 76, h = 108, gap = 62;
  const total = gap * (n - 1) + w;
  return { x: 640 - total / 2 + i * gap, y: 16, w, h };
}

// ---------- rendering ----------
function panel(x, y, w, h, alpha = 0.72) {
  ctx.save();
  ctx.fillStyle = `rgba(13,18,40,${alpha})`;
  rr(ctx, x, y, w, h, 16);
  ctx.fill();
  ctx.strokeStyle = 'rgba(201,164,92,.45)';
  ctx.lineWidth = 1.6;
  rr(ctx, x, y, w, h, 16);
  ctx.stroke();
  ctx.restore();
}

function portrait(x, y, r, suit, label) {
  ctx.save();
  const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.2, x, y, r);
  g.addColorStop(0, SUITS[suit].color);
  g.addColorStop(1, SUITS[suit].deep);
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#e8cf96';
  ctx.stroke();
  suitGlyph(ctx, suit, x, y, r * 0.52, '#ffffff');
  ctx.restore();
  if (label) text(ctx, label, x, y + r + 16, 15, '#eef2ff', { weight: 700, shadow: true });
}

function sideHud(x, y, side, name, suit, isPlayer) {
  panel(x, y, 300, 104);
  portrait(x + 46, y + 44, 30, suit);
  text(ctx, name, x + 88, y + 26, 17.5, '#ffffff', { weight: 800, align: 'left', shadow: true });
  hpBar(ctx, x + 88, y + 40, 188, side.hp, MAX_HP, side.shield);
  text(ctx, 'Kindle', x + 88, y + 84, 13, '#ffcf8a', { weight: 700, align: 'left' });
  kindlePips(ctx, x + 146, y + 84, side.kindle);
  if (side.momentum > 0) {
    ctx.save();
    ctx.fillStyle = '#ffb347';
    rr(ctx, x + 196, y - 11, 96, 22, 11);
    ctx.fill();
    ctx.strokeStyle = '#ffe1ae';
    ctx.lineWidth = 1.6;
    rr(ctx, x + 196, y - 11, 96, 22, 11);
    ctx.stroke();
    ctx.restore();
    text(ctx, `Momentum +${side.momentum}`, x + 244, y + 1, 12.5, '#4a2403', { weight: 800 });
  }
  if (isPlayer && side.burned) {
    text(ctx, 'burned', x + 288, y + 26, 12, '#9aa6c8', { weight: 600, align: 'right' });
  }
}

function suitCyclePanel(x, y) {
  panel(x, y, 196, 232);
  text(ctx, 'THE CYCLE', x + 98, y + 26, 14, '#e8cf96', { weight: 800, spacing: 2 });
  const order = ['ember', 'gale', 'stone', 'tide'];
  const cx = x + 98, cy = y + 102, rad = 52;
  // arrows around the ring
  ctx.save();
  ctx.strokeStyle = 'rgba(232,207,150,.55)';
  ctx.lineWidth = 2.4;
  for (let i = 0; i < 4; i++) {
    const a0 = -Math.PI / 2 + i * Math.PI / 2 + 0.42;
    const a1 = -Math.PI / 2 + (i + 1) * Math.PI / 2 - 0.42;
    ctx.beginPath(); ctx.arc(cx, cy, rad, a0, a1); ctx.stroke();
    const ax = cx + Math.cos(a1) * rad, ay = cy + Math.sin(a1) * rad;
    const tang = a1 + Math.PI / 2;
    ctx.fillStyle = 'rgba(232,207,150,.8)';
    ctx.beginPath();
    ctx.moveTo(ax + Math.cos(tang) * 9, ay + Math.sin(tang) * 9);
    ctx.lineTo(ax + Math.cos(tang + 2.5) * 7, ay + Math.sin(tang + 2.5) * 7);
    ctx.lineTo(ax + Math.cos(tang - 2.5) * 7, ay + Math.sin(tang - 2.5) * 7);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  order.forEach((key, i) => {
    const a = -Math.PI / 2 + i * Math.PI / 2;
    const px = cx + Math.cos(a) * rad, py = cy + Math.sin(a) * rad;
    ctx.save();
    ctx.fillStyle = SUITS[key].deep;
    ctx.beginPath(); ctx.arc(px, py, 25, 0, Math.PI * 2); ctx.fill();
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = SUITS[key].color;
    ctx.stroke();
    suitGlyph(ctx, key, px, py, 14, '#ffffff');
    ctx.restore();
    text(ctx, SUITS[key].name, px, py + (key === 'stone' ? -38 : 38), 12.5, SUITS[key].pale, { weight: 700 });
  });
  text(ctx, 'Beating suit: +3 power', x + 98, y + 210, 13.5, '#cdd8ff', { weight: 600 });
}

function logPanel(x, y) {
  panel(x, y, 196, 232);
  text(ctx, 'CLASH LOG', x + 98, y + 26, 14, '#e8cf96', { weight: 800, spacing: 2 });
  S.log.slice(0, 5).forEach((line, i) => {
    wrapText(line, x + 16, y + 56 + i * 36, 166, 12.5, i === 0 ? '#ffffff' : '#aebadd');
  });
  if (!S.log.length) text(ctx, 'No clashes yet.', x + 98, y + 70, 13, '#aebadd');
}

function wrapText(str, x, y, maxW, size, color) {
  ctx.save();
  ctx.font = `600 ${size}px "Segoe UI", system-ui, sans-serif`;
  ctx.fillStyle = color;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  const words = str.split(' ');
  let line = '';
  let ly = y;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxW && line) {
      ctx.fillText(line, x, ly);
      ly += size + 3;
      line = word;
    } else line = test;
  }
  if (line) ctx.fillText(line, x, ly);
  ctx.restore();
}

function drawTable(t, now) {
  // felt table
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,.6)';
  ctx.shadowBlur = 40;
  ctx.shadowOffsetY = 16;
  const felt = ctx.createRadialGradient(640, 330, 80, 640, 330, 470);
  felt.addColorStop(0, '#1f4d46');
  felt.addColorStop(0.7, '#173d3c');
  felt.addColorStop(1, '#0f2c30');
  ctx.fillStyle = felt;
  ctx.beginPath(); ctx.ellipse(640, 336, 452, 196, 0, 0, Math.PI * 2); ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.lineWidth = 10;
  ctx.strokeStyle = '#6b4423';
  ctx.stroke();
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = 'rgba(232,207,150,.65)';
  ctx.beginPath(); ctx.ellipse(640, 336, 428, 176, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();

  sideHud(24, 18, S.ai, 'Mira, the Tidekeeper', 'tide', false);
  sideHud(24, 596, S.player, 'You, the Lamplighter', 'ember', true);

  // round / deck, top right
  panel(1012, 18, 244, 76);
  text(ctx, `ROUND ${S.round}`, 1134, 42, 20, '#ffffff', { weight: 800, spacing: 2 });
  text(ctx, `Deck: ${S.deck.length} cards`, 1134, 70, 14.5, '#cdd8ff', { weight: 600 });

  // opponent hand (backs)
  S.ai.hand.forEach((_, i) => {
    const r = aiCardRect(i, S.ai.hand.length);
    drawCardBack(ctx, r.x, r.y, r.w, r.h);
  });
  if (S.ai.hand.length) text(ctx, `Mira's hand · ${S.ai.hand.length}`, 640, 140, 13, '#cdd8ff', { weight: 600, shadow: true });

  suitCyclePanel(24, 196);
  logPanel(1060, 196);

  // arena
  const slotW = 150, slotH = 214, slotY = 222;
  for (const sx of [452, 678]) {
    ctx.save();
    ctx.strokeStyle = 'rgba(232,207,150,.4)';
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 7]);
    rr(ctx, sx, slotY, slotW, slotH, 14);
    ctx.stroke();
    ctx.restore();
  }
  text(ctx, 'MIRA', 452 + slotW / 2, slotY - 18, 13, '#9fd0f5', { weight: 800, spacing: 3, shadow: true });
  text(ctx, 'YOU', 678 + slotW / 2, slotY - 18, 13, '#ffc38a', { weight: 800, spacing: 3, shadow: true });

  if (S.revealed) {
    const elapsed = shotMode ? 0.95 : (now - S.revealAt) / 1000;
    const flip = Math.min(1, elapsed / 0.45);
    const ease = 1 - Math.pow(1 - flip, 3);
    const drawRevealed = (card, sx, fromY) => {
      const y = slotY + (fromY - slotY) * (1 - ease);
      const scaleX = Math.abs(Math.cos(flip * Math.PI));
      ctx.save();
      ctx.translate(sx + slotW / 2, y + slotH / 2);
      ctx.scale(Math.max(0.06, scaleX), 1);
      ctx.translate(-slotW / 2, -slotH / 2);
      if (flip < 0.5) drawCardBack(ctx, 0, 0, slotW, slotH);
      else drawCard(ctx, card, 0, 0, slotW, slotH, { lift: true });
      ctx.restore();
    };
    drawRevealed(S.revealed.aCard, 452, 30);
    drawRevealed(S.revealed.pCard, 678, 520);
    if (elapsed > 0.5) {
      // power badges + VS
      for (const [sx, pow, win] of [[452, S.revealed.aPow, S.revealed.aPow > S.revealed.pPow],
                                     [678, S.revealed.pPow, S.revealed.pPow > S.revealed.aPow]]) {
        ctx.save();
        ctx.fillStyle = win ? '#ffd166' : '#2a3568';
        ctx.beginPath(); ctx.arc(sx + slotW / 2, slotY + slotH + 26, 24, 0, Math.PI * 2); ctx.fill();
        ctx.lineWidth = 2.6;
        ctx.strokeStyle = win ? '#fff3cf' : '#7d8fc4';
        ctx.stroke();
        text(ctx, String(pow), sx + slotW / 2, slotY + slotH + 27, 24, win ? '#5a3403' : '#dbe4ff', { weight: 800 });
        ctx.restore();
      }
      text(ctx, 'power', 640, slotY + slotH + 26, 13, '#cdd8ff', { weight: 700, spacing: 1, shadow: true });
    }
  } else {
    // idle lantern in the middle of the table
    const flicker = 0.85 + 0.15 * Math.sin(t * 3.4);
    ctx.save();
    const glow = ctx.createRadialGradient(640, 330, 4, 640, 330, 120);
    glow.addColorStop(0, `rgba(255,190,90,${0.30 * flicker})`);
    glow.addColorStop(1, 'rgba(255,190,90,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(640, 330, 120, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    text(ctx, S.phase === 'choose' ? 'Choose a card to reveal' : '', 640, 330, 21, '#ffe9c4', { weight: 700, shadow: true });
    if (S.phase === 'choose' && S.lastAiSuit) {
      text(ctx, `Mira last played ${SUITS[S.lastAiSuit].name} — ${SUITS[Object.keys(SUITS).find((k) => SUITS[k].beats === S.lastAiSuit)].name} beats it`,
        640, 362, 14.5, '#cdd8ff', { weight: 600, shadow: true });
    }
  }

  // player hand
  S.player.hand.forEach((card, i) => {
    const r = playerCardRect(i, S.player.hand.length);
    const dim = S.phase === 'choose' && !affordable(S.player, card);
    drawCard(ctx, card, r.x, r.y, r.w, r.h, {
      selected: S.selected === i, lift: lift[i] > 6, dim,
    });
    text(ctx, String(i + 1), r.x + r.w / 2, r.y + r.h + 14, 13, 'rgba(205,216,255,.85)', { weight: 700 });
    hits.push({ ...r, action: 'card', index: i });
  });

  // selected card readout
  if (S.phase === 'choose' && S.selected >= 0 && S.player.hand[S.selected]) {
    const card = S.player.hand[S.selected];
    const beats = SUITS[card.suit].beats;
    const cost = cardCost(card);
    text(ctx, `${cardTitle(card)} · power ${card.value}${S.player.momentum ? ` +${Math.min(2, S.player.momentum)} momentum` : ''} · ${cost ? `${cost} Kindle` : 'free'} · ${SUITS[card.suit].name} ${SUITS[card.suit].verb} ${SUITS[beats].name} (+3)`,
      640, 492, 16.5, '#ffe9c4', { weight: 700, shadow: true });
  } else if (S.phase === 'choose') {
    text(ctx, 'Click a card (or press 1–5), then Play. Burn a weak card for +2 Kindle.',
      640, 492, 15.5, 'rgba(205,216,255,.9)', { weight: 600, shadow: true });
  }

  // action buttons
  const canPlay = S.phase === 'choose' && S.selected >= 0 && S.player.hand[S.selected] && affordable(S.player, S.player.hand[S.selected]);
  const canBurnNow = S.phase === 'choose' && S.selected >= 0 && canBurn(S.player);
  const playBtn = { x: 976, y: 540, w: 252, h: 58 };
  const burnBtn = { x: 976, y: 612, w: 252, h: 50 };
  button(ctx, playBtn.x, playBtn.y, playBtn.w, playBtn.h, 'PLAY CARD  ▸', {
    primary: true, enabled: canPlay, hover: inRect(mouse, playBtn),
  });
  button(ctx, burnBtn.x, burnBtn.y, burnBtn.w, burnBtn.h, 'BURN FOR +2 KINDLE', {
    enabled: canBurnNow, hover: inRect(mouse, burnBtn), size: 16,
  });
  hits.push({ ...playBtn, action: 'play' }, { ...burnBtn, action: 'burn' });

  // help + mute buttons, top right under deck panel
  const helpBtn = { x: 1148, y: 108, w: 52, h: 40 };
  const muteBtn = { x: 1088, y: 108, w: 52, h: 40 };
  button(ctx, helpBtn.x, helpBtn.y, helpBtn.w, helpBtn.h, '?', { hover: inRect(mouse, helpBtn), size: 20 });
  button(ctx, muteBtn.x, muteBtn.y, muteBtn.w, muteBtn.h, isMuted() ? '✕♪' : '♪', { hover: inRect(mouse, muteBtn), size: 18 });
  hits.push({ ...helpBtn, action: 'help' }, { ...muteBtn, action: 'mute' });

  if (S.banner && now < S.bannerUntil) {
    panel(390, 452, 500, 46, 0.9);
    text(ctx, S.banner, 640, 476, 17, '#ffd166', { weight: 800 });
  }
}

function drawTitle(t) {
  // dim the table behind
  ctx.fillStyle = 'rgba(6,9,24,.45)';
  ctx.fillRect(0, 0, W, H);
  // hero lantern glow
  const flicker = 0.88 + 0.12 * Math.sin(t * 3.2);
  ctx.save();
  const glow = ctx.createRadialGradient(640, 196, 10, 640, 196, 330);
  glow.addColorStop(0, `rgba(255,190,90,${0.38 * flicker})`);
  glow.addColorStop(1, 'rgba(255,190,90,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(640, 196, 330, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  text(ctx, 'LANTERNFALL', 640, 150, 88, '#ffe9c4', {
    weight: 800, font: 'Georgia, "Times New Roman", serif', spacing: 10, shadow: true,
  });
  text(ctx, 'A  D U E L  O F  E M B E R  &  T I D E', 640, 208, 19, '#ffd166', { weight: 700, spacing: 3, shadow: true });

  // the four suits in a row
  ['ember', 'gale', 'stone', 'tide'].forEach((key, i) => {
    const x = 640 + (i - 1.5) * 150;
    const bob = Math.sin(t * 1.6 + i * 1.4) * 6;
    ctx.save();
    ctx.fillStyle = SUITS[key].deep;
    ctx.beginPath(); ctx.arc(x, 292 + bob, 40, 0, Math.PI * 2); ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = SUITS[key].color;
    ctx.stroke();
    suitGlyph(ctx, key, x, 292 + bob, 23, '#ffffff');
    ctx.restore();
    text(ctx, SUITS[key].name.toUpperCase(), x, 352 + bob, 15, SUITS[key].pale, { weight: 800, spacing: 2, shadow: true });
    if (i < 3) text(ctx, '›', x + 75, 292, 30, 'rgba(255,233,196,.7)', { weight: 800 });
  });
  text(ctx, 'Ember scorches Gale · Gale erodes Stone · Stone dams Tide · Tide quenches Ember',
    640, 398, 16.5, '#dbe4ff', { weight: 600, shadow: true });

  panel(340, 424, 600, 118, 0.78);
  const lines = [
    'Both duelists reveal a card each round. Higher power wounds the loser.',
    'Great cards cost Kindle — burn a weak card to kindle your flame.',
    'Snuff out Mira’s lantern (24 life) before she snuffs out yours.',
  ];
  lines.forEach((line, i) => text(ctx, line, 640, 452 + i * 30, 16.5, '#eef2ff', { weight: 600 }));

  const begin = { x: 490, y: 566, w: 300, h: 62 };
  button(ctx, begin.x, begin.y, begin.w, begin.h, 'BEGIN THE DUEL', {
    primary: true, hover: inRect(mouse, begin), size: 21,
  });
  hits.push({ ...begin, action: 'begin' });
  text(ctx, 'Mouse or keys 1–5 · Enter to play · B burn · H help · M mute', 640, 660, 14.5, 'rgba(205,216,255,.85)', { weight: 600, shadow: true });
  text(ctx, `seed ${seed}`, 640, 688, 12, 'rgba(160,175,220,.6)', { weight: 500 });
}

function drawOver(t) {
  ctx.save();
  const felt = ctx.createRadialGradient(640, 360, 80, 640, 360, 520);
  felt.addColorStop(0, 'rgba(31,77,70,.55)');
  felt.addColorStop(1, 'rgba(15,44,48,.25)');
  ctx.fillStyle = felt;
  ctx.beginPath(); ctx.ellipse(640, 366, 470, 230, 0, 0, Math.PI * 2); ctx.fill();
  ctx.lineWidth = 8;
  ctx.strokeStyle = 'rgba(107,68,35,.6)';
  ctx.stroke();
  ctx.restore();
  ctx.fillStyle = 'rgba(6,9,24,.45)';
  ctx.fillRect(0, 0, W, H);
  const won = S.winner === 'player';
  const flicker = 0.88 + 0.12 * Math.sin(t * 3.2);
  ctx.save();
  const glow = ctx.createRadialGradient(640, 210, 10, 640, 210, 360);
  glow.addColorStop(0, won ? `rgba(255,205,100,${0.42 * flicker})` : 'rgba(90,110,180,.30)');
  glow.addColorStop(1, 'rgba(255,205,100,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(640, 210, 360, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  text(ctx, won ? 'YOUR LANTERN PREVAILS' : 'THE RIVER GOES DARK', 640, 168, 54, won ? '#ffe9c4' : '#b9c6ee', {
    weight: 800, font: 'Georgia, "Times New Roman", serif', spacing: 4, shadow: true,
  });
  text(ctx, won ? '★  VICTORY  ★' : 'DEFEAT', 640, 222, 26, won ? '#ffd166' : '#8fa3d9', { weight: 800, spacing: 6, shadow: true });
  text(ctx, S.endReason, 640, 264, 17.5, '#dbe4ff', { weight: 600, shadow: true });

  panel(420, 300, 440, 196, 0.85);
  const rows = [
    ['Rounds played', S.round],
    ['Clashes won', S.stats.clashesWon],
    ['Damage dealt', S.stats.dealt],
    ['Damage taken', S.stats.taken],
    ['Hardest hit', S.stats.best],
    ['Cards burned', S.stats.burned],
    ['Your life left', Math.max(0, S.player.hp)],
  ];
  rows.forEach(([label, value], i) => {
    const y = 330 + i * 24;
    text(ctx, label, 462, y, 16, '#aebadd', { weight: 600, align: 'left' });
    text(ctx, String(value), 818, y, 16.5, '#ffffff', { weight: 800, align: 'right' });
  });

  const again = { x: 490, y: 528, w: 300, h: 60 };
  button(ctx, again.x, again.y, again.w, again.h, 'LIGHT IT AGAIN', {
    primary: true, hover: inRect(mouse, again), size: 20,
  });
  hits.push({ ...again, action: 'restart' });
  text(ctx, 'or press R', 640, 616, 14, 'rgba(205,216,255,.8)', { weight: 600 });
}

function drawHelp() {
  ctx.fillStyle = 'rgba(6,9,24,.72)';
  ctx.fillRect(0, 0, W, H);
  panel(290, 96, 700, 528, 0.96);
  text(ctx, 'HOW TO PLAY', 640, 140, 32, '#ffe9c4', {
    weight: 800, font: 'Georgia, serif', spacing: 4,
  });
  const lines = [
    ['The duel', 'You and Mira each hold 5 cards from one 36-card deck (four suits, 1–9).'],
    ['', 'Every round you both reveal a card at once.'],
    ['Power', 'Printed value, +3 if your suit beats hers, +1/+2 for a winning streak.'],
    ['Damage', 'The loser takes 2 + the power difference (max 10). A tie wounds both for 2.'],
    ['Kindle', 'Cards cost 0–3 Kindle (pips on the card). You gain 1 Kindle each round.'],
    ['', 'Burn one card per round (B) to gain +2 Kindle and draw a replacement.'],
    ['Specials', '1 Spark — win the clash to heal 4.   5 Warden — gain 3 shield.'],
    ['', '9 Crown — even in defeat it flares back for 3 damage. Shield blocks first.'],
    ['Winning', 'Reduce Mira from 24 life to 0. If the deck runs dry, brighter lantern wins.'],
    ['Keys', '1–5 select · Enter/Space play · B burn · H help · M mute · R restart'],
  ];
  lines.forEach(([head, body], i) => {
    const y = 192 + i * 36;
    if (head) text(ctx, head, 336, y, 16.5, '#ffd166', { weight: 800, align: 'left' });
    text(ctx, body, 452, y, 15.5, '#eef2ff', { weight: 500, align: 'left' });
  });
  const close = { x: 540, y: 556, w: 200, h: 48 };
  button(ctx, close.x, close.y, close.w, close.h, 'CLOSE', { primary: true, hover: inRect(mouse, close) });
  hits.push({ ...close, action: 'help' });
}

function inRect(p, r) {
  return p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
}

// ---------- main loop ----------
function frame(nowMs) {
  const now = shotMode ? 12340 : nowMs;
  const t = now / 1000;
  hits = [];

  // reveal timing
  if (S.phase === 'reveal' && !shotMode) {
    const elapsed = (nowMs - S.revealAt) / 1000;
    if (elapsed > 0.55 && !S.impacted) {
      S.impacted = true;
      resolveClash();
    }
    if (elapsed > 2.15) nextRound();
  }

  // hover + lift easing
  S.hover = -1;
  if (S.phase === 'choose') {
    S.player.hand.forEach((_, i) => {
      const r = playerCardRect(i, S.player.hand.length);
      if (inRect(mouse, { ...r, y: 500, h: 200 })) S.hover = i;
    });
  }
  for (let i = 0; i < lift.length; i++) {
    const target = (i === S.hover ? 22 : 0) + (i === S.selected ? 16 : 0);
    lift[i] += (target - lift[i]) * (shotMode ? 1 : 0.22);
  }

  // particles + floaters
  const dt = 1 / 60;
  S.particles = S.particles.filter((p) => (p.life += dt) < p.ttl);
  for (const p of S.particles) {
    p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 130 * dt; p.vx *= 0.985;
  }
  S.floaters = S.floaters.filter((f) => now - f.born < 1600);
  shake *= 0.88;
  if (shake < 0.2) shake = 0;

  ctx.setTransform(view.dpr * view.scale, 0, 0, view.dpr * view.scale, view.dpr * view.ox, view.dpr * view.oy);
  ctx.save();
  if (shake && !shotMode) {
    ctx.translate((rng() - 0.5) * shake, (rng() - 0.5) * shake);
  }
  background(ctx, t, lanterns);
  if (S.phase === 'title') drawTitle(t);
  else if (S.phase === 'over') drawOver(t);
  else drawTable(t, now);
  if (S.help) drawHelp();

  for (const p of S.particles) {
    ctx.save();
    ctx.globalAlpha = 1 - p.life / p.ttl;
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  for (const f of S.floaters) {
    const age = (now - f.born) / 1600;
    ctx.save();
    ctx.globalAlpha = age < 0.75 ? 1 : 1 - (age - 0.75) / 0.25;
    text(ctx, f.str, f.x, f.y - age * 46, 26, f.color, { weight: 800, shadow: true });
    ctx.restore();
  }
  ctx.restore();
  requestAnimationFrame(frame);
}

// ---------- input ----------
function toGame(e) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (e.clientX - rect.left - view.ox) / view.scale,
    y: (e.clientY - rect.top - view.oy) / view.scale,
  };
}

canvas.addEventListener('pointermove', (e) => { mouse = toGame(e); });
canvas.addEventListener('pointerdown', (e) => {
  mouse = toGame(e);
  // topmost hit wins: buttons were pushed after cards
  for (let i = hits.length - 1; i >= 0; i--) {
    if (!inRect(mouse, hits[i])) continue;
    handleAction(hits[i]);
    return;
  }
});

function handleAction(hit) {
  if (S.help && hit.action !== 'help') return;
  switch (hit.action) {
    case 'begin':
      S.phase = 'choose';
      sfx.flip();
      announce('Round 1. Choose a card.');
      break;
    case 'restart': {
      const keepSeed = seed + S.round * 7919 + Math.floor(Math.random() * 1000);
      location.search = `?seed=${keepSeed}`;
      break;
    }
    case 'card':
      if (S.phase !== 'choose') return;
      if (S.selected === hit.index) playSelected();
      else { S.selected = hit.index; sfx.select(); }
      break;
    case 'play':
      if (S.phase === 'choose') playSelected();
      break;
    case 'burn':
      if (S.phase === 'choose' && S.selected >= 0 && canBurn(S.player)) {
        burnCard('player', S.selected);
      } else sfx.denied();
      break;
    case 'help':
      S.help = !S.help;
      sfx.select();
      break;
    case 'mute':
      setMuted(!isMuted());
      if (!isMuted()) sfx.select();
      break;
  }
}

window.addEventListener('keydown', (e) => {
  const key = e.key.toLowerCase();
  if (key === 'm') { handleAction({ action: 'mute' }); return; }
  if (key === 'h' || key === 'escape') { S.help = key === 'h' ? !S.help : false; return; }
  if (S.help) return;
  if (S.phase === 'title' && (key === 'enter' || key === ' ')) { handleAction({ action: 'begin' }); return; }
  if (S.phase === 'over' && (key === 'r' || key === 'enter')) { handleAction({ action: 'restart' }); return; }
  if (S.phase !== 'choose') return;
  if (key >= '1' && key <= '5') {
    const i = Number(key) - 1;
    if (i < S.player.hand.length) { S.selected = i; sfx.select(); }
  } else if (key === 'enter' || key === ' ') {
    e.preventDefault();
    playSelected();
  } else if (key === 'b') {
    handleAction({ action: 'burn' });
  } else if (key === 'arrowleft' || key === 'arrowright') {
    const n = S.player.hand.length;
    const cur = S.selected < 0 ? 0 : S.selected;
    S.selected = (cur + (key === 'arrowright' ? 1 : n - 1)) % n;
    sfx.select();
  }
});

function resize() {
  view.dpr = Math.min(2, window.devicePixelRatio || 1);
  const vw = window.innerWidth, vh = window.innerHeight;
  view.scale = Math.min(vw / W, vh / H);
  view.ox = (vw - W * view.scale) / 2;
  view.oy = (vh - H * view.scale) / 2;
  canvas.width = Math.round(vw * view.dpr);
  canvas.height = Math.round(vh * view.dpr);
  canvas.style.width = `${vw}px`;
  canvas.style.height = `${vh}px`;
  // letterbox backdrop
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#070b1d';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
}
window.addEventListener('resize', resize);

// ---------- deterministic screenshot states ----------
function applyShot(mode) {
  const card = (suit, value) => ({ id: `${suit}-${value}`, suit, value });
  if (mode === 'title') return;
  S.round = 4;
  S.player.hp = 18; S.player.shield = 3; S.player.kindle = 4; S.player.momentum = 1;
  S.ai.hp = 15; S.ai.shield = 0; S.ai.kindle = 3; S.ai.momentum = 0;
  S.player.hand = [card('ember', 2), card('tide', 5), card('gale', 8), card('stone', 4), card('ember', 9)];
  S.ai.hand = [card('tide', 3), card('gale', 6), card('stone', 7), card('ember', 5)];
  S.deck = S.deck.slice(0, 17);
  S.log = [
    'Ember Keeper (11) beats Gale Warden (5) for 8.',
    'Your Warden raises +3 shield.',
    'Mira burns a card for Kindle.',
    'Tide Singer (7) beats Ember Scout (3) for 6.',
  ];
  S.stats = { dealt: 13, taken: 9, best: 7, burned: 1, clashesWon: 2 };
  if (mode === 'table') {
    S.phase = 'reveal';
    S.revealed = { pCard: card('ember', 7), aCard: card('gale', 5), pPow: 11, aPow: 5 };
    S.impacted = true;
    S.floaters = [{ x: 356, y: 82, str: '-8', color: '#ff7a6b', born: 12340 - 500 }];
  } else if (mode === 'win') {
    S.ai.hp = 0;
    S.phase = 'over';
    S.winner = 'player';
    S.endReason = "Mira's lantern gutters out over the dark river.";
    S.round = 8;
    S.stats = { dealt: 24, taken: 11, best: 8, burned: 2, clashesWon: 5 };
  } else if (mode === 'loss') {
    S.player.hp = 0;
    S.ai.hp = 9;
    S.phase = 'over';
    S.winner = 'ai';
    S.endReason = 'Your lantern gutters out over the dark river.';
    S.round = 9;
    S.stats = { dealt: 15, taken: 24, best: 6, burned: 3, clashesWon: 3 };
  }
}

newGame();
if (shotMode) applyShot(shotMode);
resize();
requestAnimationFrame(frame);
