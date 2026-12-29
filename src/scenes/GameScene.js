import Phaser from 'phaser';
import { CELL, cellCenter, cellsAtPixel, boardSize, paintBoard } from '../art/board.js';
import LightView from '../art/LightView.js';
import { FLAMES, MINT, THEMES } from '../art/palette.js';
import { createSprites, playerFrame } from '../art/sprites.js';
import LabyrinthGenerator, { DIRECTIONS, keyOf, samePos } from '../systems/Generator.js';
import { nearestTarget, reachableCells, visibleCells } from '../systems/Visibility.js';
import { artScale, flicker, screenSize } from './display.js';

const STEP_MS = 165;
/** Light radius in art pixels for a torch that reaches 1, 2 or 3 cells. */
const TORCH_RADIUS = [0, 66, 104, 142];
const BRAZIER_RADIUS = 78;
const FACING = { N: 'up', S: 'down', E: 'side', W: 'side' };

/**
 * The labyrinth: shows the state's current depth and moves the player through
 * it. It knows nothing about puzzles or story; whenever something happens it
 * calls the hooks given to init().
 */
export default class GameScene extends Phaser.Scene {
  constructor() {
    super('GameScene');
  }

  /**
   * @param {Object} data
   * @param {GameState} data.state
   * @param {Object} data.settings
   * @param {Object} data.hooks - `onStep(pos, tile)`, `onEnter(pos, tile)`,
   *   `onBlocked()`, `onReady()`
   */
  init({ state, settings, hooks }) {
    this.state = state;
    this.settings = settings;
    this.hooks = hooks;
    this.locked = true;
    this.walking = false;
    this.route = [];
    this.held = null;
    this.running = null;
    this.facing = 'S';
    this.strides = 0;
    this.mapOpen = false;
    this.insets = { top: 80, bottom: 200 };
    this.dip = 0;
    // Phaser reuses the scene object: forget what belonged to the last depth
    Object.assign(this, { view: null, motes: null, gate: null, flames: null, trail: [] });
    this.events.once('shutdown', () => {
      this.view?.destroy();
      this.view = null;
    });
  }

  create() {
    createSprites(this);
    this.world = this.add.container(0, 0).setDepth(1);
    this.build();
    this.bindInput();
    this.cameras.main.fadeIn(500, 7, 10, 18);
    this.hooks.onReady();
  }

  /* ---------------------------------------------------------------- build */

  build() {
    const { labyrinth, theme } = this.state;
    this.view?.destroy();
    this.world.removeAll(true);
    this.trail = [];
    Object.assign(this, { motes: null, gate: null, flames: null });
    this.view = new LightView(this, paintBoard(labyrinth, theme), { cellSize: CELL });
    this.view.ambient = THEMES[theme].ambient;
    this.board = boardSize(labyrinth);
    this.prepareFog();

    this.flames = new Map();
    LabyrinthGenerator.cells(labyrinth).forEach(pos => {
      if (this.state.tileAt(pos).solved) this.addFlame(pos);
    });

    const exit = cellCenter(labyrinth.end);
    this.gateGlow = this.state.sealsLeft > 0 ? 0 : 1;
    this.gate = this.add.image(exit.x, exit.y + 1, 'gate');

    const { x, y } = cellCenter(this.state.pos);
    this.shade = this.add.image(0, 7, 'shade');
    this.body_ = this.add.image(0, 8, 'player', 0).setOrigin(0.5, 1);
    this.stick = this.add.image(0, 0, 'stick').setOrigin(0.5, 0);
    this.fire = this.add.sprite(0, 0, 'torch-A').setOrigin(0.5, 1);
    this.player = this.add.container(x, y, [this.shade, this.stick, this.fire, this.body_]);
    this.world.add([this.gate, ...this.flames.values(), this.player]);
    this.torchRadius = TORCH_RADIUS[this.state.radius];
    this.setLineage(this.state.lineage);
    this.pose();

    this.motes = this.add.particles(0, 0, 'dot', {
      x: { min: -60, max: 60 },
      y: { min: -50, max: 40 },
      lifespan: 3200,
      speedY: { min: -5, max: -1 },
      speedX: { min: -3, max: 3 },
      alpha: { values: [0, 0.35, 0] },
      tint: FLAMES[this.state.lineage].ramp[1],
      frequency: this.settings.motion === 'full' ? 260 : -1
    });
    this.sparks = this.add.particles(0, 0, 'dot', {
      lifespan: { min: 350, max: 900 },
      speed: { min: 8, max: 44 },
      angle: { min: 230, max: 310 },
      gravityY: 26,
      alpha: { start: 1, end: 0 },
      emitting: false
    });
    this.world.add([this.motes, this.sparks]);

    this.layout();
    this.drawFog();
    this.revealAround(this.state.pos, { instant: true });
    this.snapCamera();
  }

  /** Lookup from fog texels to the cells they belong to. */
  prepareFog() {
    const { labyrinth, explored } = this.state;
    const { width, height } = this.view.fogSize;
    const index = cell => cell.y * labyrinth.width + cell.x;
    this.fogCells = Array.from({ length: width * height }, (_, i) =>
      cellsAtPixel((i % width) * 4 + 2, Math.floor(i / width) * 4 + 2, labyrinth).map(index)
    );
    this.known = new Float32Array(labyrinth.width * labyrinth.height);
    this.revealing = new Map();
    explored.forEach(key => {
      const [x, y] = key.split(',').map(Number);
      this.known[index({ x, y })] = 1;
    });
    this.drawFog();
  }

  drawFog() {
    const { known, fogCells } = this;
    this.view.setFog(i => {
      let most = 0;
      for (const cell of fogCells[i]) if (known[cell] > most) most = known[cell];
      return most;
    });
    // Nothing on a hidden tile may show through
    const { width, end } = this.state.labyrinth;
    const visible = cell => known[cell.y * width + cell.x] > 0.5;
    this.gate?.setVisible(this.gateGlow < 1 && visible(end));
    this.flames?.forEach(flame => flame.setVisible(visible(flame.cell)));
  }

  addFlame(pos) {
    const { x, y } = cellCenter(pos);
    const key = `flame-${this.state.lineage}`;
    const flame = this.add
      .sprite(x + 0.5, y - 1, key)
      .setOrigin(0.5, 1)
      .play({ key, startFrame: (pos.x * 3 + pos.y) % 8 });
    flame.cell = pos;
    this.flames.set(keyOf(pos), flame);
    return flame;
  }

  layout() {
    const { width, height } = screenSize();
    const { innerWidth, innerHeight } = window;
    const free = innerHeight - this.insets.top - this.insets.bottom;
    // About five cells across on a phone, more on larger screens
    const wanted = Phaser.Math.Clamp(Math.min(innerWidth / 162, free / 170), 2, 4);
    this.closeScale = artScale(wanted);
    const whole = Math.min(
      (width * 0.96) / this.board.width,
      ((free / innerHeight) * height * 0.98) / this.board.height
    );
    this.artScale = this.mapOpen ? Math.min(this.closeScale, whole) : this.closeScale;
    this.view.resize(width, height, this.artScale);
    this.view.shadows = this.settings.effects === 'high' ? 1 : 0;
    this.world.setScale(this.artScale);
  }

  /** Space covered by the interface, in CSS pixels. */
  setInsets(insets) {
    this.insets = insets;
    if (this.view) {
      this.layout();
      this.snapCamera();
    }
  }

  applySettings(settings) {
    this.settings = settings;
    this.view.shadows = settings.effects === 'high' ? 1 : 0;
    this.motes.frequency = settings.motion === 'full' ? 260 : -1;
  }

  setMap(open) {
    if (open === this.mapOpen) return;
    this.mapOpen = open;
    this.layout();
    this.snapCamera();
    if (this.settings.motion === 'full') this.cameras.main.fadeIn(180, 7, 10, 18);
  }

  /* ---------------------------------------------------------------- input */

  bindInput() {
    const keys = {
      UP: 'N',
      DOWN: 'S',
      LEFT: 'W',
      RIGHT: 'E',
      W: 'N',
      S: 'S',
      A: 'W',
      D: 'E'
    };
    Object.entries(keys).forEach(([name, dir]) => {
      const key = this.input.keyboard.addKey(name, false);
      key.on('down', () => this.press(dir));
      key.on('up', () => this.release(dir));
    });
    ['SPACE', 'ENTER'].forEach(name =>
      this.input.keyboard.addKey(name, false).on('down', () => this.interact())
    );
    this.input.on('pointerdown', pointer => {
      this.swipe = { x: pointer.x, y: pointer.y };
    });
    this.input.on('pointerup', pointer => {
      if (!this.swipe) return;
      const dx = pointer.x - this.swipe.x;
      const dy = pointer.y - this.swipe.y;
      this.swipe = null;
      if (Math.hypot(dx, dy) < 26 * (screenSize().width / window.innerWidth)) {
        this.walkTo(this.cellAt(pointer));
      } else {
        this.run(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'E' : 'W') : dy > 0 ? 'S' : 'N');
      }
    });
  }

  /** Hold to keep walking; a short press is a single step. */
  press(dir) {
    this.held = dir;
    this.route = [];
    this.running = null;
    if (!this.walking) this.step(dir);
  }

  release(dir) {
    if (!dir || this.held === dir) this.held = null;
  }

  /** Follow the corridor until there is something to decide or to see. */
  run(dir) {
    this.route = [];
    this.held = null;
    this.running = dir;
    if (!this.walking) this.step(dir);
  }

  /** Speak again to whatever the player is standing on. */
  interact() {
    const { pos } = this.state;
    if (this.locked || this.walking || !this.isEvent(pos)) return;
    this.hooks.onEnter(pos, this.state.tileAt(pos));
  }

  walkTo(cell) {
    if (this.locked || !cell || !this.state.explored.has(keyOf(cell))) return;
    if (samePos(cell, this.state.pos)) {
      this.interact();
      return;
    }
    const path = LabyrinthGenerator.findShortestPath(
      this.state.labyrinth.grid,
      this.state.pos,
      cell,
      pos => this.state.explored.has(keyOf(pos)) && !this.isEvent(pos)
    );
    this.running = null;
    this.route = path.slice(1);
    if (!this.walking) this.followRoute();
  }

  followRoute() {
    const next = this.route.shift();
    if (!next) return;
    const { x, y } = this.state.pos;
    const dir = Object.keys(DIRECTIONS).find(
      d => DIRECTIONS[d].dx === next.x - x && DIRECTIONS[d].dy === next.y - y
    );
    if (dir) this.step(dir);
    else this.route = [];
  }

  cellAt(pointer) {
    const x = (pointer.x - this.world.x) / this.artScale - 12 - 10;
    const y = (pointer.y - this.world.y) / this.artScale - 12 - 14;
    const cell = { x: Math.floor((x + 5) / CELL), y: Math.floor((y + 9) / CELL) };
    return this.state.tileAt(cell) ? cell : null;
  }

  setLocked(locked) {
    this.locked = locked;
    if (locked) {
      this.held = null;
      this.running = null;
      this.route = [];
    }
  }

  /* ------------------------------------------------------------- movement */

  isEvent(pos) {
    const tile = this.state.tileAt(pos);
    return (
      (tile.type === 'puzzle' && !tile.solved) ||
      (tile.type === 'intersection' && !tile.resolved) ||
      samePos(pos, this.state.labyrinth.end)
    );
  }

  step(dir) {
    if (this.locked || this.walking) return;
    this.facing = dir;
    const { pos } = this.state;
    if (!this.state.tileAt(pos).connections[dir]) {
      this.pose();
      this.running = null;
      this.route = [];
      if (this.held) this.bump(dir);
      return;
    }
    const target = { x: pos.x + DIRECTIONS[dir].dx, y: pos.y + DIRECTIONS[dir].dy };
    this.walking = true;
    const { x, y } = cellCenter(target);
    this.strides++;
    this.tweens.add({
      targets: this.player,
      x,
      y,
      duration: STEP_MS,
      ease: 'Linear',
      onUpdate: tween => this.pose(tween.progress < 0.5 ? this.strides * 2 - 1 : 0),
      onComplete: () => this.arrive(target)
    });
    this.state.step(target, { drain: !this.settings.calm });
    this.revealAround(target);
    this.hooks.onStep(target, this.state.tileAt(target));
  }

  bump(dir) {
    if (this.walking || this.settings.motion !== 'full') return;
    const { dx, dy } = DIRECTIONS[dir];
    this.walking = true;
    this.hooks.onBlocked();
    this.tweens.add({
      targets: this.player,
      x: this.player.x + dx * 3,
      y: this.player.y + dy * 3,
      duration: 70,
      yoyo: true,
      onComplete: () => (this.walking = false)
    });
  }

  arrive(pos) {
    this.walking = false;
    this.pose();
    if (this.isEvent(pos)) {
      const { held } = this;
      this.running = null;
      this.route = [];
      this.hooks.onEnter(pos, this.state.tileAt(pos));
      if (this.locked) return;
      this.held = held;
    }
    if (this.route.length > 0) this.followRoute();
    else if (this.held) this.step(this.held);
    else if (this.running) this.continueRun(pos);
  }

  continueRun(pos) {
    const { connections } = this.state.tileAt(pos);
    const back = DIRECTIONS[this.running].opposite;
    const ways = Object.keys(connections).filter(d => connections[d] && d !== back);
    if (ways.length !== 1) {
      this.running = null;
      return;
    }
    this.running = ways[0];
    this.step(ways[0]);
  }

  pose(step = 0) {
    const look = FACING[this.facing];
    const flip = this.facing === 'W';
    this.body_.setFrame(playerFrame(look, step)).setFlipX(flip);
    // The torch hand: in front when seen from the side, hidden behind the back
    const hand = { down: [6, -1], up: [-6, -2], side: [flip ? -6 : 6, -1] }[look];
    this.stick.setPosition(hand[0], hand[1] - 3);
    this.fire.setPosition(hand[0], hand[1] - 1);
    const behind = look === 'up';
    this.player.moveTo(this.body_, behind ? 3 : 1);
  }

  /* ---------------------------------------------------------------- light */

  setLineage(lineage) {
    this.fire.play(`torch-${lineage}`);
    this.motes?.setParticleTint(FLAMES[lineage].ramp[1]);
    this.flames.forEach(flame => flame.play({ key: `flame-${lineage}`, startFrame: 2 }));
  }

  /** Turn over the tiles the torch can see from `pos`. */
  revealAround(pos, { instant = false } = {}) {
    this.reveal(visibleCells(this.state.labyrinth, pos, this.state.radius), pos, instant);
  }

  /** @returns {number} How many tiles were turned over */
  reveal(cells, origin, instant = false) {
    const { width } = this.state.labyrinth;
    const fresh = this.state.explore(cells);
    fresh.forEach(cell => {
      const index = cell.y * width + cell.x;
      const distance = Math.abs(cell.x - origin.x) + Math.abs(cell.y - origin.y);
      if (instant) this.known[index] = 1;
      else this.revealing.set(index, -distance * 70);
    });
    if (instant && fresh.length > 0) this.drawFog();
    return fresh.length;
  }

  revealAll() {
    return this.reveal(LabyrinthGenerator.cells(this.state.labyrinth), this.state.pos);
  }

  /** A brazier catches fire: light, sparks, and the way to go. */
  lightBrazier(pos) {
    const flame = this.addFlame(pos).setScale(0);
    this.world.addAt(flame, 1);
    this.tweens.add({ targets: flame, scale: 1, duration: 420, ease: 'Back.Out' });
    const { x, y } = cellCenter(pos);
    this.burst(x, y - 6, 26);
    this.reveal(reachableCells(this.state.labyrinth, pos, 2), pos);
    this.showWay(pos);
    if (this.state.sealsLeft === 0) this.openGate();
  }

  burst(x, y, count) {
    this.sparks.setParticleTint(Phaser.Utils.Array.GetRandom(FLAMES[this.state.lineage].ramp));
    this.sparks.emitParticleAt(x, y, this.settings.motion === 'full' ? count : 4);
  }

  /**
   * "The solution shows the way": marks on the floor lead toward the next cold
   * brazier, or to the exit once the gate is open.
   */
  showWay(from) {
    const { labyrinth, sealsLeft } = this.state;
    const goals =
      sealsLeft > 0
        ? LabyrinthGenerator.cells(labyrinth).filter(pos => {
            const tile = this.state.tileAt(pos);
            return tile.type === 'puzzle' && !tile.solved;
          })
        : [labyrinth.end];
    this.trail.forEach(mark => mark.destroy());
    this.trail = [];
    const way = nearestTarget(labyrinth, from, goals)?.path.slice(1) ?? [];
    const reach = sealsLeft > 0 ? 4 : way.length;
    way.slice(0, reach).forEach((cell, i) => {
      const { x, y } = cellCenter(cell);
      const mark = this.add
        .image(x, y + 3, 'mark')
        .setTint(MINT)
        .setAlpha(0);
      this.world.addAt(mark, 0);
      this.trail.push(mark);
      this.tweens.add({ targets: mark, alpha: 0.95, duration: 260, delay: 350 + i * 110 });
      this.time.delayedCall(350 + i * 110, () => this.reveal([cell], cell));
    });
  }

  openGate() {
    if (this.gateGlow > 0) return;
    this.tweens.add({
      targets: this.gate,
      y: this.gate.y - 9,
      alpha: 0,
      duration: 900,
      ease: 'Cubic.In'
    });
    this.tweens.add({ targets: this, gateGlow: 1, duration: 1400 });
  }

  /** The torch shrinks for a moment, the ground trembles. */
  gutter() {
    this.dip = 1;
    this.tweens.add({ targets: this, dip: 0, duration: 1300, ease: 'Cubic.Out' });
    if (this.settings.motion === 'full') this.cameras.main.shake(220, 0.006);
  }

  /** The labyrinth reshapes: everything goes dark, then a new board lies there. */
  async shift() {
    const { main } = this.cameras;
    await new Promise(done => {
      main.fadeOut(450, 7, 10, 18);
      main.once('camerafadeoutcomplete', done);
    });
    this.state.shiftLabyrinth();
    this.build();
    main.fadeIn(700, 7, 10, 18);
  }

  /* --------------------------------------------------------------- update */

  target() {
    const { width, height } = screenSize();
    const ratio = height / window.innerHeight;
    const s = this.artScale;
    const top = this.insets.top * ratio;
    const bottom = this.insets.bottom * ratio;
    const along = (wanted, size, view) =>
      size <= view
        ? (size - view) / 2
        : Phaser.Math.Clamp(wanted - view / 2, -CELL * 0.4, size - view + CELL * 0.4);
    const x = along(this.player.x, this.board.width, width / s);
    const y = along(this.player.y - 4, this.board.height, (height - top - bottom) / s) - top / s;
    return { x, y };
  }

  snapCamera() {
    this.eye = this.target();
    this.place(0);
  }

  place(time) {
    this.view.update(this.eye.x, this.eye.y, time);
    this.world.setPosition(
      -Math.round(this.eye.x * this.artScale),
      -Math.round(this.eye.y * this.artScale)
    );
  }

  update(time, delta) {
    if (!this.view) return;
    this.updateFog(delta);
    this.updateLights(time, delta);

    const goal = this.target();
    const ease = 1 - Math.exp(-delta / (this.settings.motion === 'full' ? 170 : 60));
    this.eye.x += (goal.x - this.eye.x) * ease;
    this.eye.y += (goal.y - this.eye.y) * ease;
    this.place(time);

    this.motes.setPosition(this.player.x, this.player.y);
    this.trail.forEach((mark, i) => mark.setScale(0.85 + 0.15 * Math.sin(time * 0.004 - i * 0.7)));
  }

  updateFog(delta) {
    if (this.revealing.size === 0) return;
    this.revealing.forEach((age, index) => {
      const next = age + delta;
      this.known[index] = Phaser.Math.Clamp(next / 380, 0, 1);
      if (next >= 380) this.revealing.delete(index);
      else this.revealing.set(index, next);
    });
    this.drawFog();
  }

  updateLights(time, delta) {
    const lively = this.settings.motion === 'full' ? 1 : 0.25;
    const flame = FLAMES[this.state.lineage].light;
    const wanted = this.mapOpen ? 190 : TORCH_RADIUS[this.state.radius];
    this.torchRadius += (wanted - this.torchRadius) * (1 - Math.exp(-delta / 350));
    const fuel = this.state.torch / this.state.config.torch.max;
    const unrest = lively * (1 + (1 - fuel) * 1.6);
    const hand = this.fire;
    const lights = [
      {
        x: this.player.x + hand.x * 0.5 + flicker(time) * unrest,
        y: this.player.y - 5 + flicker(time, 9) * 0.7 * unrest,
        radius: this.torchRadius * (1 + flicker(time, 4) * 0.035 * unrest) * (1 - this.dip * 0.55),
        strength: (1.95 + flicker(time, 2) * 0.13 * unrest) * (1 - this.dip * 0.5),
        color: flame,
        height: 15
      }
    ];
    const { labyrinth } = this.state;
    if (this.gateGlow > 0) {
      const { x, y } = cellCenter(labyrinth.end);
      lights.push({
        x,
        y: y + 2,
        radius: 58,
        strength: this.gateGlow * (0.95 + 0.12 * Math.sin(time * 0.0022)),
        color: [0.4, 0.95, 0.75],
        height: 10
      });
    }
    this.flames.forEach(({ cell }) => {
      const { x, y } = cellCenter(cell);
      const seed = cell.x * 13 + cell.y * 7;
      lights.push({
        x: x + flicker(time, seed) * lively,
        y: y - 9,
        radius: BRAZIER_RADIUS + flicker(time, seed + 1) * 3 * lively,
        strength: 1.35 + flicker(time, seed + 2) * 0.12 * lively,
        color: flame,
        height: 13
      });
    });
    LabyrinthGenerator.cells(labyrinth).forEach(cell => {
      const tile = this.state.tileAt(cell);
      if (tile.type !== 'intersection' || tile.resolved) return;
      if (!this.state.explored.has(keyOf(cell))) return;
      const { x, y } = cellCenter(cell);
      lights.push({
        x,
        y,
        radius: 34,
        strength: 0.7 + 0.15 * Math.sin(time * 0.002 + cell.x),
        color: tile.storyBranch === 'A' ? [0.45, 0.8, 1] : [0.8, 0.45, 1],
        height: 9
      });
    });
    const near = light => Math.hypot(light.x - this.player.x, light.y - this.player.y);
    const [torch, ...rest] = lights;
    this.view.setLights([torch, ...rest.sort((a, b) => near(a) - near(b))]);
  }
}
