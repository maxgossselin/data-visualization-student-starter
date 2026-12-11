import { useMemo, useState, type MouseEvent } from 'react';
import { scaleLinear } from 'd3-scale';
import { curveMonotoneX, line } from 'd3-shape';
import { AXIS, GRIDLINE, INK_PRIMARY, MUTED, SURFACE } from '../week-04/palette';
import { DAY_START_HOUR, hourOffset, type HourCounts } from '../week-06/cube';
import type { ZoneReading } from '../week-08/assumptions';
import { clockLabel } from './lab';
import { percent } from './metrics';

const margin = { top: 14, right: 132, bottom: 28, left: 38 };
const LABEL_GAP = 12;
export const MAX_COMPARED = 8;
const LINE = '#898781';

export interface ComparedZone {
  id: number;
  name: string;
  reading: ZoneReading;
}

export interface CompareChartProps {
  zones: ComparedZone[];
  hour: number;
  onHour: (hour: number) => void;
  highlightedId: number | null;
  onHighlight: (id: number | null) => void;
  width: number;
  height: number;
}

type Point = { offset: number; share: number };

const sharesOf = (hours: HourCounts[]): Point[] =>
  hours
    .map((entry, offset) => ({ offset, share: entry.total > 0 ? entry.shares.subway : NaN }))
    .filter((p) => !Number.isNaN(p.share));

/**
 * Side by side: one line per zone, each its subway share through the day, against the
 * same half line. Lines are one neutral grey and every one is labelled at its end, so
 * identity never rests on a colour - eight zones would need eight hues, and the
 * project's palette spends its three on the modes. Pointing at a line, its label, or
 * the zone's row lifts it to ink.
 */
export function CompareChart({
  zones,
  hour,
  onHour,
  highlightedId,
  onHighlight,
  width,
  height,
}: CompareChartProps) {
  const [hover, setHover] = useState<number | null>(null);
  const innerWidth = Math.max(width - margin.left - margin.right, 10);
  const innerHeight = Math.max(height - margin.top - margin.bottom, 10);
  const x = useMemo(() => scaleLinear().domain([0, 23]).range([0, innerWidth]), [innerWidth]);
  const y = useMemo(() => scaleLinear().domain([0, 1]).range([innerHeight, 0]), [innerHeight]);

  const lines = useMemo(() => {
    const shape = line<Point>()
      .x((p) => x(p.offset))
      .y((p) => y(p.share))
      .curve(curveMonotoneX);
    return zones.map((zone) => {
      const points = sharesOf(zone.reading.hours);
      return { ...zone, d: shape(points) ?? '', last: points[points.length - 1] ?? null };
    });
  }, [zones, x, y]);

  // End labels, nudged apart so none overlaps the one above it.
  const labels = useMemo(() => {
    const placed = lines
      .filter((l) => l.last)
      .map((l) => ({ id: l.id, name: l.name, y: y(l.last!.share) }))
      .sort((a, b) => a.y - b.y);
    for (let i = 1; i < placed.length; i += 1) {
      placed[i].y = Math.max(placed[i].y, placed[i - 1].y + LABEL_GAP);
    }
    return placed;
  }, [lines, y]);

  const current = hourOffset(hour);
  const shown = hover ?? current;
  const offsetFromPointer = (event: MouseEvent<SVGRectElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    return Math.min(23, Math.max(0, Math.round(x.invert(event.clientX - box.left))));
  };
  const readout = zones
    .map((zone) => ({ zone, entry: zone.reading.hours[shown] }))
    .filter(({ entry }) => entry.total > 0)
    .sort((a, b) => b.entry.shares.subway - a.entry.shares.subway);

  // The highlighted line is drawn last, so it is never under another.
  const ordered = [...lines].sort(
    (a, b) => Number(a.id === highlightedId) - Number(b.id === highlightedId),
  );

  return (
    <div>
      <svg
        width={width}
        height={height}
        role="img"
        aria-label="Subway share of people through the day, one line per selected zone"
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
          <line
            x2={innerWidth}
            y1={y(0.5)}
            y2={y(0.5)}
            stroke={INK_PRIMARY}
            strokeDasharray="4 3"
            strokeOpacity={0.6}
          />
          <line
            x1={x(current)}
            x2={x(current)}
            y2={innerHeight}
            stroke={INK_PRIMARY}
            strokeWidth={1.5}
          />
          {ordered.map((l) => {
            const lit = l.id === highlightedId;
            return (
              <g key={l.id}>
                <path d={l.d} fill="none" stroke={SURFACE} strokeWidth={lit ? 5 : 3.5} />
                <path
                  d={l.d}
                  fill="none"
                  stroke={lit ? INK_PRIMARY : LINE}
                  strokeWidth={lit ? 2.5 : 1.5}
                  strokeOpacity={highlightedId === null || lit ? 1 : 0.45}
                />
              </g>
            );
          })}
          {labels.map((label) => (
            <text
              key={label.id}
              x={innerWidth + 6}
              y={label.y}
              dy="0.32em"
              fontSize={11}
              fontWeight={label.id === highlightedId ? 600 : 400}
              fill={label.id === highlightedId ? INK_PRIMARY : '#52514e'}
              className="cursor-default"
              onMouseEnter={() => onHighlight(label.id)}
              onMouseLeave={() => onHighlight(null)}
            >
              {label.name.length > 20 ? `${label.name.slice(0, 19)}…` : label.name}
            </text>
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
      <div className="mt-1 text-xs text-gray-600 tabular-nums">
        <span className="font-semibold text-gray-900">
          {clockLabel((DAY_START_HOUR + shown) % 24)}
        </span>{' '}
        subway share:{' '}
        {readout.map(({ zone, entry }, i) => (
          <span
            key={zone.id}
            onMouseEnter={() => onHighlight(zone.id)}
            onMouseLeave={() => onHighlight(null)}
            className={zone.id === highlightedId ? 'font-semibold text-gray-900' : ''}
          >
            {i > 0 && ' · '}
            {zone.name} {percent(entry.shares.subway)}
          </span>
        ))}
      </div>
    </div>
  );
}
