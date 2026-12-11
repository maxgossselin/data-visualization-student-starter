import { useMemo, useState, type MouseEvent } from 'react';
import { scaleLinear } from 'd3-scale';
import { area, curveMonotoneX, line } from 'd3-shape';
import { AXIS, GRIDLINE, INK_PRIMARY, INK_SECONDARY, MUTED, SURFACE } from '../week-04/palette';
import { DAY_START_HOUR, formatHour, hourOffset } from '../week-06/cube';
import { MODE_KEYS, MODE_SERIES } from '../week-06/modes';
import { lowerOf, stackHours, type StackPoint } from '../week-06/stack';
import type { ZoneReading } from '../week-08/assumptions';
import { clockLabel, crossoversOf } from './lab';
import { count, percent } from './metrics';

const margin = { top: 22, right: 12, bottom: 28, left: 38 };

export interface DayChartProps {
  reading: ZoneReading;
  /** The other kind of day's subway share, drawn as a dashed line for comparison. */
  compare: ZoneReading | null;
  compareLabel: string;
  hour: number;
  onHour: (hour: number) => void;
  width: number;
  height: number;
}

/**
 * Week 6's chart, rebuilt for a place the reader has made: the summed day as a 100%
 * stack, subway against the baseline, so its edge crossing the half line is the
 * handoff. Two additions. The other kind of day's subway edge can be laid over it, so
 * "what does the weekend do here?" is answered on one axis. And the chart is a second
 * clock: clicking it sets the map's hour, so a reader who sees something at 22:00 here
 * can see where it is happening.
 */
export function DayChart({
  reading,
  compare,
  compareLabel,
  hour,
  onHour,
  width,
  height,
}: DayChartProps) {
  const [hover, setHover] = useState<number | null>(null);
  const innerWidth = Math.max(width - margin.left - margin.right, 10);
  const innerHeight = Math.max(height - margin.top - margin.bottom, 10);

  const x = useMemo(() => scaleLinear().domain([0, 23]).range([0, innerWidth]), [innerWidth]);
  const y = useMemo(() => scaleLinear().domain([0, 1]).range([innerHeight, 0]), [innerHeight]);

  const points = useMemo(
    () => stackHours(reading.hours).filter((p) => p.entry.total > 0),
    [reading],
  );
  const bands = useMemo(
    () =>
      MODE_SERIES.map((series) => ({
        series,
        d:
          area<StackPoint>()
            .x((p) => x(p.offset))
            .y0((p) => y(lowerOf(p, series.key)))
            .y1((p) => y(p.upper[series.key]))
            .curve(curveMonotoneX)(points) ?? '',
      })),
    [points, x, y],
  );
  const edge = useMemo(
    () =>
      line<StackPoint>()
        .x((p) => x(p.offset))
        .y((p) => y(p.upper.subway))
        .curve(curveMonotoneX)(points) ?? '',
    [points, x, y],
  );
  const compareEdge = useMemo(() => {
    if (!compare) return null;
    const live = stackHours(compare.hours).filter((p) => p.entry.total > 0);
    return (
      line<StackPoint>()
        .x((p) => x(p.offset))
        .y((p) => y(p.upper.subway))
        .curve(curveMonotoneX)(live) ?? null
    );
  }, [compare, x, y]);

  const { handoff, handback } = useMemo(() => crossoversOf(reading), [reading]);
  const markers = [
    handback && { at: handback, label: `subway back ${formatHour(handback.at)}` },
    handoff && { at: handoff, label: `cars take over ${formatHour(handoff.at)}` },
  ].filter((m): m is NonNullable<typeof m> => Boolean(m));

  const offsetFromPointer = (event: MouseEvent<SVGRectElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    return Math.min(23, Math.max(0, Math.round(x.invert(event.clientX - box.left))));
  };

  const current = hourOffset(hour);
  const shown = hover ?? current;
  const entry = reading.hours[shown];
  const compareEntry = compare?.hours[shown];

  return (
    <div className="relative">
      <svg
        width={width}
        height={height}
        role="img"
        aria-label="The place's day: each mode's share of the people moving, hour by hour"
      >
        <g transform={`translate(${margin.left},${margin.top})`}>
          {[0, 0.25, 0.5, 0.75, 1].map((tick) => (
            <g key={tick} transform={`translate(0,${y(tick)})`}>
              <line x2={innerWidth} stroke={tick === 0 ? AXIS : GRIDLINE} />
              <text x={-6} dy="0.32em" textAnchor="end" fontSize={10} fill={MUTED}>
                {percent(tick)}
              </text>
            </g>
          ))}
          {bands.map(({ series, d }) => (
            <path key={series.key} d={d} fill={series.fill} stroke={SURFACE} strokeWidth={1} />
          ))}
          <path d={edge} fill="none" stroke={SURFACE} strokeWidth={1.5} />
          <line
            x2={innerWidth}
            y1={y(0.5)}
            y2={y(0.5)}
            stroke={INK_PRIMARY}
            strokeDasharray="4 3"
            strokeOpacity={0.6}
          />
          {compareEdge && (
            <>
              <path d={compareEdge} fill="none" stroke={SURFACE} strokeWidth={4} />
              <path
                d={compareEdge}
                fill="none"
                stroke={INK_PRIMARY}
                strokeWidth={2}
                strokeDasharray="5 3"
              />
            </>
          )}
          {/* The map's hour, and the hovered one. */}
          <line
            x1={x(current)}
            x2={x(current)}
            y1={-6}
            y2={innerHeight}
            stroke={INK_PRIMARY}
            strokeWidth={1.5}
          />
          {hover !== null && hover !== current && (
            <line
              x1={x(hover)}
              x2={x(hover)}
              y2={innerHeight}
              stroke={INK_PRIMARY}
              strokeOpacity={0.4}
            />
          )}
          {markers.map(({ at, label }, i) => (
            <g key={label} transform={`translate(${x(at.offset)},${y(0.5)})`}>
              <circle r={4} fill={INK_PRIMARY} stroke={SURFACE} strokeWidth={2} />
              <text
                y={i === 0 ? -9 : 16}
                textAnchor={at.offset < 4 ? 'start' : at.offset > 19 ? 'end' : 'middle'}
                fontSize={11}
                fontWeight={600}
                fill={INK_PRIMARY}
                stroke={SURFACE}
                strokeWidth={3}
                paintOrder="stroke"
              >
                {label}
              </text>
            </g>
          ))}
          {Array.from({ length: 8 }, (_, i) => i * 3).map((offset) => (
            <text
              key={offset}
              x={x(offset)}
              y={innerHeight + 16}
              textAnchor="middle"
              fontSize={10}
              fill={MUTED}
            >
              {String((DAY_START_HOUR + offset) % 24).padStart(2, '0')}
            </text>
          ))}
          <rect
            width={innerWidth}
            height={innerHeight}
            fill="transparent"
            className="cursor-crosshair"
            onPointerMove={(event) => setHover(offsetFromPointer(event))}
            onPointerLeave={() => setHover(null)}
            onClick={(event) => onHour((DAY_START_HOUR + offsetFromPointer(event)) % 24)}
          />
        </g>
      </svg>
      {/* The reading for the hovered hour (or the map's hour), always in the same place. */}
      <div className="mt-1 flex flex-wrap items-baseline gap-x-4 gap-y-1 text-xs text-gray-600 tabular-nums">
        <span className="font-semibold text-gray-900">
          {clockLabel((DAY_START_HOUR + shown) % 24)}
        </span>
        {MODE_KEYS.map((mode) => {
          const series = MODE_SERIES.find((s) => s.key === mode)!;
          return (
            <span key={mode} className="flex items-center gap-1">
              <span
                aria-hidden="true"
                className="inline-block h-2 w-2 rounded-full"
                style={{ backgroundColor: series.fill }}
              />
              {series.label} {count(entry.counts[mode])} ({percent(entry.shares[mode])})
            </span>
          );
        })}
        {compareEntry && compareEntry.total > 0 && (
          <span style={{ color: INK_SECONDARY }}>
            {compareLabel}: subway {percent(compareEntry.shares.subway)}
          </span>
        )}
        <span className="text-gray-400">
          {hover === null
            ? 'Click the chart to set the map’s hour'
            : 'Click to show this hour on the map'}
        </span>
      </div>
    </div>
  );
}
