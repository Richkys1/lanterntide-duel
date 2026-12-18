# Lanterntide Duel

[![make.fun · best-card-game-20261218-0000](https://make.fun/badge/best-card-game-20261218-0000.svg)](https://make.fun/bounty/best-card-game-20261218-0000?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)
[![rank](https://make.fun/badge/best-card-game-20261218-0000/Richkys1/lanterntide-duel/rank.svg)](https://make.fun/bounty/best-card-game-20261218-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)
[![reward](https://make.fun/badge/best-card-game-20261218-0000/Richkys1/lanterntide-duel/reward.svg)](https://make.fun/bounty/best-card-game-20261218-0000?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)

You keep the last lit lantern on a drowned coast. Across three lanes of
black water — the Shallows, the Current, the Abyss — the Drowned Keeper
plays his own deck to snuff it out. This is that duel: a complete card game
that runs offline in a desktop browser, no build step, no network, no
library. Just open `game/index.html`, or run `node serve.ts` and visit
http://localhost:8080.

## How a duel goes

Both heroes start at 20 life with a 26-card deck and four cards in hand.
Energy refills each turn and grows from 3 to 7, so the early game is imps
and sprites and the late game is leviathans. Click a card, then click a
lane to play it there; click a glowing creature to send it across its lane
at whatever stands opposite — or straight at the hero if the water is open.
Keyboard works too: 1–7 pick a card, Q/W/E play it into a lane, Enter ends
the turn.

The twist is the tide. One lane is always at high tide and grants +1 power
to whoever fights there, and it slides one lane over every round. Half the
game is deciding whether to commit to the lane the tide is leaving, or bait
the Keeper into it and strike where it arrives next.

## The cards

Four suits, told apart by colour and shape so they read at a glance:
Ember ◆ hits hard and early, Tide ● draws and rushes, Thorn ▲ walls up,
Star ✦ heals and falls from the sky. Five keywords carry the depth —
**Rush** attacks the turn it lands, **Guard** soaks a lane, **Pierce**
spills overkill onto the hero, **Surge** draws, **Mend** heals — plus two
spells, Ember Volley and Second Wind, for the turns when the board is
against you. Run out of deck and fatigue starts biting, so stalling is a
losing plan for both sides.

The Keeper is not a slot machine. He plays into the tide, answers your
biggest threat, holds his spells until they matter, and telegraphs his
intent in the duel log before he moves — read him, and you can counter him.
In testing he beat a naive auto-player 43 games out of 60, so bring a plan.

Combat reads at a glance, too: attackers lunge across their lane, the
creature that takes the hit shakes under a floating red damage number,
Mend and Second Wind float green over the hero they heal, fresh summons
pop onto the board, and Wren's lantern flickers brighter while it is her
move.

## What's in here

- `game/` — the playable game: `index.html`, `style.css`, and small modules
  under `game/src/` (`cards.js` the pool, `state.js` the rules, `ai.js` the
  Keeper, `render.js` the table, `audio.js` the WebAudio bell and chimes,
  `main.js` input and boot). Card art is inline SVG drawn by the code.
- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to the
  output directory and writes `dossier.json` via `vendor/makefun-game.ts`.
- `screenshots/` — four real renders: mid-duel, title, victory, defeat.
  Regenerate them any time with `?shot=play|title|win|loss&seed=7`.
- `serve.ts` — a pocket static server for play-testing.

MIT licensed. The lantern, the Keeper and every card are original to this
repository.
