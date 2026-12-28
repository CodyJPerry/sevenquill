import type { CSSProperties } from 'react';
import type { Look } from '../../shared/blueprint/design';

/** A designer's colors and type, for anything this page draws around their work. */
export const lookStyle = ({ display, text, radius, paper, panel, ink, muted, line, main, onMain, second, onSecond }: Look) => ({
  '--paper': paper, '--panel': panel, '--ink': ink, '--muted': muted, '--line': line, '--main': main, '--on-main': onMain, '--second': second, '--on-second': onSecond,
  '--radius': radius, '--display': `"${display}", sans-serif`, '--text': `"${text}", sans-serif`,
}) as CSSProperties;
