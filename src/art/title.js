/** The title: ABYRYST in raised stone letters on a dungeon wall. */
import { createRng } from '../systems/Random.js';
import { rgb, THEMES } from './palette.js';
import Raster, { SOLID } from './Raster.js';

const GLYPHS = {
  A: ['01110', '11011', '10001', '10001', '11111', '10001', '10001'],
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  Y: ['10001', '10001', '11011', '01110', '00100', '00100', '00100'],
  R: ['11110', '10001', '10001', '11110', '11100', '10110', '10011'],
  S: ['01111', '11000', '10000', '01110', '00001', '00011', '11110'],
  T: ['11111', '11111', '00100', '00100', '00100', '00100', '00100']
};
const WORD = 'ABYRYST';
const DOT = 3;
const GAP = 3;
export const LOGO = { width: WORD.length * (5 * DOT + GAP) - GAP, height: 7 * DOT };

/**
 * @param {number} width - Wall size in art pixels
 * @param {number} height
 * @param {Object} logo - `{ x, y }` top left corner of the lettering
 */
export function paintTitleWall(width, height, logo) {
  const theme = THEMES.hall;
  const raster = new Raster(width, height);
  const rng = createRng('abyryst');
  const bricks = theme.brick.map(rgb).map(c => c.map(v => v * 0.8));
  const mortar = rgb(theme.mortar);
  const tones = new Map();
  const toneOf = key => {
    if (!tones.has(key))
      tones.set(key, { tone: rng.int(3), light: 0.82 + rng.next() * 0.3, tilt: rng.next() - 0.5 });
    return tones.get(key);
  };

  for (let y = 0; y < height; y++) {
    const course = Math.floor(y / 8);
    const inY = y % 8;
    for (let x = 0; x < width; x++) {
      const shifted = x + (course % 2) * 8;
      const inX = shifted % 16;
      const { tone, light, tilt } = toneOf(`${Math.floor(shifted / 16)},${course}`);
      const joint = inX === 0 || inY === 0;
      const speck = 0.93 + (((x * 73 + y * 179 + ((x * y) % 7) * 31) % 13) / 13) * 0.14;
      raster.put(x, y, joint ? mortar : bricks[tone].map(c => c * light * speck), {
        nx: joint ? 0 : inX === 1 ? -0.6 : inX === 15 ? 0.6 : tilt * 0.35,
        ny: joint ? 0 : inY === 1 ? -0.6 : inY === 7 ? 0.6 : tilt * 0.25,
        kind: 0
      });
    }
  }

  // Lettering: which art pixels are stone, then bevel them by their neighbors
  const isLetter = (x, y) => {
    const u = x - logo.x;
    const v = y - logo.y;
    if (u < 0 || v < 0 || v >= LOGO.height || u >= LOGO.width) return false;
    const index = Math.floor(u / (5 * DOT + GAP));
    const column = Math.floor((u % (5 * DOT + GAP)) / DOT);
    return GLYPHS[WORD[index]][Math.floor(v / DOT)][column] === '1';
  };
  for (let y = logo.y - 1; y <= logo.y + LOGO.height + 3; y++) {
    for (let x = logo.x - 1; x <= logo.x + LOGO.width; x++) {
      if (isLetter(x, y)) {
        const left = !isLetter(x - 1, y);
        const right = !isLetter(x + 1, y);
        const top = !isLetter(x, y - 1);
        const bottom = !isLetter(x, y + 1);
        const edge = left || right || top || bottom;
        const base = edge ? [255, 255, 250] : [214, 226, 234];
        const chip = 0.9 + (((x * 31 + y * 57) % 11) / 11) * 0.14;
        raster.put(
          x,
          y,
          base.map(c => c * chip),
          {
            nx: left ? -0.7 : right ? 0.7 : 0,
            ny: top ? -0.6 : bottom ? 0.8 : 0.5,
            kind: SOLID
          }
        );
      } else if (isLetter(x, y - 1) || isLetter(x, y - 2) || isLetter(x, y - 3)) {
        // Thickness of the letters
        raster.put(x, y, [58, 74, 116], { nx: 0, ny: 0.9, kind: 0 });
      }
    }
  }
  return raster;
}
