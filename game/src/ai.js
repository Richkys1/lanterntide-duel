// The Drowned Keeper's brain. Readable on purpose: he telegraphs his intent
// in the log, plays into the high tide when he can, answers your biggest
// threat, and only goes for your face when the trade is bad or lethal is on.
// A player who watches him can counter him — that is the game.

import { cardById, isSpell } from './cards.js';
import { attack, boardPower, effectivePower, logLine, playCard } from './state.js';

// Score a lane for playing a creature: tide bonus, blocking a big attacker,
// and not wasting a Guard where nothing threatens.
function laneScore(game, card, lane) {
  let score = game.rng() * 0.6;
  if (lane === game.tideLane) score += 1.6;
  const threat = game.board.player[lane];
  if (threat) {
    score += effectivePower(game, 'player', lane) * 0.55;
    if (card.keyword === 'Guard') score += 1.4;
    if (card.power >= threat.health) score += 1.1; // a clean answer
  } else if (card.keyword === 'Rush') {
    score += 1.2; // free face damage
  }
  if (game.board.keeper[lane]) return -Infinity;
  return score;
}

export function keeperIntent(game) {
  const playable = game.keeper.hand
    .map(cardById).filter((c) => c.cost <= game.keeper.energy);
  if (boardPower(game, 'keeper') >= game.player.life) return 'The Keeper smells the end — he will strike for the lantern itself.';
  if (playable.length >= 2) return 'The Keeper fans his cards. A busy turn is coming.';
  if (playable.length === 1) return `The Keeper weighs a ${playable[0].cost}-cost play, glancing at the tide.`;
  return 'The Keeper has little to play. Press him now.';
}

// One Keeper action per call, so the UI can animate his turn step by step.
// Returns 'play' | 'attack' | 'done'.
export function keeperStep(game) {
  if (game.winner || game.active !== 'keeper') return 'done';
  const keeper = game.keeper;

  // 1) Play the best affordable card, spells when they matter.
  let best = null;
  keeper.hand.forEach((id, index) => {
    const card = cardById(id);
    if (card.cost > keeper.energy) return;
    if (isSpell(card)) {
      const value = id === 'second-wind'
        ? (keeper.life <= 12 ? 3.2 : 0.4)
        : (game.board.player.some(Boolean) ? 3.0 : 0.2);
      if (!best || value > best.value) best = { index, lane: 0, value };
      return;
    }
    for (let lane = 0; lane < 3; lane++) {
      const value = laneScore(game, card, lane) + card.power + card.health * 0.6;
      if (!best || value > best.value) best = { index, lane, value };
    }
  });
  if (best && best.value > 0.5 && playCard(game, 'keeper', best.index, best.lane)) return 'play';

  // 2) Attack with anything ready: lethal first, then favourable trades,
  //    then face when the lane is open or the defender cannot kill back.
  for (let lane = 0; lane < 3; lane++) {
    const creature = game.board.keeper[lane];
    if (!creature || !creature.ready || creature.sick) continue;
    const power = effectivePower(game, 'keeper', lane);
    const defender = game.board.player[lane];
    if (!defender) { attack(game, 'keeper', lane); return 'attack'; }
    const kills = power >= defender.health;
    const survives = effectivePower(game, 'player', lane) < creature.health;
    if (kills || survives || creature.keyword === 'Pierce' || game.player.life <= power) {
      attack(game, 'keeper', lane);
      return 'attack';
    }
  }
  logLine(game, 'The Keeper folds his hands. The tide turns back to you.');
  return 'done';
}
