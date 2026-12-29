/**
 * Labyrinth Generator
 * Seeded recursive backtracking (every cell is walkable), optionally "braided":
 * some dead ends are opened into loops so that the dark offers real choices.
 *
 * The generator decides the layout only. Which puzzle a brazier holds is
 * chosen when the player first reaches it (see PuzzleSelector).
 */
import { createRandomSeed, createRng, normalizeSeed } from './Random.js';

export const DIRECTIONS = {
  N: { dx: 0, dy: -1, opposite: 'S' },
  E: { dx: 1, dy: 0, opposite: 'W' },
  S: { dx: 0, dy: 1, opposite: 'N' },
  W: { dx: -1, dy: 0, opposite: 'E' }
};

/** Puzzle tiles never exceed this share of the non-endpoint tiles. */
const MAX_PUZZLE_RATIO = 0.4;

export const keyOf = pos => `${pos.x},${pos.y}`;
export const samePos = (a, b) => a.x === b.x && a.y === b.y;

export default class LabyrinthGenerator {
  /**
   * @param {number} width
   * @param {number} height
   * @param {Object} [options] seed, puzzleCount, intersectionCount, braid (0-1)
   * @returns {Object} `{ width, height, grid, start, end, seed }`
   */
  static generate(width, height, options = {}) {
    const { puzzleCount = 6, intersectionCount = 2, braid = 0 } = options;
    const seed = normalizeSeed(options.seed ?? createRandomSeed());
    const rng = createRng(seed);

    const grid = Array.from({ length: height }, () =>
      Array.from({ length: width }, () => ({
        type: 'path',
        connections: { N: false, S: false, E: false, W: false }
      }))
    );
    const labyrinth = {
      width,
      height,
      grid,
      start: { x: 0, y: 0 },
      end: { x: width - 1, y: height - 1 },
      seed
    };

    this.carve(labyrinth, rng);
    this.braid(labyrinth, rng, braid);
    this.placeIntersections(labyrinth, rng, intersectionCount);
    this.placePuzzles(labyrinth, rng, puzzleCount);
    return labyrinth;
  }

  static carve({ grid, start }, rng) {
    const visited = new Set([keyOf(start)]);
    const stack = [start];
    while (stack.length > 0) {
      const current = stack[stack.length - 1];
      const options = this.neighbours(grid, current).filter(n => !visited.has(keyOf(n.pos)));
      if (options.length === 0) {
        stack.pop();
        continue;
      }
      const { pos, dir } = rng.pick(options);
      this.connect(grid, current, dir);
      visited.add(keyOf(pos));
      stack.push(pos);
    }
  }

  /** Open a share of the dead ends (never start or exit) into loops. */
  static braid(labyrinth, rng, ratio) {
    if (ratio <= 0) return;
    const { grid } = labyrinth;
    for (const pos of rng.shuffle(this.cells(labyrinth))) {
      if (this.isEndpoint(labyrinth, pos) || this.degree(grid[pos.y][pos.x]) !== 1) continue;
      if (!rng.chance(ratio)) continue;
      const closed = this.neighbours(grid, pos).filter(
        n => !grid[pos.y][pos.x].connections[n.dir] && !this.isEndpoint(labyrinth, n.pos)
      );
      if (closed.length > 0) this.connect(grid, pos, rng.pick(closed).dir);
    }
  }

  /** Crossings only on real junctions (3+ exits), kept apart when possible. */
  static placeIntersections(labyrinth, rng, count) {
    const { grid } = labyrinth;
    const junctions = rng.shuffle(
      this.cells(labyrinth).filter(
        pos => !this.isEndpoint(labyrinth, pos) && this.degree(grid[pos.y][pos.x]) >= 3
      )
    );
    const chosen = [];
    const distance = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
    for (const minDistance of [3, 0]) {
      for (const pos of junctions) {
        if (chosen.length >= count) break;
        if (chosen.includes(pos) || chosen.some(c => distance(c, pos) < minDistance)) continue;
        chosen.push(pos);
      }
    }
    chosen.forEach((pos, i) => {
      // Two crossings on a level lead to different lineages
      const first = rng.chance(0.5) ? 'A' : 'B';
      const previous = i > 0 ? grid[chosen[i - 1].y][chosen[i - 1].x].storyBranch : null;
      Object.assign(grid[pos.y][pos.x], {
        type: 'intersection',
        storyBranch: previous ? (previous === 'A' ? 'B' : 'A') : first
      });
    });
  }

  /**
   * One brazier always stands on the shortest way to the exit; the others
   * prefer dead ends, so that exploring them pays off.
   */
  static placePuzzles(labyrinth, rng, puzzleCount) {
    const { grid, start, end, width, height } = labyrinth;
    const free = pos => !this.isEndpoint(labyrinth, pos) && grid[pos.y][pos.x].type === 'path';
    const target = Math.min(puzzleCount, this.getPuzzleCapacity(width, height));
    if (target <= 0) return;

    const onPath = this.findShortestPath(grid, start, end).filter(free);
    const chosen = onPath.length > 0 ? [rng.pick(onPath)] : [];
    const rest = rng.shuffle(this.cells(labyrinth).filter(free));
    const deadEnds = rest.filter(pos => this.degree(grid[pos.y][pos.x]) === 1);
    for (const pos of [...deadEnds, ...rest]) {
      if (chosen.length >= target) break;
      if (!chosen.some(c => samePos(c, pos))) chosen.push(pos);
    }
    chosen.forEach(pos => {
      Object.assign(grid[pos.y][pos.x], { type: 'puzzle', puzzleId: null, solved: false });
    });
  }

  static getPuzzleCapacity(width, height) {
    return Math.max(0, Math.floor((width * height - 2) * MAX_PUZZLE_RATIO));
  }

  /**
   * Shortest route (BFS), including both ends; [] if unreachable.
   * @param {Function} [allowed] - Optional filter for cells that may be used
   */
  static findShortestPath(grid, from, to, allowed = () => true) {
    const cameFrom = new Map([[keyOf(from), null]]);
    const queue = [from];
    while (queue.length > 0) {
      const pos = queue.shift();
      if (samePos(pos, to)) {
        const path = [];
        for (let step = pos; step; step = cameFrom.get(keyOf(step))) path.unshift(step);
        return path;
      }
      for (const { pos: next, dir } of this.neighbours(grid, pos)) {
        if (!grid[pos.y][pos.x].connections[dir] || cameFrom.has(keyOf(next))) continue;
        if (!samePos(next, to) && !allowed(next)) continue;
        cameFrom.set(keyOf(next), pos);
        queue.push(next);
      }
    }
    return [];
  }

  static cells({ width, height }) {
    return Array.from({ length: width * height }, (_, i) => ({
      x: i % width,
      y: Math.floor(i / width)
    }));
  }

  static neighbours(grid, pos) {
    return Object.entries(DIRECTIONS)
      .map(([dir, { dx, dy }]) => ({ dir, pos: { x: pos.x + dx, y: pos.y + dy } }))
      .filter(({ pos: p }) => grid[p.y]?.[p.x] !== undefined);
  }

  static connect(grid, from, dir) {
    const { dx, dy, opposite } = DIRECTIONS[dir];
    grid[from.y][from.x].connections[dir] = true;
    grid[from.y + dy][from.x + dx].connections[opposite] = true;
  }

  static degree(tile) {
    return Object.values(tile.connections).filter(Boolean).length;
  }

  static isEndpoint({ start, end }, pos) {
    return samePos(pos, start) || samePos(pos, end);
  }
}
