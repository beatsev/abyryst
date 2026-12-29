/** Colors. "hall" and the accents are the game's original navy, mint, gold and red. */
export const rgb = hex => [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
export const css = hex => `#${hex.toString(16).padStart(6, '0')}`;
export const lerpColor = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

export const MINT = 0x62e5bf;
export const GOLD = 0xffc857;
export const RED = 0xff647a;
export const VIOLET = 0xc58cff;

export const THEMES = {
  hall: {
    floor: [0x34466f, 0x2d3d62, 0x3c5080],
    seam: 0x192340,
    brick: [0x4c6199, 0x43578b, 0x586fa9],
    mortar: 0x232f52,
    top: 0x1c2743,
    rim: 0x5f7dbd,
    growth: 0x3f9d86,
    glow: MINT,
    ambient: [0.2, 0.25, 0.4]
  },
  moss: {
    floor: [0x365652, 0x2f4b49, 0x3f635c],
    seam: 0x162b2e,
    brick: [0x537768, 0x496a5f, 0x628a75],
    mortar: 0x213a38,
    top: 0x182e30,
    rim: 0x7fb894,
    growth: 0x7fc25a,
    glow: 0xb4f06a,
    ambient: [0.19, 0.29, 0.31]
  },
  ember: {
    floor: [0x5b4350, 0x503a48, 0x684b56],
    seam: 0x2a1b26,
    brick: [0x835560, 0x744a57, 0x966168],
    mortar: 0x38222e,
    top: 0x2b1a26,
    rim: 0xc07a6c,
    growth: 0x8a3b32,
    glow: 0xff8a3c,
    ambient: [0.33, 0.21, 0.27]
  },
  heart: {
    floor: [0x493c78, 0x40346a, 0x55478a],
    seam: 0x1f183e,
    brick: [0x6c55aa, 0x5e4998, 0x7c63bd],
    mortar: 0x2a2050,
    top: 0x211a43,
    rim: 0xac8dff,
    growth: 0xd68cff,
    glow: VIOLET,
    ambient: [0.27, 0.21, 0.43]
  }
};

/** Torch and brazier fire per lineage: light color (0-1) and flame ramp. */
export const FLAMES = {
  A: { light: [1.12, 0.72, 0.36], ramp: [0xfff6d0, 0xffd75e, 0xff9a3c, 0xd9483b] },
  B: { light: [0.82, 0.55, 1.0], ramp: [0xfff0ff, 0xe3b0ff, 0xa66bff, 0x5b35b8] }
};
