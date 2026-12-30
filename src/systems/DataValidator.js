/**
 * Structural checks for src/data/. Runs at startup (readable error instead of
 * a blank page) and in the tests. Never throws; returns a list of problems.
 */
import LabyrinthGenerator from './Generator.js';
import { featIds } from './Feats.js';

const TIERS = ['easy', 'medium', 'hard'];
const TRIGGERS = ['start', 'puzzle', 'intersection', 'end', 'epilogue'];
const EFFECTS = [
  'hints',
  'lives',
  'difficulty',
  'torch',
  'torch_add',
  'reveal_map',
  'regenerate_map'
];
const THEMES = ['hall', 'moss', 'ember', 'heart'];

const text = v => typeof v === 'string' && v.trim() !== '';
const num = (v, min = 0, max = Infinity) => Number.isFinite(v) && v >= min && v <= max;
const int = (v, min = 0, max = Infinity) => Number.isInteger(v) && num(v, min, max);
const list = (v, min = 1) => Array.isArray(v) && v.length >= min;
const duplicates = ids => ids.filter((id, i) => ids.indexOf(id) !== i);

function checkLevel(check, level, label, difficulty) {
  const { width, height } = level.gridSize ?? {};
  check(int(width, 3, 14) && int(height, 3, 14), `${label}: gridSize must be 3-14`);
  const capacity = LabyrinthGenerator.getPuzzleCapacity(width, height);
  check(int(level.puzzleCount, 1, capacity), `${label}: puzzleCount must be 1-${capacity}`);
  check(int(level.seals, 1, level.puzzleCount), `${label}: seals must be 1-puzzleCount`);
  check(num(level.braid, 0, 1), `${label}: braid must be 0-1`);
  check(num(level.torchPerStep, 0, 20), `${label}: torchPerStep must be 0-20`);
  check(
    num(level.difficultyMultiplier, difficulty.min, difficulty.max),
    `${label}: difficultyMultiplier out of range`
  );
  const mix = level.puzzleMix ?? {};
  check(
    ['riddle', 'logic', 'rotation'].every(t => num(mix[t])) &&
      mix.riddle + mix.logic + mix.rotation > 0,
    `${label}: puzzleMix needs riddle, logic and rotation weights`
  );
  check(int(level.hintsAllowed), `${label}: hintsAllowed must be an integer`);
  check(text(level.description), `${label}: description missing`);
  check(
    [level.theme, ...(level.themes ?? [])].every(t => THEMES.includes(t)),
    `${label}: theme`
  );
}

const VALIDATORS = {
  campaign(check, data) {
    check(int(data.startingLives, 1), 'startingLives must be at least 1');
    ['puzzleSolved', 'unusedHintBonus', 'allBraziersBonus'].forEach(key =>
      check(num(data.scoring[key]), `scoring.${key} must be a number`)
    );
    check(num(data.torch.max, 1) && num(data.torch.refuel), 'torch needs max and refuel');
    check(
      list(data.torch.tiers) && data.torch.tiers.at(-1).from === 0,
      'torch.tiers must end with from: 0'
    );
    const { bands } = data.difficulty;
    check(list(bands) && bands.at(-1).below === null, 'difficulty.bands must end with below: null');
    bands.forEach((band, i) =>
      check(
        TIERS.every(t => num(band.weights[t])) && TIERS.some(t => band.weights[t] > 0),
        `difficulty.bands[${i}] needs weights`
      )
    );
    const last = data.grades.at(-1);
    check(
      !('maxFails' in last) && !('maxHints' in last) && !('maxSeconds' in last),
      'the last grade must have no limits'
    );
    data.levels.forEach((level, i) => {
      check(level.level === i + 1, `levels[${i}].level must be ${i + 1}`);
      checkLevel(check, level, `level ${i + 1}`, data.difficulty);
    });
    checkLevel(check, data.daily, 'daily', data.difficulty);
  },
  puzzles(check, data) {
    check(list(data.riddles), 'riddles must be a list');
    duplicates(data.riddles.map(r => r.id)).forEach(id => check(false, `${id}: duplicate id`));
    data.riddles.forEach(r => {
      check(text(r.id) && !r.id.includes(':'), `${r.id}: invalid id`);
      check(text(r.question) && text(r.answer), `${r.id}: question or answer missing`);
      check(list(r.hints) && r.hints.every(text), `${r.id}: hints missing`);
      check(list(r.alternatives, 0) && r.alternatives.every(text), `${r.id}: alternatives`);
      check(TIERS.includes(r.difficulty), `${r.id}: difficulty`);
    });
  },
  stories(check, data, { campaign }) {
    const all = Object.values(data.lineages).flatMap(l => l.cards);
    duplicates(all.map(c => c.id)).forEach(id => check(false, `${id}: duplicate id`));
    ['A', 'B'].forEach(key => {
      const { name, cards } = data.lineages[key];
      check(text(name), `lineage ${key}: name missing`);
      cards.forEach(c => {
        check(text(c.id) && text(c.text), `${key}: card without id or text`);
        check(TRIGGERS.includes(c.triggerType), `${c.id}: triggerType`);
      });
      campaign.levels.forEach(({ level }) =>
        check(
          cards.some(c => c.triggerType === 'start' && c.level === level),
          `lineage ${key}: no start card for level ${level}`
        )
      );
      TRIGGERS.forEach(t =>
        check(
          cards.some(c => c.triggerType === t),
          `lineage ${key}: no ${t} card`
        )
      );
    });
  },
  intersections(check, data) {
    const types = data.effects.map(e => e.type);
    duplicates(types).forEach(t => check(false, `${t}: defined twice`));
    data.effects.forEach(({ type, choices }) => {
      check(list(choices) && choices.length === 2, `${type}: needs exactly 2 choices`);
      choices.forEach(c => {
        check([c.id, c.cryptic, c.feedback].every(text), `${type}: choice text missing`);
        check(EFFECTS.includes(c.effect.type), `${c.id}: unknown effect ${c.effect.type}`);
      });
    });
    ['A', 'B'].forEach(branch =>
      check(
        list(data.branchEffects[branch]) &&
          data.branchEffects[branch].every(t => types.includes(t)),
        `branchEffects.${branch}: unknown or empty`
      )
    );
  },
  logic(check, data) {
    const largest = Math.max(...TIERS.map(t => data.tiers[t].size));
    check(int(largest, 2, 5), 'tier sizes must be 2-5');
    check(int(data.maxHints), 'maxHints must be an integer');
    data.themes.forEach(t => {
      check(text(t.intro), `${t.id}: intro missing`);
      ['people', 'items'].forEach(key =>
        check(new Set(t[key]).size >= largest, `${t.id}: needs ${largest} different ${key}`)
      );
      ['is', 'isNot', 'either'].forEach(key =>
        check(text(t.templates[key]) && t.templates[key].includes('{person}'), `${t.id}: ${key}`)
      );
    });
  },
  rotation(check, data) {
    TIERS.forEach(t => {
      const { size, targets, slack } = data.tiers[t];
      check(int(size, 2, 6) && int(targets, 1, size) && int(slack), `tier ${t}`);
    });
    check(list(data.intros) && data.intros.every(text), 'intros missing');
  },
  feats(check, data) {
    data.feats.forEach(f => check(text(f.title) && text(f.text), `${f.id}: text missing`));
    const ids = data.feats.map(f => f.id);
    check(
      ids.length === featIds.length && featIds.every(id => ids.includes(id)),
      'feats and their rules in Feats.js do not match'
    );
  }
};

/** @returns {string[]} Problems, empty if everything is fine */
export function validateGameData(data) {
  const errors = [];
  for (const [name, validate] of Object.entries(VALIDATORS)) {
    const check = (ok, message) => ok || errors.push(`${name}: ${message}`);
    try {
      validate(check, data[name], data);
    } catch (error) {
      errors.push(`${name}: incomplete data (${error.message})`);
    }
  }
  return errors;
}
