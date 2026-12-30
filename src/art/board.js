/**
 * Paints a labyrinth as pixel art, seen from above at an angle: walls show
 * their top and, where floor lies in front of them, their brick face.
 */
import { createRng, deriveSeed } from '../systems/Random.js';
import { lerpColor, rgb, THEMES } from './palette.js';
import Raster, { GLOWING, SOLID } from './Raster.js';

export const CELL = 36;
export const MARGIN = 12;
const WALL_X = 10;
const WALL_Y = 14;
const FACE = 9;

/** Pixel position of a cell's center on the board (where things stand). */
export const cellCenter = pos => ({
  x: MARGIN + pos.x * CELL + WALL_X + (CELL - WALL_X) / 2,
  y: MARGIN + pos.y * CELL + WALL_Y + (CELL - WALL_Y) / 2
});

export const boardSize = ({ width, height }) => ({
  width: MARGIN * 2 + width * CELL + WALL_X,
  height: MARGIN * 2 + height * CELL + WALL_Y
});

/**
 * Cells a board pixel belongs to. Walls belong to the cells on both sides; a
 * brick face belongs to the cell it looks into.
 */
export function cellsAtPixel(px, py, { width, height }) {
  const u = px - MARGIN;
  const v = py - MARGIN;
  const cx = Math.floor(u / CELL);
  const cy = Math.floor(v / CELL);
  const xs = u - cx * CELL < WALL_X ? [cx - 1, cx] : [cx];
  // The outermost bottom wall has nobody in front of it
  const ys = v - cy * CELL < WALL_Y - FACE || cy >= height ? [cy - 1, cy] : [cy];
  return ys
    .flatMap(y => xs.map(x => ({ x, y })))
    .filter(c => c.x >= 0 && c.y >= 0 && c.x < width && c.y < height);
}

/** 1 where there is wall, 0 where there is floor. */
function wallMask(labyrinth, width, height) {
  const mask = new Uint8Array(width * height);
  const fill = (x, y, w, h, value) => {
    for (let row = y; row < y + h; row++) mask.fill(value, row * width + x, row * width + x + w);
  };
  fill(MARGIN, MARGIN, width - MARGIN * 2, height - MARGIN * 2, 1);
  labyrinth.grid.forEach((row, cy) =>
    row.forEach(({ connections }, cx) => {
      const x = MARGIN + cx * CELL + WALL_X;
      const y = MARGIN + cy * CELL + WALL_Y;
      const w = CELL - WALL_X;
      const h = CELL - WALL_Y;
      fill(x, y, w, h, 0);
      if (connections.E) fill(x + w, y + 2, WALL_X, h - 2, 0);
      if (connections.S) fill(x + 2, y + h, w - 4, WALL_Y, 0);
    })
  );
  return mask;
}

export const BRAZIER = [
  '.kkkkkkkkkk.',
  'kIiiaaaaiidk',
  'kIaaaaaaaadk',
  '.kIiiiiiidk.',
  '..kIiiiidk..',
  '...kkIdkk...',
  '....kidk....',
  '...kIiidk...',
  '..kkkkkkkk..'
];

const STAIRS = [
  'kkkkkkkkkkkkkkkk',
  'k1111111111111lk',
  'k1111111111111lk',
  'kkkkkkkkkkkkkkkk',
  'kk22222222222lkk',
  'kk22222222222lkk',
  'kkkkkkkkkkkkkkkk',
  'kkk333333333lkkk',
  'kkk333333333lkkk',
  'kkkkkkkkkkkkkkkk',
  'kkkk4444444lkkkk',
  'kkkkkkkkkkkkkkkk'
];

const RUNES = {
  // Hero's Quest: a sun
  A: [
    '......g......',
    '..g...g...g..',
    '...g.....g...',
    '.....ggg.....',
    '....g...g....',
    'gg..g...g..gg',
    '....g...g....',
    '.....ggg.....',
    '...g.....g...',
    '..g...g...g..',
    '......g......'
  ],
  // Villain's Plot: an eye
  B: [
    '.............',
    '....ggggg....',
    '..gg.....gg..',
    '.g...ggg...g.',
    'g...gg.gg...g',
    'g...g.g.g...g',
    'g...gg.gg...g',
    '.g...ggg...g.',
    '..gg.....gg..',
    '....ggggg....',
    '.............'
  ]
};

/** Exit gate frame; the seal lights and bars are drawn by the scene. */
export const EXIT_OFFSET = { x: -8, y: -8 };

function paintStone(raster, mask, theme, rng) {
  const { width, height } = raster;
  const colors = {
    floor: theme.floor.map(rgb),
    brick: theme.brick.map(rgb),
    seam: rgb(theme.seam),
    mortar: rgb(theme.mortar),
    top: rgb(theme.top),
    rim: rgb(theme.rim)
  };
  // Stable per-block variation without storing blocks
  const vary = (a, b, c) => createRng(deriveSeed(rng.salt, a, b, c));
  const cache = new Map();
  const block = (kind, a, b) => {
    const key = `${kind}${a},${b}`;
    if (!cache.has(key)) {
      const r = vary(kind, a, b);
      cache.set(key, {
        tone: r.int(3),
        light: 0.9 + r.next() * 0.2,
        tilt: (r.next() - 0.5) * 0.3
      });
    }
    return cache.get(key);
  };
  const grain = (x, y) => 0.94 + (((x * 73 + y * 179 + ((x * y) % 7) * 31) % 13) / 13) * 0.12;

  for (let x = 0; x < width; x++) {
    let below = 0; // distance to the floor in front of a wall
    for (let y = height - 1; y >= 0; y--) {
      const solid = mask[y * width + x];
      const at = (dx, dy) => mask[(y + dy) * width + x + dx];
      if (x < MARGIN || y < MARGIN || x >= width - MARGIN || y >= height - MARGIN) continue;
      if (!solid) {
        below = 0;
        paintFloor(x, y, at);
        continue;
      }
      below++;
      if (below <= FACE) paintFace(x, y, FACE - below);
      else paintTop(x, y, at);
    }
  }

  function paintFloor(x, y, at) {
    // Irregular slabs: rows of different height, joints shifted per row
    const row = Math.floor(y / 9);
    const shift = block('r', row, 0).tone * 4;
    const column = Math.floor((x + shift) / 12);
    const inX = (x + shift) % 12;
    const inY = y % 9;
    const { tone, light, tilt } = block('s', column, row);
    const joint = inX === 0 || inY === 0;
    const color = joint ? colors.seam : colors.floor[tone].map(c => c * light * grain(x, y));
    const nx = joint ? 0 : inX === 1 ? -0.55 : inX === 11 ? 0.55 : tilt;
    const ny = joint ? 0 : inY === 1 ? -0.55 : inY === 8 ? 0.55 : tilt * 0.6;
    raster.put(x, y, color, { nx, ny, kind: 0 });
    // Contact shadow below and beside walls
    if (at(0, -1)) raster.shade(x, y, 0.5);
    else if (at(0, -2)) raster.shade(x, y, 0.7);
    else if (at(0, -3)) raster.shade(x, y, 0.86);
    if (at(-1, 0) || at(1, 0)) raster.shade(x, y, 0.75);
  }

  function paintFace(x, y, row) {
    const course = Math.floor(row / 3);
    const shift = course % 2 ? 4 : 0;
    const band = Math.floor((y - row) / CELL);
    const column = Math.floor((x + shift) / 8);
    const inX = (x + shift) % 8;
    const inY = row % 3;
    const { tone, light, tilt } = block('b', column, band * 3 + course);
    const joint = inX === 0 || inY === 2;
    const depth = 1.08 - row * 0.035;
    const color = joint
      ? colors.mortar
      : colors.brick[tone].map(c => c * light * depth * grain(x, y));
    raster.put(x, y, color, {
      nx: joint ? 0 : inX === 1 ? -0.5 : inX === 7 ? 0.5 : tilt,
      ny: joint ? 0.5 : inY === 0 ? 0.35 : 0.85,
      kind: SOLID
    });
  }

  function paintTop(x, y, at) {
    const edge = !at(0, 1 + FACE) || !at(0, -1) || !at(1, 0) || !at(-1, 0);
    const frontEdge = !at(0, FACE + 1) && at(0, FACE);
    const color = frontEdge || edge ? colors.rim : colors.top.map(c => c * grain(x, y));
    raster.put(x, y, color, {
      nx: !at(-1, 0) ? -0.8 : !at(1, 0) ? 0.8 : 0,
      ny: !at(0, -1) ? -0.8 : frontEdge ? 0.7 : 0,
      kind: SOLID
    });
  }
}

/** Cracks, growth, bones and glowing veins: decoration that never blocks. */
function decorate(raster, mask, labyrinth, theme, name, rng) {
  const { width } = raster;
  const growth = rgb(theme.growth);
  const glow = rgb(theme.glow);
  const seam = rgb(theme.seam);
  const bone = [214, 208, 186];
  const isFloor = (x, y) => mask[y * width + x] === 0;

  labyrinth.grid.forEach((row, cy) =>
    row.forEach((tile, cx) => {
      const x0 = MARGIN + cx * CELL + WALL_X;
      const y0 = MARGIN + cy * CELL + WALL_Y;
      const faceVisible = !tile.connections.N;
      const roll = rng.next();

      // Crack across the floor
      if (roll < 0.4) {
        let x = x0 + 3 + rng.int(18);
        let y = y0 + 4 + rng.int(12);
        for (let i = 0; i < 7 + rng.int(6); i++) {
          if (isFloor(x, y)) raster.put(x, y, seam, { nx: 0.4, ny: 0.4 });
          x += rng.pick([1, 1, 0, -1]);
          y += rng.pick([1, 0, 1]);
        }
      }
      // Growth in the corners
      const tufts = name === 'moss' ? 5 : rng.chance(0.25) ? 2 : 0;
      for (let i = 0; i < tufts; i++) {
        const x = x0 + rng.pick([0, 1, 2, 22, 23, 24]) + rng.int(2);
        const y = y0 + 3 + rng.int(17);
        [
          [0, 0],
          [1, 0],
          [0, -1]
        ].forEach(([dx, dy]) => {
          if (isFloor(x + dx, y + dy))
            raster.put(
              x + dx,
              y + dy,
              growth.map(c => c * (0.7 + rng.next() * 0.4)),
              { nx: 0, ny: -0.3 }
            );
        });
      }
      // Vines or soot hanging down the brick face
      if (faceVisible && rng.chance(name === 'moss' ? 0.7 : 0.25)) {
        const x = x0 + 2 + rng.int(21);
        const length = 3 + rng.int(6);
        for (let i = 0; i < length; i++)
          raster.put(
            x + (i % 3 === 2 ? 1 : 0),
            y0 - FACE + i,
            growth.map(c => c * (0.65 + i * 0.05))
          );
      }
      // Glowing veins in the deep halls
      if (faceVisible && (name === 'ember' || name === 'heart') && rng.chance(0.45)) {
        let x = x0 + 4 + rng.int(14);
        for (let i = 0; i < 6; i++) {
          raster.put(x, y0 - 2 - i, glow, { kind: GLOWING });
          x += rng.pick([1, 0, -1]);
        }
      }
      // Bones, if nothing else stands here
      if (tile.type === 'path' && rng.chance(0.09)) {
        const x = x0 + 5 + rng.int(12);
        const y = y0 + 12 + rng.int(5);
        raster.stamp(['.ww..', 'wkwkw', 'wwwww', '.w.w.'], x, y, {
          w: bone,
          k: seam
        });
      }
    })
  );
}

/** Things that stand on the floor. */
function furnish(raster, labyrinth, theme) {
  const outline = [16, 14, 28];
  const mix = (a, b, t) => lerpColor(rgb(a), rgb(b), t);
  const iron = {
    k: outline,
    I: [150, 160, 190],
    i: [96, 104, 134],
    d: [58, 62, 88],
    a: [44, 36, 44]
  };
  const steps = {
    k: outline,
    1: mix(theme.floor[2], 0xffffff, 0.18),
    2: rgb(theme.floor[2]),
    3: rgb(theme.floor[1]),
    4: rgb(theme.seam),
    l: rgb(theme.seam)
  };
  labyrinth.grid.forEach((row, y) =>
    row.forEach((tile, x) => {
      const c = cellCenter({ x, y });
      if (tile.type === 'puzzle') {
        for (let dx = -6; dx < 7; dx++) raster.shade(c.x + dx, c.y + 5, 0.55);
        raster.stamp(BRAZIER, c.x - 6, c.y - 4, iron);
      } else if (tile.type === 'intersection') {
        const glow = tile.storyBranch === 'A' ? 0x8fd3ff : 0xd68cff;
        raster.stamp(RUNES[tile.storyBranch], c.x - 6, c.y - 5, {
          g: { color: rgb(glow), nx: 0, ny: 0, kind: GLOWING }
        });
      }
    })
  );
  const start = cellCenter(labyrinth.start);
  raster.stamp([...STAIRS].reverse(), start.x - 8, start.y - 11, steps);
  const end = cellCenter(labyrinth.end);
  raster.stamp(STAIRS, end.x - 8, end.y - 6, steps);
}

/** @returns {Raster} The painted labyrinth */
export function paintBoard(labyrinth, themeName) {
  const theme = THEMES[themeName];
  const { width, height } = boardSize(labyrinth);
  const raster = new Raster(width, height);
  const rng = createRng(deriveSeed(labyrinth.seed, 'board'));
  rng.salt = deriveSeed(labyrinth.seed, 'stone');
  const mask = wallMask(labyrinth, width, height);
  paintStone(raster, mask, theme, rng);
  decorate(raster, mask, labyrinth, theme, themeName, rng);
  furnish(raster, labyrinth, theme);
  return raster;
}
