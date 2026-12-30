import Phaser from 'phaser';
import AudioEngine from './audio/AudioEngine.js';
import { gameData } from './data/index.js';
import Game from './Game.js';
import { pixelRatio, screenSize } from './scenes/display.js';
import GameScene from './scenes/GameScene.js';
import MenuScene from './scenes/MenuScene.js';
import { validateGameData } from './systems/DataValidator.js';
import { loadSettings } from './systems/SaveManager.js';
import { fatalError } from './ui/screens.js';
import './ui/styles.css';
import UI from './ui/UI.js';

const root = document.getElementById('ui');

function start() {
  const settings = loadSettings();
  const phaser = new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'game',
    ...screenSize(),
    backgroundColor: '#070a12',
    pixelArt: true,
    banner: false,
    audio: { noAudio: true },
    scale: { mode: Phaser.Scale.NONE, zoom: 1 / pixelRatio() },
    scene: []
  });
  phaser.scene.add('MenuScene', MenuScene);
  phaser.scene.add('GameScene', GameScene);

  const audio = new AudioEngine(settings);
  ['pointerdown', 'keydown'].forEach(type =>
    document.addEventListener(type, () => audio.unlock(), { capture: true })
  );
  const ui = new UI(root, { onSound: name => audio.play(name) });
  ui.applySettings(settings);

  let resizing;
  window.addEventListener('resize', () => {
    clearTimeout(resizing);
    resizing = setTimeout(() => {
      const { width, height } = screenSize();
      phaser.scale.setZoom(1 / pixelRatio());
      phaser.scale.resize(width, height);
      const menu = phaser.scene.getScene('MenuScene');
      if (phaser.scene.isActive('MenuScene')) menu.layout();
      if (phaser.scene.isActive('GameScene')) game.scene.setInsets(game.hud.insets());
    }, 120);
  });

  const game = new Game({ phaser, ui, audio, settings });
  const ready = () => game.showTitle();
  if (phaser.isBooted) ready();
  else phaser.events.once('ready', ready);
  // Handle for debugging and browser tests; dropped from production builds
  if (import.meta.env.DEV) window.__abyryst = game;
}

const problems = validateGameData(gameData);
if (problems.length > 0) {
  root.append(fatalError('Abyryst could not start: its data is damaged', problems));
} else {
  start();
}
