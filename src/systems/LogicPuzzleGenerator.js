/**
 * Seeded logic grids: match n people to n items.
 * Clues are added until exactly one assignment fits, then reduced to a minimal
 * set, so every grid has a unique solution and no redundant clue.
 */
import logicData from '../data/logicPuzzles.json' with { type: 'json' };
import { createRng } from './Random.js';

function permutations(n) {
  if (n === 0) return [[]];
  return permutations(n - 1).flatMap(p =>
    Array.from({ length: n }, (_, i) => [...p.slice(0, i), n - 1, ...p.slice(i)])
  );
}

/** Whether an assignment (person index → item index) satisfies a clue. */
export function satisfies(assignment, clue) {
  const item = assignment[clue.person];
  if (clue.type === 'is') return item === clue.item;
  if (clue.type === 'isNot') return item !== clue.item;
  return item === clue.item || item === clue.item2;
}

/** Number of assignments that satisfy all clues. */
export function countSolutions(size, clues) {
  return permutations(size).filter(p => clues.every(clue => satisfies(p, clue))).length;
}

function cluePool(solution, clueTypes, rng) {
  const pool = [];
  solution.forEach((truth, person) => {
    solution.forEach((_, item) => {
      if (item === truth) {
        if (clueTypes.includes('is')) pool.push({ type: 'is', person, item });
        return;
      }
      if (clueTypes.includes('isNot')) pool.push({ type: 'isNot', person, item });
      if (clueTypes.includes('either')) {
        const [first, second] = rng.shuffle([truth, item]);
        pool.push({ type: 'either', person, item: first, item2: second });
      }
    });
  });
  return rng.shuffle(pool);
}

function interleave(lists) {
  const longest = Math.max(0, ...lists.map(list => list.length));
  return Array.from({ length: longest }, (_, i) => lists.map(list => list[i]))
    .flat()
    .filter(Boolean);
}

/** @returns {Object} Puzzle for `{ seed, tier }` */
export function generateLogicPuzzle({ seed, tier }, data = logicData) {
  const config = data.tiers[tier];
  const rng = createRng(seed);
  const theme = rng.pick(data.themes);
  const size = config.size;
  const choose = names =>
    rng
      .shuffle(names.map((_, i) => i))
      .slice(0, size)
      .sort((a, b) => a - b)
      .map(i => names[i]);
  const people = choose(theme.people);
  const items = choose(theme.items);
  const solution = rng.shuffle(Array.from({ length: size }, (_, i) => i));
  const unique = clues => countSolutions(size, clues) === 1;

  const pool = cluePool(solution, config.clueTypes, rng);
  const positive = config.requirePositive ? pool.find(clue => clue.type === 'is') : null;
  const clues = positive ? [positive] : [];
  const others = config.clueTypes
    .filter(type => !(config.requirePositive && type === 'is'))
    .map(type => pool.filter(clue => clue.type === type));
  for (const clue of interleave(others)) {
    if (unique(clues)) break;
    clues.push(clue);
  }
  for (let i = clues.length - 1; i >= 0; i--) {
    if (clues[i] === positive) continue;
    const without = clues.filter((_, j) => j !== i);
    if (unique(without)) clues.splice(i, 1);
  }

  const describe = clue =>
    theme.templates[clue.type]
      .replace('{person}', people[clue.person])
      .replace('{item}', items[clue.item])
      .replace('{item2}', items[clue.item2] ?? '');
  const ordered = rng.shuffle(clues);
  const given = new Set(ordered.filter(c => c.type === 'is').map(c => c.person));
  // Hints reveal pairings, those not already given by a clue first
  const hints = rng
    .shuffle(solution.map((item, person) => ({ person, item })))
    .sort((a, b) => Number(given.has(a.person)) - Number(given.has(b.person)))
    .slice(0, data.maxHints);

  return {
    type: 'logic',
    difficulty: tier,
    size,
    intro: theme.intro,
    people,
    items,
    clues: ordered,
    clueTexts: ordered.map(describe),
    solution,
    hints
  };
}
