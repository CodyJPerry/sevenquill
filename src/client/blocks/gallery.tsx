import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { BlockKind, Look } from '../../shared/mix/changes';
import { ARTS } from './art';
import { BLOCKS, BlockView } from './block-view';
import './gallery.css';
import '../dropdown.css';
import { PALETTES, SHAPES, TYPES } from './looks';
import { SAMPLES } from './samples';

/** For reviewing the blocks while they're designed. Not part of the built app. */
const KINDS = Object.keys(BLOCKS) as BlockKind[];
/** Sample pages: a look, then which of the three layouts each block uses, in the order of KINDS. */
const page = (palette: string, type: string, shape: string, art: string, layouts: string) => ({ look: { palette, type, shape, art }, layouts });
const PAGES = [
  page('ember', 'loud', 'round', 'cutouts', '211010012020'), page('moss', 'classic', 'soft', 'garden', '100122110101'),
  page('iris', 'technical', 'sharp', 'discs', '012201022212'), page('citrus', 'friendly', 'round', 'tiles', '121211101021'),
  page('harbor', 'editorial', 'soft', 'hills', '020102200110'), page('night', 'poster', 'sharp', 'contours', '202020122202'),
  page('plum', 'editorial', 'round', 'dots', '011112010221'), page('press', 'poster', 'sharp', 'weave', '200000221110'),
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
        ? <main className={isPhone ? 'pages phone' : 'pages'}>{PAGES.map(({ look, layouts }, i) => <article key={i}>{KINDS.map((kind, k) => <BlockView key={kind} kind={kind} layout={Object.keys(BLOCKS[kind])[Number(layouts[k])]!} words={words[kind]} look={look} seed={words.header.name! + i} />)}</article>)}</main>
        : <main className={isPhone ? 'all phone' : 'all'}>{KINDS.flatMap(kind => Object.keys(BLOCKS[kind]).map(layout => <figure key={kind + layout}><figcaption>{kind}: {layout}</figcaption><BlockView kind={kind} layout={layout} words={words[kind]} look={look} seed={words.header.name!} /></figure>))}</main>}
    </>
  );
}

createRoot(document.getElementById('root')!).render(<Gallery />);
