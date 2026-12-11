import { useMemo, type PointerEvent } from 'react';
import { scaleBand, scaleLinear } from 'd3-scale';
import { DAY_START_HOUR, hourOffset } from '../week-06/cube';
import { AXIS, INK_PRIMARY, INK_SECONDARY, MUTED } from '../week-04/palette';
import { clockLabel } from './lab';

const HEIGHT = 74;
const margin = { top: 16, right: 4, bottom: 18, left: 4 };
const CARS = '#eb6834';
const CARS_DARK = '#c94908';

export interface TimeScrubberProps {
  /** Zones the cars carry, hour by hour, from 04:00. */
  series: { hour: number; count: number }[];
  total: number;
  hour: number;
  onHour: (hour: number) => void;
  playing: boolean;
  onTogglePlay: () => void;
  /** The current question covers the whole night, so the clock changes nothing. */
  inactive: boolean;
  width: number;
}

/**
 * The clock, drawn as a chart rather than a bare slider: each hour's bar is how many
 * busy zones the cars carry then, so the night's shape is visible before the reader
 * moves anything - and the place to scrub to is the place the bars grow. Drag or click
 * anywhere on it; the arrow keys step an hour; the play button runs the day.
 *
 * A real range input underneath carries the keyboard and screen-reader behaviour; the
 * drawing on top answers the pointer.
 */
export function TimeScrubber({
  series,
  total,
  hour,
  onHour,
  playing,
  onTogglePlay,
  inactive,
  width,
}: TimeScrubberProps) {
  const plotWidth = Math.max(width - 44 - margin.left - margin.right, 50);
  const innerHeight = HEIGHT - margin.top - margin.bottom;

  const x = useMemo(
    () =>
      scaleBand<number>()
        .domain(series.map((_, i) => i))
        .range([0, plotWidth])
        .paddingInner(0.18),
    [series, plotWidth],
  );
  const y = useMemo(
    () =>
      scaleLinear()
        .domain([0, Math.max(total, 1)])
        .range([innerHeight, 0]),
    [total, innerHeight],
  );

  const current = hourOffset(hour);
  const currentCount = series[current]?.count ?? 0;

  const fromPointer = (event: PointerEvent<SVGRectElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const offset = Math.floor(((event.clientX - box.left) / box.width) * 24);
    const clamped = Math.min(23, Math.max(0, offset));
    const next = (DAY_START_HOUR + clamped) % 24;
    if (next !== hour) onHour(next);
  };

  return (
    <div className={`flex items-center gap-2 ${inactive ? 'opacity-50' : ''}`}>
      <button
        type="button"
        onClick={onTogglePlay}
        aria-label={playing ? 'Pause the clock' : 'Play through the day'}
        title={playing ? 'Pause (space)' : 'Play (space)'}
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gray-900 text-white hover:bg-gray-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gray-900"
      >
        {playing ? (
          <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
            <rect x="1" y="1" width="3.5" height="10" rx="1" fill="currentColor" />
            <rect x="7.5" y="1" width="3.5" height="10" rx="1" fill="currentColor" />
          </svg>
        ) : (
          <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
            <path d="M2.5 1.2 L10.5 6 L2.5 10.8 Z" fill="currentColor" />
          </svg>
        )}
      </button>
      <div className="relative rounded-md focus-within:ring-2 focus-within:ring-gray-900">
        <label className="sr-only" htmlFor="lab-hour">
          Hour of the day
        </label>
        <input
          id="lab-hour"
          type="range"
          min={0}
          max={23}
          step={1}
          value={current}
          aria-valuetext={`${clockLabel(hour)}: cars carry ${currentCount} of ${total} busy zones`}
          onChange={(event) => onHour((DAY_START_HOUR + Number(event.target.value)) % 24)}
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          style={{ pointerEvents: 'none' }}
        />
        <svg width={plotWidth + margin.left + margin.right} height={HEIGHT} aria-hidden="true">
          <g transform={`translate(${margin.left},${margin.top})`}>
            <line x1={0} x2={plotWidth} y1={innerHeight} y2={innerHeight} stroke={AXIS} />
            {series.map((entry, i) => {
              const barHeight = innerHeight - y(entry.count);
              const isCurrent = i === current;
              return (
                <rect
                  key={entry.hour}
                  x={x(i)}
                  y={y(entry.count)}
                  width={x.bandwidth()}
                  height={Math.max(barHeight, entry.count > 0 ? 1 : 0)}
                  rx={Math.min(2, x.bandwidth() / 2)}
                  fill={isCurrent ? CARS_DARK : CARS}
                  opacity={isCurrent ? 1 : 0.45}
                />
              );
            })}
            {/* The current hour: a rule through the plot and its reading above. */}
            <line
              x1={(x(current) ?? 0) + x.bandwidth() / 2}
              x2={(x(current) ?? 0) + x.bandwidth() / 2}
              y1={-4}
              y2={innerHeight}
              stroke={INK_PRIMARY}
              strokeWidth={1.5}
            />
            <text
              x={(x(current) ?? 0) + x.bandwidth() / 2}
              y={-6}
              textAnchor={current < 3 ? 'start' : current > 20 ? 'end' : 'middle'}
              fontSize={11}
              fontWeight={600}
              fill={INK_PRIMARY}
            >
              {clockLabel(hour)} · {currentCount}
            </text>
            {series.map((entry, i) =>
              i % 3 === 0 ? (
                <text
                  key={`tick-${entry.hour}`}
                  x={(x(i) ?? 0) + x.bandwidth() / 2}
                  y={innerHeight + 13}
                  textAnchor="middle"
                  fontSize={10}
                  fill={i === current ? INK_SECONDARY : MUTED}
                >
                  {String(entry.hour).padStart(2, '0')}
                </text>
              ) : null,
            )}
            <rect
              width={plotWidth}
              height={innerHeight + margin.bottom}
              fill="transparent"
              className="cursor-ew-resize"
              onPointerDown={(event) => {
                event.currentTarget.setPointerCapture(event.pointerId);
                fromPointer(event);
              }}
              onPointerMove={(event) => {
                if (event.currentTarget.hasPointerCapture(event.pointerId)) fromPointer(event);
              }}
            />
          </g>
        </svg>
      </div>
    </div>
  );
}
