import type { ReactNode } from 'react';

/**
 * Art drawn in the page's own colors. The seed comes from the page's words, so the same page always gets the same
 * picture, and two pages in the same style get different ones.
 */
const WIDTH = 1200, HEIGHT = 900;

type Random = { next: () => number; between: (low: number, high: number) => number; pick: <T>(items: readonly T[]) => T };

export function randomFrom(seed: string): Random {
  let state = 0x811c9dc5;
  for (const character of seed) state = Math.imul(state ^ character.codePointAt(0)!, 0x01000193);
  const next = () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32;
  };
  return { next, between: (low, high) => low + next() * (high - low), pick: items => items[Math.floor(next() * items.length)]! };
}

export const ink = (name: string) => `var(--${name})`;
const n = (value: number) => Math.round(value * 10) / 10;
const COLORS = ['main', 'second', 'pop', 'deep', 'soft'] as const;
const otherThan = (random: Random, ...taken: string[]) => random.pick(COLORS.filter(color => !taken.includes(color)));

/** A paper-cut frond: a stem with rounded leaves, longest in the middle, and one at the tip. */
function Frond({ length, spread, pairs, color }: { length: number; spread: number; pairs: number; color: string }) {
  const step = length / (pairs + 0.6);
  return (
    <g fill={ink(color)}>
      <path d={`M${n(-spread * 0.075)} 0L${n(-spread * 0.03)} ${n(-length)}H${n(spread * 0.03)}L${n(spread * 0.075)} 0z`} />
      {Array.from({ length: pairs }, (_, i) => {
        const reach = spread * (0.62 + 0.38 * Math.sin(Math.PI * ((i + 0.8) / (pairs + 0.6)))), thick = step * 0.43, y = n(-step * (i + 0.35));
        const leaf = `M0 0C${n(reach * 0.3)} ${n(-thick * 1.5)} ${n(reach * 1.05)} ${n(-thick * 1.3)} ${n(reach)} 0C${n(reach * 0.95)} ${n(thick)} ${n(reach * 0.3)} ${n(thick * 0.8)} 0 0z`;
        return <g key={i} transform={`translate(0 ${y})`}><path d={leaf} transform="rotate(-34)" /><path d={leaf} transform="scale(-1 1) rotate(-34)" /></g>;
      })}
      <path d={`M0 ${n(-length + step * 0.5)}C${n(-step * 0.75)} ${n(-length - step * 0.1)} ${n(-step * 0.4)} ${n(-length - step * 0.8)} 0 ${n(-length - step * 0.9)}C${n(step * 0.4)} ${n(-length - step * 0.8)} ${n(step * 0.75)} ${n(-length - step * 0.1)} 0 ${n(-length + step * 0.5)}z`} />
    </g>
  );
}

/** Four sheets of colored paper, each with a frond cut to fit inside it. */
function cutouts(random: Random): ReactNode {
  const split = random.between(0.36, 0.62) * WIDTH, low = random.between(0.4, 0.62) * HEIGHT, high = random.between(0.38, 0.62) * HEIGHT;
  const panels = [[0, 0, split, low], [split, 0, WIDTH - split, high], [0, low, split, HEIGHT - low], [split, high, WIDTH - split, HEIGHT - high]] as const;
  let last = '';
  return panels.map(([x, y, width, height], i) => {
    const back = otherThan(random, last), front = otherThan(random, back);
    last = back;
    const length = Math.max(width, height) * 0.76, lean = width > height ? random.pick([72, -72]) + random.between(-12, 12) : random.between(-16, 16);
    const angle = (lean * Math.PI) / 180;
    return (
      <g key={i}>
        <rect x={x} y={y} width={width + 1} height={height + 1} fill={ink(back)} />
        <g transform={`translate(${n(x + width / 2 - (Math.sin(angle) * length) / 2)} ${n(y + height / 2 + (Math.cos(angle) * length) / 2)}) rotate(${n(lean)})`}>
          <Frond length={length} spread={Math.min(width, height) * random.between(0.4, 0.5)} pairs={random.pick([4, 5, 6])} color={front} />
        </g>
      </g>
    );
  });
}

/** Overlapping discs of split color rings. */
function discs(random: Random): ReactNode {
  const spots = [[0.3, 0.36, 330], [0.78, 0.62, 370], [0.2, 0.96, 220], [0.68, 0.06, 190]] as const;
  return (
    <>
      <rect width={WIDTH} height={HEIGHT} fill={ink('soft')} />
      {spots.map(([x, y, size], i) => {
        const turn = random.between(0, 180), rings = 5;
        let left = '', right = '';
        return (
          <g key={i} transform={`translate(${n(x * WIDTH + random.between(-60, 60))} ${n(y * HEIGHT + random.between(-40, 40))}) rotate(${n(turn)})`}>
            {Array.from({ length: rings }, (_, ring) => {
              const radius = n(size * (1 - ring / rings));
              left = otherThan(random, left);
              right = otherThan(random, right, left);
              return <g key={ring}><path d={`M0 ${-radius}A${radius} ${radius} 0 0 0 0 ${radius}z`} fill={ink(left)} /><path d={`M0 ${-radius}A${radius} ${radius} 0 0 1 0 ${radius}z`} fill={ink(right)} /></g>;
            })}
          </g>
        );
      })}
    </>
  );
}

function tiles(random: Random): ReactNode {
  const size = 300;
  const shapes = [
    <path d="M0 0H300A300 300 0 0 1 0 300z" />,
    <><circle cx="150" cy="150" r="150" /><circle cx="150" cy="150" r="75" fill={ink('paper')} /></>,
    <path d="M0 0A300 300 0 0 0 300 300A300 300 0 0 0 0 0z" />,
    <path d="M0 0H300L0 300z" />,
    <><path d="M0 150A150 150 0 0 1 300 150z" /><path d="M0 300A150 150 0 0 1 300 300z" /></>,
    <path d="M0 0H60V300H0zM120 0H180V300H120zM240 0H300V300H240z" />,
    <path d="M150 0L300 150L150 300L0 150z" />,
  ];
  let back = '';
  return Array.from({ length: 12 }, (_, i) => {
    back = otherThan(random, back);
    return (
      <g key={i} transform={`translate(${(i % 4) * size} ${Math.floor(i / 4) * size})`}>
        <rect width={size + 1} height={size + 1} fill={ink(back)} />
        <g fill={ink(otherThan(random, back))} transform={`rotate(${random.pick([0, 90, 180, 270])} 150 150)`}>{random.pick(shapes)}</g>
      </g>
    );
  });
}

/** Hills under a low sun, the front ones combed with lines. */
function hills(random: Random): ReactNode {
  const wave = (base: number, height: number) => {
    const phase = random.between(0, 6), slow = random.between(1.1, 2.1);
    return Array.from({ length: 25 }, (_, i) => [i * 50, base - height * (Math.sin(phase + (i / 24) * slow * Math.PI) + 0.35 * Math.sin(phase * 2 + (i / 24) * 4.6 * Math.PI))] as const);
  };
  const path = (points: readonly (readonly [number, number])[], down = 0) => `M${points.map(([x, y]) => `${x} ${n(y + down)}`).join('L')}`;
  const layers = [[430, 90, 'second'], [530, 80, 'main'], [660, 70, 'pop'], [770, 60, 'deep']] as const;
  return (
    <>
      <rect width={WIDTH} height={HEIGHT} fill={ink('soft')} />
      <circle cx={n(random.between(300, 900))} cy={n(random.between(210, 290))} r={n(random.between(120, 175))} fill={ink('main')} />
      {layers.map(([base, height, color], i) => {
        const points = wave(base, height);
        return (
          <g key={color}>
            <path d={`${path(points)}V${HEIGHT}H0z`} fill={ink(color)} />
            {i > 0 && Array.from({ length: 9 }, (_, line) => <path key={line} d={path(points, 18 + line * (16 + i * 3))} fill="none" stroke={ink(i % 2 ? 'soft' : 'deep')} strokeWidth={i === 3 ? 4 : 2.5} opacity={0.34} />)}
          </g>
        );
      })}
    </>
  );
}

/** A row of tall flowers against the page's darkest color. */
function garden(random: Random): ReactNode {
  return (
    <>
      <rect width={WIDTH} height={HEIGHT} fill={ink('deep')} />
      {Array.from({ length: 7 }, (_, i) => {
        const x = 90 + i * 170 + random.between(-24, 24), tall = random.between(380, 730), head = random.pick(['fan', 'round', 'daisy', 'bud'] as const);
        const color = random.pick(['main', 'second', 'pop', 'soft'] as const), leaf = random.pick((['second', 'pop', 'soft', 'main'] as const).filter(other => other !== color)), size = random.between(74, 104);
        return (
          <g key={i} transform={`translate(${n(x)} ${HEIGHT})`}>
            <path d={`M0 20Q${n(random.between(-34, 34))} ${n(-tall / 2)} 0 ${n(-tall)}`} fill="none" stroke={ink(leaf)} strokeWidth="9" />
            {Array.from({ length: Math.floor(tall / 150) }, (_, pair) => {
              const y = n(-70 - pair * 118), reach = 92 - pair * 9;
              return <path key={pair} d={`M0 ${y}q${reach * 0.3} ${-reach} ${reach} ${-reach * 0.9}q${-reach * 0.1} ${reach * 0.8} ${-reach} ${reach * 0.9}q${-reach * 0.3} ${-reach} ${-reach} ${-reach * 0.9}q${reach * 0.1} ${reach * 0.8} ${reach} ${reach * 0.9}`} fill={ink(leaf)} />;
            })}
            <g transform={`translate(0 ${n(-tall)}) scale(${n(size / 100)}) `} fill={ink(color)}>
              {head === 'fan' && <><path d="M-100 0A100 100 0 0 1 100 0z" /><path d="M-52 0A52 52 0 0 1 52 0z" fill={ink(leaf)} /></>}
              {head === 'round' && <><circle r="92" /><circle r="52" fill={ink('deep')} /><circle r="30" fill={ink(leaf)} /></>}
              {head === 'daisy' && <>{Array.from({ length: 10 }, (_, petal) => <ellipse key={petal} cx="0" cy="-66" rx="19" ry="42" transform={`rotate(${petal * 36})`} />)}<circle r="28" fill={ink(leaf)} /></>}
              {head === 'bud' && <path d="M0 30C-86 0 -70 -92 -44 -126L-18 -76L0 -138L18 -76L44 -126C70 -92 86 0 0 30z" />}
            </g>
          </g>
        );
      })}
    </>
  );
}

/** Woven bands, over and under. */
function weave(random: Random): ReactNode {
  const band = 100, across = Array.from({ length: 12 }, () => random.pick(['main', 'second', 'deep'] as const)), down = Array.from({ length: 9 }, () => random.pick(['pop', 'soft', 'main'] as const));
  return Array.from({ length: 108 }, (_, i) => {
    const column = i % 12, row = Math.floor(i / 12), isUpright = (column + row) % 2 === 0, x = column * band, y = row * band;
    return (
      <g key={i}>
        <rect x={x} y={y} width={band + 1} height={band + 1} fill={ink(isUpright ? across[column]! : down[row]!)} />
        <path d={isUpright ? `M${x + 26} ${y}v100M${x + 74} ${y}v100` : `M${x} ${y + 26}h100M${x} ${y + 74}h100`} stroke={ink('paper')} strokeWidth="5" opacity=".55" />
      </g>
    );
  });
}

/** Map lines around two peaks. */
function contours(random: Random): ReactNode {
  const peak = (x: number, y: number, color: string, key: string) => {
    const wobble = [random.between(0, 6), random.between(0, 6)] as const;
    return Array.from({ length: 13 }, (_, ring) => {
      const radius = 40 + ring * 46;
      const points = Array.from({ length: 120 }, (_, i) => {
        const angle = (i / 120) * Math.PI * 2, reach = radius * (1 + 0.17 * Math.sin(angle * 3 + wobble[0]) + 0.1 * Math.sin(angle * 5 + wobble[1]));
        return `${n(x + Math.cos(angle) * reach * 1.25)} ${n(y + Math.sin(angle) * reach)}`;
      });
      return { key: `${key}${ring}`, radius, path: `M${points.join('L')}z`, color, isFilled: ring === 0 || ring === 3 };
    });
  };
  const rings = [...peak(random.between(260, 430), random.between(300, 420), 'main', 'a'), ...peak(random.between(800, 980), random.between(480, 640), 'second', 'b')].sort((a, b) => b.radius - a.radius);
  return <><rect width={WIDTH} height={HEIGHT} fill={ink('deep')} />{rings.map(({ key, path, color, isFilled }) => <path key={key} d={path} fill={isFilled ? ink(color) : 'none'} stroke={ink(isFilled ? 'pop' : color)} strokeWidth="7" />)}</>;
}

/** Printed dots that swell into a shape. */
function dots(random: Random): ReactNode {
  const gap = 75, x = random.between(420, 780), y = random.between(330, 560), ring = random.between(190, 260);
  return (
    <>
      <rect width={WIDTH} height={HEIGHT} fill={ink('main')} />
      <circle cx={n(x)} cy={n(y)} r={n(ring * 1.5)} fill={ink('second')} />
      {Array.from({ length: 16 * 12 }, (_, i) => {
        const cx = (i % 16) * gap + 37, cy = Math.floor(i / 16) * gap + 37, away = Math.hypot(cx - x, cy - y);
        const radius = 7 + 28 * Math.max(0, Math.cos((away / ring) * 1.55)) ** 2 + (cy / HEIGHT) * 5;
        return <circle key={i} cx={cx} cy={cy} r={n(radius)} fill={ink(away < ring * 1.5 ? 'deep' : 'soft')} />;
      })}
    </>
  );
}

export const ARTS: Record<string, (random: Random) => ReactNode> = { cutouts, discs, tiles, hills, garden, weave, contours, dots };

export function Art({ kind, seed }: { kind: string; seed: string }) {
  return <div className="art"><svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} preserveAspectRatio="xMidYMid slice" aria-hidden="true">{ARTS[kind]!(randomFrom(seed))}</svg></div>;
}
