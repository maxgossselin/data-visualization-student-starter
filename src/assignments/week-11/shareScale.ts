/**
 * The night map's colour: who carries a zone at this moment.
 *
 * The quantity is the subway's share of people, and its meaning turns on one value -
 * a half, where the handoff happens - so it is diverging: blue where the subway
 * carries more of the zone, orange where the cars do, and the palette's neutral grey
 * for "about even". Blue and orange rather than the reference pair's blue and red,
 * because orange has meant "the cars" in this project since Week 6's taxi band and
 * Week 8's "cars all day".
 *
 * Each arm is three steps at matched OKLCH lightness (0.764, 0.575, 0.433), so a
 * zone 70% one way reads exactly as strongly as a zone 70% the other. The blue steps
 * are 250/450/600 of the validated sequential ramp; the orange steps were generated at
 * the hue of the project's taxi orange to those same lightnesses. Both arms pass the
 * palette checker's ordinal checks (`validate_palette.js --ordinal`): monotone
 * lightness, adjacent gaps of at least 0.06, and a light end above 2:1 on the surface.
 */

export interface ShareBin {
  /** Inclusive lower bound of the subway share. */
  from: number;
  fill: string;
}

/*
 * Round thresholds on one axis - the subway's share - so the legend can be a single
 * bar with ticks rather than two lists of percentages that read the same on both
 * sides. "About even" is 45-55%, five points either side of the handoff: the
 * occupancy setting alone moves a zone sitting at exactly a half to 43% (1.00 to 1.31
 * people per car trip), so a reading inside that band is closer than the method can
 * call.
 */
export const SHARE_BINS: ShareBin[] = [
  { from: 0, fill: '#892e01' },
  { from: 0.3, fill: '#c94908' },
  { from: 0.4, fill: '#ff9067' },
  { from: 0.45, fill: '#f0efec' },
  { from: 0.55, fill: '#86b6ef' },
  { from: 0.6, fill: '#2a78d6' },
  { from: 0.7, fill: '#184f95' },
];

export const SHARE_TICKS = SHARE_BINS.slice(1).map((bin) => bin.from);

export function shareFill(share: number) {
  let fill = SHARE_BINS[0].fill;
  for (const bin of SHARE_BINS) if (share >= bin.from) fill = bin.fill;
  return fill;
}

/**
 * Zones too quiet to read. The diverging scale already spends the neutral grey on
 * "about even", so "no reading" takes the other channel the palette reserves for
 * this: texture. A hatched zone is visibly a different kind of thing from a grey one.
 */
export const QUIET_PATTERN_ID = 'story-quiet-hatch';
export const QUIET_FILL = `url(#${QUIET_PATTERN_ID})`;
