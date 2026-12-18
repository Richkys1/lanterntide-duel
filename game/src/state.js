// Duel state and rules. Pure logic, no DOM: the renderer reads this, the
// Keeper AI drives the same functions the player's clicks do, so both sides
// play by exactly one rulebook.

import { buildDeck, cardById, isSpell, makeRng } from './cards.js';

export const LANES = [
  { id: 'shallows', name: 'The Shallows', note: 'warm water, quick tempers' },
  { id: 'current',  name: 'The Current',  note: 'everything here moves twice' },
  { id: 'abyss',    name: 'The Abyss',    note: 'the light barely reaches' },
];

export const START_LIFE = 20;
export const MAX_HAND = 7;
let nextUid = 1;

function makeSide(name, title, deck) {
  return {
    name, title, life: START_LIFE, maxLife: START_LIFE,
    energy: 0, maxEnergy: 0, deck, hand: [], discard: [], fatigue: 0,
  };
}

export function createGame(seed = 1) {
  const rng = makeRng(seed);
  const game = {
    seed, rng, turn: 1, active: 'player', phase: 'title',
    tideLane: 1, winner: null, log: [], lastEvent: '',
    player: makeSide('Wren', 'Lantern-keeper of the last light', buildDeck(rng)),
    keeper: makeSide('The Drowned Keeper', 'He keeps what the sea took', buildDeck(rng)),
    board: { player: [null, null, null], keeper: [null, null, null] },
  };
  for (let i = 0; i < 4; i++) { drawCard(game, 'player', true); drawCard(game, 'keeper', true); }
  startTurn(game, 'player');
  logLine(game, 'The lantern is lit. The Drowned Keeper rises to answer.');
  return game;
}

export function logLine(game, text) {
  game.log.push(text);
  if (game.log.length > 40) game.log.shift();
  game.lastEvent = text;
}

export function drawCard(game, sideKey, silent = false) {
  const side = game[sideKey];
  if (side.deck.length === 0) {
    side.fatigue += 1;
    side.life -= side.fatigue;
    if (!silent) logLine(game, `${side.name}'s deck is dry — fatigue bites for ${side.fatigue}.`);
    checkWinner(game);
    return null;
  }
  const id = side.deck.pop();
  if (side.hand.length >= MAX_HAND) {
    side.discard.push(id);
    if (!silent) logLine(game, `${side.name}'s hand is full; ${cardById(id).name} drifts away.`);
    return null;
  }
  side.hand.push(id);
  return id;
}

export function startTurn(game, sideKey) {
  const side = game[sideKey];
  game.active = sideKey;
  side.maxEnergy = Math.min(3 + Math.floor((game.turn - 1) / 1), 7);
  if (sideKey === 'keeper') side.maxEnergy = Math.min(3 + game.turn - 1, 7);
  side.energy = side.maxEnergy;
  for (const creature of game.board[sideKey]) {
    if (creature) { creature.ready = true; creature.sick = false; }
  }
}

export function tideBonus(game, lane) {
  return lane === game.tideLane ? 1 : 0;
}

export function effectivePower(game, sideKey, lane) {
  const creature = game.board[sideKey][lane];
  if (!creature) return 0;
  return creature.power + tideBonus(game, lane);
}

// Playing a card. Creatures need a free lane; spells resolve at once.
// Returns a short event string, or null when the play is not legal.
export function playCard(game, sideKey, handIndex, lane) {
  const side = game[sideKey];
  const foeKey = sideKey === 'player' ? 'keeper' : 'player';
  const id = side.hand[handIndex];
  if (!id || game.winner) return null;
  const card = cardById(id);
  if (card.cost > side.energy) return null;
  if (!isSpell(card) && game.board[sideKey][lane]) return null;

  side.energy -= card.cost;
  side.hand.splice(handIndex, 1);

  if (isSpell(card)) {
    side.discard.push(id);
    if (id === 'second-wind') {
      side.life = Math.min(side.maxLife, side.life + 3);
      drawCard(game, sideKey);
      logLine(game, `${side.name} casts Second Wind — breath returns, a card follows.`);
    } else {
      const targets = game.board[foeKey].filter(Boolean)
        .sort((a, b) => b.power - a.power);
      if (targets[0]) damageCreature(game, foeKey, targets[0].lane, 2);
      game[foeKey].life -= 1;
      logLine(game, `${side.name} looses an Ember Volley over the water.`);
    }
    checkWinner(game);
    return 'spell';
  }

  const creature = {
    uid: nextUid++, id, lane, power: card.power, health: card.health,
    maxHealth: card.health, keyword: card.keyword,
    sick: card.keyword !== 'Rush', ready: card.keyword === 'Rush',
  };
  game.board[sideKey][lane] = creature;
  logLine(game, `${side.name} plays ${card.name} into ${LANES[lane].name}.`);

  if (card.keyword === 'Surge') { drawCard(game, sideKey); logLine(game, 'Surge — the tide brings another card.'); }
  if (card.keyword === 'Mend') {
    const heal = id === 'bell-golem' ? 3 : 2;
    side.life = Math.min(side.maxLife, side.life + heal);
    logLine(game, `Mend — ${side.name} recovers ${heal} life.`);
  }
  return 'creature';
}

export function damageCreature(game, sideKey, lane, amount) {
  const creature = game.board[sideKey][lane];
  if (!creature || amount <= 0) return 0;
  creature.health -= amount;
  if (creature.health <= 0) {
    game.board[sideKey][lane] = null;
    game[sideKey].discard.push(creature.id);
    logLine(game, `${cardById(creature.id).name} sinks beneath the lantern light.`);
    return amount + creature.health; // overkill, for Pierce
  }
  return 0;
}

// A ready creature strikes across its lane: the opposing creature if one
// stands there (a Guard anywhere opposite must be answered first is NOT the
// rule here — the lane is the contract), otherwise the hero. Pierce spills
// overkill onto the hero. Both creatures trade damage.
export function attack(game, sideKey, lane) {
  const foeKey = sideKey === 'player' ? 'keeper' : 'player';
  const attacker = game.board[sideKey][lane];
  if (!attacker || !attacker.ready || attacker.sick || game.winner) return null;
  attacker.ready = false;
  const power = effectivePower(game, sideKey, lane);
  const defender = game.board[foeKey][lane];
  const name = cardById(attacker.id).name;

  if (!defender) {
    game[foeKey].life -= power;
    logLine(game, `${name} strikes ${game[foeKey].name} for ${power}.`);
  } else {
    const defPower = effectivePower(game, foeKey, lane);
    const overkill = damageCreature(game, foeKey, lane, power);
    logLine(game, `${name} crashes into ${cardById(defender.id).name} (${power} vs ${defPower}).`);
    if (attacker.keyword === 'Pierce' && overkill > 0) {
      game[foeKey].life -= overkill;
      logLine(game, `Pierce — ${overkill} spills through to ${game[foeKey].name}.`);
    }
    if (game.board[sideKey][lane] === attacker) damageCreature(game, sideKey, lane, defPower);
  }
  checkWinner(game);
  return 'attack';
}

export function endTurn(game) {
  if (game.winner) return;
  if (game.active === 'player') {
    startTurn(game, 'keeper');
    drawCard(game, 'keeper');
  } else {
    game.turn += 1;
    game.tideLane = (game.tideLane + 1) % LANES.length;
    startTurn(game, 'player');
    drawCard(game, 'player');
    logLine(game, `Turn ${game.turn}. The high tide slides to ${LANES[game.tideLane].name}.`);
  }
}

export function checkWinner(game) {
  if (game.keeper.life <= 0 && game.player.life > 0) game.winner = 'player';
  else if (game.player.life <= 0 && game.keeper.life > 0) game.winner = 'keeper';
  else if (game.player.life <= 0 && game.keeper.life <= 0) game.winner = 'keeper';
  if (game.winner) game.phase = game.winner === 'player' ? 'won' : 'lost';
  return game.winner;
}

export function boardPower(game, sideKey) {
  return game.board[sideKey].reduce(
    (sum, c, lane) => sum + (c ? effectivePower(game, sideKey, lane) : 0), 0);
}
