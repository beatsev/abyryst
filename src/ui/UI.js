/** Interface root: HUD, toasts, banners and modal dialogs with focus handling. */
import { h } from './dom.js';

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

export default class UI {
  constructor(root, { onSound = () => {} } = {}) {
    this.root = root;
    this.onSound = onSound;
    this.dialogs = [];
    this.toasts = h('.toasts', { role: 'status', 'aria-live': 'polite' });
    root.append(this.toasts);
    const { visualViewport } = window;
    const fit = () =>
      root.style.setProperty(
        '--visible-height',
        `${visualViewport?.height ?? window.innerHeight}px`
      );
    fit();
    visualViewport?.addEventListener('resize', fit);
    document.addEventListener('keydown', event => this.trapKeys(event));
  }

  get busy() {
    return this.dialogs.length > 0;
  }

  /** Replace the base layer (title or HUD). */
  setLayer(element) {
    this.layer?.remove();
    this.layer = element;
    if (element) this.root.prepend(element);
  }

  /**
   * Open a dialog and wait for its result.
   * @param {Function} build - `(close) => children`; `close(value)` resolves
   * @param {Object} [options] `{ label, tone, wide, dismiss }`; `dismiss` is the
   *   value for Escape (omit to disable Escape)
   */
  dialog(build, { label, tone = '', wide = false, ...options } = {}) {
    return new Promise(resolve => {
      const before = document.activeElement;
      const panel = h('.panel', {
        role: 'dialog',
        'aria-modal': 'true',
        'aria-label': label,
        tabIndex: -1
      });
      if (tone) panel.classList.add(tone.toLowerCase());
      if (wide) panel.classList.add('wide');
      const veil = h('.veil', panel);
      const entry = { panel };
      const close = value => {
        if (!this.dialogs.includes(entry)) return;
        this.dialogs.splice(this.dialogs.indexOf(entry), 1);
        veil.remove();
        before?.isConnected && before.focus?.({ preventScroll: true });
        resolve(value);
      };
      entry.dismiss = 'dismiss' in options ? () => close(options.dismiss) : null;
      this.dialogs.push(entry);
      panel.append(h('.in', build(close, panel)));
      this.root.append(veil);
      const first = panel.querySelector('[data-focus]') ?? panel;
      first.focus({ preventScroll: true });
    });
  }

  trapKeys(event) {
    const top = this.dialogs.at(-1);
    if (!top) return;
    if (event.key === 'Escape' && top.dismiss) {
      // The game listens on the document too and must not see this key press
      event.stopImmediatePropagation();
      top.dismiss();
      return;
    }
    if (event.key !== 'Tab') return;
    const focusable = [...top.panel.querySelectorAll('button, input, select')].filter(
      el => !el.disabled && el.offsetParent !== null
    );
    if (focusable.length === 0) return;
    const edge = event.shiftKey ? focusable[0] : focusable.at(-1);
    if (document.activeElement === edge || !top.panel.contains(document.activeElement)) {
      event.preventDefault();
      (event.shiftKey ? focusable.at(-1) : focusable[0]).focus();
    }
  }

  async toast(content, ms = 3600) {
    const toast = h('.toast', content);
    this.toasts.append(toast);
    while (this.toasts.children.length > 3) this.toasts.firstChild.remove();
    await wait(ms);
    toast.classList.add('leaving');
    await wait(400);
    toast.remove();
  }

  /** Full-screen chapter card. A tap or key skips it. */
  async banner(kicker, title, text = '') {
    const banner = h('.banner', h('span', kicker), h('b', title), text && h('p', text));
    this.root.append(banner);
    await Promise.race([
      wait(1900),
      new Promise(resolve => {
        banner.addEventListener('pointerdown', resolve, { once: true });
        document.addEventListener('keydown', resolve, { once: true });
      })
    ]);
    banner.classList.add('leaving');
    setTimeout(() => banner.remove(), 600);
  }

  applySettings({ motion }) {
    this.reduced = motion !== 'full';
    this.root.classList.toggle('reduced-motion', this.reduced);
  }

  button(label, onclick, className = 'btn', props = {}) {
    return h(
      `button.${className.split(' ').join('.')}`,
      {
        type: 'button',
        onclick: event => {
          this.onSound('click');
          onclick(event);
        },
        ...props
      },
      label
    );
  }

  /** Text that writes itself; a tap on the panel completes it. */
  typed(text, panel) {
    const letters = [...text].map(c => h('span', { 'aria-hidden': 'true' }, c));
    const paragraph = h('p.lead.typed', h('span.sr.on', text), letters);
    if (this.reduced) {
      letters.forEach(l => l.classList.add('on'));
      return paragraph;
    }
    let shown = 0;
    const timer = setInterval(() => {
      for (let i = 0; i < 2; i++) letters[shown++]?.classList.add('on');
      if (shown >= letters.length || !paragraph.isConnected) clearInterval(timer);
    }, 26);
    panel.addEventListener('pointerdown', () => {
      shown = letters.length;
      letters.forEach(l => l.classList.add('on'));
    });
    return paragraph;
  }
}
