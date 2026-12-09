import { brushX, type D3BrushEvent } from 'd3-brush';
import type { ScaleLinear } from 'd3-scale';
import type { Selection } from 'd3-selection';
import type { Window } from './model';

// Windows snap to the quarter hour: the data is hourly and the crossings between
// hours are interpolated, so finer than that would be precision the data lacks.
const SNAP_HOURS = 0.25;
const snap = (value: number) => Math.round(value / SNAP_HOURS) * SNAP_HOURS;

export interface RenderTimeBrushOptions {
  xScale: ScaleLinear<number, number>;
  height: number;
  window: Window | null;
  onWindow: (window: Window | null) => void;
}

/**
 * A one-dimensional brush over a histogram's time axis, following the course's
 * histogram-with-brushing example: the window lives in data space (hours on the
 * 04:00 day), pixels are inverted through the scale on the way up, and the stored
 * window is re-projected - without being reported back as a gesture - whenever the
 * scale changes.
 */
export function renderTimeBrush(
  selection: Selection<SVGGElement, unknown, null, undefined>,
  { xScale, height, window, onWindow }: RenderTimeBrushOptions,
) {
  const [x0, x1] = xScale.range();
  let reprojecting = false;

  const behaviour = brushX<unknown>()
    .extent([
      [x0, 0],
      [x1, height],
    ])
    .on('end', (event: D3BrushEvent<unknown>) => {
      if (reprojecting) return;
      const pixels = event.selection as [number, number] | null;
      if (!pixels) return onWindow(null);
      const from = snap(xScale.invert(pixels[0]));
      const to = snap(xScale.invert(pixels[1]));
      onWindow(to > from ? [from, to] : null);
    });

  selection.call(behaviour);

  reprojecting = true;
  behaviour.move(selection, window ? [xScale(window[0]), xScale(window[1])] : null);
  reprojecting = false;

  selection
    .select('.selection')
    .attr('fill', '#0b0b0b')
    .attr('fill-opacity', 0.06)
    .attr('stroke', '#0b0b0b')
    .attr('stroke-dasharray', '4 3');
}
