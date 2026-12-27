import type { ChangeDraft } from './changes';
import { ORIGINAL, type Section } from './page';

type AppliedChange = ChangeDraft & { author: string };

export type Page = {
  order: string[];
  sections: Record<string, Section>;
  /** Who wrote the text now showing, by `fieldKey`. Missing means it's from the original page. */
  writtenBy: Record<string, string>;
};

export const fieldKey = (section: string, field: string) => `${section}.${field}`;

/** Every section above the spot directly below `section`, nearest first. Always ends with the header. */
export function aboveSpotBelow(order: readonly string[], section: string): string[] {
  return order.slice(0, order.indexOf(section) + 1).reverse();
}

/**
 * Builds the page from the original plus the changes that are switched on, in order.
 * It only reads its inputs, so any mix of layers can be shown at any time.
 *
 * Changes to a section that isn't on the page have no effect here. DEV-205 adds the reasons why.
 */
export function buildPage<T extends AppliedChange>(changes: readonly T[], isOn: (change: T) => boolean = () => true): Page {
  const sections: Page['sections'] = {};
  for (const section of ORIGINAL) sections[section.id] = { ...section, fields: { ...section.fields } };
  const order = ORIGINAL.map(section => section.id);
  const writtenBy: Page['writtenBy'] = {};

  const place = (id: string, above: readonly string[]) => {
    const nearest = above.find(candidate => order.includes(candidate));
    order.splice(nearest === undefined ? 1 : order.indexOf(nearest) + 1, 0, id);
  };

  for (const change of changes) {
    if (!isOn(change)) continue;
    const { section: id, author } = change;

    if (change.type === 'add') {
      sections[id] = { id, kind: 'note', fields: { ...change.text } };
      for (const field of Object.keys(change.text)) writtenBy[fieldKey(id, field)] = author;
      place(id, change.above);
      continue;
    }

    const section = sections[id];
    if (!section || !order.includes(id)) continue;

    if (change.type === 'set') {
      section.fields[change.field] = change.value;
      writtenBy[fieldKey(id, change.field)] = author;
    } else {
      order.splice(order.indexOf(id), 1);
      if (change.type === 'move') place(id, change.above);
    }
  }
  return { order, sections, writtenBy };
}
