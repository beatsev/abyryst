# State of the project

**Version 3.0, 2026-12-27.** Replaces the assessment of 2026-01-01, which called the game
production-ready with no technical debt. An audit in November 2026 found otherwise; its
findings are listed here with what became of them.

## Audit findings (version 2)

| Finding | Version 3.0 |
|---------|-------------|
| No sound was ever loaded | Synthesized effects and generative music |
| App icons missing, not installable | Icons rendered from the game's art; installable |
| `puzzleCount` and difficulty per level ignored | Applied, tested for every level |
| Solved riddles silenced later tiles | Solved state per tile; riddles never repeat while unseen ones are left |
| Crossing effects without effect, reusable without end | All effects work; once per crossing; the tile decides the lineage |
| Seed unused | Everything is seeded; tested for determinism |
| Same story card on every level | One card per depth and lineage |
| Resume replayed the finished level | Resumes at the exact step |
| "New high score" never shown | Compared before saving |
| Button hit areas shifted by half a button | HTML buttons |
| No tests in CI, no linting | Lint, format check and 34 tests exist; the workflow does not run them yet |
| Damaged data gave a blank page | Checked at start-up, readable error |

## Known limits

- Content is finite: 60 riddles. After that, generated puzzles take over.
- Shadows need WebGL. Without it the game runs with simple lighting.
- Not yet measured on real mid-range phones; "Shadows: off" is the fallback.
- `npm audit` may list advisories in build tools (via `workbox-build`);
  `npm audit --omit=dev` covers what ships to players.

## Decision: answers are part of the download

Riddle answers can be found with developer tools. That is accepted: there is no
leaderboard, account or prize, so looking them up only spoils one's own game. Obfuscation
would cost size and protect nothing. Revisit only if results are ever compared on a
server.
