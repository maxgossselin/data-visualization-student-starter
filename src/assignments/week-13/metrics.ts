import { MAP_CLASSES, MAP_CLASS_BY_KEY, type ZoneReading } from '../week-08/assumptions';
import { SHARE_BINS } from '../week-11/shareScale';
import { offsetLabel } from '../week-12/bins';
import { NO_SHIFT_FILL, SHIFT_BINS, shiftFill } from '../week-12/shiftScale';
import {
  forHireShareAt,
  handoffAt,
  peopleAt,
  subwayShareAt,
  type LabSettings,
  type LabZone,
  type Metric,
} from './lab';

/**
 * The five questions the map can answer. Each one brings its own colour job:
 *
 * - who carries a zone turns on a half, so it is diverging (Week 11's validated
 *   blue/orange arms, grey for "about even");
 * - how many people, and Uber and Lyft's share of the cars, are magnitudes, so each
 *   is one hue light to dark. They needed hues of their own - blue, orange and green
 *   already mean the three modes - so the volume ramp is violet and the for-hire ramp
 *   is the for-hire green. Both were generated at the lightness of the project's
 *   validated blue steps and pass `validate_palette.js --ordinal` (light end 2.18:1
 *   and 2.16:1 on white);
 * - the handoff hour and the weekend shift are Weeks 8 and 12's scales, unchanged.
 *
 * Every spec says which of the reader's choices it uses, so a control that cannot
 * change the map can say so instead of silently doing nothing.
 */

export interface LegendItem {
  label: string;
  fill: string;
}

export interface MetricSpec {
  key: Metric;
  /** The menu's words, written to finish "Colour each zone by ...". */
  label: string;
  /** The table column's header. */
  column: string;
  usesHour: boolean;
  usesDay: boolean;
  legend: LegendItem[];
  /** Null when the zone has no reading; drawn hatched. */
  value: (zone: LabZone, settings: LabSettings) => number | null;
  fill: (zone: LabZone, settings: LabSettings) => string | null;
  text: (zone: LabZone, settings: LabSettings) => string;
}

export const percent = (v: number) => `${Math.round(v * 100)}%`;
export const count = (v: number) => Math.round(v).toLocaleString('en-US');

interface Bin {
  from: number;
  fill: string;
  label: string;
}

const binFill = (bins: Bin[], value: number) => {
  let fill = bins[0].fill;
  for (const bin of bins) if (value >= bin.from) fill = bin.fill;
  return fill;
};

const SHARE_LABELS = [
  'Cars carry 70%+',
  'Cars 60–70%',
  'Cars 55–60%',
  'About even',
  'Subway 55–60%',
  'Subway 60–70%',
  'Subway 70%+',
];
const SHARE: Bin[] = SHARE_BINS.map((bin, i) => ({ ...bin, label: SHARE_LABELS[i] }));

export const VOLUME_BINS: Bin[] = [
  { from: 0, fill: '#aba6ff', label: 'Under 250' },
  { from: 250, fill: '#8169ff', label: '250–500' },
  { from: 500, fill: '#6749df', label: '500–1,000' },
  { from: 1000, fill: '#5026be', label: '1,000–2,500' },
  { from: 2500, fill: '#390194', label: '2,500+' },
];

export const FOR_HIRE_BINS: Bin[] = [
  { from: 0, fill: '#44c690', label: 'Under 60%' },
  { from: 0.6, fill: '#059f6d', label: '60–80%' },
  { from: 0.8, fill: '#077f57', label: '80–90%' },
  { from: 0.9, fill: '#006040', label: '90–95%' },
  { from: 0.95, fill: '#02432c', label: '95%+' },
];

export function readingText(reading: ZoneReading) {
  if (reading.kind === 'subway-all-day') return 'never (subway all day)';
  if (reading.kind === 'cars-all-day') return 'never (cars all day)';
  if (reading.kind === 'no-data') return 'no trips';
  if (reading.handoffAtSeam) return 'after 03:00';
  return reading.handoffOffset === null ? '-' : offsetLabel(reading.handoffOffset);
}

export function shiftText(shift: number | null) {
  if (shift === null) return '-';
  const minutes = Math.round(shift * 60);
  if (Math.abs(minutes) < 15) return 'about the same';
  const size =
    Math.abs(minutes) >= 90
      ? `${(Math.abs(minutes) / 60).toFixed(1)} h`
      : `${Math.abs(minutes)} min`;
  return `${size} ${minutes < 0 ? 'earlier' : 'later'}`;
}

const QUIET = 'too few trips to read';

export const METRICS: MetricSpec[] = [
  {
    key: 'share',
    label: 'who carries it',
    column: 'Subway share',
    usesHour: true,
    usesDay: true,
    legend: SHARE,
    value: (z, s) => subwayShareAt(z, s.day, s.hour),
    fill: (z, s) => {
      const v = subwayShareAt(z, s.day, s.hour);
      return v === null ? null : binFill(SHARE, v);
    },
    text: (z, s) => {
      const v = subwayShareAt(z, s.day, s.hour);
      return v === null ? QUIET : `${percent(v)} subway`;
    },
  },
  {
    key: 'volume',
    label: 'how many people are moving',
    column: 'People that hour',
    usesHour: true,
    usesDay: true,
    legend: VOLUME_BINS,
    value: (z, s) => peopleAt(z, s.day, s.hour),
    fill: (z, s) => {
      const v = peopleAt(z, s.day, s.hour);
      return v === null ? null : binFill(VOLUME_BINS, v);
    },
    text: (z, s) => {
      const v = peopleAt(z, s.day, s.hour);
      return v === null ? QUIET : `${count(v)} people`;
    },
  },
  {
    key: 'forhire',
    label: 'Uber and Lyft’s share of the cars',
    column: 'Uber/Lyft share',
    usesHour: true,
    usesDay: true,
    legend: FOR_HIRE_BINS,
    value: (z, s) => forHireShareAt(z, s.day, s.hour),
    fill: (z, s) => {
      const v = forHireShareAt(z, s.day, s.hour);
      return v === null ? null : binFill(FOR_HIRE_BINS, v);
    },
    text: (z, s) => {
      const v = forHireShareAt(z, s.day, s.hour);
      return v === null ? QUIET : `${percent(v)} of car trips`;
    },
  },
  {
    key: 'handoff',
    label: 'when the cars take over',
    column: 'Handoff',
    usesHour: false,
    usesDay: true,
    legend: MAP_CLASSES.filter((c) => c.key !== 'too-quiet'),
    value: (z, s) => handoffAt(z, s.day),
    fill: (z, s) =>
      z.readable ? (MAP_CLASS_BY_KEY.get(z.readings[s.day].mapClass)?.fill ?? null) : null,
    text: (z, s) => (z.readable ? readingText(z.readings[s.day]) : QUIET),
  },
  {
    key: 'shift',
    label: 'what the weekend does to the handoff',
    column: 'Weekend shift',
    usesHour: false,
    usesDay: false,
    legend: [
      ...SHIFT_BINS,
      { label: 'Hands over on only one kind of day', fill: NO_SHIFT_FILL, from: 0 },
    ],
    value: (z) => z.shift,
    fill: (z) => (z.readable ? (z.shift === null ? NO_SHIFT_FILL : shiftFill(z.shift)) : null),
    text: (z) => (z.readable ? shiftText(z.shift) : QUIET),
  },
];

export const METRIC_BY_KEY = new Map(METRICS.map((spec) => [spec.key, spec]));
export const metricSpec = (key: Metric) => METRIC_BY_KEY.get(key) ?? METRICS[0];
