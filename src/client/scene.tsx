const LIGHT_HEIGHTS = [297, 314, 321, 316, 305, 290, 283, 283, 288, 293];

/** The market behind the header. The header's scene colors it for day or night. */
export function Scene() {
  return (
    <svg className="scene" viewBox="0 0 860 400" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <circle className="orb" cx="786" cy="64" r="32" />
      <path className="far" d="M0 270 L95 195 L180 242 L300 150 L420 242 L505 185 L635 262 L740 180 L860 250 V400 H0Z" />
      <path className="town" d="M0 320V280h42v-26l24-22 24 22v32h50v-46h17v-26l11-20 11 20v26h17v40h65v-22l28-24 28 24v32h75v-46h36v-40l16-36 16 36v40h36v52h76v-30l26-22 26 22v26h54v-42h32v-24l13-20 13 20v24h28v40h54v-20l28-20 28 20v40H860V400H0Z" />
      <path className="tents" d="M40 372l58-56 58 56v28H40zM250 372l58-56 58 56v28H250zM474 372l58-56 58 56v28H474zM688 372l58-56 58 56v28H688z" />
      <path className="glow" d="M85 400v-26l13-15 13 15v26zM295 400v-26l13-15 13 15v26zM519 400v-26l13-15 13 15v26zM733 400v-26l13-15 13 15v26z" />
      <path className="string" d="M0 280Q215 352 430 292T860 298" />
      {[43, 118, 199, 282, 366, 449, 538, 624, 710, 796].map((x, i) => <circle key={x} className="glow" cx={x} cy={LIGHT_HEIGHTS[i]} r="6" />)}
    </svg>
  );
}
