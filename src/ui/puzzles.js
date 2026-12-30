/**
 * Puzzle dialogs. Each resolves with `{ result, hintsUsed }`, where result is
 * 'solved', 'left' or 'dead'.
 *
 * @param {UI} ui
 * @param {Object} puzzle
 * @param {Object} rules
 * @param {Function} rules.check - Answer → boolean
 * @param {Function} rules.takeHint - Uses one hint; false if none is left
 * @param {Function} rules.hintsLeft
 * @param {Function} rules.fail - Costs a life; returns the lives left
 * @param {Function} rules.sound
 */
import {
  flowFrom,
  litTargets,
  openings,
  turnsToSolve
} from '../systems/RotationPuzzleGenerator.js';
import { h, svg } from './dom.js';
import { icon } from './icons.js';

const LEAVE = { result: 'left' };

function frame(ui, puzzle, title, label, build, rules) {
  let hintsUsed = 0;
  return ui
    .dialog(
      (close, panel) => {
        const message = h('p.message', { role: 'status' });
        const say = (text, good = false) => {
          message.textContent = text;
          message.classList.toggle('good', good);
        };
        const view = {
          say,
          solved() {
            panel.inert = true;
            say('The brazier catches fire.', true);
            setTimeout(() => close({ result: 'solved' }), ui.reduced ? 300 : 750);
          },
          /** @returns {boolean} True if the player is still alive */
          failed(text) {
            const lives = rules.fail();
            panel.classList.remove('shake');
            void panel.offsetWidth;
            panel.classList.add('shake');
            if (lives > 0) {
              say(`${text} ${lives === 1 ? 'One life' : `${lives} lives`} left.`);
              return true;
            }
            panel.inert = true;
            say('Your last light goes out.');
            setTimeout(() => close({ result: 'dead' }), 1100);
            return false;
          }
        };
        const { body, onHint } = build(view);
        const hintButton = ui.button(
          '',
          () => {
            if (hintsUsed >= puzzle.hints.length) return;
            if (!rules.takeHint()) return;
            onHint(hintsUsed++);
            rules.sound('hint');
            refreshHints();
          },
          'btn quiet'
        );
        const refreshHints = () => {
          const left = rules.hintsLeft();
          hintButton.textContent = `Hint (${left})`;
          hintButton.disabled = left <= 0 || hintsUsed >= puzzle.hints.length;
        };
        refreshHints();
        return [
          h('.head', h('h2', title), h(`span.tag.${puzzle.difficulty}`, puzzle.difficulty)),
          ...body,
          message,
          h(
            '.foot',
            hintButton,
            ui.button('Leave it cold', () => close(LEAVE), 'btn quiet')
          )
        ];
      },
      { label, dismiss: LEAVE }
    )
    .then(outcome => ({ ...outcome, hintsUsed }));
}

export function riddleDialog(ui, puzzle, rules) {
  return frame(
    ui,
    puzzle,
    'The Riddle',
    'Riddle',
    view => {
      const hints = h('ol.hint-list');
      const input = h('input', {
        type: 'text',
        'aria-label': 'Your answer',
        placeholder: 'Your answer',
        autocomplete: 'off',
        autocapitalize: 'off',
        spellcheck: false,
        enterKeyHint: 'done',
        maxLength: 40,
        'data-focus': ''
      });
      input.setAttribute('autocorrect', 'off');
      const submit = event => {
        event.preventDefault();
        if (input.value.trim() === '') {
          view.say('The stone waits for a word.');
          return;
        }
        if (rules.check(input.value)) {
          input.blur();
          view.solved();
        } else if (view.failed(`Not “${input.value.trim()}”.`)) {
          input.select();
        }
      };
      return {
        body: [
          h('p.lead', puzzle.question),
          hints,
          h('form.answer', { onsubmit: submit }, input, [
            h('button.btn.primary', { type: 'submit' }, 'Speak')
          ])
        ],
        onHint: i => hints.append(h('li', puzzle.hints[i]))
      };
    },
    rules
  );
}

export function logicDialog(ui, puzzle, rules) {
  const { size, people, items } = puzzle;
  const marks = Array.from({ length: size }, () => Array(size).fill(''));
  const fixed = new Set();
  return frame(
    ui,
    puzzle,
    'The Ledger',
    'Logic grid',
    view => {
      const cells = people.map((person, row) =>
        items.map((item, col) =>
          h('button.cell', {
            type: 'button',
            onclick: () => {
              if (fixed.has(`${row},${col}`)) return;
              const next = { '': 'yes', yes: 'no', no: '' }[marks[row][col]];
              setMark(row, col, next);
              rules.sound('click');
              render();
            }
          })
        )
      );
      const setMark = (row, col, mark) => {
        if (mark === 'yes') {
          for (let i = 0; i < size; i++) {
            if (marks[row][i] === 'yes' && !fixed.has(`${row},${i}`)) marks[row][i] = '';
            if (marks[i][col] === 'yes' && !fixed.has(`${i},${col}`)) marks[i][col] = '';
          }
        }
        marks[row][col] = mark;
      };
      const render = () => {
        cells.forEach((line, row) =>
          line.forEach((cell, col) => {
            const mark = marks[row][col];
            const ruledOut =
              mark === '' &&
              (marks[row].includes('yes') || marks.some(other => other[col] === 'yes'));
            cell.className = `cell ${mark || (ruledOut ? 'auto' : '')}`;
            cell.classList.toggle('fixed', fixed.has(`${row},${col}`));
            cell.replaceChildren(
              ...(mark === 'yes' ? [icon('check')] : mark || ruledOut ? [icon('cross')] : [])
            );
            const state = mark === 'yes' ? 'yes' : mark === 'no' || ruledOut ? 'no' : 'open';
            cell.setAttribute('aria-label', `${people[row]}, ${items[col]}: ${state}`);
          })
        );
      };
      render();
      const submit = () => {
        const answer = marks.map(line => line.indexOf('yes'));
        if (answer.includes(-1)) {
          view.say('Every row needs one mark.');
        } else if (rules.check(answer)) {
          view.solved();
        } else {
          view.failed('The ledger disagrees.');
        }
      };
      return {
        body: [
          h('p.muted', puzzle.intro),
          h(
            'ul.clues',
            puzzle.clueTexts.map(text => {
              const clue = h('button', { type: 'button', 'aria-pressed': 'false' }, [
                h('span', text)
              ]);
              clue.onclick = () =>
                clue.setAttribute('aria-pressed', String(clue.ariaPressed !== 'true'));
              return h('li', clue);
            })
          ),
          h(
            '.grid',
            { style: `--n: ${size}` },
            h('span'),
            items.map(item => h('span.col', item)),
            people.flatMap((person, row) => [h('span.row', person), ...cells[row]])
          ),
          ui.button('That is how it was', submit, 'btn primary')
        ],
        onHint: i => {
          const { person, item } = puzzle.hints[i];
          setMark(person, item, 'yes');
          fixed.add(`${person},${item}`);
          render();
        }
      };
    },
    rules
  );
}

const GROOVES = ['M9 0h6v9h-6z', 'M15 9h9v6h-9z', 'M9 15h6v9h-6z', 'M0 9h9v6h-9z'];
const CORES = ['M11 0h2v11h-2z', 'M13 11h11v2h-11z', 'M11 13h2v11h-2z', 'M0 11h11v2h-11z'];

export function rotationDialog(ui, puzzle, rules) {
  const { size, shapes, source, targets } = puzzle;
  let turns = [...puzzle.start];
  let left = puzzle.maxTurns;
  const fixed = new Set();
  return frame(
    ui,
    puzzle,
    'The Fire Channel',
    'Fire channel',
    view => {
      const counter = h('p.turns');
      const drawing = shape => {
        const paths = list => shape.map((open, dir) => (open ? list[dir] : '')).join('');
        return svg(
          'svg',
          { viewBox: '0 0 24 24', 'shape-rendering': 'crispEdges', 'aria-hidden': 'true' },
          svg('path', { class: 'groove', d: `M8 8h8v8h-8z${paths(GROOVES)}` }),
          svg('path', { class: 'fire', d: `M9 9h6v6h-6z${paths(GROOVES)}` }),
          svg('path', { class: 'core', d: `M11 11h2v2h-2z${paths(CORES)}` })
        );
      };
      const stones = shapes.map((shape, cell) =>
        h(
          'button.stone',
          {
            type: 'button',
            onclick: () => {
              if (fixed.has(cell)) return;
              turns[cell]++;
              left--;
              rules.sound('turn');
              render();
              settle();
            }
          },
          drawing(shape)
        )
      );
      const ports = targets.map(cell =>
        h('.port.target', { style: `--row: ${Math.floor(cell / size)}` }, icon('brazier'))
      );
      const render = () => {
        const lit = flowFrom(puzzle, turns);
        const reached = litTargets(puzzle, turns, lit);
        stones.forEach((stone, cell) => {
          stone.classList.toggle('lit', lit.has(cell));
          stone.classList.toggle('fixed', fixed.has(cell));
          stone.firstChild.style.transform = `rotate(${turns[cell] * 90}deg)`;
          const open = openings(shapes[cell], turns[cell]);
          const sides = ['up', 'right', 'down', 'left'].filter((_, i) => open[i]);
          stone.setAttribute(
            'aria-label',
            `Row ${Math.floor(cell / size) + 1}, column ${(cell % size) + 1}: open ${sides.join(', ')}${lit.has(cell) ? ', burning' : ''}`
          );
        });
        ports.forEach((port, i) => port.classList.toggle('lit', reached.includes(targets[i])));
        counter.textContent = `${left} ${left === 1 ? 'turn' : 'turns'} left`;
        counter.classList.toggle('few', left <= 3);
        return reached.length === targets.length;
      };
      const settle = () => {
        if (litTargets(puzzle, turns).length === targets.length) {
          view.solved();
        } else if (left <= 0 && view.failed('The stones grind back.')) {
          turns = puzzle.start.map((turn, cell) => (fixed.has(cell) ? turns[cell] % 4 : turn));
          left = puzzle.maxTurns;
          render();
        }
      };
      render();
      return {
        body: [
          h('p.muted', puzzle.intro),
          h(
            '.channel',
            { style: `--n: ${size}` },
            stones,
            h('.port.source', { style: `--row: ${Math.floor(source / size)}` }, icon('flame')),
            ports
          ),
          counter
        ],
        // Each hint mends the next two misplaced stones on the way
        onHint: () => {
          puzzle.route
            .filter(cell => turnsToSolve(shapes[cell], turns[cell]) > 0)
            .slice(0, 2)
            .forEach(cell => {
              turns[cell] += turnsToSolve(shapes[cell], turns[cell]);
              fixed.add(cell);
            });
          render();
          settle();
        }
      };
    },
    rules
  );
}
