// The Lanterntide card pool. Four suits, told apart by colour AND shape so a
// card reads at thumbnail size: Ember ◆, Tide ●, Thorn ▲, Star ✦.
// Every card is an original creature or spell of the drowned lighthouse.

export const SUITS = {
  ember: { glyph: '◆', name: 'Ember', hue: '#ff7a45' },
  tide:  { glyph: '●', name: 'Tide',  hue: '#3ec6e0' },
  thorn: { glyph: '▲', name: 'Thorn', hue: '#7ed957' },
  star:  { glyph: '✦', name: 'Star',  hue: '#ffd166' },
};

// cost / power / health, plus at most one keyword so the card face stays clean.
export const CARD_POOL = [
  { id: 'cinder-imp',     name: 'Cinder Imp',     suit: 'ember', cost: 1, power: 2, health: 1, keyword: 'Rush',   art: 'imp',     text: 'Rush. It arrives already swinging.' },
  { id: 'tide-sprite',    name: 'Tide Sprite',    suit: 'tide',  cost: 1, power: 1, health: 2, keyword: 'Surge',  art: 'sprite',  text: 'Surge: draw a card.' },
  { id: 'thorn-pup',      name: 'Thorn Pup',      suit: 'thorn', cost: 1, power: 1, health: 3, keyword: 'Guard',  art: 'pup',     text: 'Guard. Small, brave, pointy.' },
  { id: 'lantern-moth',   name: 'Lantern Moth',   suit: 'star',  cost: 2, power: 2, health: 2, keyword: 'Mend',   art: 'moth',    text: 'Mend 2: heal your hero.' },
  { id: 'reef-brute',     name: 'Reef Brute',     suit: 'tide',  cost: 2, power: 3, health: 2, keyword: '',       art: 'brute',   text: 'It lifts anchors for fun.' },
  { id: 'current-dancer', name: 'Current Dancer', suit: 'tide',  cost: 2, power: 2, health: 3, keyword: 'Rush',   art: 'dancer',  text: 'Rush. The current carries her in.' },
  { id: 'ember-knight',   name: 'Ember Knight',   suit: 'ember', cost: 3, power: 4, health: 3, keyword: 'Pierce', art: 'knight',  text: 'Pierce. Her lance does not stop.' },
  { id: 'kelp-warden',    name: 'Kelp Warden',    suit: 'thorn', cost: 3, power: 2, health: 6, keyword: 'Guard',  art: 'warden',  text: 'Guard. A wall that hums.' },
  { id: 'storm-eel',      name: 'Storm Eel',      suit: 'star',  cost: 3, power: 3, health: 3, keyword: 'Surge',  art: 'eel',     text: 'Surge: draw a card.' },
  { id: 'bell-golem',     name: 'Bell Golem',     suit: 'star',  cost: 4, power: 3, health: 5, keyword: 'Mend',   art: 'golem',   text: 'Mend 3. Its toll mends the keeper.' },
  { id: 'starfall-roc',   name: 'Starfall Roc',   suit: 'star',  cost: 4, power: 5, health: 3, keyword: 'Rush',   art: 'roc',     text: 'Rush. It falls like a verdict.' },
  { id: 'abyss-leviathan',name: 'Abyss Leviathan',suit: 'tide',  cost: 5, power: 6, health: 6, keyword: 'Pierce', art: 'leviathan', text: 'Pierce. The deep sends its regards.' },
  { id: 'ember-volley',   name: 'Ember Volley',   suit: 'ember', cost: 3, power: 0, health: 0, keyword: 'Spell',  art: 'volley',  text: 'Deal 2 to the strongest enemy creature and 1 to its hero.' },
  { id: 'second-wind',    name: 'Second Wind',    suit: 'thorn', cost: 1, power: 0, health: 0, keyword: 'Spell',  art: 'wind',    text: 'Heal your hero 3 and draw a card.' },
];

export const cardById = (id) => CARD_POOL.find((c) => c.id === id);
export const isSpell = (card) => card.keyword === 'Spell';

// A 26-card deck: two copies of everything, seeded shuffle so a duel can be
// replayed from its seed (the screenshots use fixed seeds).
export function buildDeck(rng) {
  const deck = [];
  for (const card of CARD_POOL) deck.push(card.id, card.id);
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

// Small deterministic PRNG (mulberry32) — same seed, same duel, every time.
export function makeRng(seed) {
  let a = seed >>> 0 || 1;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
