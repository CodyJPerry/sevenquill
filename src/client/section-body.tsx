import type { ReactNode } from 'react';
import type { SectionKind } from '../shared/page';
import { Scene } from './scene';

const STALLS = ['stall1', 'stall2', 'stall3'];

/** The shape of each kind of section. `line` draws one line of text: editable, on a sheet, or plain. */
export function SectionBody({ kind, line, hasScene = true }: { kind: SectionKind; line: (field: string) => ReactNode; hasScene?: boolean }) {
  switch (kind) {
    case 'header':
      return <>{hasScene && <Scene />}<h1>{line('title')}</h1><p className="intro">{line('body')}</p><p className="button">{line('button')}</p></>;
    case 'note':
      return <><h2>{line('title')}</h2><p>{line('body')}</p></>;
    case 'stalls':
      return <><h2>{line('title')}</h2><div className="three">{STALLS.map(stall => <div key={stall}><h3>{line(stall)}</h3><p>{line(`${stall}About`)}</p></div>)}</div></>;
    case 'quote':
      return <><blockquote>{line('text')}</blockquote><p>{line('by')}</p></>;
    case 'details':
      return <><h2>{line('title')}</h2><div className="three"><p>{line('when')}</p><p>{line('where')}</p><p>{line('price')}</p></div></>;
  }
}
