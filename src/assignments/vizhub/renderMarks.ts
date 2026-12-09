import { extent } from 'd3-array';
import { axisBottom } from 'd3-axis';
import { scaleBand, scaleLinear } from 'd3-scale';
import type { Selection } from 'd3-selection';

/*
 * Ported from the VizHub version (renderMarks.js) with the same layout, marks, colours
 * and hover behaviour. Only the module imports and types changed: d3 is imported per
 * package, as everywhere else in this repo, rather than from the d3 bundle.
 */

const MARGIN = { top: 40, right: 24, bottom: 56, left: 168 };
const BAND_PADDING = 0.5;
const DOT_RADIUS = 3;

export interface Respondent {
  age: number;
  income: string;
}

export interface RenderMarksOptions {
  data: Respondent[];
  width: number;
  height: number;
  incomeOrder: string[];
}

/**
 * One row per dataset row (survey respondent). Age on x, Monthly Income band on y.
 * No aggregation, so grain is preserved.
 */
export function renderMarks(
  selection: Selection<SVGSVGElement, unknown, null, undefined>,
  { data, width, height, incomeOrder }: RenderMarksOptions,
) {
  const innerWidth = Math.max(0, width - MARGIN.left - MARGIN.right);
  const innerHeight = Math.max(0, height - MARGIN.top - MARGIN.bottom);

  selection.attr('width', width).attr('height', height);
  selection.selectAll('*').remove();

  const root = selection.append('g').attr('transform', `translate(${MARGIN.left},${MARGIN.top})`);

  const ageExtent = extent(data, (d) => d.age);
  const [minAge, maxAge] = ageExtent[0] === undefined ? [18, 33] : ageExtent;

  const xScale = scaleLinear().domain([minAge, maxAge]).nice().range([0, innerWidth]);

  const yScale = scaleBand<string>()
    .domain(incomeOrder)
    .range([0, innerHeight])
    .padding(BAND_PADDING);

  const bandHeight = yScale.bandwidth();
  const bandTop = (band: string) => yScale(band) ?? 0;

  // Deterministic vertical jitter so overlapping dots stay readable while remaining
  // in the correct income band.
  const jitter = (index: number) => {
    if (data.length <= 1) return bandHeight / 2;
    const t = ((index % 7) + 1) / 8; // 1/8 … 7/8
    return t * bandHeight;
  };

  // Light horizontal guides behind each band.
  root
    .append('g')
    .selectAll('line')
    .data(incomeOrder)
    .join('line')
    .attr('x1', 0)
    .attr('x2', innerWidth)
    .attr('y1', (band) => bandTop(band) + bandHeight / 2)
    .attr('y2', (band) => bandTop(band) + bandHeight / 2)
    .attr('stroke', '#e4e7eb')
    .attr('stroke-width', 1);

  // Dots, grouped by income band so hover styles cascade correctly.
  const bands = root
    .append('g')
    .selectAll('g.strip-band')
    .data(incomeOrder)
    .join('g')
    .attr('class', 'strip-band')
    .attr('transform', (band) => `translate(0,${bandTop(band)})`);

  const colorForBand = (band: string) => {
    const index = incomeOrder.indexOf(band);
    const t = incomeOrder.length > 1 ? index / (incomeOrder.length - 1) : 0;
    // Interpolate from pale to stronger teal for ordinal income.
    const r = Math.round(0x22 + (0x0f - 0x22) * t);
    const g = Math.round(0x6f + (0x5d - 0x6f) * t);
    const b = Math.round(0x9e + (0x77 - 0x9e) * t);
    return `rgb(${r},${g},${b})`;
  };

  bands
    .append('g')
    .selectAll('circle')
    .data((band) => data.filter((d) => d.income === band).map((d, i) => ({ ...d, rowIndex: i })))
    .join('circle')
    .attr('class', 'strip-dot')
    .attr('cx', (d) => xScale(d.age))
    .attr('cy', (d) => jitter(d.rowIndex))
    .attr('r', DOT_RADIUS)
    .attr('fill', (d) => colorForBand(d.income))
    .attr('opacity', 0.62)
    .attr('stroke', 'none');

  // Invisible vertical hit areas so the band-level hover styles work even between
  // sparse dots.
  bands
    .append('rect')
    .attr('x', 0)
    .attr('y', 0)
    .attr('width', innerWidth)
    .attr('height', bandHeight)
    .attr('fill', 'transparent')
    .attr('pointer-events', 'all');

  // Axis: age (bottom).
  const xAxisG = root
    .append('g')
    .attr('transform', `translate(0,${innerHeight})`)
    .call(axisBottom(xScale).ticks(6));
  xAxisG.selectAll('text').attr('class', 'strip-axis-tick');
  xAxisG.selectAll('line').attr('stroke', '#9aa5b1');
  xAxisG.selectAll('path').attr('stroke', '#9aa5b1');

  root
    .append('text')
    .attr('class', 'strip-axis-label')
    .attr('x', innerWidth / 2)
    .attr('y', innerHeight + 40)
    .attr('text-anchor', 'middle')
    .text('Age (years)');

  // Axis: income bands (left). Rendered as text labels rather than a tick axis
  // because the values are long.
  bands
    .append('text')
    .attr('class', 'strip-band-label strip-axis-label')
    .attr('x', -12)
    .attr('y', bandHeight / 2)
    .attr('dy', '0.35em')
    .attr('text-anchor', 'end')
    .text((band) => band)
    .attr('pointer-events', 'none');

  // Chart title.
  selection
    .append('text')
    .attr('x', MARGIN.left)
    .attr('y', 22)
    .attr('class', 'strip-band-label')
    .style('font-size', '15px')
    .text(`Respondent Age by Monthly Income Band (n = ${data.length})`);
}
