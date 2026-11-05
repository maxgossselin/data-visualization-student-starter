import { brush, type BrushBehavior, type D3BrushEvent } from 'd3-brush';
import type { GeoIdentityTransform } from 'd3-geo';
import type { Selection } from 'd3-selection';

/**
 * A region of the city in NY State Plane feet, stored low-to-high on both axes.
 *
 * This is the map's version of the course example's `DomainRect`. The example keeps
 * its brush in data space so it can be re-projected through whatever scales are
 * current; here the "scales" are the map projection, and data space is the State
 * Plane coordinates the zone outlines are stored in. A resize changes every pixel of
 * the map and none of these numbers.
 */
export interface FeetRect {
  x: [number, number];
  y: [number, number];
}

// A pixel rectangle: [[left, top], [right, bottom]].
type PixelRect = [[number, number], [number, number]];

export const BRUSH_COLOUR = '#0b0b0b';

function project(range: FeetRect, projection: GeoIdentityTransform): PixelRect | null {
  // State Plane y grows north and screen y grows south, so the rectangle's top-left
  // pixel is its west edge and its *north* edge.
  const topLeft = projection([range.x[0], range.y[1]]);
  const bottomRight = projection([range.x[1], range.y[0]]);
  return topLeft && bottomRight ? [topLeft, bottomRight] : null;
}

function invert(
  [[x0, y0], [x1, y1]]: PixelRect,
  projection: GeoIdentityTransform,
): FeetRect | null {
  const a = projection.invert?.([x0, y0]);
  const b = projection.invert?.([x1, y1]);
  if (!a || !b) return null;
  return {
    x: [Math.min(a[0], b[0]), Math.max(a[0], b[0])],
    y: [Math.min(a[1], b[1]), Math.max(a[1], b[1])],
  };
}

export interface RenderBrushOverlayOptions {
  projection: GeoIdentityTransform;
  width: number;
  height: number;
  range: FeetRect | null;
  onBrush: (range: FeetRect | null) => void;
}

/**
 * Attaches a rectangular d3-brush to a group React owns, following the course
 * example's pattern: invert every pixel rectangle into data space on the way up, and
 * re-project the stored data-space rectangle on the way down whenever the projection
 * changes, without reporting that programmatic move back as a new gesture.
 */
export function renderBrushOverlay(
  group: Selection<SVGGElement, unknown, null, undefined>,
  { projection, width, height, range, onBrush }: RenderBrushOverlayOptions,
) {
  let reprojecting = false;

  const behaviour: BrushBehavior<unknown> = brush<unknown>()
    .extent([
      [0, 0],
      [width, height],
    ])
    .on('brush end', (event: D3BrushEvent<unknown>) => {
      if (reprojecting) return;
      const selection = event.selection as PixelRect | null;
      onBrush(selection ? invert(selection, projection) : null);
    });

  group.call(behaviour);

  reprojecting = true;
  behaviour.move(group, range ? project(range, projection) : null);
  reprojecting = false;

  group
    .select<SVGRectElement>('.selection')
    .attr('fill', BRUSH_COLOUR)
    .attr('fill-opacity', 0.06)
    .attr('stroke', BRUSH_COLOUR)
    .attr('stroke-width', 1.5)
    .attr('stroke-dasharray', '5 3');
}

/** The same rectangle as plain pixels, for drawing it when the brush is not live. */
export function projectRect(range: FeetRect, projection: GeoIdentityTransform) {
  const pixels = project(range, projection);
  if (!pixels) return null;
  const [[x0, y0], [x1, y1]] = pixels;
  return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
}
