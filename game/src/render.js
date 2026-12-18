// Rendering: the whole table is DOM, rebuilt from state on every change.
// Cards are drawn with inline SVG silhouettes (one per creature) so the game
// ships no image files and every card face stays crisp at any size.

import { SUITS, cardById } from './cards.js';
import { LANES, boardPower, effectivePower } from './state.js';
import { keeperIntent } from './ai.js';

const ART = {
  imp:      '<path d="M30 78 L42 40 L34 22 L50 34 L66 22 L58 40 L70 78 Z"/><circle cx="50" cy="52" r="7" fill="#fff3"/>',
  sprite:   '<circle cx="50" cy="42" r="16"/><path d="M50 58 Q30 78 22 88 Q44 84 50 70 Q56 84 78 88 Q70 78 50 58Z"/>',
  pup:      '<path d="M26 84 L34 50 L26 34 L44 44 L56 44 L74 34 L66 50 L74 84 Z"/><circle cx="43" cy="58" r="3.4" fill="#10241a"/><circle cx="57" cy="58" r="3.4" fill="#10241a"/>',
  moth:     '<ellipse cx="32" cy="46" rx="20" ry="13" transform="rotate(-24 32 46)"/><ellipse cx="68" cy="46" rx="20" ry="13" transform="rotate(24 68 46)"/><rect x="46" y="34" width="8" height="42" rx="4"/>',
  brute:    '<path d="M22 86 L26 48 Q50 30 74 48 L78 86 Z"/><circle cx="40" cy="56" r="4" fill="#0b2233"/><circle cx="60" cy="56" r="4" fill="#0b2233"/><path d="M36 72 Q50 80 64 72" stroke="#0b2233" stroke-width="4" fill="none"/>',
  dancer:   '<path d="M50 18 Q66 40 54 58 Q72 66 66 88 Q50 74 40 86 Q34 64 46 54 Q34 38 50 18Z"/>',
  knight:   '<path d="M50 14 L66 30 L66 58 Q66 78 50 90 Q34 78 34 58 L34 30 Z"/><path d="M50 26 L50 76 M38 44 L62 44" stroke="#2a1408" stroke-width="5"/>',
  warden:   '<path d="M34 90 Q28 50 40 24 Q46 48 50 30 Q54 48 60 24 Q72 50 66 90 Z"/>',
  eel:      '<path d="M18 70 Q38 34 58 52 Q76 68 84 40 L90 58 Q78 92 54 76 Q32 62 18 70Z"/><circle cx="80" cy="50" r="3.4" fill="#241a02"/>',
  golem:    '<path d="M34 26 Q50 14 66 26 L74 74 L26 74 Z"/><rect x="42" y="74" width="16" height="12" rx="5"/><circle cx="50" cy="50" r="8" fill="#fff4"/>',
  roc:      '<path d="M50 44 L14 22 Q26 52 44 58 L38 86 L50 70 L62 86 L56 58 Q74 52 86 22 Z"/>',
  leviathan:'<path d="M12 62 Q34 30 62 40 Q86 48 90 34 L92 62 Q70 86 40 80 Q18 76 12 62Z"/><circle cx="76" cy="54" r="4" fill="#06222e"/><path d="M20 68 Q44 78 72 68" stroke="#06222e" stroke-width="4" fill="none"/>',
  volley:   '<path d="M50 12 Q64 36 58 54 Q72 66 62 84 Q50 94 38 84 Q28 66 42 54 Q36 36 50 12Z"/>',
  wind:     '<path d="M16 38 Q52 24 78 38 Q88 44 80 54 Q70 62 60 52 M14 62 Q48 50 84 62" stroke-width="7" fill="none" stroke-linecap="round"/>',
};

export function cardArt(card, cls = 'card-art') {
  const suit = SUITS[card.suit];
  const stroke = card.art === 'wind' ? ` stroke="${suit.hue}"` : '';
  return `<svg class="${cls}" viewBox="0 0 100 100" aria-hidden="true">
    <rect width="100" height="100" fill="#0d1b2e"/>
    <circle cx="50" cy="46" r="34" fill="${suit.hue}" opacity="0.16"/>
    <g fill="${suit.hue}"${stroke}>${ART[card.art] ?? ART.sprite}</g>
    <text x="88" y="20" font-size="15" fill="${suit.hue}" text-anchor="middle">${suit.glyph}</text>
  </svg>`;
}

export function cardFace(card, opts = {}) {
  const suit = SUITS[card.suit];
  const spell = card.keyword === 'Spell';
  return `<div class="card suit-${card.suit} ${opts.cls ?? ''}" ${opts.attrs ?? ''}
      style="--suit:${suit.hue}${opts.style ?? ''}" title="${card.name} — ${card.text}">
    <div class="card-top"><span class="cost" title="Energy cost">${card.cost}</span>
      <span class="card-name">${card.name}</span><span class="suit-glyph">${suit.glyph}</span></div>
    ${cardArt(card)}
    <div class="card-text">${card.text.startsWith(card.keyword) ? `<b>${card.keyword}</b>${card.text.slice(card.keyword.length)}` : card.text}</div>
    ${spell ? '<div class="card-stats spell-stats">SPELL</div>'
      : `<div class="card-stats"><span class="stat power" title="Power">⚔ ${opts.power ?? card.power}</span>
         <span class="stat health ${opts.hurt ? 'hurt' : ''}" title="Health">♥ ${opts.health ?? card.health}</span></div>`}
  </div>`;
}

// --- combat feedback: floating numbers + one-shot card animations --------
// ui.floaters holds drained fx events with a `born` timestamp. Rebuilding
// the DOM mid-animation would restart it, so every animated element gets a
// negative animation-delay equal to its age and simply continues.
function ageOf(fx) { return Math.max(0, Date.now() - fx.born); }

function floatersHtml(ui, match) {
  return (ui.floaters ?? []).filter(match).map((fx) => {
    const tone = fx.kind.endsWith('heal') ? 'heal' : 'damage';
    const hero = fx.kind.startsWith('hero-') ? ' hero-fx' : '';
    return `<span class="floater ${tone}${hero}" style="animation-delay:${-ageOf(fx)}ms">${fx.text}</span>`;
  }).join('');
}

// The single strongest motion on a board card: a lunge beats the shake of
// taking return damage, which beats the pop of being summoned.
function motionFx(ui, sideKey, lane) {
  const here = (ui.floaters ?? []).filter((fx) => fx.side === sideKey && fx.lane === lane);
  const pick = here.find((fx) => fx.kind === 'lunge')
    ?? here.find((fx) => fx.kind === 'hit')
    ?? here.find((fx) => fx.kind === 'summon');
  if (!pick) return { cls: '', style: '' };
  const cls = pick.kind === 'lunge' ? (sideKey === 'player' ? 'lunge-up' : 'lunge-down')
    : pick.kind === 'hit' ? 'hit-shake' : 'summon-pop';
  return { cls, style: `;animation-delay:${-ageOf(pick)}ms` };
}

function heroPanel(game, sideKey, ui) {
  const side = game[sideKey];
  const foe = sideKey === 'keeper';
  const pips = Array.from({ length: side.maxEnergy }, (_, i) =>
    `<span class="pip ${i < side.energy ? 'on' : ''}"></span>`).join('');
  const backs = foe
    ? `<div class="hand-backs">${side.hand.map(() => '<span class="card-back">✦</span>').join('')}
       <span class="hand-count">${side.hand.length} in hand</span></div>` : '';
  const lit = !foe && game.active === 'player' && !game.winner;
  return `<div class="hero ${foe ? 'keeper' : 'player'} ${game.active === sideKey && !game.winner ? 'active' : ''} ${lit ? 'lantern-lit' : ''}">
    <div class="portrait" title="${lit ? 'Your lantern is lit — your move' : ''}">${foe ? '♆' : '✦'}</div>
    <div class="hero-meta"><div class="hero-name">${side.name}${lit ? ' <span class="turn-tag">your move</span>' : ''}</div>
      <div class="hero-title">${side.title}</div></div>
    <div class="hero-life-wrap"><div class="hero-life" title="Life">♥ ${side.life}<small>/${side.maxLife}</small></div>
      ${floatersHtml(ui, (fx) => fx.side === sideKey && fx.kind.startsWith('hero-'))}</div>
    <div class="hero-energy" title="Energy">${pips}<span>${side.energy}/${side.maxEnergy} energy</span></div>
    <div class="hero-counts">Deck ${side.deck.length} · Discard ${side.discard.length} · Board ⚔ ${boardPower(game, sideKey)}</div>
    ${backs}
  </div>`;
}

function laneSlot(game, sideKey, lane, ui) {
  const creature = game.board[sideKey][lane];
  // The wrapper anchors floating numbers — including over empty water when
  // the creature that just took the hit sank.
  const numbers = floatersHtml(ui, (fx) => fx.side === sideKey && fx.lane === lane && fx.text);
  if (!creature) {
    const canPlay = sideKey === 'player' && ui.selected !== null && game.active === 'player' && !game.winner;
    return `<div class="slot-wrap"><div class="slot empty ${canPlay ? 'target' : ''}" data-lane="${lane}" data-side="${sideKey}">
      <span>${canPlay ? 'Play here' : 'empty water'}</span></div>${numbers}</div>`;
  }
  const card = cardById(creature.id);
  const ready = sideKey === 'player' && creature.ready && !creature.sick
    && game.active === 'player' && !game.winner;
  const motion = motionFx(ui, sideKey, lane);
  return `<div class="slot-wrap">${cardFace(card, {
    cls: `on-board ${ready ? 'ready' : ''} ${creature.sick ? 'sick' : ''} ${motion.cls}`,
    attrs: `data-lane="${lane}" data-side="${sideKey}"`,
    style: motion.style,
    power: effectivePower(game, sideKey, lane),
    health: creature.health,
    hurt: creature.health < creature.maxHealth,
  })}${numbers}</div>`;
}

export function render(game, ui) {
  const $ = (id) => document.getElementById(id);
  $('turn-banner').textContent = game.winner
    ? (game.winner === 'player' ? 'The lantern holds — you win' : 'The light goes out')
    : `Turn ${game.turn} · ${game.active === 'player' ? 'Your move' : "The Keeper's move"}`;
  $('tide-banner').textContent = `🌊 High tide: ${LANES[game.tideLane].name} +1 power`;
  $('counters').textContent =
    `Your deck ${game.player.deck.length} · Keeper deck ${game.keeper.deck.length} · Discards ${game.player.discard.length}/${game.keeper.discard.length}`;

  document.body.dataset.active = game.winner ? '' : game.active;
  $('opponent-row').innerHTML = heroPanel(game, 'keeper', ui)
    + `<div class="intent">${game.winner ? '' : keeperIntent(game)}</div>`;
  $('player-row').innerHTML = heroPanel(game, 'player', ui);

  $('lanes').innerHTML = LANES.map((lane, i) => `
    <div class="lane ${i === game.tideLane ? 'tide' : ''}">
      <div class="lane-head">${lane.name}${i === game.tideLane ? ' 🌊 +1' : ''}<small>${lane.note}</small></div>
      ${laneSlot(game, 'keeper', i, ui)}
      <div class="lane-vs">⚔</div>
      ${laneSlot(game, 'player', i, ui)}
    </div>`).join('');

  $('hand').innerHTML = game.player.hand.map((id, i) => {
    const card = cardById(id);
    const afford = card.cost <= game.player.energy && game.active === 'player' && !game.winner;
    return cardFace(card, {
      cls: `in-hand ${afford ? 'afford' : 'dim'} ${ui.selected === i ? 'selected' : ''}`,
      attrs: `data-hand="${i}"`,
    });
  }).join('') || '<p class="empty-hand">No cards in hand — the tide will bring more.</p>';

  $('log').innerHTML = game.log.slice(-9).map((line) => `<li>${line}</li>`).join('');
  $('log').scrollTop = $('log').scrollHeight;
  $('status').textContent = game.lastEvent;
  $('end-turn').disabled = game.active !== 'player' || !!game.winner || game.phase === 'title';
  renderOverlay(game);
}

function showcase(ids) {
  return `<div class="showcase">${ids.map((id) => cardFace(cardById(id), { cls: 'show' })).join('')}</div>`;
}

export function renderOverlay(game) {
  const el = document.getElementById('overlay');
  if (game.phase === 'title') {
    el.className = 'show title-screen';
    el.innerHTML = `<div class="panel">
      <div class="big-mark">✦</div>
      <h1>Lanterntide Duel</h1>
      <p class="tagline">You are Wren, keeper of the last lit lantern. Across three
      lanes of drowned water, the Drowned Keeper plays to snuff it out.</p>
      ${showcase(['ember-knight', 'abyss-leviathan', 'lantern-moth'])}
      <ul class="how">
        <li><b>Play</b> creatures into the Shallows, the Current or the Abyss — click a card, then a lane (or keys 1–7, then Q/W/E).</li>
        <li><b>Attack</b> across your lane: click a glowing creature. Open water means the hero takes it.</li>
        <li><b>Ride the tide:</b> the high-tide lane grants +1 power and shifts every round. First hero to 0 life loses the light.</li>
      </ul>
      <button id="start" type="button">Light the lantern — start the duel</button>
      <p class="fine">A complete card game in your browser: 26-card decks, four suits,
      five keywords, spells, fatigue, and a Keeper who telegraphs his intent.</p>
    </div>`;
  } else if (game.phase === 'won' || game.phase === 'lost') {
    const won = game.phase === 'won';
    el.className = `show end-screen ${won ? 'won' : 'lost'}`;
    el.innerHTML = `<div class="panel">
      <div class="big-mark">${won ? '✦' : '♆'}</div>
      <h1>${won ? 'Victory — the lantern holds' : 'Defeat — the light goes out'}</h1>
      <p class="tagline">${won
        ? `The Drowned Keeper sinks back beneath the Current on turn ${game.turn}. Wren keeps the light another night, at ${game.player.life} life.`
        : `The Keeper takes the lantern on turn ${game.turn}. The water closes over the last light — this time.`}</p>
      ${showcase(won ? ['starfall-roc', 'lantern-moth', 'ember-knight'] : ['abyss-leviathan', 'bell-golem', 'storm-eel'])}
      <div class="final-score">
        <span>Wren ♥ ${Math.max(0, game.player.life)}</span>
        <span>Turn ${game.turn}</span>
        <span>The Drowned Keeper ♥ ${Math.max(0, game.keeper.life)}</span>
      </div>
      <button id="again" type="button">${won ? 'Defend it again' : 'Relight and try again'}</button>
    </div>`;
  } else {
    el.className = '';
    el.innerHTML = '';
  }
}
