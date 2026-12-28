import type { ChangeDraft } from '../../src/shared/changes';
import type { ServerMessage } from '../../src/shared/messages';

export const PEOPLE = ['Ada', 'Bram', 'Cleo', 'Dev', 'Edie', 'Finn', 'Gus', 'Hana', 'Ivo', 'Juno', 'Kit', 'Lena'];

const set = (section: string, field: string, value: string): ChangeDraft => ({ type: 'set', section, field, value });
/** A believable mix: covered titles, a note, a move, and a removal. */
const WORK: ChangeDraft[][] = [
  [set('header', 'title', 'The Ember Fair'), set('header', 'scene', 'night'), { type: 'add', section: 'lantern-note', text: { title: 'Bring a lantern', body: 'We switch off the street lights at six.' }, above: ['header'] }],
  [set('header', 'title', 'One night, forty fires'), set('lantern-note', 'title', 'Bring a lantern, leave with a light'), set('stalls', 'stall2About', 'Beeswax, poured while you wait.')],
  [set('stalls', 'stall1', 'Forge and anvil'), { type: 'move', section: 'details', above: ['stalls', 'header'] }],
  [set('stalls', 'title', 'Forty stalls, all handmade'), set('details', 'where', 'Old Town Square, by the clock')],
  [set('quote', 'by', 'Marta, who came back twice'), { type: 'remove', section: 'quote' }],
  [set('header', 'button', 'See the stalls')],
];

/** Joins as several people one after another and makes changes, much faster than typing. */
export async function fill(link: string, people: number, changes?: number) {
  const { origin, pathname } = new URL(link);
  const address = `${origin.replace('http', 'ws')}/api/pages/${pathname.split('/').at(-1)}/socket`;
  for (let person = 0; person < people; person++) {
    const drafts = changes
      ? Array.from({ length: Math.floor((changes * (person + 1)) / people) - Math.floor((changes * person) / people) }, (_, i) => set('stalls', ['title', 'stall1About', 'stall2About', 'stall3About'][i % 4]!, `${PEOPLE[person]} wrote this, take ${i}`))
      : (WORK[person] ?? [set('details', 'price', `Free, says ${PEOPLE[person]}`)]);
    await actAs(address, PEOPLE[person]!, drafts);
  }
}

function actAs(address: string, name: string, drafts: ChangeDraft[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(address);
    const send = (message: unknown) => socket.send(JSON.stringify(message));
    let answered = 0;
    socket.onopen = () => send({ kind: 'hello', since: 1e9, token: null });
    socket.onerror = () => reject(new Error('Could not connect to fill the page.'));
    socket.onclose = () => resolve();
    socket.onmessage = ({ data }) => {
      const message = JSON.parse(data as string) as ServerMessage;
      if (message.kind === 'ready') send({ kind: 'join', name });
      if (message.kind === 'joined') drafts.forEach((draft, i) => send({ kind: 'change', ref: `${name}-${i}-${crypto.randomUUID()}`, draft }));
      if (message.kind === 'refused' || message.kind === 'join-refused') reject(new Error(message.reason));
      if (message.kind === 'changes' && ++answered === drafts.length) socket.close();
    };
  });
}
