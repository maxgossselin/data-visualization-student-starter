import type { Bin } from 'd3-array';
import type { ScaleLinear } from 'd3-scale';
import type { Selection } from 'd3-selection';

export type HandoffBin = Bin<number, number>;

export interface RenderBarsOptions {
  bins: HandoffBin[];
  xScale: ScaleLinear<number, number>;
  yScale: ScaleLinear<number, number>;
  binGap: number;
  fill: string;
  className: string;
}

/**
 * Histogram bars, after the course's basic histogram (`020`): one rect per bin,
 * joined by D3. The histogram draws it twice - once for every zone, faded, and once
 * for the zones that pass the other views' filters - the "background bars" pattern
 * from the brushing examples, so a filtered distribution is always read against the
 * whole city's.
 */
export function renderBars(
  selection: Selection<SVGGElement, unknown, null, undefined>,
  { bins, xScale, yScale, binGap, fill, className }: RenderBarsOptions,
) {
  return selection
    .selectAll<SVGRectElement, HandoffBin>('rect')
    .data(bins, (bin) => String(bin.x0))
    .join('rect')
    .attr('class', className)
    .attr('x', (bin) => xScale(bin.x0 ?? 0) + binGap / 2)
    .attr('width', (bin) => Math.max(0, xScale(bin.x1 ?? 0) - xScale(bin.x0 ?? 0) - binGap))
    .attr('y', (bin) => yScale(bin.length))
    .attr('height', (bin) => yScale(0) - yScale(bin.length))
    .attr('fill', fill);
}
