/**
 * Render the app icons from the game's own brazier and flame: `npm run icons`.
 * Runs before every build; output goes to public/. Uses only Node built-ins.
 */
import fs from 'node:fs';
import zlib from 'node:zlib';
import { BRAZIER } from '../src/art/board.js';
import { FLAMES } from '../src/art/palette.js';
import { drawFlame } from '../src/art/sprites.js';

const IRON = {
  k: [16, 14, 28],
  I: [190, 200, 228],
  i: [120, 130, 164],
  d: [70, 76, 108],
  a: [255, 154, 60]
};

/** Square pixel canvas with the one 2D context method the flame needs. */
function createCanvas(size) {
  const pixels = new Uint8Array(size * size * 3);
  const put = (x, y, color) => {
    if (x >= 0 && y >= 0 && x < size && y < size)
      pixels.set(color.map(Math.round), (y * size + x) * 3);
  };
  const context = {
    fillStyle: '',
    fillRect(x, y) {
      put(x, y, this.fillStyle.match(/\d+/g).map(Number));
    }
  };
  return { size, pixels, put, context };
}

/** @param {number} size - Icon size in art pixels; more size means more margin */
function drawIcon(size) {
  const canvas = createCanvas(size);
  const middle = size / 2;
  const bayer = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const joint = (x + Math.floor(y / 6) * 5) % 11 === 0 || y % 6 === 0;
      const reach = Math.hypot(x + 0.5 - middle, (y + 0.5 - middle + 2) * 0.95) / 17;
      const grain = (bayer[(y % 4) * 4 + (x % 4)] + 0.5) / 16;
      const light = Math.floor(Math.max(0, 1 - reach) * 1.35 * 6 + grain) / 6;
      const stone = joint ? [12, 17, 32] : [22, 31, 56];
      canvas.put(x, y, [stone[0] + light * 150, stone[1] + light * 84, stone[2] + light * 22]);
    }
  }
  const left = Math.round(middle - 6);
  const top = Math.round(middle + 3);
  drawFlame(
    {
      set fillStyle(value) {
        canvas.context.fillStyle = value;
      },
      fillRect: (x, y) => canvas.context.fillRect(x + Math.round(middle - 6.5), y + top - 16)
    },
    3,
    0,
    FLAMES.A.ramp,
    13,
    19
  );
  BRAZIER.forEach((row, y) =>
    [...row].forEach((char, x) => IRON[char] && canvas.put(left + x, top + y, IRON[char]))
  );
  return canvas;
}

function encodePng({ size, pixels }, output) {
  const table = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = buffer =>
    (buffer.reduce((c, byte) => table[(c ^ byte) & 0xff] ^ (c >>> 8), 0xffffffff) ^ 0xffffffff) >>>
    0;
  const chunk = (type, payload) => {
    const body = Buffer.concat([Buffer.from(type), payload]);
    const frame = Buffer.alloc(8);
    frame.writeUInt32BE(payload.length, 0);
    frame.writeUInt32BE(crc(body), 4);
    return Buffer.concat([frame.subarray(0, 4), body, frame.subarray(4)]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(output, 0);
  header.writeUInt32BE(output, 4);
  header.set([8, 2, 0, 0, 0], 8);
  const raw = Buffer.alloc(output * (output * 3 + 1));
  for (let y = 0; y < output; y++) {
    const from = Math.floor((y * size) / output);
    for (let x = 0; x < output; x++) {
      const i = (from * size + Math.floor((x * size) / output)) * 3;
      raw.set(pixels.subarray(i, i + 3), y * (output * 3 + 1) + 1 + x * 3);
    }
  }
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', header),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0))
  ]);
}

const icons = [
  ['icon-192.png', 32, 192],
  ['icon-512.png', 32, 512],
  ['icon-maskable-512.png', 44, 512],
  ['apple-touch-icon.png', 36, 180],
  ['favicon.png', 32, 64]
];
for (const [file, art, output] of icons) {
  fs.writeFileSync(new URL(`../public/${file}`, import.meta.url), encodePng(drawIcon(art), output));
  console.log(`public/${file} ${output}x${output}`);
}
