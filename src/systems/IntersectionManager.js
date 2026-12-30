/**
 * Crossings: two cryptic options with hidden effects. The tile's `storyBranch`
 * decides which lineage the player follows afterwards and which effect
 * families can appear. The choice is fixed by labyrinth seed and position.
 */
import intersectionData from '../data/intersections.json' with { type: 'json' };
import { createRng, deriveSeed } from './Random.js';

export default class IntersectionManager {
  constructor(state, data = intersectionData) {
    this.state = state;
    this.data = data;
  }

  choicesFor(tile, pos, seed) {
    const rng = createRng(deriveSeed(seed, 'crossing', pos.x, pos.y));
    const type = rng.pick(this.data.branchEffects[tile.storyBranch]);
    const { choices } = this.data.effects.find(effect => effect.type === type);
    return { type, branch: tile.storyBranch, choices: rng.shuffle(choices) };
  }

  /**
   * Apply a choice to the state.
   * @returns {Object} `{ feedback, score, world }`; `world` names what the
   *   labyrinth itself has to do ('regenerate' or 'reveal'), if anything
   */
  apply({ effect, feedback, feedbackNoEffect }) {
    const { state } = this;
    const nothing = { feedback: feedbackNoEffect ?? feedback, score: 0, world: null };
    let world = null;
    switch (effect.type) {
      case 'hints':
        if (effect.value < 0 && state.hints <= 0) return nothing;
        state.hints += effect.value;
        break;
      case 'lives':
        if (effect.value > 0 && state.lives >= state.maxLives) return nothing;
        if (effect.value < 0 && state.lives <= 1) return nothing; // never the last life
        state.lives += effect.value;
        break;
      case 'difficulty':
        state.adjustDifficulty(effect.value);
        break;
      case 'torch':
        state.torch = effect.value;
        break;
      case 'torch_add':
        state.refuel(effect.value);
        break;
      case 'reveal_map':
        state.torch = Math.min(state.torch, effect.torch);
        world = 'reveal';
        break;
      case 'regenerate_map':
        world = 'regenerate';
        break;
    }
    const score = effect.scoreBonus ?? 0;
    state.score += score;
    return { feedback, score, world };
  }
}
