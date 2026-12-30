import test from 'node:test';
import assert from 'node:assert/strict';
import { gameData } from '../src/data/index.js';
import { validateGameData } from '../src/systems/DataValidator.js';
import { earnFeats } from '../src/systems/Feats.js';
import GameState from '../src/systems/GameState.js';
import IntersectionManager from '../src/systems/IntersectionManager.js';
import StoryManager, { allCards } from '../src/systems/StoryManager.js';

const store = new Map();
const memoryStorage = {
  getItem: key => store.get(key) ?? null,
  setItem: (key, value) => store.set(key, value),
  removeItem: key => store.delete(key)
};
globalThis.localStorage = memoryStorage;
const Saves = await import('../src/systems/SaveManager.js');

const newRun = (options = { seed: 42 }) => {
  const state = new GameState();
  state.startRun(options);
  return state;
};
const choice = id => gameData.intersections.effects.flatMap(e => e.choices).find(c => c.id === id);

test('game data is valid, and broken data is reported without throwing', () => {
  assert.deepEqual(validateGameData(gameData), []);
  const broken = structuredClone(gameData);
  delete broken.campaign.levels[0].hintsAllowed;
  broken.campaign.levels[9].puzzleCount = 99;
  broken.puzzles.riddles[1].id = 'riddle_1';
  broken.stories.lineages.A.cards.shift();
  broken.logic = {};
  const errors = validateGameData(broken).join('\n');
  [
    /hintsAllowed/,
    /puzzleCount/,
    /duplicate/,
    /no start card for level 1/,
    /logic: incomplete/
  ].forEach(pattern => assert.match(errors, pattern));
});

test('a depth: torch, braziers, seals, score and grade', () => {
  const s = newRun();
  assert.deepEqual([s.lives, s.hints, s.torch, s.radius, s.sealsLeft], [3, 3, 100, 3, 1]);
  s.step({ x: 1, y: 0 });
  assert.equal(s.torch, 98.6);
  s.step({ x: 0, y: 0 }, { drain: false });
  assert.equal(s.torch, 98.6, 'calm mode does not burn the torch');
  s.torch = 10;
  assert.equal(s.radius, 1);
  const [first, ...others] = s.puzzleTiles();
  assert.equal(s.solvePuzzle(first, 'riddle', 1), 140);
  assert.deepEqual([s.torch, s.sealsLeft, s.lit], [55, 0, 1]);
  assert.equal(s.grade(), 'S');
  s.useHint();
  assert.equal(s.grade(), 'A');
  assert.equal(s.loseLife(), false);
  s.loseLife();
  assert.equal(s.grade(), 'B');
  assert.equal(s.finishLevel().bonus, 0);
  others.forEach(tile => s.solvePuzzle(tile, 'logic', 3));
  assert.equal(s.finishLevel().bonus, 150);
  assert.equal(s.loseLife(), true, 'third failure ends the descent');
});

test('a save restores the middle of a depth exactly', () => {
  const s = newRun();
  s.nextLevel();
  s.explore([
    { x: 0, y: 0 },
    { x: 1, y: 0 }
  ]);
  s.step({ x: 1, y: 0 });
  const tile = s.puzzleTiles()[0];
  tile.puzzleId = 'riddle_7';
  s.solvePuzzle(tile, 'riddle');
  const walls = () => JSON.stringify(s.labyrinth.grid.map(row => row.map(t => t.connections)));
  const before = walls();
  s.shiftLabyrinth();
  assert.notEqual(walls(), before, 'a shifting labyrinth moves its walls');
  s.explore([{ x: 0, y: 0 }]);
  s.puzzleTiles()[1].puzzleId = 'logic:easy:3';
  Saves.saveRun(s.toSave());
  const back = GameState.fromSave(Saves.loadRun());
  assert.deepEqual(back.labyrinth, s.labyrinth);
  assert.deepEqual(back.toSave().tiles, s.toSave().tiles);
  ['level', 'pos', 'torch', 'score', 'lit', 'shifts', 'hints', 'seed', 'shownCards'].forEach(key =>
    assert.deepEqual(back[key], s[key], key)
  );
  assert.deepEqual(back.explored, s.explored);
  assert.equal(back.lit, 1, 'lit braziers survive a shifting labyrinth');
});

test('unusable saves are rejected', () => {
  const save = newRun().toSave();
  assert.equal(GameState.fromSave(null), null);
  assert.equal(GameState.fromSave({ currentLevel: 3, livesRemaining: 2 }), null, 'old format');
  assert.equal(GameState.fromSave({ ...save, level: 11 }), null);
  assert.equal(GameState.fromSave({ ...save, lives: 0 }), null);
  assert.equal(GameState.fromSave({ ...save, pos: { x: 99, y: 0 } }), null);
});

test('daily labyrinth: one depth, same for everyone on that date', () => {
  const a = newRun({ mode: 'daily', seed: 'daily-2026-12-27', date: '2026-12-27' });
  const b = newRun({ mode: 'daily', seed: 'daily-2026-12-27' });
  assert.deepEqual(a.labyrinth, b.labyrinth);
  assert.ok(a.isFinalLevel && a.totalLevels === 1);
  assert.ok(gameData.campaign.daily.themes.includes(a.theme));
});

test('crossings: fixed per tile, limited to the branch, applied fairly', () => {
  const s = newRun();
  const crossings = new IntersectionManager(s);
  for (let seed = 0; seed < 100; seed++) {
    for (const storyBranch of ['A', 'B']) {
      const picked = crossings.choicesFor({ storyBranch }, { x: 1, y: 2 }, seed);
      assert.ok(gameData.intersections.branchEffects[storyBranch].includes(picked.type));
      assert.deepEqual(crossings.choicesFor({ storyBranch }, { x: 1, y: 2 }, seed), picked);
    }
  }
  const apply = id => crossings.apply(choice(id));
  assert.equal(apply('gain_life').feedback, choice('gain_life').feedbackNoEffect);
  assert.equal(apply('lose_life').score, 200);
  apply('lose_life');
  assert.deepEqual([s.lives, s.score], [1, 400]);
  assert.equal(apply('lose_life').score, 0, 'no reward without a price');
  assert.equal(s.lives, 1, 'a crossing never takes the last life');
  s.hints = 0;
  assert.equal(apply('lose_hint').score, 0);
  s.difficulty = 1.8;
  apply('harder');
  assert.equal(s.difficulty, 2);
  assert.equal(apply('see_all').world, 'reveal');
  assert.equal(s.torch, 20);
  assert.equal(apply('new_labyrinth').world, 'regenerate');
  apply('full_torch');
  assert.equal(s.torch, 100);
});

test('story: one card per depth, others once per descent, both endings exist', () => {
  const s = newRun();
  const story = new StoryManager(s);
  assert.equal(story.next('start').id, 'a_depth_1');
  assert.equal(story.next('start'), null);
  assert.deepEqual([1, 2, 3, 4, 5, 6].map(() => story.next('puzzle')?.id ?? null).at(-1), null);
  s.followLineage('B');
  s.level = 7;
  assert.equal(story.next('start').id, 'b_depth_7');
  assert.equal(story.next('epilogue').id, 'b_epilogue');
  assert.equal(allCards().length, 40);
});

test('feats are earned once and only when their rule holds', () => {
  const state = newRun();
  const records = { feats: [], cards: [] };
  assert.deepEqual(earnFeats({ event: 'solved', state, records }), ['first_light']);
  assert.deepEqual(earnFeats({ event: 'solved', state, records }), []);
  state.followLineage('B');
  state.torch = 5;
  const summary = { allLit: true, hintsUsed: 0, grade: 'S' };
  assert.deepEqual(earnFeats({ event: 'level', state, records, summary }).sort(), [
    'all_braziers',
    'both_sides',
    'grade_s',
    'guttering',
    'no_hints'
  ]);
  assert.deepEqual(earnFeats({ event: 'victory', state, records }), ['ending_villain']);
});

test('records, settings, streaks and blocked storage', () => {
  store.clear();
  store.set('abyryst_high_score', '960');
  assert.equal(Saves.loadRecords().highScore, 960, 'high score from version 2 is kept');
  Saves.saveSettings({ ...Saves.loadSettings(), sound: 0 });
  assert.equal(Saves.loadSettings().sound, 0);
  store.set('abyryst_settings', '{broken');
  assert.deepEqual(Saves.loadSettings(), Saves.DEFAULT_SETTINGS);

  const today = new Date(2026, 2, 1);
  assert.equal(Saves.dateKey(today, -1), '2026-02-28');
  const daily = { '2026-02-27': {}, '2026-02-28': {} };
  assert.equal(Saves.dailyStreak(daily, today), 2, 'today may still be open');
  assert.equal(Saves.dailyStreak({ ...daily, '2026-03-01': {} }, today), 3);
  assert.equal(Saves.dailyStreak({ '2026-02-26': {} }, today), 0);

  const blocked = () => {
    throw new Error('blocked');
  };
  globalThis.localStorage = { getItem: blocked, setItem: blocked, removeItem: blocked };
  assert.equal(Saves.loadRun(), null);
  assert.equal(Saves.saveRun({}), false);
  Saves.clearRun();
  globalThis.localStorage = memoryStorage;
});
