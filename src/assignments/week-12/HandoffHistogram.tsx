import { useEffect, useMemo, useRef } from 'react';
import { bin, range } from 'd3-array';
import { axisBottom, axisLeft } from 'd3-axis';
import { scaleLinear } from 'd3-scale';
import { select } from 'd3-selection';
import { AXIS, GRIDLINE, INK_SECONDARY, MUTED } from '../week-04/palette';
import type { DayType } from '../week-06/cube';
import { binHours, offsetLabel } from './bins';
import { handoffValue, type Window, type ZoneRecord } from './model';
import { renderBars, type HandoffBin } from './renderBars';
import { renderTimeBrush } from './renderTimeBrush';

const margin = { top: 8, right: 12, bottom: 30, left: 34 };
const binGap = 1;
const xAxisTickHours = 3;
const yAxisTicks = 3;
// The subway's blue: these are handoffs, the moment the subway lets go.
const FOREGROUND = '#256abf';
const BACKGROUND = GRIDLINE;

export interface HandoffHistogramProps {
  day: DayType;
  /** Every busy zone: the faded background distribution. */
  data: ZoneRecord[];
  /** The zones passing the other views' filters: the bars in front. */
  filteredData: ZoneRecord[];
  /** Shared across both histograms, so their bars can be compared by height. */
  maxCount: number;
  window: Window | null;
  /** Bumped when this window is cleared elsewhere, so the live brush is rebuilt empty. */
  windowEpoch: number;
  onWindow: (window: Window | null) => void;
  width: number;
  height: number;
}

export function HandoffHistogram({
  day,
  data,
  filteredData,
  maxCount,
  window,
  windowEpoch,
  onWindow,
  width,
  height,
}: HandoffHistogramProps) {
  const backgroundRef = useRef<SVGGElement>(null);
  const foregroundRef = useRef<SVGGElement>(null);
  const xAxisRef = useRef<SVGGElement>(null);
  const yAxisRef = useRef<SVGGElement>(null);
  const brushRef = useRef<SVGGElement>(null);

  const innerWidth = Math.max(width - margin.left - margin.right, 10);
  const innerHeight = Math.max(height - margin.top - margin.bottom, 10);

  // The whole 04:00 day, not just the evening: the zones that lose the subway at
  // dawn are part of the answer, and cropping the axis would hide them.
  const binsOf = useMemo(() => {
    const binner = bin<number, number>()
      .domain([0, 24])
      .thresholds(range(0, 24, binHours));
    const binValue = (record: ZoneRecord) => handoffValue(record, day);
    return (records: ZoneRecord[]) =>
      binner(records.map(binValue).filter((offset): offset is number => offset !== null));
  }, [day]);

  const bins = useMemo(() => binsOf(data), [binsOf, data]);
  const filteredBins = useMemo(() => binsOf(filteredData), [binsOf, filteredData]);

  const xScale = useMemo(() => scaleLinear().domain([0, 24]).range([0, innerWidth]), [innerWidth]);
  const yScale = useMemo(
    () => scaleLinear().domain([0, maxCount]).nice().range([innerHeight, 0]),
    [maxCount, innerHeight],
  );

  useEffect(() => {
    if (!backgroundRef.current || !foregroundRef.current) return;
    renderBars(select(backgroundRef.current), {
      bins,
      xScale,
      yScale,
      binGap,
      fill: BACKGROUND,
      className: 'bin',
    })
      // The background bars are the keyboard's way in: each is a button that sets
      // the window to its half hour, so a window can be chosen without a pointer.
      .attr('tabindex', 0)
      .attr('role', 'button')
      .attr(
        'aria-label',
        (b: HandoffBin) =>
          `${b.length} zones hand over between ${offsetLabel(b.x0 ?? 0)} and ${offsetLabel(b.x1 ?? 0)}. Press Enter to filter to this half hour.`,
      )
      .on('keydown', (event: KeyboardEvent, b: HandoffBin) => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        const next: Window = [b.x0 ?? 0, b.x1 ?? 0];
        onWindow(window && window[0] === next[0] && window[1] === next[1] ? null : next);
      });
    renderBars(select(foregroundRef.current), {
      bins: filteredBins,
      xScale,
      yScale,
      binGap,
      fill: FOREGROUND,
      className: 'bin-filtered',
    }).attr('pointer-events', 'none');
  }, [bins, filteredBins, xScale, yScale, window, onWindow]);

  useEffect(() => {
    if (!xAxisRef.current || !yAxisRef.current) return;
    select(xAxisRef.current)
      .call(
        axisBottom(xScale)
          .tickValues(range(0, 24.01, xAxisTickHours))
          .tickFormat((offset) => offsetLabel(Number(offset)))
          .tickSizeOuter(0),
      )
      .call((g) => g.selectAll('line,path').attr('stroke', AXIS))
      .call((g) => g.selectAll('text').attr('fill', MUTED).attr('font-size', 10));
    select(yAxisRef.current)
      .call(axisLeft(yScale).ticks(yAxisTicks).tickSizeOuter(0))
      .call((g) => g.select('.domain').remove())
      .call((g) => g.selectAll('line').attr('stroke', AXIS))
      .call((g) => g.selectAll('text').attr('fill', MUTED).attr('font-size', 10));
  }, [xScale, yScale]);

  useEffect(() => {
    if (!brushRef.current) return;
    renderTimeBrush(select(brushRef.current), { xScale, height: innerHeight, window, onWindow });
  }, [xScale, innerHeight, window, onWindow, windowEpoch]);

  const shown = filteredData.filter((record) => handoffValue(record, day) !== null).length;

  return (
    <svg
      width={width}
      height={height}
      className="handoff-histogram block"
      role="group"
      aria-label={`${day === 'weekday' ? 'Weekday' : 'Weekend'} handoff times: ${shown} zones. Drag to choose a time window.`}
    >
      <g transform={`translate(${margin.left},${margin.top})`}>
        <g ref={backgroundRef} />
        <g ref={foregroundRef} />
        <g ref={xAxisRef} transform={`translate(0,${innerHeight})`} />
        <g ref={yAxisRef} />
        <g ref={brushRef} key={windowEpoch} />
        <text x={innerWidth} y={-1} textAnchor="end" fontSize={10} fill={INK_SECONDARY}>
          zones per half hour
        </text>
      </g>
    </svg>
  );
}
