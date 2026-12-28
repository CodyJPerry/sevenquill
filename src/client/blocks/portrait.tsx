import { ink, randomFrom } from './art';

const HAIR = [
  <path d="M96 190C70 60 330 60 304 190C300 130 250 118 200 118S100 130 96 190z" />,
  <path d="M100 330C50 250 70 70 200 74S350 250 300 330C306 250 304 180 270 150C220 170 160 168 130 150C96 180 94 250 100 330z" />,
  <><circle cx="200" cy="62" r="42" /><path d="M104 176C90 70 310 70 296 176C270 126 130 126 104 176z" /></>,
  <>{[[118, 130, 40], [152, 94, 44], [206, 82, 48], [256, 100, 44], [286, 138, 38]].map(([x, y, r]) => <circle key={x} cx={x} cy={y} r={r} />)}</>,
  <path d="M98 170H302C306 96 262 74 200 74S94 96 98 170zM302 170H348C346 154 326 148 302 150z" />,
  null,
];

/** A paper-cut portrait in the page's colors. It stands for a person without guessing what they look like. */
export function Portrait({ seed }: { seed: string }) {
  const random = randomFrom(`portrait ${seed}`);
  const back = random.pick(['main', 'second', 'pop'] as const), clothes = random.pick((['main', 'second', 'pop'] as const).filter(color => color !== back));
  const hasGlasses = random.next() < 0.35;
  return (
    <div className="art"><svg viewBox="0 0 400 440" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <rect width="400" height="440" fill={ink(back)} />
      <path d="M20 440C30 350 120 340 200 340S370 350 380 440z" fill={ink(clothes)} />
      <path d="M160 270h80v84c-20 30-60 30-80 0z" fill={ink('soft')} />
      <path d="M104 190C104 90 296 90 296 190C296 280 250 316 200 316S104 280 104 190z" fill={ink('soft')} />
      <g fill={ink('deep')}>{random.pick(HAIR)}</g>
      {/* The page's lightest or darkest color, whichever its soft color was made to sit behind. */}
      <g fill="none" stroke={ink('ink')} strokeWidth="7" strokeLinecap="round"><path d="M150 206q12-12 24 0M226 206q12-12 24 0M200 212v26" />{hasGlasses && <><circle cx="162" cy="206" r="27" /><circle cx="238" cy="206" r="27" /><path d="M189 206h22" /></>}</g>
      <path d="M176 266q24 20 48 0" fill="none" stroke={ink('ink')} strokeWidth="7" strokeLinecap="round" />
    </svg></div>
  );
}
