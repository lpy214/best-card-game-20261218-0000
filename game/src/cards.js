// Lanternfall card definitions: four original suits in a cycle of advantage.
// Ember scorches Gale, Gale erodes Stone, Stone dams Tide, Tide quenches Ember.

export const SUITS = {
  ember: { key: 'ember', name: 'Ember', beats: 'gale',  color: '#ff8a3c', deep: '#8a2f12', pale: '#ffe3c2', verb: 'scorches' },
  tide:  { key: 'tide',  name: 'Tide',  beats: 'ember', color: '#3fa9e0', deep: '#144a73', pale: '#d3ecff', verb: 'quenches' },
  gale:  { key: 'gale',  name: 'Gale',  beats: 'stone', color: '#3fd08c', deep: '#14603e', pale: '#d2f5e2', verb: 'erodes' },
  stone: { key: 'stone', name: 'Stone', beats: 'tide',  color: '#b48ce8', deep: '#4a2a73', pale: '#ecdefc', verb: 'dams' },
};
export const SUIT_KEYS = Object.keys(SUITS);

const TITLES = ['', 'Spark', 'Drift', 'Scout', 'Singer', 'Warden', 'Dancer', 'Keeper', 'Herald', 'Crown'];

export function cardTitle(card) {
  return `${SUITS[card.suit].name} ${TITLES[card.value]}`;
}

// Kindle cost: cheap sparks are free, crowns are dear.
export function cardCost(card) {
  if (card.value <= 3) return 0;
  if (card.value <= 6) return 1;
  if (card.value <= 8) return 2;
  return 3;
}

export function cardRule(card) {
  if (card.value === 1) return 'Win: heal 4';
  if (card.value === 5) return 'Gain 3 shield';
  if (card.value === 9) return 'Lose: deal 3';
  return '';
}

export function buildDeck() {
  const deck = [];
  let id = 0;
  for (const suit of SUIT_KEYS) {
    for (let value = 1; value <= 9; value++) deck.push({ id: id++, suit, value });
  }
  return deck; // 36 cards
}

// Clash power: printed value, +3 when your suit beats theirs, + momentum (0..2).
export function clashPower(card, foeCard, momentum) {
  let power = card.value + Math.min(2, momentum);
  if (SUITS[card.suit].beats === foeCard.suit) power += 3;
  return power;
}
