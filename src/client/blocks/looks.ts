import type { CSSProperties } from 'react';
import type { Look } from '../../shared/mix/changes';

/** `link` is the main color made dark (or light) enough to read as text. `second` and `pop` are for art only. */
type Palette = Record<'paper' | 'ink' | 'muted' | 'soft' | 'main' | 'on-main' | 'second' | 'pop' | 'deep' | 'on-deep' | 'link', string>;

export const PALETTES: Record<string, Palette> = {
  ember: { paper: '#fdf3e7', ink: '#2a1710', muted: '#6b4c3d', soft: '#f6dcc2', main: '#b93a17', 'on-main': '#fff6ec', second: '#e59a2f', pop: '#2f5d62', deep: '#3b1813', 'on-deep': '#ffe8d3', link: '#a02f10' },
  harbor: { paper: '#eef3f1', ink: '#10242c', muted: '#45595f', soft: '#cfe0de', main: '#0d5a78', 'on-main': '#f3fbff', second: '#e2725b', pop: '#f0c75e', deep: '#0b2b3a', 'on-deep': '#e0f0f0', link: '#0b5570' },
  moss: { paper: '#f4f3e6', ink: '#1f2715', muted: '#50583f', soft: '#dde0bf', main: '#4a6b1f', 'on-main': '#fbfdf0', second: '#d98b3a', pop: '#c9473a', deep: '#24331a', 'on-deep': '#edf2d6', link: '#40601a' },
  citrus: { paper: '#fff9dc', ink: '#25220f', muted: '#5d5830', soft: '#fbe98a', main: '#f6c50e', 'on-main': '#25220f', second: '#f0703a', pop: '#1d6b55', deep: '#17463a', 'on-deep': '#fdf5c4', link: '#1a5f4c' },
  night: { paper: '#14161f', ink: '#f3efe4', muted: '#b6b8c3', soft: '#232737', main: '#ff8a56', 'on-main': '#1b0f09', second: '#6f7bf0', pop: '#f4d06a', deep: '#2b3050', 'on-deep': '#f3efe4', link: '#ff9c6e' },
  plum: { paper: '#fbf0f1', ink: '#2d1023', muted: '#6d475d', soft: '#f3d3da', main: '#9c1f5b', 'on-main': '#fff3f8', second: '#ef7f5c', pop: '#3f6f6a', deep: '#3c102c', 'on-deep': '#fde2ea', link: '#8e1a52' },
  press: { paper: '#f6f5f1', ink: '#141311', muted: '#55534d', soft: '#e3e1d9', main: '#141311', 'on-main': '#f6f5f1', second: '#e5391f', pop: '#9a978c', deep: '#141311', 'on-deep': '#f6f5f1', link: '#b32812' },
  iris: { paper: '#eff0ff', ink: '#171a45', muted: '#4d5184', soft: '#d5d8ff', main: '#3a35c9', 'on-main': '#f6f6ff', second: '#ff8fa0', pop: '#f7c948', deep: '#17174a', 'on-deep': '#e4e6ff', link: '#322db8' },
};

/** `size` evens out faces that run narrow or wide. */
export const TYPES: Record<string, { head: string; body: string; size: number; tracking: string; leading: number }> = {
  loud: { head: 'Dela Gothic One', body: 'Figtree', size: 0.8, tracking: '-.02em', leading: 1.02 },
  editorial: { head: 'Gloock', body: 'Karla', size: 0.98, tracking: '-.015em', leading: 1.02 },
  classic: { head: 'Libre Caslon Display', body: 'Libre Franklin', size: 1.08, tracking: '-.02em', leading: 0.98 },
  friendly: { head: 'Bagel Fat One', body: 'Nunito Sans', size: 0.94, tracking: '-.005em', leading: 1 },
  technical: { head: 'Familjen Grotesk', body: 'IBM Plex Sans', size: 0.98, tracking: '-.04em', leading: 0.98 },
  poster: { head: 'League Gothic', body: 'Barlow', size: 1.45, tracking: '0', leading: 0.9 },
};

export const SHAPES: Record<string, string> = { sharp: '0px', soft: '14px', round: '36px' };

export function lookStyle({ palette, type, shape }: Look): CSSProperties {
  const face = TYPES[type]!;
  const colors = Object.fromEntries(Object.entries(PALETTES[palette]!).map(([name, value]) => [`--${name}`, value]));
  return { ...colors, '--head': `'${face.head}'`, '--body': `'${face.body}'`, '--size': face.size, '--tracking': face.tracking, '--leading': face.leading, '--corner': SHAPES[shape]! } as CSSProperties;
}
