import type { Author } from '../shared/changes';
import { pigmentOf } from './pigments';

const DARK = '#18222d';

/** A person's feather. Always shown beside their name. */
export function Quill({ author, size }: { author: Author; size: number }) {
  const { color, marking } = pigmentOf(author);
  return (
    <svg className="quill" width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <path d="M5 2C14 1 25 7 26 24l-3.400-1.200.4 3.400C11 24 4 14 5 2z" fill={color} />
      <path d={marking} fill="none" stroke={DARK} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M7 5L30 31" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

/** Stands for the original page, or a sheet several people share. */
export function PageIcon({ size }: { size: number }) {
  return (
    <svg className="quill" width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <path d="M7 3h13l6 6v20H7z" fill="#d9cfb9" />
      <path d="M11 13h11M11 18h11M11 23h7" stroke={DARK} strokeWidth="1.9" strokeLinecap="round" />
    </svg>
  );
}

const FAN = ['#ff7a55', '#f0bd3f', '#4fc3a1', '#f6eedd', '#86a8ff', '#c39bee', '#f082a8'];
const BACK_TO_FRONT = [0, 6, 1, 5, 2, 4, 3];
const DEGREES_APART = 20;

/** The logo: six people and the original page, as seven quills in one hand. For 40 pixels and wider. */
export function Mark({ size }: { size: number }) {
  return (
    <svg width={size} height={size * 0.6} viewBox="-14 0 178 104" aria-hidden="true">
      {BACK_TO_FRONT.map(i => (
        <g key={i} transform={`translate(75 100) rotate(${(i - 3) * DEGREES_APART})`} stroke={DARK}>
          <path d="M-1.6 -40L-1.3 -5L0 1L1.3 -5L1.6 -40z" fill={FAN[i]} stroke="none" />
          <path d="M0 -30C-6 -36 -10 -42 -10.5 -50L-6.5 -49L-11 -56C-11 -74 -5 -88 5 -98C11 -84 12.5 -70 11 -58L6.5 -54L10 -51C8.5 -42 5 -36 0 -30z" fill={FAN[i]} strokeWidth="1.6" />
          <path d="M0 -30Q-1 -62 4 -88" fill="none" strokeWidth="1.8" />
        </g>
      ))}
    </svg>
  );
}

export function Brand() {
  return <strong className="brand"><Mark size={48} />Sevenquill</strong>;
}
