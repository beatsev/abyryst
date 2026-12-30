/** Everything that moves: drawn as text rows or computed, never loaded. */
import { FLAMES, rgb } from './palette.js';

const OUTLINE = [22, 14, 30];

/** The red figure from the first version, now with a cloak and a torch. */
const PLAYER_COLORS = {
  k: OUTLINE,
  r: [201, 58, 82],
  R: [255, 100, 122],
  d: [128, 34, 62],
  s: [244, 200, 156],
  h: [204, 142, 104],
  e: OUTLINE,
  g: [255, 200, 87],
  b: [84, 58, 52]
};

const HEAD = {
  down: [
    '....kkkk....',
    '..kkrRrrkk..',
    '..krRRrrrk..',
    '.krRkkkkrrk.',
    '.krkhsshkrk.',
    '.krkessekrk.',
    '.krdksskdrk.'
  ],
  up: [
    '....kkkk....',
    '..kkrRrrkk..',
    '..krRRrrrk..',
    '.krRRrrrrrk.',
    '.krRrrrrrdk.',
    '.krrrrrrrdk.',
    '.kdrrrrrddk.'
  ],
  side: [
    '....kkkkk...',
    '...krRRrrk..',
    '..krRRrrrrk.',
    '..krRrrkkkk.',
    '..krrrkhssk.',
    '..kdrrksesk.',
    '..kddrrkssk.'
  ]
};

const BODY = {
  down: [
    '..kdrkkrdk..',
    '.kdrrggrrdk.',
    '.kdrrrrrrdk.',
    'kdrRrrrrrrdk',
    'kdrRrrrrrrdk',
    'kddrrrrrrddk',
    '.kkddddddkk.'
  ],
  up: [
    '..kdrrrrdk..',
    '.kdrrrrrrdk.',
    '.kdrRrrrrdk.',
    'kdrRrrrrrrdk',
    'kdrRrrrrrrdk',
    'kddrrrrrrddk',
    '.kkddddddkk.'
  ],
  side: [
    '...kdrrrkk..',
    '..kdrrrggk..',
    '..kdrrrrrk..',
    '.kdrRrrrrrk.',
    '.kdrRrrrrrk.',
    '.kddrrrrrdk.',
    '..kkddddkk..'
  ]
};

const FEET = {
  stand: ['...kbk.kbk..', '...kkk.kkk..'],
  left: ['..kbbk.kk...', '..kkkk......'],
  right: ['....kk.kbbk.', '.......kkkk.']
};

const DIRECTIONS = ['down', 'up', 'side'];
const STEPS = ['stand', 'left', 'stand', 'right'];
export const PLAYER_SIZE = { width: 12, height: 17 };

const GATE = [
  'kkkkkkkkkkkkkkkkkk',
  'kIiiiiiiiiiiiiiidk',
  'kkIkkIkkIIkkIkkIkk',
  '.kIk.IkkkIkk.Ik.Ik',
  '.kik.ikkkikk.ik.ik',
  '.kIkkIkkIIkkkIkkIk',
  'kIiiiiiiiiiiiiiidk',
  '.kikkikkiikkkikkik',
  '.kIk.Ikk.Ikk.Ik.Ik',
  '.kik.ikk.ikk.ik.ik',
  '.kik.ikk.ikk.ik.ik',
  '.kdk.dkk.dkk.dk.dk',
  '.kkk.kkk.kkk.kk.kk'
];

function stamp(context, rows, x, y, colors) {
  rows.forEach((row, dy) =>
    [...row].forEach((char, dx) => {
      const color = colors[char];
      if (!color) return;
      context.fillStyle = `rgb(${color.join()})`;
      context.fillRect(x + dx, y + dy, 1, 1);
    })
  );
}

function sheet(textures, key, frames, width, height, draw) {
  if (textures.exists(key)) return;
  const canvas = textures.createCanvas(key, width * frames, height);
  for (let i = 0; i < frames; i++) {
    draw(canvas.context, i, i * width);
    canvas.add(i, 0, i * width, 0, width, height);
  }
  canvas.refresh();
}

/** Eight looping frames of pixel fire. */
export function drawFlame(context, frame, left, ramp, width, height) {
  const phase = (frame / 8) * Math.PI * 2;
  const colors = ramp.map(rgb);
  for (let y = 0; y < height; y++) {
    const up = 1 - (y + 0.5) / height;
    const lean = Math.sin(phase + up * 4.5) * up * width * 0.2;
    const wave = 1 + 0.16 * Math.sin(phase * 2 + up * 9);
    const half = width * 0.46 * Math.pow(1 - up, 0.62) * wave * Math.min(1, (1 - up) * 1.2 + 0.25);
    const base = up < 0.14 ? 0.72 + up * 2 : 1;
    for (let x = 0; x < width; x++) {
      const off = Math.abs(x + 0.5 - width / 2 - lean) / (half * base);
      if (off > 1) continue;
      const heat = (1 - off) * (1.15 - up * 0.75);
      const level = heat > 0.68 ? 0 : heat > 0.42 ? 1 : heat > 0.17 ? 2 : 3;
      context.fillStyle = `rgb(${colors[level].join()})`;
      context.fillRect(left + x, y, 1, 1);
    }
  }
}

/** Register all sprite textures and animations (idempotent). */
export function createSprites(scene) {
  const { textures, anims } = scene;
  const { width, height } = PLAYER_SIZE;
  sheet(textures, 'player', DIRECTIONS.length * STEPS.length, width, height, (ctx, i, left) => {
    const direction = DIRECTIONS[Math.floor(i / STEPS.length)];
    const step = STEPS[i % STEPS.length];
    const bob = step === 'stand' ? 0 : -1;
    stamp(ctx, FEET[step], left, 15, PLAYER_COLORS);
    stamp(ctx, BODY[direction], left, 8 + bob, PLAYER_COLORS);
    stamp(ctx, HEAD[direction], left, 1 + bob, PLAYER_COLORS);
  });

  for (const [lineage, { ramp }] of Object.entries(FLAMES)) {
    sheet(textures, `flame-${lineage}`, 8, 11, 17, (ctx, i, left) =>
      drawFlame(ctx, i, left, ramp, 11, 17)
    );
    sheet(textures, `torch-${lineage}`, 8, 7, 10, (ctx, i, left) =>
      drawFlame(ctx, i, left, ramp, 7, 10)
    );
    for (const kind of ['flame', 'torch']) {
      const key = `${kind}-${lineage}`;
      if (anims.exists(key)) continue;
      anims.create({
        key,
        frames: Array.from({ length: 8 }, (_, frame) => ({ key, frame })),
        frameRate: 11,
        repeat: -1
      });
    }
  }

  const iron = { k: OUTLINE, I: [168, 178, 208], i: [108, 116, 148], d: [66, 70, 100] };
  sheet(textures, 'gate', 1, 18, 13, ctx => stamp(ctx, GATE, 0, 0, iron));
  sheet(textures, 'stick', 1, 2, 7, ctx => {
    ctx.fillStyle = '#3a2430';
    ctx.fillRect(0, 0, 2, 7);
    ctx.fillStyle = '#9a6a3c';
    ctx.fillRect(0, 1, 1, 6);
  });
  sheet(textures, 'dot', 1, 1, 1, ctx => {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 1, 1);
  });
  sheet(textures, 'mark', 1, 5, 5, ctx => {
    ctx.fillStyle = '#ffffff';
    ['..#..', '.#.#.', '#...#', '.#.#.', '..#..'].forEach((row, y) =>
      [...row].forEach((c, x) => c === '#' && ctx.fillRect(x, y, 1, 1))
    );
  });
  sheet(textures, 'shade', 1, 12, 5, ctx => {
    ctx.fillStyle = 'rgba(6, 4, 14, 0.55)';
    ctx.fillRect(2, 0, 8, 5);
    ctx.fillRect(0, 1, 12, 3);
  });
}

export const playerFrame = (direction, step) =>
  DIRECTIONS.indexOf(direction) * STEPS.length + (step % STEPS.length);
