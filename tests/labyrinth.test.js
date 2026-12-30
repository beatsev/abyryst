import test from 'node:test';
import assert from 'node:assert/strict';
import campaign from '../src/data/campaignLevels.json' with { type: 'json' };
import LabyrinthGenerator, { DIRECTIONS, keyOf } from '../src/systems/Generator.js';
import { deriveSeed, getSeedFromUrl, normalizeSeed } from '../src/systems/Random.js';
import {
  nearestTarget,
  reachableCells,
  torchRadius,
  visibleCells
} from '../src/systems/Visibility.js';

const levels = [...campaign.levels, campaign.daily];
const build = (level, seed) =>
  LabyrinthGenerator.generate(level.gridSize.width, level.gridSize.height, {
    seed,
    puzzleCount: level.puzzleCount,
    braid: level.braid
  });

for (const level of levels) {
  test(`${level.description}: 200 labyrinths follow the level config`, () => {
    for (let i = 0; i < 200; i++) {
      const lab = build(level, deriveSeed(2026, level.level, i));
      const { grid, start, end } = lab;
      const cells = LabyrinthGenerator.cells(lab);
      const tile = pos => grid[pos.y][pos.x];
      const reach = reachableCells(lab, start, cells.length);
      assert.equal(reach.length, cells.length, 'every cell is reachable');
      assert.equal(tile(start).type, 'path');
      assert.equal(tile(end).type, 'path');
      assert.equal(cells.filter(c => tile(c).type === 'puzzle').length, level.puzzleCount);
      const way = LabyrinthGenerator.findShortestPath(grid, start, end);
      assert.ok(
        way.some(c => tile(c).type === 'puzzle'),
        'a brazier stands on the shortest way'
      );
      const crossings = cells.filter(c => tile(c).type === 'intersection');
      assert.ok(crossings.length <= 2);
      crossings.forEach(c => assert.ok(LabyrinthGenerator.degree(tile(c)) >= 3));
      if (crossings.length === 2) {
        assert.notEqual(tile(crossings[0]).storyBranch, tile(crossings[1]).storyBranch);
      }
      cells.forEach(c =>
        Object.entries(DIRECTIONS).forEach(([dir, { dx, dy, opposite }]) => {
          const other = grid[c.y + dy]?.[c.x + dx];
          assert.equal(tile(c).connections[dir], other?.connections[opposite] ?? false);
        })
      );
    }
  });
}

test('the same seed rebuilds the same labyrinth, other seeds do not', () => {
  const level = campaign.levels[9];
  const print = seed => JSON.stringify(build(level, seed).grid);
  ['1732', 1732, 'daily-2026-12-27', 4294967295].forEach(s => assert.equal(print(s), print(s)));
  assert.equal(new Set(Array.from({ length: 50 }, (_, s) => print(s))).size, 50);
});

test('every depth of the first 300 campaigns has a crossing somewhere', () => {
  for (let seed = 0; seed < 300; seed++) {
    const total = campaign.levels.reduce((sum, level) => {
      const lab = build(level, deriveSeed(seed, 'campaign', level.level));
      return sum + lab.grid.flat().filter(t => t.type === 'intersection').length;
    }, 0);
    assert.ok(total >= 10, `seed ${seed} has only ${total} crossings`);
  }
});

test('torchlight follows corridors and stops at walls', () => {
  const lab = build(campaign.levels[4], 7);
  for (const pos of LabyrinthGenerator.cells(lab)) {
    const cells = visibleCells(lab, pos, 3);
    const keys = new Set(cells.map(keyOf));
    assert.ok(keys.has(keyOf(pos)));
    cells.forEach(c => {
      assert.ok(c.x === pos.x || c.y === pos.y, 'straight lines only');
      assert.ok(Math.abs(c.x - pos.x) + Math.abs(c.y - pos.y) <= 3);
      const way = LabyrinthGenerator.findShortestPath(lab.grid, pos, c);
      assert.equal(way.length - 1, Math.abs(c.x - pos.x) + Math.abs(c.y - pos.y));
    });
    assert.ok(visibleCells(lab, pos, 1).length <= cells.length);
  }
});

test('torch tiers, nearest target and seeds from the URL', () => {
  const { tiers } = campaign.torch;
  assert.deepEqual(
    [100, 55, 54, 20, 19, 0].map(f => torchRadius(f, tiers)),
    [3, 3, 2, 2, 1, 1]
  );
  const lab = build(campaign.levels[2], 3);
  const near = nearestTarget(lab, lab.start, [lab.end, { x: 1, y: 0 }]);
  assert.deepEqual(near.path[0], lab.start);
  assert.equal(nearestTarget(lab, lab.start, []), null);
  assert.equal(getSeedFromUrl('?seed=1732'), 1732);
  assert.equal(getSeedFromUrl('?seed=lantern'), normalizeSeed('lantern'));
  assert.equal(getSeedFromUrl(''), null);
});
