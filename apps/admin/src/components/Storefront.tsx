/**
 * The board's store-front thumbnail: flat geometry with the awning in one of six colourways.
 * Decorative only (the API has no store colours), so the colourway is seeded by the store id.
 * ponytail: the colourway hexes are illustration paint copied from the board, not UI tokens.
 */
const AWNINGS: [string, string][] = [
  ['#C64922', '#FFF4EA'],
  ['#00685A', '#EFF6F2'],
  ['#C64922', '#FCD28A'],
  ['#13261F', '#F0DDB5'],
  ['#00685A', '#FCD28A'],
  ['#8D6414', '#FFF4EA'],
];

/** The plain awning on maps: kraft paper and cream. */
const KRAFT: [string, string] = ['#B98C5A', '#FFF4EA'];

export type StoreState = 'full' | 'off' | 'low';

const SAYS: Record<StoreState, string> = {
  full: ', near full',
  off: ', not listed',
  low: ', low on credits',
};

const CRATES = [
  [13, 31],
  [19.6, 31],
  [26.2, 31],
  [13, 24.6],
  [19.6, 24.6],
  [16.3, 18.2],
];

/** `state` paints what the store is going through: crates fill the window when it's near full, the shutter is down with a Sarado sign when it isn't listed, and an empty load battery sits in the window when credits run low. */
export function Storefront({
  seed,
  width = 40,
  label,
  state,
  plain,
}: {
  seed: number;
  width?: number;
  label?: string;
  state?: StoreState;
  /** One kraft awning for every store, so colour around it means status only (the barangay map). */
  plain?: boolean;
}) {
  const [a, b] = plain ? KRAFT : AWNINGS[Math.abs(seed) % AWNINGS.length]!;
  const id = `aw-${seed}-${width}-${state ?? ''}${plain ? '-k' : ''}`;
  return (
    <svg
      className="sf"
      viewBox="0 0 64 50"
      width={width}
      height={Math.round(width * 0.78)}
      role={label ? 'img' : undefined}
      aria-label={
        label
          ? `${label}, store front illustration${state ? SAYS[state] : ''}`
          : undefined
      }
      aria-hidden={label ? undefined : true}
    >
      <defs>
        <pattern id={id} width="8" height="10" patternUnits="userSpaceOnUse">
          <rect width="4" height="10" fill={a} />
          <rect x="4" width="4" height="10" fill={b} />
        </pattern>
      </defs>
      <rect
        x="6"
        y="14"
        width="52"
        height="34"
        rx="2"
        fill="#FFFDF7"
        stroke="#E8E2D8"
      />
      <rect x="4" y="4" width="56" height="10" fill={`url(#${id})`} />
      {[0, 1, 2, 3, 4, 5, 6].map((k) => (
        <circle key={k} cx={8 + k * 8} cy="14" r="4" fill={k % 2 ? b : a} />
      ))}
      <rect x="12" y="24" width="20" height="14" rx="1.5" fill="#DCEBE4" />
      <g fill={a} opacity=".85">
        <rect x="14" y="25" width="2.5" height="10" />
        <rect x="18.5" y="25" width="2.5" height="8" />
        <rect x="23" y="25" width="2.5" height="11" />
        <rect x="27.5" y="25" width="2.5" height="9" />
      </g>
      <rect x="38" y="24" width="14" height="24" rx="1.5" fill="#9C8457" />
      <circle cx="49" cy="37" r="1.2" fill="#FFFDF7" />
      <rect x="6" y="46" width="52" height="2" fill="#E8E2D8" />
      {state === 'full' &&
        CRATES.map(([x, y]) => (
          <rect
            key={`${x}-${y}`}
            x={x}
            y={y}
            width="6.2"
            height="6"
            rx=".6"
            fill="#D9B77E"
            stroke="#9C8457"
            strokeWidth=".6"
          />
        ))}
      {state === 'off' && (
        <>
          <rect x="8" y="16" width="48" height="31" fill="#CFC7BB" />
          {[19, 22.5, 26, 29.5, 33, 36.5, 40, 43.5].map((y) => (
            <rect key={y} x="8" y={y} width="48" height=".8" fill="#AFA597" />
          ))}
          <rect x="19" y="26" width="26" height="10" rx="1.5" fill="#B3261E" />
          {width < 56 ? (
            <rect
              x="23"
              y="29.8"
              width="18"
              height="2.4"
              rx="1.2"
              fill="#fff"
            />
          ) : (
            <text
              x="32"
              y="33"
              fontSize="5.8"
              fontWeight="800"
              textAnchor="middle"
              fill="#fff"
              letterSpacing=".3"
            >
              SARADO
            </text>
          )}
        </>
      )}
      {state === 'low' && (
        <>
          <rect
            x="12"
            y="24"
            width="20"
            height="14"
            rx="1.5"
            fill="#FFF4DE"
            stroke="#B86A00"
          />
          <rect
            x="15.4"
            y="27.4"
            width="11"
            height="7.2"
            rx="1.3"
            fill="none"
            stroke="#6B4200"
            strokeWidth="1.7"
          />
          <rect
            x="26.6"
            y="29.5"
            width="1.9"
            height="3"
            rx=".5"
            fill="#6B4200"
          />
          <rect x="17" y="29" width="2.2" height="4" rx=".4" fill="#C2410C" />
        </>
      )}
    </svg>
  );
}
