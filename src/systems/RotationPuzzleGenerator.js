/**
 * Seeded "fire channel" puzzles (the PRD's "Spatial" type): turn stone tiles
 * until the flame runs from the inlet on the left to every outlet on the right.
 *
 * The solution is a small maze, so a way through always exists. The number of
 * turns is limited: at least the turns the solution needs, plus some slack.
 */
import rotationData from '../data/rotationPuzzles.json' with { type: 'json' };
import { createRng } from './Random.js';

/** Clockwise order: N, E, S, W */
const STEP = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0]
];

/** Openings of a tile after `turns` clockwise quarter turns. */
export function openings(shape, turns) {
  return shape.map((_, dir) => shape[(dir - (turns % 4) + 4) % 4]);
}

const sameShape = (a, b) => a.every((open, i) => open === b[i]);

/** Clockwise turns until a tile matches its solved orientation (0-3). */
export function turnsToSolve(shape, turns) {
  for (let extra = 0; extra < 4; extra++) {
    if (sameShape(openings(shape, turns + extra), shape)) return extra;
  }
  return 0;
}

/** Cells the flame reaches: Map of cell index → distance from the inlet. */
export function flowFrom(puzzle, turns) {
  const { size, shapes, source } = puzzle;
  const lit = new Map();
  if (!openings(shapes[source], turns[source])[3]) return lit;
  lit.set(source, 0);
  const queue = [source];
  while (queue.length > 0) {
    const cell = queue.shift();
    const open = openings(shapes[cell], turns[cell]);
    STEP.forEach(([dx, dy], dir) => {
      const x = (cell % size) + dx;
      const y = Math.floor(cell / size) + dy;
      if (!open[dir] || x < 0 || y < 0 || x >= size || y >= size) return;
      const next = y * size + x;
      if (lit.has(next) || !openings(shapes[next], turns[next])[(dir + 2) % 4]) return;
      lit.set(next, lit.get(cell) + 1);
      queue.push(next);
    });
  }
  return lit;
}

/** Outlets the flame currently reaches. */
export function litTargets(puzzle, turns, lit = flowFrom(puzzle, turns)) {
  return puzzle.targets.filter(t => lit.has(t) && openings(puzzle.shapes[t], turns[t])[1]);
}

export const isRotationSolved = (puzzle, turns) =>
  litTargets(puzzle, turns).length === puzzle.targets.length;

function solvedTree(size, rng) {
  const shapes = Array.from({ length: size * size }, () => [false, false, false, false]);
  const parent = new Map([[0, null]]);
  const stack = [0];
  while (stack.length > 0) {
    const cell = stack[stack.length - 1];
    const options = STEP.map(([dx, dy], dir) => ({
      dir,
      x: (cell % size) + dx,
      y: Math.floor(cell / size) + dy
    })).filter(
      o => o.x >= 0 && o.y >= 0 && o.x < size && o.y < size && !parent.has(o.y * size + o.x)
    );
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const { dir, x, y } = rng.pick(options);
    const next = y * size + x;
    shapes[cell][dir] = true;
    shapes[next][(dir + 2) % 4] = true;
    parent.set(next, cell);
    stack.push(next);
  }
  return shapes;
}

/** @returns {Object} Puzzle for `{ seed, tier }` */
export function generateRotationPuzzle({ seed, tier }, data = rotationData) {
  const { size, targets: targetCount, slack } = data.tiers[tier];
  const rng = createRng(seed);
  const shapes = solvedTree(size, rng);
  const rows = Array.from({ length: size }, (_, i) => i);
  const source = rng.pick(rows) * size;
  const targets = rng
    .shuffle(rows)
    .slice(0, targetCount)
    .map(row => row * size + size - 1)
    .sort((a, b) => a - b);
  shapes[source][3] = true;
  targets.forEach(t => (shapes[t][1] = true));

  const puzzle = { type: 'rotation', difficulty: tier, size, shapes, source, targets };
  const solvedTurns = shapes.map(() => 0);
  const flow = flowFrom(puzzle, solvedTurns);

  // Tiles on the way from the inlet to the outlets (walk back downhill)
  const route = new Set();
  targets.forEach(target => {
    let cell = target;
    route.add(cell);
    while (cell !== source) {
      const open = openings(shapes[cell], 0);
      const dir = STEP.findIndex(([dx, dy], d) => {
        const next = cell + dx + dy * size;
        const inside =
          (cell % size) + dx >= 0 && (cell % size) + dx < size && next >= 0 && next < size * size;
        return open[d] && inside && flow.get(next) === flow.get(cell) - 1;
      });
      cell += STEP[dir][0] + STEP[dir][1] * size;
      route.add(cell);
    }
  });

  let start;
  let needed;
  do {
    start = shapes.map(() => rng.int(4));
    needed = [...route].reduce((sum, cell) => sum + turnsToSolve(shapes[cell], start[cell]), 0);
  } while (needed < size || isRotationSolved(puzzle, start));

  return {
    ...puzzle,
    intro: rng.pick(data.intros),
    start,
    route: [...route].sort((a, b) => flow.get(a) - flow.get(b)),
    minTurns: needed,
    maxTurns: needed + slack,
    hints: Array.from({ length: data.maxHints }, (_, i) => i)
  };
}
