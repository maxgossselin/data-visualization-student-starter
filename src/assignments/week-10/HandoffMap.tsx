import { useMemo, type MouseEvent } from 'react';
import { geoIdentity, geoPath } from 'd3-geo';
import { INK_PRIMARY, SURFACE } from '../week-04/palette';
import { MAP_CLASS_BY_KEY, type MapClass, type ZoneReading } from '../week-08/assumptions';
import type { ZoneFeatures } from '../week-08/useHandoffMapData';
import { BrushOverlay } from './BrushOverlay';
import { BRUSH_COLOUR, projectRect, type FeetRect } from './renderBrushOverlay';

const PADDING = 8;

export interface HandoffMapProps {
  outlines: ZoneFeatures;
  readings: Map<number, ZoneReading>;
  width: number;
  height: number;
  selectedId: number | null;
  hoveredId: number | null;
  /** A legend class being pointed at; zones in other classes recede. */
  focusClass: MapClass | null;
  /** When set, zones outside it recede: their class depends on the settings. */
  settled: Set<number> | null;
  /** True while the map is in brush mode: the brush takes the pointer from the zones. */
  brushing: boolean;
  brushRange: FeetRect | null;
  /** Bumped when the range is cleared from outside, so the live brush is rebuilt empty. */
  brushEpoch: number;
  /** Zones inside the brush, or null without one. Everything else recedes. */
  brushed: Set<number> | null;
  onBrush: (range: FeetRect | null) => void;
  onHover: (zoneId: number | null, at?: { x: number; y: number }) => void;
  onSelect: (zoneId: number) => void;
}

export function HandoffMap({
  outlines,
  readings,
  width,
  height,
  selectedId,
  hoveredId,
  focusClass,
  settled,
  brushing,
  brushRange,
  brushEpoch,
  brushed,
  onBrush,
  onHover,
  onSelect,
}: HandoffMapProps) {
  /*
   * The outlines are in NY State Plane feet, already projected - the same conformal
   * projection the city's own maps use - so the map needs no geographic projection at
   * all, only a scale and a flip. geoIdentity does exactly that (y grows north in
   * State Plane and south on screen), and because it is planar it also avoids d3-geo's
   * spherical rule that rings wind clockwise, which shapefile-derived rings are not
   * guaranteed to follow after simplification.
   */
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

  const paths = useMemo(() => {
    const path = geoPath(projection);
    return outlines.features.map((feature) => ({
      zoneId: feature.properties.zone_id,
      d: path(feature) ?? '',
    }));
  }, [outlines, projection]);

  const staticRect = !brushing && brushRange ? projectRect(brushRange, projection) : null;

  const pointer = (event: MouseEvent<SVGPathElement>, zoneId: number) => {
    const rect = event.currentTarget.ownerSVGElement?.getBoundingClientRect();
    onHover(
      zoneId,
      rect ? { x: event.clientX - rect.left, y: event.clientY - rect.top } : undefined,
    );
  };

  const outlineOf = (zoneId: number | null) => paths.find((p) => p.zoneId === zoneId)?.d;
  const hoveredPath = outlineOf(hoveredId);
  const selectedPath = outlineOf(selectedId);

  return (
    <svg
      width={width}
      height={height}
      role="img"
      aria-label="Map of New York taxi zones coloured by the hour the subway hands each zone over to taxis and for-hire cars."
      onMouseLeave={() => onHover(null)}
    >
      {paths.map(({ zoneId, d }) => {
        const reading = readings.get(zoneId);
        const mapClass = reading?.mapClass ?? 'too-quiet';
        const receded =
          (focusClass !== null && focusClass !== mapClass) ||
          (settled !== null && mapClass !== 'too-quiet' && !settled.has(zoneId)) ||
          (brushed !== null && !brushed.has(zoneId));
        return (
          <path
            key={zoneId}
            d={d}
            fill={MAP_CLASS_BY_KEY.get(mapClass)?.fill}
            stroke={SURFACE}
            strokeWidth={0.6}
            opacity={receded ? 0.18 : 1}
            className="cursor-pointer"
            style={{ transition: 'fill 250ms, opacity 150ms' }}
            onMouseMove={(event) => pointer(event, zoneId)}
            onClick={() => onSelect(zoneId)}
          />
        );
      })}

      {/*
       * Hover and selection are drawn as separate outlines on top, so a zone's border
       * is never half-hidden under its neighbours'. Neither takes pointer events: the
       * zone underneath stays the target.
       */}
      {selectedPath && (
        <path
          d={selectedPath}
          fill="none"
          stroke={INK_PRIMARY}
          strokeWidth={2}
          strokeLinejoin="round"
          pointerEvents="none"
        />
      )}
      {hoveredPath && hoveredId !== selectedId && (
        <path
          d={hoveredPath}
          fill="none"
          stroke={INK_PRIMARY}
          strokeWidth={1.25}
          strokeLinejoin="round"
          pointerEvents="none"
        />
      )}

      {/*
       * In brush mode the overlay sits on top and takes the pointer, as in the course
       * example. Out of it, the same rectangle is drawn as plain, inert pixels, so the
       * selection stays visible while the zones underneath answer to hover and click.
       */}
      {brushing && (
        <BrushOverlay
          key={brushEpoch}
          projection={projection}
          width={width}
          height={height}
          range={brushRange}
          onBrush={onBrush}
        />
      )}
      {staticRect && (
        <rect
          {...staticRect}
          fill={BRUSH_COLOUR}
          fillOpacity={0.04}
          stroke={BRUSH_COLOUR}
          strokeWidth={1.5}
          strokeDasharray="5 3"
          pointerEvents="none"
        />
      )}
    </svg>
  );
}
