import { bin, max, range } from 'd3-array';
import { formatHour, type DayType } from '../week-06/cube';
import { handoffValue, type ZoneRecord } from './model';

/** Half-hour bins along the 04:00 day. */
export const binHours = 0.5;

/** "22:00" for a position on the 04:00 day. */
export const offsetLabel = (offset: number) => formatHour((offset + 4) % 24);

/** The tallest bar a histogram of this day can draw, so both can share one y scale. */
export function maxBinCount(records: ZoneRecord[], day: DayType) {
  const offsets = records
    .map((record) => handoffValue(record, day))
    .filter((offset): offset is number => offset !== null);
  const bins = bin<number, number>()
    .domain([0, 24])
    .thresholds(range(0, 24, binHours))(offsets);
  return max(bins, (b) => b.length) ?? 1;
}
