import Phaser from 'phaser';
import LightView from '../art/LightView.js';
import { FLAMES } from '../art/palette.js';
import { createSprites } from '../art/sprites.js';
import { LOGO, paintTitleWall } from '../art/title.js';
import { artScale, flicker, screenSize } from './display.js';

/**
 * The title wall. The very first version let the shadow of the name flicker as
 * if by torchlight; here the torch is real and the letters cast the shadow.
 */
export default class MenuScene extends Phaser.Scene {
  constructor() {
    super('MenuScene');
  }

  init({ settings }) {
    this.settings = settings;
    Object.assign(this, { view: null, flames: null, embers: null });
    this.events.once('shutdown', () => {
      this.view?.destroy();
      this.view = null;
    });
  }

  create() {
    createSprites(this);
    this.layout();
    this.cameras.main.fadeIn(900, 7, 10, 18);
  }

  layout() {
    const { width, height } = screenSize();
    this.view?.destroy();
    this.flames?.forEach(flame => flame.destroy());
    this.embers?.destroy();

    // On low landscape screens the menu takes the right half (see styles.css)
    const beside = width > height && window.innerHeight <= 520;
    const room = beside ? width * 0.52 : width;
    const fit = Math.min(room / (LOGO.width + 16), (height * 0.3) / LOGO.height);
    const scale = Math.max(1, Math.min(Math.floor(fit), artScale(6)));
    const wide = Math.ceil(width / scale) + 1;
    const high = Math.ceil(height / scale) + 1;
    this.logo = {
      x: Math.round((room / scale - LOGO.width) / 2),
      y: Math.round(high * (beside ? 0.24 : 0.17))
    };

    this.view = new LightView(this, paintTitleWall(wide, high, this.logo));
    this.view.skin = 200;
    this.view.shadows = this.settings.effects === 'high' ? 0.8 : 0;
    this.view.ambient = [0.1, 0.13, 0.22];
    this.view.resize(width, height, scale);

    this.torches = [
      { x: this.logo.x + 14, y: this.logo.y + LOGO.height + 25 },
      { x: this.logo.x + LOGO.width - 14, y: this.logo.y + LOGO.height + 25 }
    ];
    this.flames = this.torches.flatMap(({ x, y }, i) => [
      this.add
        .image(x * scale, (y + 5) * scale, 'stick')
        .setOrigin(0.5, 0)
        .setScale(scale * 1.6),
      this.add
        .sprite(x * scale, (y + 7) * scale, 'flame-A')
        .setOrigin(0.5, 1)
        .setScale(scale)
        .play({ key: 'flame-A', startFrame: i * 3 })
    ]);
    this.embers = this.add.particles(0, 0, 'dot', {
      emitZone: {
        type: 'random',
        source: {
          getRandomPoint: point => {
            const torch = Phaser.Utils.Array.GetRandom(this.torches);
            point.x = (torch.x + Phaser.Math.Between(-3, 3)) * scale;
            point.y = torch.y * scale;
          }
        }
      },
      lifespan: { min: 900, max: 2200 },
      speedY: { min: -26 * scale, max: -10 * scale },
      speedX: { min: -5 * scale, max: 5 * scale },
      scale: scale,
      alpha: { start: 0.9, end: 0 },
      tint: [0xffd75e, 0xff9a3c, 0xff647a],
      frequency: this.settings.motion === 'full' ? 130 : 700
    });
  }

  update(time) {
    if (!this.view) return;
    const lively = this.settings.motion === 'full' ? 1 : 0.2;
    this.view.setLights(
      this.torches.map(({ x, y }, i) => {
        const wobble = flicker(time, i * 7) * lively;
        return {
          x: x + wobble * 2.2,
          y: y - 3 + flicker(time, i * 7 + 3) * 1.6 * lively,
          radius: 88 + wobble * 6,
          strength: 1.25 + wobble * 0.16,
          color: FLAMES.A.light,
          height: 22
        };
      })
    );
    this.view.update(0, 0, time);
  }
}
