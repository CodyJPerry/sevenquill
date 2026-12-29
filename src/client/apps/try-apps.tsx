import '@fontsource/alegreya-sans/400.css';
import '@fontsource/alegreya-sans/700.css';
import { StrictMode, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { Blueprint } from '../../shared/blueprint/blueprint';
import type { Design } from '../../shared/blueprint/design';
import type { FromFrame } from '../../shared/blueprint/frame-messages';
import { AppFrame } from './app-frame';
import { hostile } from './hostile';
import './try-apps.css';
import '../dropdown.css';

/** A local page for trying saved builds in the real sealed frame. It isn't part of the built site. */
type Build = { blueprint: Blueprint; program: string; designs: (Design & { name: string; style: string })[] };
const BUILDS = Object.values(import.meta.glob<Build>('/samples/*.json', { eager: true, import: 'default' }));
const WIDTHS = { Computer: 1280, Phone: 390 } as const;

function TryApps() {
  const [chosen, setChosen] = useState(0), [isHostile, setHostile] = useState(false);
  const build = BUILDS[chosen]!;
  const app = isHostile ? hostile : build;
  return (
    <>
      <header>
        <h1>Sealed frame</h1>
        <nav aria-label="Builds">
          {BUILDS.map(({ blueprint }, i) => <button key={blueprint.name} aria-pressed={!isHostile && i === chosen} onClick={() => { setChosen(i); setHostile(false); }}>{blueprint.name}</button>)}
          <button aria-pressed={isHostile} onClick={() => setHostile(true)}>A hostile program</button>
        </nav>
      </header>
      <OneApp key={app.blueprint.name} build={app} />
    </>
  );
}

function OneApp({ build }: { build: Build }) {
  const { blueprint, designs } = build;
  const [picks, setPicks] = useState<Record<string, number>>({}), [base, setBase] = useState(0);
  const [width, setWidth] = useState<number>(WIDTHS.Computer), [resets, setResets] = useState(0), [said, setSaid] = useState('');
  const mix = useMemo(() => ({
    look: designs[base]!.look, shell: designs[base]!.shell,
    parts: Object.fromEntries(blueprint.parts.map(({ id }) => [id, designs[picks[id] ?? base]!.parts[id]!])),
  }), [blueprint, designs, base, picks]);
  const hear = (message: FromFrame) => {
    if (message.type === 'state') setSaid('');
    if (message.type === 'stopped') setSaid(`“${message.action}” took too long, so it was stopped. Nothing you did was lost.`);
    if (message.type === 'broken') setSaid(`This app can’t run: ${message.reason}`);
    if (message.type === 'problem') setSaid(`Refused: ${message.reason}`);
  };
  return (
    <main>
      <div className="stage">
        <p>{blueprint.about}</p>
        <p role="status">{said}</p>
        <AppFrame app={build} mix={mix} width={width} title={blueprint.name} resets={resets} onMessage={hear} />
      </div>
      <aside aria-label="Choices">
        <div className="row">
          {Object.entries(WIDTHS).map(([name, size]) => <button key={name} aria-pressed={width === size} onClick={() => setWidth(size)}>{name}</button>)}
          <button onClick={() => { setSaid(''); setResets(count => count + 1); }}>Start over</button>
        </div>
        <Choice label="Everything from" names={designs} value={base} choose={i => { setBase(i); setPicks({}); }} />
        {designs.length > 1 && blueprint.parts.map(({ id, title }) => <Choice key={id} label={title} names={designs} value={picks[id] ?? base} choose={i => setPicks(all => ({ ...all, [id]: i }))} />)}
      </aside>
    </main>
  );
}

const Choice = ({ label, names, value, choose }: { label: string; names: { name: string }[]; value: number; choose: (i: number) => void }) => (
  <label>{label}<select value={value} onChange={event => choose(Number(event.target.value))}>{names.map(({ name }, i) => <option key={name} value={i}>{name}</option>)}</select></label>
);

createRoot(document.getElementById('root')!).render(<StrictMode><TryApps /></StrictMode>);
