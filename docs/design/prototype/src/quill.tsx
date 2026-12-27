import type { Sheet } from './model';
/** Each person has a pigment and a feather marking, so nobody is identified by color alone. */
const MARK: Record<Sheet, string> = {
  base: '',
  you: 'M12 9q5 1 9 5M11 14q5 1 9 5M10 19q4 1 8 4',
  sam: 'M14 8a2.2 2.2 0 1 0 .1 0M18 13a2.2 2.2 0 1 0 .1 0M14 17a2.2 2.2 0 1 0 .1 0',
  claude: 'M9 11l5 1 1-5M11 17l6 1 1-6M14 22l6 0 1-6',
  noor: 'M15 13a4.4 4.4 0 1 0 .1 0M15 16a1.4 1.4 0 1 0 .1 0',
  ines: 'M9 14L20 8M10 18L23 11M13 22L24 16',
  theo: 'M12 6Q21 12 21 24',
  more: '',
  ada: 'M9 13h7M11 18h9M14 23h9',
  bram: 'M13 9v6M18 12v7M22 16v7',
  cleo: 'M10 12l4-3 3 5 4-3 2 6',
  dev: 'M13 12l7 8M20 12l-6 8',
  edie: 'M10 10Q18 8 21 17Q15 20 13 14',
  finn: 'M15 11l4 5-4 5-4-5z',
};
export function Quill({ who, size = 28 }: { who: Sheet; size?: number }) {
  if (who === 'base') return <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true"><path d="M8 4h11l6 6v18H8z" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M12 15h9M12 20h9" stroke="currentColor" strokeWidth="2" /></svg>;
  if (who === 'more') return <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" fill="var(--bone)" stroke="#18222d">{[0, 1, 2].map(i => <path key={i} transform={`rotate(${i * 24 - 30} 26 28)`} d="M6 6C14 4 22 10 26 28C14 24 6 16 6 6z" />)}</svg>;
  return <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" style={{ color: `var(--${who})` }}>
    <path d="M5 2C14 1 25 7 26 24l-3.4-1.2.4 3.4C11 24 4 14 5 2z" fill="currentColor" />
    <path d={MARK[who]} fill="none" stroke="#18222d" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M7 5L30 31" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
  </svg>;
}

const FAN = ['--claude', '--noor', '--sam', '--vellum', '--you', '--theo', '--ines'];
/** The mark: seven quills held in one hand. Six people and the original page. */
export function Mark({ size = 40, mono }: { size?: number; mono?: boolean }) {
  return <svg width={size} height={size * .6} viewBox="-14 0 178 104" aria-hidden="true">
    {[0, 6, 1, 5, 2, 4, 3].map(i => { const c = mono ? 'currentColor' : `var(${FAN[i]})`; return <g key={i} transform={`translate(75 100) rotate(${(i - 3) * 20})`} stroke="var(--on, var(--ink))">
      <path d="M-1.6 -40L-1.300 -5L0 1L1.300 -5L1.600 -40z" fill={c} stroke="none" />
      <path d="M0 -30C-6 -36 -10 -42 -10.500 -50L-6.500 -49L-11 -56C-11 -74 -5 -88 5 -98C11 -84 12.500 -70 11 -58L6.500 -54L10 -51C8.500 -42 5 -36 0 -30z" fill={c} strokeWidth="1.6" />
      <path d="M0 -30Q-1 -62 4 -88" fill="none" strokeWidth="1.8" />
    </g>; })}
  </svg>;
}
/** The small mark: one quill that draws a 7. Holds up at 16 pixels, where the seven quills blur. */
export function Seven({ size = 32 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
    <path d="M4 4.5C10 3 20 6.5 28.500 3.500C28 14 23 22 14.500 24.500L10.500 30L9.500 29.300C12 22 17 14.500 22 9.700C16 10.800 9 9.500 4.500 10.500z" fill="currentColor" />
    {size > 24 && <path d="M25.500 6.500Q19.500 15 13 24.500M27 16.500L22.300 14.700M22.500 21.300L18.600 18.900" fill="none" stroke="var(--on, var(--ink2))" strokeWidth="1.1" strokeLinecap="round" />}
  </svg>;
}
