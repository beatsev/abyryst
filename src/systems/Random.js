/**
 * Seeded pseudo-random numbers. All gameplay randomness goes through here, so
 * a seed fully determines a labyrinth (shareable, reproducible, testable).
 */

const UINT32 = 0x100000000;

/** Any number or string → unsigned 32-bit seed (strings are FNV-1a hashed). */
export function normalizeSeed(value) {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return Math.abs(Math.trunc(value)) % UINT32;
  }
  let hash = 0x811c9dc5;
  for (const char of String(value)) {
    hash = Math.imul(hash ^ char.codePointAt(0), 0x01000193);
  }
  return hash >>> 0;
}

/** Independent child seed, e.g. a level seed from a campaign seed. */
export function deriveSeed(seed, ...parts) {
  let hash = normalizeSeed(seed);
  for (const part of parts) {
    hash = Math.imul(hash ^ normalizeSeed(part), 0x9e3779b1) >>> 0;
    hash = (hash ^ (hash >>> 15)) >>> 0;
  }
  return hash;
}

/** Mulberry32 generator with the helpers the game needs. */
export function createRng(seed) {
  let state = normalizeSeed(seed);
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / UINT32;
  };
  const int = max => Math.floor(next() * max);
  return {
    next,
    int,
    pick: items => items[int(items.length)],
    chance: probability => next() < probability,
    shuffle(items) {
      const copy = [...items];
      for (let i = copy.length - 1; i > 0; i--) {
        const j = int(i + 1);
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      return copy;
    },
    /** Weighted choice from `[[item, weight], ...]`; null if all weights are 0. */
    weighted(entries) {
      const total = entries.reduce((sum, [, weight]) => sum + Math.max(0, weight), 0);
      if (total <= 0) return null;
      let roll = next() * total;
      for (const [item, weight] of entries) {
        roll -= Math.max(0, weight);
        if (roll < 0) return item;
      }
      return entries[entries.length - 1][0];
    }
  };
}

/** Fresh, non-deterministic seed for a new campaign (short enough to share). */
export function createRandomSeed() {
  return Math.floor(Math.random() * 1e6);
}

/** Optional `?seed=` URL parameter; null if absent. */
export function getSeedFromUrl(search = globalThis.location?.search ?? '') {
  const value = new URLSearchParams(search).get('seed');
  if (value === null || value.trim() === '') return null;
  const numeric = Number(value);
  return normalizeSeed(Number.isFinite(numeric) ? numeric : value);
}
