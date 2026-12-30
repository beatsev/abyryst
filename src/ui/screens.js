/** Menus, story and result screens. All take the UI and return elements or promises. */
import { h } from './dom.js';
import { icon } from './icons.js';

const time = seconds =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds) % 60).padStart(2, '0')}`;
const number = value => value.toLocaleString('en');
const facts = entries =>
  h(
    'dl.facts',
    entries.map(([term, value, className]) => [
      h('dt', term),
      h(className ? `dd.${className}` : 'dd', value)
    ])
  );

/** @returns {HTMLElement} Title layer */
export function titleMenu(ui, { save, daily, records, version, actions }) {
  const label = (text, small) => [h('span.stack', text, h('small', small))];
  return h(
    'main.title',
    h('h1.sr', 'Abyryst'),
    h(
      'nav.menu',
      { 'aria-label': 'Main menu' },
      save && ui.button(label('Continue', save), actions.resume, 'btn primary'),
      ui.button('New descent', actions.start, save ? 'btn' : 'btn primary'),
      ui.button(label('Labyrinth of the day', daily), actions.daily)
    ),
    h(
      '.row',
      ui.button('Chronicle', actions.chronicle, 'btn quiet'),
      ui.button('How to play', actions.help, 'btn quiet'),
      ui.button('Settings', actions.settings, 'btn quiet')
    ),
    h(
      'p.foot',
      records.highScore > 0
        ? `Best ${number(records.highScore)} · deepest ${records.bestDepth || 1} · ${version}`
        : version
    )
  );
}

export const confirmDialog = (ui, title, text, yes, no) =>
  ui.dialog(
    close => [
      h('h2', title),
      h('p', text),
      h(
        '.actions',
        ui.button(no, () => close(false)),
        ui.button(yes, () => close(true), 'btn primary')
      )
    ],
    { label: title, dismiss: false }
  );

export function helpDialog(ui) {
  const step = (name, title, text) => h('.entry', icon(name), h('p', h('b', title), h('br'), text));
  return ui.dialog(
    close => [
      h('h2', 'Bring the light down'),
      step(
        'flame',
        'Your torch',
        'It turns over the tiles you can see and burns down with every step. It never dies, but it can grow very small.'
      ),
      step(
        'brazier',
        'Cold braziers',
        'Solve what they ask and they catch fire. They feed your torch, light the map and mark the way.'
      ),
      step('lock', 'The gate', 'Every depth has one. Light enough braziers and it opens.'),
      step(
        'rune',
        'Crossings',
        'Two cryptic offers, one answer. A crossing also decides whose story you walk in.'
      ),
      step(
        'heart',
        'Three lives',
        'A wrong answer costs one. Leaving a brazier cold costs nothing.'
      ),
      h(
        'p.muted',
        'Swipe to run, tap a tile to walk there, or use the pad. On a keyboard: arrow keys or WASD, M for the map.'
      ),
      ui.button('Understood', () => close(), 'btn primary', { 'data-focus': '' })
    ],
    { label: 'How to play', dismiss: undefined }
  );
}

export function settingsDialog(ui, settings, onChange) {
  const set = (key, value) => onChange({ [key]: value });
  const slider = (key, label) =>
    h(
      'label.setting',
      label,
      h('input', {
        type: 'range',
        min: 0,
        max: 100,
        step: 5,
        value: Math.round(settings[key] * 100),
        oninput: event => set(key, event.target.value / 100),
        onchange: () => ui.onSound('click')
      })
    );
  const toggle = (key, label, on, off, note) => {
    const button = h('button', { type: 'button', role: 'switch', 'aria-label': label });
    const show = value => {
      button.textContent = value === on ? 'On' : 'Off';
      button.setAttribute('aria-checked', String(value === on));
    };
    show(settings[key]);
    button.onclick = () => {
      const value = button.getAttribute('aria-checked') === 'true' ? off : on;
      show(value);
      set(key, value);
      ui.onSound('click');
    };
    return h('.setting', h('span', label), button, note && h('small', note));
  };
  const controls = h(
    'select',
    { onchange: event => set('controls', event.target.value) },
    [
      ['auto', 'Automatic'],
      ['pad', 'Always'],
      ['swipe', 'Never']
    ].map(([value, text]) => h('option', { value, selected: settings.controls === value }, text))
  );
  return ui.dialog(
    close => [
      h('h2', 'Settings'),
      slider('sound', 'Sound'),
      slider('music', 'Music'),
      h('label.setting', 'Direction pad', controls),
      toggle('calm', 'Everlasting torch', true, false, 'The torch never burns down.'),
      'vibrate' in navigator && toggle('vibration', 'Vibration', true, false),
      toggle('effects', 'Shadows', 'high', 'low', 'Turn off if the game stutters.'),
      toggle('motion', 'Movement effects', 'full', 'reduced', 'Shaking, flicker and transitions.'),
      ui.button('Done', () => close(), 'btn primary', { 'data-focus': '' })
    ],
    { label: 'Settings', dismiss: undefined }
  );
}

export function pauseDialog(ui, state) {
  return ui.dialog(
    close => [
      h('h2', 'Pause'),
      h('p.muted', `Your descent is saved. Seed ${state.seed}`),
      h(
        '.actions.column',
        ui.button('Walk on', () => close('resume'), 'btn primary', { 'data-focus': '' }),
        ui.button('Settings', () => close('settings')),
        ui.button('How to play', () => close('help')),
        ui.button('Leave to title', () => close('quit'))
      )
    ],
    { label: 'Pause', dismiss: 'resume' }
  );
}

export function storyDialog(ui, card, button = 'Go on') {
  return ui.dialog(
    (close, panel) => [
      h('p.kicker', card.lineageName),
      ui.typed(card.text, panel),
      ui.button(button, () => close(), 'btn primary', { 'data-focus': '' })
    ],
    { label: card.lineageName, tone: card.lineage, dismiss: undefined }
  );
}

/** @returns {Promise<number>} Index of the chosen option */
export function crossingDialog(ui, { text, choices, branch, branchName }) {
  return ui.dialog(
    (close, panel) => [
      h('p.kicker', `The crossing leads to: ${branchName}`),
      ui.typed(text, panel),
      h(
        '.actions.column',
        choices.map((choice, i) => ui.button(choice.cryptic, () => close(i), 'btn option'))
      )
    ],
    { label: 'Crossing', tone: branch }
  );
}

const outcomeFacts = summary => [
  ['Braziers lit', String(summary.solved)],
  ['Mistakes', String(summary.failed)],
  ['Hints used', String(summary.hintsUsed)],
  ['Time', time(summary.seconds)]
];

export function summaryDialog(ui, state, summary) {
  return ui.dialog(
    close => [
      h('p.kicker.center', `Depth ${state.level} · ${state.levelConfig.description}`),
      h(
        `p.grade.${summary.grade}`,
        { 'aria-label': `Grade ${summary.grade}`, role: 'img' },
        summary.grade
      ),
      facts(
        [
          ...outcomeFacts(summary),
          summary.bonus > 0 && ['Every brazier lit', `+${summary.bonus}`],
          ['Score', number(state.score), 'total']
        ].filter(Boolean)
      ),
      h(
        '.actions',
        ui.button('Rest here', () => close('quit')),
        ui.button('Descend', () => close('next'), 'btn primary', { 'data-focus': '' })
      )
    ],
    { label: `Depth ${state.level} complete` }
  );
}

export function gameOverDialog(ui, state, isRecord) {
  return ui.dialog(
    close => [
      h('p.kicker.center', `Depth ${state.level} · ${state.levelConfig.description}`),
      h('h2.center', 'The torch is out'),
      facts([
        ['Braziers lit', String(state.totals.solved + state.stats.solved)],
        ['Time', time(state.totals.seconds + state.stats.seconds)],
        ['Score', number(state.score), 'total']
      ]),
      isRecord && h('p.message.good', 'Your best score so far.'),
      h('p.muted.center', `Seed ${state.seed}`),
      h(
        '.actions',
        ui.button('Title', () => close('quit')),
        ui.button('Try again', () => close('again'), 'btn primary', { 'data-focus': '' })
      )
    ],
    { label: 'Game over' }
  );
}

export function victoryDialog(ui, state, { card, isRecord }) {
  return ui.dialog(
    (close, panel) => [
      h('p.kicker', card.lineageName),
      h('h2', state.lineage === 'A' ? 'The door opens' : 'The new architect'),
      ui.typed(card.text, panel),
      facts([
        ['Braziers lit', String(state.totals.solved)],
        ['Mistakes', String(state.totals.failed)],
        ['Time', time(state.totals.seconds)],
        ['Score', number(state.score), 'total']
      ]),
      isRecord && h('p.message.good', 'A new best score.'),
      h('p.muted', `Seed ${state.seed}`),
      ui.button('Back to the surface', () => close(), 'btn primary', { 'data-focus': '' })
    ],
    { label: 'Victory', tone: state.lineage }
  );
}

/** Text people can paste anywhere; gives nothing away. */
export function shareText({ date, grade, score, lit, total, streak }) {
  const fires = '🔥'.repeat(lit) + '⬛'.repeat(Math.max(0, total - lit));
  return `Abyryst ${date}\n${fires}\nGrade ${grade} · ${number(score)}${streak > 1 ? ` · ${streak} days` : ''}`;
}

export function dailyDialog(ui, result, summary) {
  const text = shareText(result);
  return ui.dialog(
    close => {
      const share = h('p.share', text);
      const copy = ui.button('Copy result', async () => {
        try {
          await navigator.clipboard.writeText(text);
          copy.textContent = 'Copied';
        } catch {
          getSelection().selectAllChildren(share);
        }
      });
      return [
        h('p.kicker.center', 'Labyrinth of the day'),
        h(
          `p.grade.${result.grade}`,
          { 'aria-label': `Grade ${result.grade}`, role: 'img' },
          result.grade
        ),
        summary && facts(outcomeFacts(summary)),
        share,
        h('p.muted.center', 'A new labyrinth opens at midnight.'),
        h(
          '.actions',
          copy,
          ui.button('Done', () => close(), 'btn primary', { 'data-focus': '' })
        )
      ];
    },
    { label: 'Daily result', dismiss: undefined }
  );
}

export function chronicleDialog(ui, { records, feats, cards, lineages, streak }) {
  const known = new Set(records.cards);
  const earned = new Set(records.feats);
  const panels = {
    Story: () =>
      Object.entries(lineages).flatMap(([key, name]) => {
        const mine = cards.filter(card => card.lineage === key);
        const found = mine.filter(card => known.has(card.id));
        return [
          h('h3', `${name} · ${found.length}/${mine.length}`),
          ...found.map(card => h('.entry', icon('flame'), h('p', card.text))),
          found.length < mine.length &&
            h(
              '.entry.locked',
              icon('lock'),
              h('p', `${mine.length - found.length} fragments still lie in the dark.`)
            )
        ];
      }),
    Feats: () =>
      [...feats]
        .sort((a, b) => Number(earned.has(b.id)) - Number(earned.has(a.id)))
        .map(({ id, title, text }) =>
          h(
            earned.has(id) ? '.entry' : '.entry.locked',
            icon(earned.has(id) ? 'star' : 'lock'),
            h('p', h('b', title), h('br'), text)
          )
        ),
    Records: () => [
      facts([
        ['Best score', number(records.highScore), 'total'],
        ['Deepest depth', String(records.bestDepth)],
        ['Descents begun', String(records.descents)],
        ['Daily labyrinths', String(Object.keys(records.daily).length)],
        ['Days in a row', String(streak)],
        ['Feats', `${records.feats.length}/${feats.length}`],
        ['Story fragments', `${records.cards.length}/${cards.length}`]
      ])
    ]
  };
  return ui.dialog(
    close => {
      const content = h('.scroll', { tabIndex: 0, role: 'tabpanel' });
      const tabs = Object.keys(panels).map(name =>
        h(
          'button',
          { type: 'button', role: 'tab', onclick: () => select(name), 'data-name': name },
          name
        )
      );
      const select = name => {
        tabs.forEach(tab => tab.setAttribute('aria-selected', String(tab.dataset.name === name)));
        content.replaceChildren(...panels[name]().filter(Boolean));
        content.scrollTop = 0;
      };
      select('Story');
      return [
        h('h2', 'Chronicle'),
        h('.tabs', { role: 'tablist' }, tabs),
        content,
        ui.button('Close', () => close(), 'btn primary', { 'data-focus': '' })
      ];
    },
    { label: 'Chronicle', wide: true, dismiss: undefined }
  );
}

/** Shown instead of a blank page when the game cannot start. */
export function fatalError(title, problems) {
  return h(
    '.fatal',
    { role: 'alert' },
    h('h1', title),
    h(
      'ul',
      problems.slice(0, 15).map(problem => h('li', problem))
    )
  );
}
