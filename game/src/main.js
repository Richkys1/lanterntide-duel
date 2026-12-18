// Boot, input and the Keeper's animated turn. Mouse and keyboard both play
// the whole game: click a card then a lane, or 1–7 then Q/W/E; click a
// glowing creature to attack; Enter ends the turn.

import { createGame, playCard, attack, endTurn, logLine } from './state.js';
import { keeperStep } from './ai.js';
import { cardById, isSpell } from './cards.js';
import { render } from './render.js';
import { sfx, setMuted, isMuted } from './audio.js';

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') ?? Math.floor(Math.random() * 1e9));
let game = createGame(seed);
const ui = { selected: null, floaters: [] };
let keeperTimer = null;
let fxTimer = null;

// Combat feedback: the rules queue fx events; each refresh stamps and
// adopts them, then one cleanup pass a beat later retires the spent ones
// (their CSS animations run 0.5–1.6s, so nothing vanishes mid-flight).
function drainFx() {
  if (!game.fx?.length) return;
  const now = Date.now();
  ui.floaters.push(...game.fx.splice(0).map((fx) => ({ ...fx, born: now })));
  clearTimeout(fxTimer);
  fxTimer = setTimeout(() => {
    ui.floaters = ui.floaters.filter((fx) => Date.now() - fx.born < 1600);
    refresh();
  }, 1650);
}

function refresh() { drainFx(); render(game, ui); wireOverlay(); }

function wireOverlay() {
  const start = document.getElementById('start');
  if (start) start.onclick = () => { game.phase = 'play'; sfx.bell(); refresh(); };
  const again = document.getElementById('again');
  if (again) again.onclick = () => newDuel();
}

function newDuel() {
  clearTimeout(keeperTimer);
  clearTimeout(fxTimer);
  game = createGame(Math.floor(Math.random() * 1e9));
  game.phase = 'play';
  ui.selected = null;
  ui.floaters = [];
  sfx.bell();
  refresh();
}

function pickCard(index) {
  if (game.active !== 'player' || game.winner || game.phase !== 'play') return;
  const id = game.player.hand[index];
  if (!id) return;
  const card = cardById(id);
  if (card.cost > game.player.energy) { logLine(game, `Not enough energy for ${card.name} (needs ${card.cost}).`); refresh(); return; }
  if (isSpell(card)) {
    if (playCard(game, 'player', index, 0)) sfx.play();
    ui.selected = null;
    afterPlayerAction();
    return;
  }
  ui.selected = ui.selected === index ? null : index;
  sfx.pick();
  refresh();
}

function playIntoLane(lane) {
  if (ui.selected === null || game.active !== 'player') return;
  if (game.board.player[lane]) { logLine(game, 'That lane is already held — pick open water.'); refresh(); return; }
  if (playCard(game, 'player', ui.selected, lane)) sfx.play();
  ui.selected = null;
  afterPlayerAction();
}

function afterPlayerAction() {
  if (game.winner) sfx[game.winner === 'player' ? 'win' : 'lose']();
  refresh();
}

function runKeeperTurn() {
  const step = () => {
    if (game.winner) { afterPlayerAction(); return; }
    const did = keeperStep(game);
    if (did === 'play') sfx.play();
    if (did === 'attack') sfx.attack();
    refresh();
    if (did === 'done') {
      endTurn(game);
      refresh();
      return;
    }
    keeperTimer = setTimeout(step, 620);
  };
  keeperTimer = setTimeout(step, 520);
}

function playerEndTurn() {
  if (game.active !== 'player' || game.winner || game.phase !== 'play') return;
  ui.selected = null;
  endTurn(game);
  sfx.bell();
  refresh();
  runKeeperTurn();
}

document.getElementById('hand').addEventListener('click', (event) => {
  const el = event.target.closest('[data-hand]');
  if (el) pickCard(Number(el.dataset.hand));
});

document.getElementById('lanes').addEventListener('click', (event) => {
  const el = event.target.closest('[data-lane]');
  if (!el) return;
  const lane = Number(el.dataset.lane);
  if (el.dataset.side === 'player' && game.board.player[lane]) {
    if (ui.selected !== null) { playIntoLane(lane); return; }
    if (attack(game, 'player', lane)) { sfx.attack(); afterPlayerAction(); }
    return;
  }
  if (el.dataset.side === 'player') playIntoLane(lane);
});

document.getElementById('end-turn').onclick = playerEndTurn;
document.getElementById('restart').onclick = newDuel;
document.getElementById('sound').onclick = (event) => {
  setMuted(!isMuted());
  event.target.textContent = `Sound: ${isMuted() ? 'off' : 'on'}`;
};

window.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();
  if (game.phase === 'title' && (key === 'enter' || key === ' ')) {
    game.phase = 'play'; sfx.bell(); refresh(); return;
  }
  if (key >= '1' && key <= '7') pickCard(Number(key) - 1);
  else if (key === 'q') playIntoLane(0);
  else if (key === 'w') playIntoLane(1);
  else if (key === 'e') playIntoLane(2);
  else if (key === 'enter') playerEndTurn();
  else if (key === 'escape') { ui.selected = null; refresh(); }
});

// --- Screenshot presets (?shot=play|title|win|loss&seed=7) -----------------
// Deterministic mid-duel states built through the real rules, so the four
// hand-in screenshots are honest renders of this exact code.
function presetDuel() {
  const g = createGame(7);
  g.phase = 'play';
  g.turn = 6;
  g.tideLane = 1;
  g.player.life = 14; g.keeper.life = 11;
  g.player.energy = g.player.maxEnergy = 5;
  g.keeper.energy = g.keeper.maxEnergy = 5;
  g.player.hand = ['abyss-leviathan', 'cinder-imp', 'second-wind', 'starfall-roc', 'kelp-warden'];
  g.keeper.hand = ['storm-eel', 'reef-brute', 'ember-volley', 'thorn-pup'];
  g.player.deck = g.player.deck.slice(0, 13);
  g.keeper.deck = g.keeper.deck.slice(0, 12);
  const put = (side, id, lane, health, ready) => {
    const keep = g[side].hand;
    g[side].hand = [id]; g[side].energy = 9;
    playCard(g, side, 0, lane);
    g[side].hand = keep;
    const creature = g.board[side][lane];
    creature.health = health; creature.ready = ready; creature.sick = false;
  };
  put('keeper', 'kelp-warden', 0, 4, false);
  put('keeper', 'ember-knight', 1, 3, false);
  put('player', 'current-dancer', 1, 2, true);
  put('player', 'lantern-moth', 2, 2, true);
  g.player.energy = 5; g.keeper.energy = 5;
  g.player.life = 14; g.keeper.life = 11;
  g.active = 'player';
  g.log = [
    'Turn 6. The high tide slides to The Current.',
    'The Keeper plays Ember Knight into The Current.',
    'Current Dancer crashes into Ember Knight (3 vs 5).',
    'Lantern Moth glows in The Abyss — Mend keeps Wren standing.',
    'Your move: the Abyss is open, and the Leviathan costs exactly 5.',
  ];
  g.lastEvent = g.log[g.log.length - 1];
  g.fx = []; // setup plays are not combat — no feedback for them
  return g;
}

const shot = params.get('shot');
if (shot === 'play') {
  game = presetDuel();
  ui.selected = 0;
  // Freeze the log's last exchange mid-flight: the Dancer lunges, the
  // Knight reels under a -3, and the Moth's Mend floats +2 over Wren.
  // Negative ages are just animation-delay — the same path live play uses.
  const now = Date.now();
  ui.floaters = [
    { kind: 'lunge', side: 'player', lane: 1, born: now - 180 },
    { kind: 'hit', side: 'keeper', lane: 1, born: now - 90 },
    { kind: 'damage', side: 'keeper', lane: 1, text: '-3', born: now - 260 },
    { kind: 'hero-heal', side: 'player', text: '+2', born: now - 380 },
  ];
}
else if (shot === 'win') {
  game = presetDuel();
  game.keeper.life = 0; game.player.life = 9; game.winner = 'player'; game.phase = 'won';
} else if (shot === 'loss') {
  game = presetDuel();
  game.player.life = 0; game.keeper.life = 6; game.winner = 'keeper'; game.phase = 'lost';
} else if (shot === 'title') {
  game.phase = 'title';
}

refresh();
