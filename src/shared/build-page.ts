import type { ChangeDraft } from './changes';
import { ORIGINAL, type Section } from './page';

type AppliedChange = ChangeDraft & { ref: string; author: string };

/** What became of a switched-on change. Changes are named by their `ref`. There is no fourth case. */
export type ChangeStatus =
  | { kind: 'showing' }
  /** `by` is the change showing in its place, or the one that removed its section. */
  | { kind: 'covered'; by: string }
  /**
   * Its section isn't on the page. `for` is the switched-off change that adds the section, or the change that removed it.
   * It is null only for a moment, when the server has refused the section but not yet the change to it.
   */
  | { kind: 'waiting'; for: string | null };

export type Page = {
  order: string[];
  sections: Record<string, Section>;
  /** Who wrote the text now showing, by `fieldKey`. Missing means it's from the original page. */
  writtenBy: Record<string, string>;
  /** One entry for every switched-on change, by `ref`. */
  statuses: Map<string, ChangeStatus>;
};

export const fieldKey = (section: string, field: string) => `${section}.${field}`;

/** Every section above the spot directly below `section`, nearest first. Always ends with the header. */
export function aboveSpotBelow(order: readonly string[], section: string): string[] {
  return order.slice(0, order.indexOf(section) + 1).reverse();
}

/** Changes competing for the same thing: one line's text, or one section's place. Oldest first. */
type Slot = { section: string; refs: string[] };

/**
 * Builds the page from the original plus the changes that are switched on, in order, and says what became of each one.
 * It only reads its inputs, so any mix of layers can be shown at any time.
 */
export function buildPage<T extends AppliedChange>(changes: readonly T[], isOn: (change: T) => boolean = () => true): Page {
  const sections: Page['sections'] = {};
  for (const section of ORIGINAL) sections[section.id] = { ...section, fields: { ...section.fields } };
  const order = ORIGINAL.map(section => section.id);
  const writtenBy: Page['writtenBy'] = {};
  const statuses: Page['statuses'] = new Map();
  const slots = new Map<string, Slot>();
  const removedBy = new Map<string, string>();
  const addedBy = new Map(changes.filter(change => change.type === 'add').map(change => [change.section, change.ref]));

  const compete = (slotName: string, { section, ref }: T) => {
    const slot = slots.get(slotName);
    if (slot) slot.refs.push(ref);
    else slots.set(slotName, { section, refs: [ref] });
  };
  // The nearest section above that is still here. The header always is, so there is always one.
  const place = (id: string, above: readonly string[]) => {
    const nearest = above.find(candidate => order.includes(candidate));
    order.splice(nearest === undefined ? 1 : order.indexOf(nearest) + 1, 0, id);
  };
  const lift = (id: string) => order.splice(order.indexOf(id), 1);

  for (const change of changes) {
    if (!isOn(change)) continue;
    const { section: id, author, ref } = change;

    if (change.type === 'add') {
      sections[id] = { id, kind: 'note', fields: { ...change.text } };
      for (const field of Object.keys(change.text)) writtenBy[fieldKey(id, field)] = author;
      place(id, change.above);
      compete(`add ${id}`, change);
      continue;
    }
    if (!order.includes(id)) {
      statuses.set(ref, { kind: 'waiting', for: removedBy.get(id) ?? addedBy.get(id) ?? null });
      continue;
    }
    switch (change.type) {
      case 'set':
        sections[id]!.fields[change.field] = change.value;
        writtenBy[fieldKey(id, change.field)] = author;
        compete(`line ${fieldKey(id, change.field)}`, change);
        break;
      case 'move':
        lift(id);
        place(id, change.above);
        compete(`place ${id}`, change);
        break;
      case 'remove':
        lift(id);
        removedBy.set(id, ref);
        statuses.set(ref, { kind: 'showing' });
    }
  }

  // Decided last, so a covered change names the one you can see, not another covered one.
  for (const { section, refs } of slots.values()) {
    const removal = removedBy.get(section);
    const winner = removal ?? refs.at(-1)!;
    for (const ref of refs) statuses.set(ref, ref === winner ? { kind: 'showing' } : { kind: 'covered', by: winner });
  }
  for (const section of removedBy.keys()) {
    for (const field of Object.keys(sections[section]!.fields)) delete writtenBy[fieldKey(section, field)];
    delete sections[section];
  }
  return { order, sections, writtenBy, statuses };
}
