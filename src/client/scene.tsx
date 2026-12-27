const TENTS = [40, 232, 440, 640];
const LIGHTS = [[40, 317], [110, 334], [185, 341], [262, 336], [340, 325], [418, 310], [500, 303], [580, 303], [660, 308], [740, 313]] as const;

export function Scene() {
  return (
    <svg className="scene" viewBox="0 0 800 420" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <circle className="orb" cx="655" cy="92" r="34" />
      <path className="far" d="M0 290 L90 215 L170 262 L280 170 L390 262 L470 205 L590 282 L690 200 L800 270 V420 H0Z" />
      <path className="town" d="M0 340V300h40v-26l22-22 22 22v32h46v-46h16v-26l10-20 10 20v26h16v40h60v-22l26-24 26 24v32h70v-46h34v-40l14-34 14 34v40h34v52h70v-30l24-22 24 22v26h50v-42h30v-24l12-20 12 20v24h26v40h50v-20l26-20 26 20v40H800V420H0Z" />
      <g className="tents">{TENTS.map(x => <path key={x} d={`M${x} 392l54-54 54 54v28H${x}z`} />)}</g>
      <g className="glow">{TENTS.map(x => <path key={x} d={`M${x + 42} 420v-26l12-14 12 14v26z`} />)}</g>
      <path className="string" d="M0 300Q200 372 400 312T800 318" />
      <g className="glow">{LIGHTS.map(([x, y]) => <circle key={x} cx={x} cy={y} r="5.5" />)}</g>
    </svg>
  );
}
