/** All game data in one place, keyed the way DataValidator expects it. */
import campaign from './campaignLevels.json' with { type: 'json' };
import puzzles from './puzzles.json' with { type: 'json' };
import stories from './stories.json' with { type: 'json' };
import intersections from './intersections.json' with { type: 'json' };
import logic from './logicPuzzles.json' with { type: 'json' };
import rotation from './rotationPuzzles.json' with { type: 'json' };
import feats from './feats.json' with { type: 'json' };

export const gameData = { campaign, puzzles, stories, intersections, logic, rotation, feats };
