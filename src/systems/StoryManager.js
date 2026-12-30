/**
 * Story cards per lineage. Start cards belong to a depth; puzzle and crossing
 * cards appear once per descent in order; "end" and "epilogue" close the story.
 */
import storiesData from '../data/stories.json' with { type: 'json' };

export default class StoryManager {
  constructor(state, data = storiesData) {
    this.state = state;
    this.lineages = data.lineages;
  }

  /** Next card for a trigger, or null when none is left. Marks it as shown. */
  next(triggerType) {
    const { lineage, level, shownCards } = this.state;
    const card = this.lineages[lineage].cards.find(
      c =>
        c.triggerType === triggerType &&
        (c.level === undefined || c.level === level) &&
        !shownCards.includes(c.id)
    );
    if (!card) return null;
    shownCards.push(card.id);
    return { ...card, lineage, lineageName: this.lineageName(lineage) };
  }

  lineageName(lineage = this.state.lineage) {
    return this.lineages[lineage].name;
  }
}

/** All cards in reading order (for the chronicle). */
export function allCards(data = storiesData) {
  return Object.entries(data.lineages).flatMap(([lineage, { cards }]) =>
    cards.map(card => ({ ...card, lineage }))
  );
}
