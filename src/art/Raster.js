/**
 * Pixel surface with everything the light needs to know about each pixel:
 * color, surface normal, and whether it blocks light or glows by itself.
 */
export const SOLID = 255;
export const GLOWING = 128;

export default class Raster {
  constructor(width, height) {
    this.width = width;
    this.height = height;
    this.color = new Uint8ClampedArray(width * height * 4);
    this.data = new Uint8ClampedArray(width * height * 4);
    for (let i = 0; i < this.data.length; i += 4) this.data.set([128, 128, 0, 255], i);
  }

  /** Set a pixel. Omitted properties keep what is already there. */
  put(x, y, color, { nx, ny, kind } = {}) {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return;
    const i = (Math.floor(y) * this.width + Math.floor(x)) * 4;
    if (color) {
      this.color.set(color, i);
      this.color[i + 3] = 255;
    }
    if (nx !== undefined) this.data[i] = 128 + nx * 127;
    if (ny !== undefined) this.data[i + 1] = 128 + ny * 127;
    if (kind !== undefined) this.data[i + 2] = kind;
  }

  /** Multiply the color of a pixel (contact shadows, stains). */
  shade(x, y, factor) {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return;
    const i = (Math.floor(y) * this.width + Math.floor(x)) * 4;
    for (let c = 0; c < 3; c++) this.color[i + c] *= factor;
  }

  /**
   * Stamp a sprite made of text rows.
   * @param {string[]} rows - One character per pixel, "." is empty
   * @param {Object} key - Character → `[r, g, b]` or `{ color, nx, ny, kind }`
   */
  stamp(rows, x, y, key) {
    rows.forEach((row, dy) =>
      [...row].forEach((char, dx) => {
        const entry = key[char];
        if (!entry) return;
        const { color, ...surface } = Array.isArray(entry) ? { color: entry } : entry;
        // Round the sprite off: its sides face left and right
        const nx = surface.nx ?? ((dx + 0.5) / row.length - 0.5) * 1.1;
        this.put(x + dx, y + dy, color, { nx, ny: 0.45, kind: 0, ...surface });
      })
    );
  }

  static toCanvas(pixels, width, height) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    canvas.getContext('2d').putImageData(new ImageData(pixels, width, height), 0, 0);
    return canvas;
  }

  colorCanvas() {
    return Raster.toCanvas(this.color, this.width, this.height);
  }

  dataCanvas() {
    return Raster.toCanvas(this.data, this.width, this.height);
  }
}
