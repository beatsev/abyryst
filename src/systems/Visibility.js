/**
 * What the torch reveals. Light travels along open corridors, never through
 * walls: straight lines from the player, plus the openings next to the player.
 */
import LabyrinthGenerator, { DIRECTIONS, keyOf } from './Generator.js';

/** Cells seen from `pos` with a torch that reaches `radius` cells. */
export function visibleCells(labyrinth, pos, radius) {
  const seen = new Map([[keyOf(pos), pos]]);
  for (const [dir, { dx, dy }] of Object.entries(DIRECTIONS)) {
    let current = pos;
    for (let step = 0; step < radius; step++) {
      if (!labyrinth.grid[current.y][current.x].connections[dir]) break;
      current = { x: current.x + dx, y: current.y + dy };
      seen.set(keyOf(current), current);
    }
  }
  return [...seen.values()];
}

/** Cells within `distance` steps of `pos` (used when a brazier is lit). */
export function reachableCells(labyrinth, pos, distance) {
  const seen = new Map([[keyOf(pos), pos]]);
  let frontier = [pos];
  for (let step = 0; step < distance; step++) {
    const next = [];
    for (const cell of frontier) {
      for (const { dir, pos: p } of LabyrinthGenerator.neighbours(labyrinth.grid, cell)) {
        if (!labyrinth.grid[cell.y][cell.x].connections[dir] || seen.has(keyOf(p))) continue;
        seen.set(keyOf(p), p);
        next.push(p);
      }
    }
    frontier = next;
  }
  return [...seen.values()];
}

/** Closest target cell by walking distance: `{ target, path }` or null. */
export function nearestTarget(labyrinth, from, targets) {
  let best = null;
  for (const target of targets) {
    const path = LabyrinthGenerator.findShortestPath(labyrinth.grid, from, target);
    if (path.length > 0 && (!best || path.length < best.path.length)) best = { target, path };
  }
  return best;
}

/** Torch reach in cells for a fuel level, from the campaign's torch config. */
export function torchRadius(fuel, tiers) {
  return tiers.find(tier => fuel >= tier.from)?.radius ?? 1;
}
