import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { Look } from '../../shared/mix/changes';
import { ARTS } from './art';
import { BLOCKS, BlockView } from './block-view';
import './blocks.css';
import './gallery.css';
import { PALETTES, SHAPES, TYPES } from './looks';
import { SAMPLES } from './samples';

/** For reviewing the blocks while they're designed. Not part of the built app. */
const KINDS = ['header', 'story', 'prices'] as const;
const pageOf = (header: string, story: string, prices: string) => ({ header, story, prices });
const PAGES: { look: Look; layouts: ReturnType<typeof pageOf> }[] = [
  { look: { palette: 'ember', type: 'loud', shape: 'round', art: 'cutouts' }, layouts: pageOf('masthead', 'spread', 'tickets') },
  { look: { palette: 'moss', type: 'classic', shape: 'soft', art: 'garden' }, layouts: pageOf('window', 'letter', 'menu') },
  { look: { palette: 'iris', type: 'technical', shape: 'sharp', art: 'discs' }, layouts: pageOf('cover', 'statement', 'board') },
  { look: { palette: 'citrus', type: 'friendly', shape: 'round', art: 'tiles' }, layouts: pageOf('window', 'spread', 'tickets') },
  { look: { palette: 'harbor', type: 'editorial', shape: 'soft', art: 'hills' }, layouts: pageOf('cover', 'letter', 'menu') },
  { look: { palette: 'night', type: 'poster', shape: 'sharp', art: 'contours' }, layouts: pageOf('masthead', 'statement', 'board') },
  { look: { palette: 'plum', type: 'editorial', shape: 'round', art: 'dots' }, layouts: pageOf('cover', 'spread', 'board') },
  { look: { palette: 'press', type: 'poster', shape: 'sharp', art: 'weave' }, layouts: pageOf('masthead', 'letter', 'menu') },
];

function Picker({ label, options, value, onPick }: { label: string; options: string[]; value: string; onPick: (value: string) => void }) {
  return <label>{label} <select value={value} onChange={event => onPick(event.target.value)}>{options.map(option => <option key={option}>{option}</option>)}</select></label>;
}

function Gallery() {
  const wanted = new URLSearchParams(location.search);
  const [sample, setSample] = useState(wanted.get('sample') ?? 'Pottery studio');
  const [view, setView] = useState(wanted.get('view') ?? 'Pages');
  const [isPhone, setPhone] = useState(wanted.has('phone'));
  const [look, setLook] = useState<Look>({ palette: wanted.get('palette') ?? 'ember', type: wanted.get('type') ?? 'loud', shape: wanted.get('shape') ?? 'soft', art: wanted.get('art') ?? 'cutouts' });
  const words = SAMPLES[sample]!;
  return (
    <>
      <header className="tools">
        <strong>Blocks</strong>
        <Picker label="Show" options={['Pages', 'Every layout']} value={view} onPick={setView} />
        <Picker label="Words" options={Object.keys(SAMPLES)} value={sample} onPick={setSample} />
        {view !== 'Pages' && <>
          <Picker label="Colors" options={Object.keys(PALETTES)} value={look.palette} onPick={palette => setLook({ ...look, palette })} />
          <Picker label="Type" options={Object.keys(TYPES)} value={look.type} onPick={type => setLook({ ...look, type })} />
          <Picker label="Art" options={Object.keys(ARTS)} value={look.art} onPick={art => setLook({ ...look, art })} />
          <Picker label="Corners" options={Object.keys(SHAPES)} value={look.shape} onPick={shape => setLook({ ...look, shape })} />
        </>}
        <label><input type="checkbox" checked={isPhone} onChange={event => setPhone(event.target.checked)} /> Phone</label>
      </header>
      {view === 'Pages'
        ? <main className={isPhone ? 'pages phone' : 'pages'}>{PAGES.map((page, i) => <article key={i}>{KINDS.map(kind => <BlockView key={kind} kind={kind} layout={page.layouts[kind]} words={words[kind]} look={page.look} seed={words.header.name! + i} />)}</article>)}</main>
        : <main className={isPhone ? 'all phone' : 'all'}>{KINDS.flatMap(kind => Object.keys(BLOCKS[kind]!).map(layout => <figure key={kind + layout}><figcaption>{kind}: {layout}</figcaption><BlockView kind={kind} layout={layout} words={words[kind]} look={look} seed={words.header.name!} /></figure>))}</main>}
    </>
  );
}

createRoot(document.getElementById('root')!).render(<Gallery />);
