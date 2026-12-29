# CLAUDE.md

Guidance for AI assistants working in this repository. See `README.md` for what the game
is and `docs/TODO.md` for open work.

## Commands

```bash
npm run dev            # http://localhost:3000/abyryst/
npm run lint && npm run format:check && npm test && npm run build
```

Run `npm install && npm run setup` first. All four checks must pass before every commit:
the workflow only builds, then deploys `master` to GitHub Pages (`docs/DEPLOYMENT.md`).

## Architecture

`Game.js` is the only module that knows everyone: it connects state, scenes, UI, sound.

- **`systems/`** – pure rules, no Phaser, no DOM, importable in Node.
  - `GameState` – one descent incl. everything needed to resume mid-depth
    (`toSave`/`fromSave`; bump `SAVE_VERSION` when the shape changes)
  - `Generator` – seeded maze (all cells walkable, partly braided), crossings on
    junctions, one brazier always on the shortest way, the rest prefer dead ends
  - `Visibility` – what the torch reveals (along corridors, never through walls)
  - `PuzzleManager` – picks and checks puzzles; IDs `riddle_7`, `logic:<tier>:<seed>`,
    `rotation:<tier>:<seed>` rebuild the exact puzzle
  - `Random` – all gameplay randomness; never `Math.random()` in rules
  - `SaveManager` – the only place that touches `localStorage`
  - `DataValidator` – checks `src/data/` at start-up and in the tests
- **`scenes/`** – Phaser. `GameScene` shows the state and moves the player; it reports
  events through hooks and knows nothing about puzzles or story. Phaser reuses scene
  objects: reset per-depth fields in `init()`.
- **`art/`** – `board.js` paints a level into a `Raster` (color, normal, blocks light /
  glows). `LightView.js` lights it in a shader at art-pixel resolution and scales it up.
  All positions in scenes are art pixels; `artScale` is device pixels per art pixel.
- **`ui/`** – HTML over the canvas. Dialogs are promises: `await ui.dialog(...)`.
- **`data/`** – gameplay parameters and all texts. JSON imports need
  `with { type: 'json' }`.

In dev builds the running game is `window.__abyryst`.

## Rules

- Vanilla JS modules and Phaser 3 stay; no backend, analytics, tracking or third-party
  requests; no image or audio files where code can draw or play it
- Mobile first: portrait at 320 px width, touch, 60 FPS on mid-range phones
- App code (without Phaser) stays below 150 KB gzip
- Identity: the torch, the face-down tiles, navy/mint/gold/red, the red figure. New
  features should grow out of light and dark
- English for code, comments, commits, docs and game text
- Add a test when changing a rule or data format
- `docs/PROGRESS.md` is append-only: one entry per working session

Commit messages: short imperative summary, blank line, what and why. AI-assisted commits
end with a `Co-Authored-By` trailer.
