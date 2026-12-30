# Abyryst - Labyrinth Mystery

Explore shifting corridors. Solve riddles. Survive ten depths.

Abyryst is a browser-based labyrinth game built with Phaser 3 and Vite. Every maze is procedurally generated, and riddles, story cards and mysterious choices wait along the way.

**[Play it now](https://beatsev.github.io/abyryst/)**

## Features

- **Ten-level campaign**: mazes grow from 5×5 to 10×10
- **Procedural labyrinths**: a new layout every time, always solvable
- **20 riddles**: easy, medium and hard, with three hints each
- **Lives and grades**: three lives for the whole campaign, and a grade from S to D for each level
- **Two storylines**: Hero's Quest and Villain's Plot
- **Mystery choices**: intersections can change your hints, your story or the maze itself
- **Saved progress**: continue your campaign later in the same browser
- **Mobile-first**: touch, swipe and keyboard controls

## How to Play

Find your way from the start (top left) to the end (bottom right) of each maze.

### Controls

| Input | Action |
|---|---|
| On-screen D-pad | Move |
| Swipe | Move |
| Arrow keys | Move |
| Enter / Space | Continue past a story card |
| SOUND / MUTED button | Toggle sound |

### Special Tiles

- **Puzzle**: shows a story card, then a riddle. Each maze has six or seven.
- **Intersection**: offers two cryptic choices and switches the storyline. Each maze has up to two, placed only where the path branches.

### Lives and Hints

- You start the campaign with three lives. Each wrong answer costs one, and losing the last one ends the campaign.
- Hints are shared across all riddles in a level and reset when the next level starts.

### Levels

| Level | Name | Grid | Hints |
|---|---|---|---|
| 1 | The Entrance Hall | 5×5 | 3 |
| 2 | The Twisted Corridor | 5×5 | 3 |
| 3 | The Branching Paths | 6×6 | 3 |
| 4 | The Shadow Chamber | 6×6 | 2 |
| 5 | The Echoing Depths | 7×7 | 2 |
| 6 | The Trial of Wisdom | 7×7 | 2 |
| 7 | The Abyss Gate | 8×8 | 2 |
| 8 | The Nightmare Maze | 9×9 | 1 |
| 9 | The Final Approach | 10×10 | 1 |
| 10 | The Heart of the Labyrinth | 10×10 | 1 |

### Scoring

- 100 points per solved riddle
- 20 bonus points for each of its three hints you did not use, so up to 160 points per riddle
- Level grades depend on wrong answers, hints used and time

The high score is saved when you complete the campaign. Saved campaigns expire after 30 days.

## Development

Requires Node.js 20.19+ or 22.12+.

```bash
npm install
npm run dev
```

The game opens at http://localhost:3000/abyryst/.

| Command | Purpose |
|---|---|
| `npm run dev` | Start the development server |
| `npm run dev -- --host` | Also expose it on your network, for testing on a phone |
| `npm test` | Validate maze generation and hint data |
| `npm run build` | Build for production into `dist/` |
| `npm run preview` | Preview the production build |

### Project Structure

```
abyryst/
├── .github/workflows/   # GitHub Pages deployment
├── docs/                # Product requirements, tasks and progress log
├── public/              # Static assets
├── scripts/             # Validation scripts run by npm test
├── src/
│   ├── assets/sounds/   # Sound files (not added yet)
│   ├── data/            # Campaign levels, riddles and story cards
│   ├── scenes/          # Menu, game, HUD, story, riddle and result screens
│   ├── systems/         # Maze generation, game state, campaign, story, sound
│   └── main.js          # Phaser config and entry point
├── index.html
└── vite.config.js       # Vite and PWA configuration
```

### Tech Stack

- [Phaser 3](https://phaser.io/) for the game
- [Vite](https://vite.dev/) for development and builds
- [vite-plugin-pwa](https://vite-pwa-org.netlify.app/) for the service worker and offline caching
- Plain JavaScript (ES modules)

## Deployment

Every push to `master` builds the game and deploys it to GitHub Pages through [GitHub Actions](.github/workflows/deploy.yml).

## Known Limitations

- **No audio yet**: the sound system is in place, but the sound files are missing. See [the sound guide](src/assets/sounds/README.md).
- **Missing app icons**: the PWA manifest refers to `icon-192.png` and `icon-512.png`, which are not in the repository yet.
- **Level difficulty is not fully wired up**: `puzzleCount` and `difficultyMultiplier` in `campaignLevels.json` are not used yet, so levels differ only in maze size and hints.

## Documentation

- [Product requirements](docs/PRD.md)
- [Requirements compared with the implementation](docs/PRD_VS_ACTUAL.md)
- [Task list](docs/TODO.md)
- [Progress log](docs/PROGRESS.md)
- [Guidance for AI assistants](CLAUDE.md)

## Contributing

Bug reports, new riddles, story cards and sound effects are welcome. Please [open an issue](https://github.com/beatsev/abyryst/issues) or a pull request.

## License

ISC
