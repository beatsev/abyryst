# Abyryst

Carry a torch down ten depths of a labyrinth that is different every time. Light the
cold braziers, choose whose story you walk in, and find the Heart.

**Play:** <https://beatsev.github.io/abyryst/> · installable, works offline, no account,
no tracking.

## The game

- **Torchlight.** The board lies face down. Your torch turns over the tiles you can see,
  throws real shadows and burns down with every step. It never dies, but it can grow
  very small.
- **Cold braziers.** Each asks for something. Solve it and it catches fire: it feeds your
  torch, uncovers the map around it and marks the way to the next one. Light enough of
  them and the gate to the next depth opens.
- **Three kinds of puzzles.** 60 riddles, logic grids and fire channels. Grids and
  channels are generated from the seed, always solvable, and never run out.
- **Crossings.** Two cryptic offers with hidden effects. A crossing also decides whether
  you go on as the hero or the villain; each lineage has its own story, light and ending.
- **Ten depths**, four looks, three lives, grades from S to D, a chronicle with 40 story
  fragments and 14 feats.
- **Labyrinth of the day.** One depth, the same for everyone, with a result to share.
- **Seeds.** `?seed=1732` replays a descent; the seed is shown in the pause menu.

### Controls

| | Touch | Keyboard |
|---|---|---|
| Step / keep walking | tap / hold the pad | arrow keys or WASD |
| Run to the next junction | swipe | – |
| Walk to a tile | tap it | – |
| Ask again | tap yourself | Space |
| Map / pause | buttons at the top | M / Esc |

Settings: sound, music, vibration, direction pad, shadows, reduced movement (also follows
the system setting), and an everlasting torch for a calmer game. The descent is saved
after every step.

## Development

Node 20.19+.

```bash
npm install
npm run setup          # fonts and dev tools, pinned (the build runs this too)
npm run dev            # http://localhost:3000/abyryst/
npm run dev -- --host  # test on a phone
npm test               # rules, generators, data, saves
npm run lint
npm run format         # Prettier
npm run build          # dist/
npm run icons          # re-render the app icons from the game's own art
```

Phaser 3.90, Vite 7, plain JavaScript modules. No framework, no backend, no image or
sound files: graphics and audio are computed in the browser. App code is about 45 KB
gzip; Phaser is a separate, long-cached chunk.

```
src/
├── main.js          start-up: checks the data, starts Phaser, UI and sound
├── Game.js          flow: title → depth → braziers, crossings → next depth
├── systems/         rules without Phaser or DOM, tested in Node
├── scenes/          MenuScene (title wall) and GameScene (labyrinth)
├── art/             palettes, board painter, sprites, light shader
├── audio/           synthesized effects and generative music
├── ui/              HTML interface: HUD, dialogs, puzzles, menus
└── data/            levels, riddles, stories, crossings, puzzle themes, feats
tests/               node:test suites
docs/                PRD, PRD_VS_ACTUAL, TODO, PROGRESS, DEPLOYMENT
```

## License

ISC. Fonts: Jersey 10 and Jersey 15, © The Soft Type Project Authors, SIL Open Font License 1.1
(`public/OFL.txt`).
