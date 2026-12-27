export type SectionKind = 'header' | 'note' | 'stalls' | 'quote' | 'details';
export type Section = { id: string; kind: SectionKind; fields: Record<string, string> };

/** The header always stays first and can't be moved or removed. */
export const HEADER_ID = 'header';

/** The sample page before any changes. */
export const ORIGINAL: readonly Section[] = [
  {
    id: HEADER_ID,
    kind: 'header',
    fields: { title: 'Winter Market', body: 'A local craft market in the old town square.', button: 'Plan your visit', scene: 'day' },
  },
  {
    id: 'stalls',
    kind: 'stalls',
    fields: {
      title: 'Stalls',
      stall1: 'Ironwork',
      stall1About: 'Hooks, hinges and hand-forged knives.',
      stall2: 'Candles',
      stall2About: 'Candles for sale.',
      stall3: 'Hot food',
      stall3About: 'Smoked pork, chestnuts and cider.',
    },
  },
  {
    id: 'quote',
    kind: 'quote',
    fields: { text: 'I came for a candle and stayed until they put the fires out.', by: 'A visitor last year' },
  },
  {
    id: 'details',
    kind: 'details',
    fields: { title: 'Getting there', when: 'Saturday, 4 to 10 pm', where: 'Old Town Square', price: 'Free entry' },
  },
];

const NOTE_FIELDS = ['title', 'body'];

/** The fields a section kind has. Only notes can be added, so every other kind comes from the original page. */
export function fieldsOf(kind: SectionKind): string[] {
  if (kind === 'note') return NOTE_FIELDS;
  return Object.keys(ORIGINAL.find(section => section.kind === kind)!.fields);
}
