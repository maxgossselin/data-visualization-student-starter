import { useEffect, useMemo, useRef, type MouseEvent } from 'react';
import { geoIdentity, geoPath } from 'd3-geo';
import { select } from 'd3-selection';
import { GRIDLINE, INK_PRIMARY, SURFACE } from '../week-04/palette';
import type { ZoneFeatures } from '../week-08/useHandoffMapData';
import { BrushOverlay } from '../week-10/BrushOverlay';
import type { FeetRect } from '../week-10/renderBrushOverlay';
import { zoneAt, type ZoneRecord } from './model';
import { renderZones } from './renderZones';

const PADDING = 6;
const HATCH_ID = 'crossfilter-quiet-hatch';

export interface ZoneMapProps {
  outlines: ZoneFeatures;
  records: ZoneRecord[];
  width: number;
  height: number;
  fillOf: (zoneId: number) => string | null;
  kept: Set<number> | null;
  region: FeetRect | null;
  /** Bumped when the region is cleared elsewhere, so the live brush is rebuilt empty. */
  regionEpoch: number;
  onRegion: (region: FeetRect | null) => void;
  /** The zone pointed at here or in the table: linked highlighting. */
  highlightedId: number | null;
  onHover: (zoneId: number | null, at?: { x: number; y: number }) => void;
}

export function ZoneMap({
  outlines,
  records,
  width,
  height,
  fillOf,
  kept,
  region,
  regionEpoch,
  onRegion,
  highlightedId,
  onHover,
}: ZoneMapProps) {
  const zonesRef = useRef<SVGGElement>(null);

  const projection = useMemo(
    () =>
      geoIdentity()
        .reflectY(true)
        .fitExtent(
          [
            [PADDING, PADDING],
            [width - PADDING, height - PADDING],
          ],
          outlines,
        ),
    [outlines, width, height],
  );
  const path = useMemo(() => geoPath(projection), [projection]);

  useEffect(() => {
    if (!zonesRef.current) return;
    renderZones(select(zonesRef.current), {
      features: outlines.features,
      path,
      fillOf,
      kept,
      hatchId: HATCH_ID,
    });
  }, [outlines, path, fillOf, kept]);

  const highlighted = useMemo(() => {
    if (highlightedId === null) return null;
    const feature = outlines.features.find((f) => f.properties.zone_id === highlightedId);
    return feature ? (path(feature) ?? null) : null;
  }, [highlightedId, outlines, path]);

  // The brush overlay covers the map, so the paths never see the pointer. The event
  // still bubbles to the svg, where the pointer is inverted to State Plane feet and
  // hit-tested against the zones - hover keeps working while the brush is live.
  const handleMove = (event: MouseEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const x = event.clientX - box.left;
    const y = event.clientY - box.top;
    const feet = projection.invert?.([x, y]);
    const record = feet ? zoneAt(records, feet as [number, number]) : null;
    onHover(record ? record.zone.zoneId : null, { x, y });
  };

  return (
    <svg
      width={width}
      height={height}
      role="img"
      aria-label="Map of New York taxi zones. Drag a rectangle to filter the histograms and table to the zones inside it."
      onMouseMove={handleMove}
      onMouseLeave={() => onHover(null)}
      className="block"
    >
      <defs>
        <pattern
          id={HATCH_ID}
          width={5}
          height={5}
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(45)"
        >
          <rect width={5} height={5} fill={SURFACE} />
          <line x1={0} y1={0} x2={0} y2={5} stroke={GRIDLINE} strokeWidth={1.5} />
        </pattern>
      </defs>
      <g ref={zonesRef} className="zones" />
      {highlighted && (
        <path
          d={highlighted}
          fill="none"
          stroke={INK_PRIMARY}
          strokeWidth={2}
          strokeLinejoin="round"
          pointerEvents="none"
        />
      )}
      <BrushOverlay
        key={regionEpoch}
        projection={projection}
        width={width}
        height={height}
        range={region}
        onBrush={onRegion}
      />
    </svg>
  );
}
