import test from 'node:test';
import assert from 'node:assert/strict';
import campaign from '../src/data/campaignLevels.json' with { type: 'json' };
import { countSolutions, generateLogicPuzzle } from '../src/systems/LogicPuzzleGenerator.js';
import {
  flowFrom,
  generateRotationPuzzle,
  isRotationSolved,
  turnsToSolve
} from '../src/systems/RotationPuzzleGenerator.js';
import PuzzleManager, { normalizeAnswer } from '../src/systems/PuzzleManager.js';
import { createRng } from '../src/systems/Random.js';

const TIERS = ['easy', 'medium', 'hard'];
const { bands } = campaign.difficulty;

for (const tier of TIERS) {
  test(`logic grids (${tier}): one solution, no redundant clue`, () => {
    for (let seed = 0; seed < 300; seed++) {
      const p = generateLogicPuzzle({ seed, tier });
      assert.equal(countSolutions(p.size, p.clues), 1);
      p.clues.forEach((clue, i) => {
        if (tier === 'easy' && clue.type === 'is') return;
        const without = p.clues.filter((_, j) => j !== i);
        assert.ok(countSolutions(p.size, without) > 1, `seed ${seed}: clue ${i} is redundant`);
      });
      assert.equal(p.clues.filter(c => c.type === 'is').length, tier === 'easy' ? 1 : 0);
      assert.ok(p.clueTexts.every(t => !/[{}]|undefined/.test(t)));
      p.hints.forEach(h => assert.equal(p.solution[h.person], h.item));
      assert.deepEqual(generateLogicPuzzle({ seed, tier }), p);
    }
  });

  test(`fire channels (${tier}): solvable within the turn limit`, () => {
    for (let seed = 0; seed < 300; seed++) {
      const p = generateRotationPuzzle({ seed, tier });
      assert.ok(!isRotationSolved(p, p.start), 'not solved at the start');
      const turns = [...p.start];
      let used = 0;
      p.route.forEach(cell => {
        const needed = turnsToSolve(p.shapes[cell], turns[cell]);
        turns[cell] += needed;
        used += needed;
      });
      assert.equal(used, p.minTurns);
      assert.ok(used <= p.maxTurns);
      assert.ok(isRotationSolved(p, turns), `seed ${seed}: mending the route solves it`);
      assert.ok(p.route.every(cell => flowFrom(p, turns).has(cell)));
      assert.deepEqual(generateRotationPuzzle({ seed, tier }), p);
    }
  });
}

test('answers ignore case, spacing, punctuation and articles', () => {
  assert.equal(normalizeAnswer('  The  ECHO! '), 'echo');
  assert.equal(normalizeAnswer("spider's  web"), 'spiders web');
  assert.equal(normalizeAnswer('theatre'), 'theatre');
  assert.equal(normalizeAnswer('a'), 'a');
  const pm = new PuzzleManager();
  assert.ok(pm.checkRiddle('riddle_5', ' Pencil   LEAD '));
  assert.ok(pm.checkRiddle('riddle_16', 'the letter M'));
  assert.ok(pm.checkRiddle('riddle_24', 'A ladder.'));
  assert.ok(!pm.checkRiddle('riddle_1', ''));
  assert.ok(!pm.checkRiddle('riddle_1', 'the'));
  assert.ok(!pm.checkRiddle('riddle_1', 'eco'));
});

test('no two riddles accept the same answer in a confusing way', () => {
  const pm = new PuzzleManager();
  const answers = [...pm.riddles.values()].map(r => normalizeAnswer(r.answer));
  assert.equal(new Set(answers).size, answers.length);
});

test('generated puzzles are rebuilt from their ID, broken IDs are rejected', () => {
  const pm = new PuzzleManager();
  assert.equal(pm.typeOf('logic:hard:5'), 'logic');
  assert.equal(pm.getPuzzle('rotation:easy:5').type, 'rotation');
  assert.equal(pm.getPuzzle('riddle_3').type, 'riddle');
  ['logic:extreme:1', 'chess:easy:1', 'logic:easy:x', 'riddle_999'].forEach(id =>
    assert.equal(pm.getPuzzle(id), null)
  );
  const { solution } = pm.getPuzzle('logic:easy:42');
  assert.ok(pm.checkLogic('logic:easy:42', solution));
  assert.ok(
    !pm.checkLogic(
      'logic:easy:42',
      solution.map(i => (i + 1) % solution.length)
    )
  );
});

test('puzzle choice follows mix and difficulty and never repeats a riddle', () => {
  const pm = new PuzzleManager();
  const mix = { riddle: 1, logic: 0, rotation: 0 };
  const seenIds = [];
  for (let i = 0; i < 60; i++) {
    seenIds.push(pm.choose({ mix, multiplier: 1.6, bands, seenIds, rng: createRng(i), seed: i }));
  }
  assert.equal(new Set(seenIds).size, 60, '60 riddles without a repeat');
  const firstEasy = seenIds.findIndex(id => pm.getPuzzle(id).difficulty === 'easy');
  assert.ok(firstEasy >= 40, 'hard levels use easy riddles last');
  const after = pm.choose({ mix, multiplier: 1, bands, seenIds, rng: createRng(1), seed: 9 });
  assert.match(after, /^logic:/, 'a generated puzzle takes over when riddles run out');

  const count = { riddle: 0, logic: 0, rotation: 0 };
  const blend = { riddle: 0.4, logic: 0.3, rotation: 0.3 };
  for (let i = 0; i < 1000; i++) {
    const id = pm.choose({
      mix: blend,
      multiplier: 0.7,
      bands,
      seenIds: [],
      rng: createRng(i),
      seed: i
    });
    count[pm.typeOf(id)]++;
    assert.notEqual(pm.getPuzzle(id).difficulty, 'hard', 'no hard puzzles in the easy band');
  }
  assert.ok(Math.abs(count.riddle - 400) < 60 && Math.abs(count.logic - 300) < 60);
});
