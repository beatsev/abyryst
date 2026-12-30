/**
 * All localStorage access. Storage may be blocked or full, so every access is
 * guarded and failures degrade to "nothing saved".
 */
const KEYS = {
  run: 'abyryst_run',
  records: 'abyryst_records',
  settings: 'abyryst_settings'
};
/** Written by versions before 3.0; only the high score is carried over. */
const LEGACY_HIGH_SCORE = 'abyryst_high_score';

export const DEFAULT_SETTINGS = {
  sound: 0.8,
  music: 0.5,
  vibration: true,
  effects: 'high',
  motion: 'full',
  controls: 'auto',
  calm: false
};

const DEFAULT_RECORDS = {
  highScore: 0,
  bestDepth: 0,
  descents: 0,
  cards: [],
  feats: [],
  daily: {},
  introSeen: false
};

function read(key) {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {
    return null;
  }
}

function write(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export const saveRun = run => write(KEYS.run, run);
export const loadRun = () => read(KEYS.run);
export function clearRun() {
  try {
    localStorage.removeItem(KEYS.run);
  } catch {
    // Nothing stored, nothing to clear
  }
}

/** Until the player decides, movement follows the system's accessibility setting. */
export function loadSettings() {
  const calm = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  return { ...DEFAULT_SETTINGS, ...(calm && { motion: 'reduced' }), ...read(KEYS.settings) };
}
export const saveSettings = settings => write(KEYS.settings, settings);

export function loadRecords() {
  const stored = read(KEYS.records);
  const legacy = Number(read(LEGACY_HIGH_SCORE)) || 0;
  return { ...structuredClone(DEFAULT_RECORDS), highScore: legacy, ...stored };
}
export const saveRecords = records => write(KEYS.records, records);

/** Local calendar date as YYYY-MM-DD, optionally shifted by days. */
export function dateKey(date = new Date(), shift = 0) {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate() + shift);
  const pad = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Days in a row with a finished daily labyrinth, ending today or yesterday. */
export function dailyStreak(daily, today = new Date()) {
  let shift = daily[dateKey(today)] ? 0 : -1;
  let streak = 0;
  while (daily[dateKey(today, shift)]) {
    streak++;
    shift--;
  }
  return streak;
}
