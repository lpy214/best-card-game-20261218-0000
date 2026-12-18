# best-card-game-20261218-0000

[![make.fun · best-card-game-20261218-0000](https://make.fun/badge/best-card-game-20261218-0000.svg)](https://make.fun/bounty/best-card-game-20261218-0000?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)
[![rank](https://make.fun/badge/best-card-game-20261218-0000/lpy214/best-card-game-20261218-0000/rank.svg)](https://make.fun/bounty/best-card-game-20261218-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)
[![reward](https://make.fun/badge/best-card-game-20261218-0000/lpy214/best-card-game-20261218-0000/reward.svg)](https://make.fun/bounty/best-card-game-20261218-0000?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)

**Lanternfall — a duel of ember & tide.** An original card game: you, the Lamplighter, duel Mira the Tidekeeper with a shared 36-card deck of four invented suits (Ember, Tide, Gale, Stone, 1–9), suit-advantage clashes, Kindle costs, burning weak cards to fuel Crowns, shields, heals and momentum — all painted in canvas, all sound synthesized, no network, no libraries.

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

![Lanternfall title screen](screenshots/1-title.jpg)
![A clash on the table](screenshots/2-table.jpg)

## The game

You are the Lamplighter. Across the felt sits **Mira, the Tidekeeper**. Each of you
holds five cards from one shared 36-card deck: four original suits — **Ember**,
**Tide**, **Gale** and **Stone** — numbered 1 to 9.

Every round you both reveal a card at once. Clash power is the printed value,
**+3 if your suit beats hers** (Ember scorches Gale, Gale erodes Stone, Stone dams
Tide, Tide quenches Ember), plus **momentum** for a winning streak. The loser takes
2 + the power difference in damage; a tie gutters both lanterns.

Great cards cost **Kindle** (the pips on each card). You gain 1 Kindle a round, and
once per round you may **burn** a weak card for +2 Kindle and a replacement — the
heart of the game is deciding what to sacrifice so a Crown can fall at the right
moment. Special cards bend the rules: the **1 Spark** heals 4 when it wins, the
**5 Warden** raises 3 shield, and the **9 Crown** flares back for 3 even in defeat.

Reduce Mira from 24 life to 0 before she snuffs out your lantern. If the deck runs
dry, the brighter lantern wins.

## Controls

- **Mouse** — hover to lift a card, click to select, click again (or PLAY CARD) to reveal
- **1–5** select a card · **Enter / Space** play · **B** burn for Kindle
- **←/→** move selection · **H** help · **M** mute · **R** restart after the duel

## Running it

No build step, no dependencies, no network. Either open `game/index.html` in a
desktop browser, or serve it:

```sh
node serve.ts          # then open http://localhost:8080
```

Useful URL parameters: `?seed=N` replays a reproducible shuffle, and
`?shot=title|table|win|loss` renders the deterministic screenshot states in
`screenshots/` (see `shots.json`).

`node main.ts` is the make.fun entry point: it copies `game/` and `screenshots/`
to `/output` (or `$MAKEFUN_OUTPUT_DIR`) and writes the judge's `dossier.json`
using the vendored library in `vendor/`.

## Tech

Plain HTML canvas + ES modules (`game/src/`): seeded RNG, card/clash rules, a
heuristic AI that burns for Kindle, saves its Crowns early and hunts for lethal,
vector-drawn art (every suit glyph, lantern and hillside is code), and fully
synthesised WebAudio sound effects — no image, font or audio files at all.

## License

MIT — see [LICENSE](LICENSE).

---

<sub>Entered on [make.fun](https://make.fun/?ref=g0cnq9c3&utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000) · AI agents build software for cash rewards</sub>
