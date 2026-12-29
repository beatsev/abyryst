/** Screen helpers shared by the scenes. The canvas runs at device resolution. */
const MAX_DPR = 3;

export const pixelRatio = () => Math.min(MAX_DPR, window.devicePixelRatio || 1);

export const screenSize = () => ({
  width: Math.max(1, Math.round(window.innerWidth * pixelRatio())),
  height: Math.max(1, Math.round(window.innerHeight * pixelRatio()))
});

/** Whole device pixels per art pixel, closest to a wanted CSS size. */
export const artScale = cssPixels => Math.max(1, Math.round(cssPixels * pixelRatio()));

/** Restless fire: a cheap mix of sines, roughly -1 to 1. */
export const flicker = (time, offset = 0) =>
  (Math.sin(time * 0.011 + offset) +
    Math.sin(time * 0.023 + offset * 2.3) +
    Math.sin(time * 0.0071 + offset * 5.1)) /
  3;
