/**
 * State of one descent (campaign or daily labyrinth), including everything
 * needed to continue in the middle of a depth.
 */
import campaign from '../data/campaignLevels.json' with { type: 'json' };
import LabyrinthGenerator, { keyOf } from './Generator.js';
import { createRandomSeed, deriveSeed, normalizeSeed } from './Random.js';
import { torchRadius } from './Visibility.js';

const SAVE_VERSION = 3;

const emptyStats = () => ({
  solved: 0,
  failed: 0,
  hintsUsed: 0,
  seconds: 0,
  steps: 0,
  scoreAtStart: 0
});

export default class GameState {
  constructor(config = campaign) {
    this.config = config;
    this.labyrinth = null;
  }

  get levelConfig() {
    return this.mode === 'daily' ? this.config.daily : this.config.levels[this.level - 1];
  }

  get totalLevels() {
    return this.mode === 'daily' ? 1 : this.config.levels.length;
  }

  get isFinalLevel() {
    return this.level >= this.totalLevels;
  }

  get radius() {
    return torchRadius(this.torch, this.config.torch.tiers);
  }

  get sealsLeft() {
    return Math.max(0, this.levelConfig.seals - this.lit);
  }

  /** Theme name of the current depth (the daily labyrinth picks one by seed). */
  get theme() {
    const { themes, theme } = this.levelConfig;
    return themes ? themes[this.seed % themes.length] : theme;
  }

  /** @param {Object} [options] `{ seed, mode, date }` */
  startRun({ seed, mode = 'campaign', date = null } = {}) {
    this.mode = mode;
    this.date = date;
    this.seed = normalizeSeed(seed ?? createRandomSeed());
    this.level = 1;
    this.lives = this.config.startingLives;
    this.maxLives = this.config.startingLives;
    this.score = 0;
    this.lineage = 'A';
    this.lineagesWalked = ['A'];
    this.seenPuzzles = [];
    this.shownCards = [];
    this.solvedByType = { riddle: 0, logic: 0, rotation: 0 };
    this.totals = { solved: 0, failed: 0, seconds: 0, levels: 0 };
    this.startLevel();
  }

  startLevel() {
    const { levelConfig: config } = this;
    this.levelSeed = deriveSeed(this.seed, this.mode, this.level);
    this.shifts = 0;
    this.lit = 0;
    this.hints = config.hintsAllowed;
    this.difficulty = this.clampDifficulty(config.difficultyMultiplier);
    this.torch = this.config.torch.max;
    this.stats = { ...emptyStats(), scoreAtStart: this.score };
    this.buildLabyrinth();
  }

  buildLabyrinth() {
    const { gridSize, puzzleCount, braid } = this.levelConfig;
    this.labyrinth = LabyrinthGenerator.generate(gridSize.width, gridSize.height, {
      seed: this.shifts === 0 ? this.levelSeed : deriveSeed(this.levelSeed, 'shift', this.shifts),
      puzzleCount,
      braid
    });
    this.pos = { ...this.labyrinth.start };
    this.explored = new Set();
  }

  /** The labyrinth reshapes itself; braziers already lit keep counting. */
  shiftLabyrinth() {
    this.shifts++;
    this.buildLabyrinth();
  }

  tileAt(pos) {
    return this.labyrinth.grid[pos.y]?.[pos.x];
  }

  explore(cells) {
    const fresh = cells.filter(cell => !this.explored.has(keyOf(cell)));
    fresh.forEach(cell => this.explored.add(keyOf(cell)));
    return fresh;
  }

  step(pos, { drain = true } = {}) {
    this.pos = { ...pos };
    this.stats.steps++;
    if (drain) this.torch = Math.max(0, this.torch - this.levelConfig.torchPerStep);
  }

  refuel(amount = this.config.torch.refuel) {
    this.torch = Math.min(this.config.torch.max, this.torch + amount);
  }

  clampDifficulty(value) {
    const { min, max } = this.config.difficulty;
    return Math.max(min, Math.min(max, value));
  }

  /** Applies to braziers the player has not opened yet, until the depth ends. */
  adjustDifficulty(delta) {
    this.difficulty = this.clampDifficulty(this.difficulty + delta);
  }

  followLineage(lineage) {
    this.lineage = lineage;
    if (!this.lineagesWalked.includes(lineage)) this.lineagesWalked.push(lineage);
  }

  useHint() {
    if (this.hints <= 0) return false;
    this.hints--;
    this.stats.hintsUsed++;
    return true;
  }

  /** @returns {boolean} True if that was the last life */
  loseLife() {
    this.lives = Math.max(0, this.lives - 1);
    this.stats.failed++;
    return this.lives === 0;
  }

  /** Light a brazier. @returns {number} Points earned */
  solvePuzzle(tile, type, hintsUsed = 0, hintCount = 3) {
    const { puzzleSolved, unusedHintBonus } = this.config.scoring;
    const points = puzzleSolved + Math.max(0, hintCount - hintsUsed) * unusedHintBonus;
    tile.solved = true;
    this.lit++;
    this.stats.solved++;
    this.solvedByType[type]++;
    this.score += points;
    this.refuel();
    return points;
  }

  puzzleTiles() {
    return this.labyrinth.grid.flat().filter(tile => tile.type === 'puzzle');
  }

  /** Close the depth: bonus, grade and totals. @returns {Object} Summary */
  finishLevel() {
    const { stats, totals } = this;
    const allLit = this.puzzleTiles().every(tile => tile.solved);
    const bonus = allLit ? this.config.scoring.allBraziersBonus : 0;
    this.score += bonus;
    totals.solved += stats.solved;
    totals.failed += stats.failed;
    totals.seconds += stats.seconds;
    totals.levels++;
    return {
      ...stats,
      seconds: Math.floor(stats.seconds),
      allLit,
      bonus,
      grade: this.grade(),
      earned: this.score - stats.scoreAtStart
    };
  }

  grade() {
    const { failed, hintsUsed, seconds } = this.stats;
    return this.config.grades.find(
      g =>
        failed <= (g.maxFails ?? Infinity) &&
        hintsUsed <= (g.maxHints ?? Infinity) &&
        seconds <= (g.maxSeconds ?? Infinity)
    ).grade;
  }

  nextLevel() {
    this.level++;
    this.startLevel();
  }

  toSave() {
    const tiles = {};
    this.labyrinth.grid.forEach((row, y) =>
      row.forEach((tile, x) => {
        const { puzzleId, solved, resolved, story } = tile;
        if (puzzleId || solved || resolved)
          tiles[`${x},${y}`] = { puzzleId, solved, resolved, story };
      })
    );
    const { config: _c, labyrinth: _l, explored, ...rest } = this;
    return structuredClone({
      ...rest,
      version: SAVE_VERSION,
      savedAt: Date.now(),
      explored: [...explored],
      tiles
    });
  }

  /** @returns {GameState|null} Restored state, or null if the save is unusable */
  static fromSave(save, config = campaign) {
    if (save?.version !== SAVE_VERSION) return null;
    const { version: _v, savedAt: _s, explored, tiles, ...rest } = structuredClone(save);
    const state = new GameState(config);
    Object.assign(state, rest);
    const { pos } = rest;
    if (!(state.level >= 1 && state.level <= state.totalLevels) || !(state.lives > 0)) return null;
    state.buildLabyrinth();
    if (!state.tileAt(pos)) return null;
    state.pos = pos;
    state.explored = new Set(explored);
    for (const [key, data] of Object.entries(tiles)) {
      const [x, y] = key.split(',').map(Number);
      const tile = state.tileAt({ x, y });
      if (tile) Object.assign(tile, data);
    }
    return state;
  }
}
