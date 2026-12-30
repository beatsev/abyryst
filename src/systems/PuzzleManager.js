/**
 * Puzzle lookup and choice for all types.
 * IDs: "riddle_7" (puzzles.json), "logic:<tier>:<seed>", "rotation:<tier>:<seed>"
 * (generated and rebuilt exactly from the ID).
 */
import puzzlesData from '../data/puzzles.json' with { type: 'json' };
import { generateLogicPuzzle } from './LogicPuzzleGenerator.js';
import { generateRotationPuzzle } from './RotationPuzzleGenerator.js';

const GENERATORS = { logic: generateLogicPuzzle, rotation: generateRotationPuzzle };
const TIERS = ['easy', 'medium', 'hard'];

/** Case, spacing, punctuation and a leading article do not matter. */
export function normalizeAnswer(answer) {
  return String(answer)
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .replace(/^(a|an|the) (?=\S)/, '');
}

export function difficultyWeights(multiplier, bands) {
  return bands.find(band => band.below === null || multiplier < band.below)?.weights ?? {};
}

export default class PuzzleManager {
  constructor(data = puzzlesData) {
    this.riddles = new Map(data.riddles.map(r => [r.id, { ...r, type: 'riddle' }]));
    this.cache = new Map();
  }

  typeOf(id) {
    return id.includes(':') ? id.split(':')[0] : 'riddle';
  }

  getPuzzle(id) {
    if (this.riddles.has(id)) return this.riddles.get(id);
    if (!this.cache.has(id)) {
      const [type, tier, seed] = id.split(':');
      if (!GENERATORS[type] || !TIERS.includes(tier) || !Number.isFinite(Number(seed))) return null;
      this.cache.set(id, { id, ...GENERATORS[type]({ seed: Number(seed), tier }) });
    }
    return this.cache.get(id);
  }

  checkRiddle(id, answer) {
    const riddle = this.riddles.get(id);
    const given = normalizeAnswer(answer);
    return (
      given !== '' &&
      [riddle.answer, ...(riddle.alternatives ?? [])].some(a => normalizeAnswer(a) === given)
    );
  }

  checkLogic(id, assignment) {
    const { solution } = this.getPuzzle(id);
    return solution.every((item, person) => assignment[person] === item);
  }

  /**
   * Choose the puzzle for a brazier: type from the level's mix, difficulty from
   * the current band. Riddles never repeat while unseen ones are left; after
   * that a generated puzzle takes over, because a solved riddle is no riddle.
   */
  choose({ mix, multiplier, bands, seenIds, rng, seed }) {
    const weights = difficultyWeights(multiplier, bands);
    const seen = new Set(seenIds);
    const fresh = [...this.riddles.values()].filter(r => !seen.has(r.id));
    const type =
      rng.weighted(
        Object.entries(mix).map(([t, w]) => [t, t === 'riddle' && fresh.length === 0 ? 0 : w])
      ) ?? 'logic';
    if (type === 'riddle') {
      const fitting = rng.weighted(fresh.map(r => [r.id, weights[r.difficulty] ?? 0]));
      return fitting ?? rng.pick(fresh).id;
    }
    const tier = rng.weighted(TIERS.map(t => [t, weights[t] ?? 0])) ?? 'medium';
    return `${type}:${tier}:${seed}`;
  }
}
