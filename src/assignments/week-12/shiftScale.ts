import { MAP_CLASS_BY_KEY } from '../week-08/assumptions';
import type { ZoneRecord } from './model';

/**
 * Colouring the map. Two of the three modes are Week 8's handoff-hour classes, read
 * for one kind of day. The third is new: the weekend shift, which is diverging about
 * zero - the cars arriving earlier at weekends on one side, later on the other.
 *
 * It reuses Week 11's validated diverging steps and their meaning: orange is the cars
 * gaining (the handoff comes earlier), blue the subway holding on (it comes later),
 * the palette's neutral grey "within a quarter hour either way". Each arm passes the
 * palette checker's ordinal tests, and the two arms are matched in lightness.
 */

export type ColourMode = 'weekday' | 'weekend' | 'shift';

export const COLOUR_MODES: { mode: ColourMode; label: string }[] = [
  { mode: 'weekday', label: 'Weekday handoff' },
  { mode: 'weekend', label: 'Weekend handoff' },
  { mode: 'shift', label: 'Weekend shift' },
];

export interface ShiftBin {
  /** Inclusive lower bound, in hours. */
  from: number;
  label: string;
  fill: string;
}

export const SHIFT_BINS: ShiftBin[] = [
  { from: -Infinity, label: '1½ h+ earlier', fill: '#892e01' },
  { from: -1.5, label: '¾–1½ h earlier', fill: '#c94908' },
  { from: -0.75, label: '¼–¾ h earlier', fill: '#ff9067' },
  { from: -0.25, label: 'Within ¼ h', fill: '#f0efec' },
  { from: 0.25, label: '¼–¾ h later', fill: '#86b6ef' },
  { from: 0.75, label: '¾–1½ h later', fill: '#2a78d6' },
  { from: 1.5, label: '1½ h+ later', fill: '#184f95' },
];

/** Zones that hand over on only one kind of day (or neither) have no shift to show. */
export const NO_SHIFT_FILL = '#ffffff';

export function shiftFill(shift: number) {
  let fill = SHIFT_BINS[0].fill;
  for (const bin of SHIFT_BINS) if (shift >= bin.from) fill = bin.fill;
  return fill;
}

export function recordFill(record: ZoneRecord, mode: ColourMode) {
  if (mode === 'shift') return record.shift === null ? NO_SHIFT_FILL : shiftFill(record.shift);
  return MAP_CLASS_BY_KEY.get(record[mode].mapClass)?.fill ?? NO_SHIFT_FILL;
}
