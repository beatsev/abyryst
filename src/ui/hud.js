/** Status display and controls during a descent. */
import { css, FLAMES } from '../art/palette.js';
import { h } from './dom.js';
import { icon } from './icons.js';

const PAD = [
  ['N', 'up', 'up', 'Walk up'],
  ['W', 'left', 'left', 'Walk left'],
  ['S', 'down', 'down-key', 'Walk down'],
  ['E', 'right', 'right', 'Walk right']
];

export default class Hud {
  /** @param {Object} actions `{ onPause, onMap, onPress(dir), onRelease(dir) }` */
  constructor(actions) {
    this.place = h('b');
    this.depth = h('span');
    this.lives = h('.lives');
    this.seals = h('.seals');
    this.hints = h('.hints');
    this.score = h('.score');
    this.fill = h('.fill');
    this.torch = h('.torch', { role: 'meter', 'aria-label': 'Torch' }, icon('flame'), [
      h('.bar', this.fill)
    ]);
    this.mapButton = h(
      'button.square',
      { type: 'button', 'aria-label': 'Map', 'aria-pressed': 'false', onclick: actions.onMap },
      icon('map')
    );
    this.pad = h(
      '.pad',
      PAD.map(([dir, name, place, label]) => this.padButton(dir, name, place, label, actions))
    );
    this.element = h(
      '.hud',
      h(
        '.top',
        h(
          'button.square',
          { type: 'button', 'aria-label': 'Pause', onclick: actions.onPause },
          icon('pause')
        ),
        h('.place', this.place, this.depth),
        this.mapButton,
        h('.stats', this.lives, this.seals, this.hints, this.score),
        this.torch
      ),
      this.pad
    );
  }

  padButton(dir, name, place, label, { onPress, onRelease }) {
    const button = h(`button.${place}`, { type: 'button', 'aria-label': label }, icon(name));
    const release = () => {
      button.classList.remove('down');
      onRelease(dir);
    };
    button.addEventListener('pointerdown', event => {
      event.preventDefault();
      button.setPointerCapture(event.pointerId);
      button.classList.add('down');
      onPress(dir);
    });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(type =>
      button.addEventListener(type, release)
    );
    // Keyboard and screen readers: one activation is one step
    button.addEventListener('click', event => {
      if (event.detail !== 0) return;
      onPress(dir);
      onRelease(dir);
    });
    return button;
  }

  applySettings({ controls }) {
    const coarse = window.matchMedia('(pointer: coarse)').matches;
    this.pad.hidden = controls === 'swipe' || (controls === 'auto' && !coarse);
  }

  setMap(open) {
    this.mapButton.setAttribute('aria-pressed', String(open));
  }

  update(state) {
    const { levelConfig, torch, config } = state;
    this.place.textContent = levelConfig.description;
    this.depth.textContent =
      state.mode === 'daily' ? state.date : `Depth ${state.level} of ${state.totalLevels}`;
    this.lives.replaceChildren(
      ...Array.from({ length: state.maxLives }, (_, i) => {
        const heart = icon('heart');
        heart.classList.toggle('lost', i >= state.lives);
        return heart;
      })
    );
    this.lives.setAttribute('aria-label', `${state.lives} of ${state.maxLives} lives`);
    this.lives.setAttribute('role', 'img');
    this.seals.replaceChildren(icon('brazier'), `${state.lit}/${levelConfig.seals}`);
    this.seals.classList.toggle('done', state.sealsLeft === 0);
    this.seals.setAttribute('role', 'img');
    this.seals.setAttribute(
      'aria-label',
      `${state.lit} braziers lit, ${levelConfig.seals} open the gate`
    );
    this.hints.replaceChildren(icon('rune'), String(state.hints));
    this.hints.setAttribute('role', 'img');
    this.hints.setAttribute('aria-label', `${state.hints} hints`);
    this.score.textContent = state.score.toLocaleString('en');
    const share = torch / config.torch.max;
    this.fill.style.transform = `scaleX(${share})`;
    this.torch.setAttribute('aria-valuenow', Math.round(share * 100));
    this.torch.classList.toggle('low', state.radius === 1);
    this.torch.style.setProperty('--flame', css(FLAMES[state.lineage].ramp[2]));
  }

  /** Space the HUD covers, in CSS pixels. */
  insets() {
    const top = this.element.querySelector('.top').getBoundingClientRect().height - 10;
    const pad = this.pad.hidden ? null : this.pad.getBoundingClientRect();
    const beside = pad && pad.left > window.innerWidth / 2;
    return { top, bottom: pad && !beside ? window.innerHeight - pad.top + 6 : 24 };
  }
}
