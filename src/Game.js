/**
 * The flow of the game: title → depth → braziers and crossings → next depth.
 * Connects the state (rules), the Phaser scenes (world), the UI and the sound.
 */
import { gameData } from './data/index.js';
import { earnFeats } from './systems/Feats.js';
import GameState from './systems/GameState.js';
import { samePos } from './systems/Generator.js';
import IntersectionManager from './systems/IntersectionManager.js';
import PuzzleManager from './systems/PuzzleManager.js';
import { createRng, deriveSeed, getSeedFromUrl } from './systems/Random.js';
import * as Saves from './systems/SaveManager.js';
import StoryManager, { allCards } from './systems/StoryManager.js';
import Hud from './ui/hud.js';
import { logicDialog, riddleDialog, rotationDialog } from './ui/puzzles.js';
import * as Screens from './ui/screens.js';
import { h } from './ui/dom.js';

const PUZZLE_DIALOGS = { riddle: riddleDialog, logic: logicDialog, rotation: rotationDialog };
const NUMERALS = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
export const VERSION = '3.0';

export default class Game {
  constructor({ phaser, ui, audio, settings }) {
    Object.assign(this, { phaser, ui, audio, settings });
    this.records = Saves.loadRecords();
    this.puzzles = new PuzzleManager();
    this.state = null;
    setInterval(() => this.tick(), 1000);
    document.addEventListener('keydown', event => this.onKey(event));
  }

  get scene() {
    return this.phaser.scene.getScene('GameScene');
  }

  /* --------------------------------------------------------------- basics */

  tick() {
    if (this.state && this.playing && !document.hidden) this.state.stats.seconds++;
  }

  onKey(event) {
    if (!this.playing || this.ui.busy || event.repeat) return;
    if (event.key === 'm' || event.key === 'M') this.toggleMap();
    if (event.key === 'Escape' || event.key === 'p' || event.key === 'P') this.pause();
  }

  vibrate(pattern) {
    if (this.settings.vibration) navigator.vibrate?.(pattern);
  }

  changeSettings(change) {
    Object.assign(this.settings, change);
    Saves.saveSettings(this.settings);
    this.audio.applySettings(this.settings);
    this.ui.applySettings(this.settings);
    if (this.playing) {
      this.hud.applySettings(this.settings);
      this.scene.applySettings(this.settings);
      this.scene.setInsets(this.hud.insets());
    } else {
      const menu = this.phaser.scene.getScene('MenuScene');
      if (menu.view) menu.view.shadows = this.settings.effects === 'high' ? 0.8 : 0;
    }
  }

  openSettings() {
    return Screens.settingsDialog(this.ui, this.settings, change => this.changeSettings(change));
  }

  remember(card) {
    if (!card || this.records.cards.includes(card.id)) return;
    this.records.cards.push(card.id);
    Saves.saveRecords(this.records);
  }

  save() {
    Saves.saveRun(this.state.toSave());
  }

  celebrate(context) {
    const earned = earnFeats({ state: this.state, records: this.records, ...context });
    if (earned.length === 0) return;
    Saves.saveRecords(this.records);
    earned.forEach((id, i) => {
      const { title } = gameData.feats.feats.find(f => f.id === id);
      setTimeout(
        () => {
          this.audio.play('feat');
          this.ui.toast([h('b', title), h('br'), 'Added to your chronicle'], 3200);
        },
        900 + i * 900
      );
    });
  }

  updateRecords() {
    const { state, records } = this;
    const isRecord = state.mode === 'campaign' && state.score > records.highScore;
    if (state.mode === 'campaign') {
      records.highScore = Math.max(records.highScore, state.score);
      records.bestDepth = Math.max(records.bestDepth, state.level);
    }
    Saves.saveRecords(records);
    return isRecord;
  }

  /* ---------------------------------------------------------------- title */

  showTitle() {
    this.playing = false;
    this.state = null;
    this.hud = null;
    this.audio.setMood({ lineage: 'A', depth: 0, burning: true });
    this.phaser.scene.stop('GameScene');
    this.phaser.scene.start('MenuScene', { settings: this.settings });

    const saved = GameState.fromSave(Saves.loadRun());
    const today = Saves.dateKey();
    const streak = Saves.dailyStreak(this.records.daily);
    const done = this.records.daily[today];
    const menu = Screens.titleMenu(this.ui, {
      save:
        saved &&
        (saved.mode === 'daily'
          ? `Daily labyrinth, ${saved.date}`
          : `Depth ${saved.level}, ${saved.lives} ${saved.lives === 1 ? 'life' : 'lives'}`),
      daily: done
        ? `Done today: ${done.grade}`
        : streak > 0
          ? `${streak} ${streak === 1 ? 'day' : 'days'} in a row`
          : 'One depth, the same for everyone',
      records: this.records,
      version: VERSION,
      actions: {
        resume: () => this.enter(saved),
        start: () => this.newDescent(saved),
        daily: () => this.startDaily(saved, today, done),
        chronicle: () => this.openChronicle(),
        help: () => Screens.helpDialog(this.ui),
        settings: () => this.openSettings()
      }
    });
    this.ui.setLayer(menu);
  }

  openChronicle() {
    const { lineages } = gameData.stories;
    return Screens.chronicleDialog(this.ui, {
      records: this.records,
      feats: gameData.feats.feats,
      cards: allCards(),
      lineages: { A: lineages.A.name, B: lineages.B.name },
      streak: Saves.dailyStreak(this.records.daily)
    });
  }

  async mayReplace(saved) {
    return (
      !saved ||
      Screens.confirmDialog(
        this.ui,
        'Leave the old torch?',
        'Your saved descent ends here if you start a new one.',
        'Start new',
        'Keep it'
      )
    );
  }

  async newDescent(saved, seed = getSeedFromUrl()) {
    if (!(await this.mayReplace(saved))) return;
    if (!this.records.introSeen) {
      await Screens.helpDialog(this.ui);
      this.records.introSeen = true;
    }
    this.records.descents++;
    Saves.saveRecords(this.records);
    const state = new GameState();
    state.startRun({ seed });
    this.enter(state, { fresh: true });
  }

  async startDaily(saved, date, done) {
    if (done) {
      const streak = Saves.dailyStreak(this.records.daily);
      return Screens.dailyDialog(this.ui, { date, ...done, streak });
    }
    if (saved?.mode === 'daily' && saved.date === date) return this.enter(saved);
    if (!(await this.mayReplace(saved))) return;
    const state = new GameState();
    state.startRun({ mode: 'daily', seed: `daily-${date}`, date });
    this.enter(state, { fresh: true });
  }

  /* ---------------------------------------------------------------- depth */

  /** Show the state's current depth. `fresh` plays the opening cards. */
  async enter(state, { fresh = false } = {}) {
    this.state = state;
    this.story = new StoryManager(state);
    this.crossings = new IntersectionManager(state);
    this.audio.setMood({ lineage: state.lineage, depth: state.level, burning: true });
    this.save();

    this.hud = new Hud({
      onPause: () => this.pause(),
      onMap: () => this.toggleMap(),
      onPress: dir => this.scene.press(dir),
      onRelease: dir => this.scene.release(dir)
    });
    this.hud.applySettings(this.settings);
    this.hud.update(state);
    this.ui.setLayer(this.hud.element);
    const insets = this.hud.insets();
    this.ui.root.style.setProperty('--toast-bottom', `${insets.bottom + 10}px`);

    const { levelConfig } = state;
    const banner = fresh
      ? this.ui.banner(
          state.mode === 'daily' ? state.date : `Depth ${NUMERALS[state.level]}`,
          levelConfig.description,
          `Light ${levelConfig.seals} of ${levelConfig.puzzleCount} braziers to open the gate.`
        )
      : null;
    if (fresh) this.audio.play('descend');

    this.phaser.scene.stop('MenuScene');
    await new Promise(resolve => {
      const hooks = {
        onReady: resolve,
        onStep: (pos, tile) => this.onStep(pos, tile),
        onEnter: (pos, tile) => this.onEnter(pos, tile),
        onBlocked: () => this.audio.play('bump')
      };
      this.phaser.scene.start('GameScene', { state, settings: this.settings, hooks });
    });
    this.scene.setInsets(insets);
    this.playing = true;
    await banner;
    if (fresh && state.mode === 'campaign') await this.tell('start');
    this.scene.setLocked(false);
    if (fresh && state.level === 1) {
      const coarse = window.matchMedia('(pointer: coarse)').matches;
      this.ui.toast(
        coarse ? 'Swipe to run, or tap a tile you can see.' : 'Arrow keys walk. M opens the map.'
      );
    }
  }

  async tell(trigger, button) {
    const card = this.story.next(trigger);
    if (!card) return;
    this.remember(card);
    this.audio.play('story');
    await Screens.storyDialog(this.ui, card, button);
  }

  onStep() {
    this.audio.play('step');
    this.hud.update(this.state);
    this.save();
  }

  onEnter(pos, tile) {
    if (samePos(pos, this.state.labyrinth.end)) this.atGate();
    else if (tile.type === 'puzzle') this.atBrazier(pos, tile);
    else if (tile.type === 'intersection') this.atCrossing(pos, tile);
  }

  toggleMap(open = !this.scene.mapOpen) {
    this.scene.setMap(open);
    this.hud.setMap(open);
  }

  async pause() {
    if (this.ui.busy || !this.playing) return;
    this.playing = false;
    this.scene.setLocked(true);
    this.save();
    for (;;) {
      const choice = await Screens.pauseDialog(this.ui, this.state);
      if (choice === 'quit') {
        this.showTitle();
        return;
      }
      if (choice === 'resume') break;
      if (choice === 'help') await Screens.helpDialog(this.ui);
      if (choice === 'settings') {
        this.playing = true;
        await this.openSettings();
        this.playing = false;
      }
    }
    this.playing = true;
    this.scene.setLocked(false);
  }

  /* ------------------------------------------------------------- brazier */

  async atBrazier(pos, tile) {
    const { state, scene, audio } = this;
    scene.setLocked(true);
    if (!tile.puzzleId) {
      tile.puzzleId = this.puzzles.choose({
        mix: state.levelConfig.puzzleMix,
        multiplier: state.difficulty,
        bands: state.config.difficulty.bands,
        seenIds: state.seenPuzzles,
        rng: createRng(deriveSeed(state.labyrinth.seed, 'puzzle', pos.x, pos.y)),
        seed: deriveSeed(state.labyrinth.seed, 'grid', pos.x, pos.y)
      });
      const first = state.puzzleTiles().filter(t => t.puzzleId).length === 1;
      if (first && state.mode === 'campaign') await this.tell('puzzle', 'Kneel');
    }
    const { puzzleId } = tile;
    const type = this.puzzles.typeOf(puzzleId);
    if (type === 'riddle' && !state.seenPuzzles.includes(puzzleId))
      state.seenPuzzles.push(puzzleId);
    this.save();

    const puzzle = this.puzzles.getPuzzle(puzzleId);
    const { result, hintsUsed } = await PUZZLE_DIALOGS[type](this.ui, puzzle, {
      check: answer =>
        type === 'riddle'
          ? this.puzzles.checkRiddle(puzzleId, answer)
          : this.puzzles.checkLogic(puzzleId, answer),
      hintsLeft: () => state.hints,
      takeHint: () => {
        const taken = state.useHint();
        this.hud.update(state);
        this.save();
        return taken;
      },
      fail: () => {
        const dead = state.loseLife();
        audio.play('wrong');
        this.vibrate([60, 40, 90]);
        scene.gutter();
        this.hud.update(state);
        if (dead) Saves.clearRun();
        else this.save();
        return state.lives;
      },
      sound: name => audio.play(name)
    });

    if (result === 'dead') return this.gameOver();
    if (result === 'solved') {
      const wasSealed = state.sealsLeft > 0;
      const points = state.solvePuzzle(tile, type, hintsUsed, puzzle.hints.length);
      audio.play('ignite');
      this.vibrate(35);
      scene.lightBrazier(pos);
      this.hud.update(state);
      this.save();
      if (wasSealed && state.sealsLeft === 0) {
        setTimeout(() => audio.play('gate'), 700);
        this.ui.toast([h('b', `+${points}`), ' · The gate opens. Follow the marks.'], 4200);
      } else {
        this.ui.toast([
          h('b', `+${points}`),
          state.sealsLeft > 0 ? ` · ${state.sealsLeft} more for the gate` : ''
        ]);
      }
      this.celebrate({ event: 'solved' });
    } else {
      const coarse = window.matchMedia('(pointer: coarse)').matches;
      this.ui.toast(`It stays cold. ${coarse ? 'Tap yourself' : 'Press Space'} to ask again.`);
    }
    scene.setLocked(false);
  }

  /* ------------------------------------------------------------- crossing */

  async atCrossing(pos, tile) {
    const { state, scene, audio } = this;
    scene.setLocked(true);
    audio.play('crossing');
    const { choices, branch } = this.crossings.choicesFor(tile, pos, state.labyrinth.seed);
    const card = this.story.next('intersection');
    this.remember(card);
    const picked = await Screens.crossingDialog(this.ui, {
      text: card?.text ?? 'Two ways on, and no sign which one is kinder.',
      choices,
      branch,
      branchName: this.story.lineageName(branch)
    });
    tile.resolved = true;
    state.followLineage(branch);
    scene.setLineage(branch);
    audio.setMood({ lineage: branch });
    const { feedback, score, world } = this.crossings.apply(choices[picked]);
    if (world === 'regenerate') await scene.shift();
    if (world === 'reveal') scene.revealAll();
    this.hud.update(state);
    this.save();
    this.ui.toast(score > 0 ? [feedback, ' ', h('b', `+${score}`)] : feedback, 5200);
    this.celebrate({ event: 'crossing' });
    scene.setLocked(false);
  }

  /* --------------------------------------------------------------- ending */

  async atGate() {
    const { state, scene, audio } = this;
    if (state.sealsLeft > 0) {
      const n = state.sealsLeft;
      audio.play('bump');
      this.ui.toast(`The gate is sealed. ${n} more ${n === 1 ? 'brazier' : 'braziers'} must burn.`);
      return;
    }
    scene.setLocked(true);
    this.playing = false;
    const summary = state.finishLevel();
    audio.play('descend');
    this.celebrate({ event: 'level', summary });

    if (state.mode === 'daily') return this.finishDaily(summary);
    const isRecord = this.updateRecords();
    if (state.isFinalLevel) return this.victory(isRecord);

    const finished = { level: state.level, levelConfig: state.levelConfig, score: state.score };
    state.nextLevel();
    this.save();
    const choice = await Screens.summaryDialog(this.ui, finished, summary);
    if (choice === 'quit') this.showTitle();
    else this.enter(state, { fresh: true });
  }

  async victory(isRecord) {
    Saves.clearRun();
    this.audio.play('victory');
    await this.tell('end', 'Step into the light');
    const card = this.story.next('epilogue');
    this.remember(card);
    this.celebrate({ event: 'victory' });
    await Screens.victoryDialog(this.ui, this.state, { card, isRecord });
    this.showTitle();
  }

  async finishDaily(summary) {
    const { state, records } = this;
    Saves.clearRun();
    const result = {
      grade: summary.grade,
      score: state.score,
      lit: state.lit,
      total: state.levelConfig.puzzleCount
    };
    records.daily[state.date] = result;
    Saves.saveRecords(records);
    const streak = Saves.dailyStreak(records.daily);
    this.celebrate({ event: 'daily', streak });
    await Screens.dailyDialog(this.ui, { date: state.date, ...result, streak }, summary);
    this.showTitle();
  }

  async gameOver() {
    const { state } = this;
    this.playing = false;
    Saves.clearRun();
    this.audio.play('over');
    this.audio.setMood({ burning: false });
    const isRecord = this.updateRecords();
    const choice = await Screens.gameOverDialog(this.ui, state, isRecord);
    if (choice !== 'again') return this.showTitle();
    if (state.mode === 'daily') return this.startDaily(null, state.date, null);
    return this.newDescent(null, getSeedFromUrl());
  }
}
