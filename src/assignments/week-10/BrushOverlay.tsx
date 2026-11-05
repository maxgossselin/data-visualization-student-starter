import { useEffect, useRef } from 'react';
import { select } from 'd3-selection';
import type { GeoIdentityTransform } from 'd3-geo';
import { renderBrushOverlay, type FeetRect } from './renderBrushOverlay';

export interface BrushOverlayProps {
  projection: GeoIdentityTransform;
  width: number;
  height: number;
  range: FeetRect | null;
  onBrush: (range: FeetRect | null) => void;
}

/**
 * React owns the group; d3-brush owns what is inside it. Structured exactly like the
 * course example's BrushOverlay: the committed range is read through a ref, so a new
 * range from the gesture itself does not re-run the effect and fight the drag. The
 * effect re-runs only when the projection does - a resize - which is the one time the
 * rectangle has to be re-projected.
 */
export function BrushOverlay({ projection, width, height, range, onBrush }: BrushOverlayProps) {
  const groupRef = useRef<SVGGElement>(null);
  const rangeRef = useRef(range);
  useEffect(() => {
    rangeRef.current = range;
  }, [range]);

  useEffect(() => {
    const group = groupRef.current;
    if (!group) return;
    renderBrushOverlay(select(group), {
      projection,
      width,
      height,
      range: rangeRef.current,
      onBrush,
    });
  }, [projection, width, height, onBrush]);

  return <g ref={groupRef} className="brush-overlay" />;
}
