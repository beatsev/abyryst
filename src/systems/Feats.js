/** Rules behind the feats in feats.json: `(context) => boolean`. */
const RULES = {
  first_light: ({ event }) => event === 'solved',
  all_braziers: ({ event, summary }) => event === 'level' && summary.allLit,
  no_hints: ({ event, summary }) => event === 'level' && summary.hintsUsed === 0,
  grade_s: ({ event, summary }) => event === 'level' && summary.grade === 'S',
  guttering: ({ event, state }) => event === 'level' && state.radius === 1,
  one_life: ({ event, state }) => event === 'level' && state.lives === 1,
  wordsmith: ({ state }) => state.solvedByType.riddle >= 10,
  logician: ({ state }) => state.solvedByType.logic >= 5,
  stonemason: ({ state }) => state.solvedByType.rotation >= 5,
  both_sides: ({ state }) => state.lineagesWalked.length >= 2,
  ending_hero: ({ event, state }) => event === 'victory' && state.lineage === 'A',
  ending_villain: ({ event, state }) => event === 'victory' && state.lineage === 'B',
  daily_streak: ({ streak = 0 }) => streak >= 3,
  archivist: ({ records }) => records.cards.length >= 30
};

export const featIds = Object.keys(RULES);

/** IDs of feats that are newly earned; adds them to `records.feats`. */
export function earnFeats(context) {
  const earned = featIds.filter(id => !context.records.feats.includes(id) && RULES[id](context));
  context.records.feats.push(...earned);
  return earned;
}
