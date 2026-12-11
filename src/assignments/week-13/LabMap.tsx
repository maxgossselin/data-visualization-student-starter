import { useEffect, useMemo, useRef, type MouseEvent, type Ref } from 'react';
import { geoIdentity, geoPath } from 'd3-geo';
import { select } from 'd3-selection';
import { GRIDLINE, INK_PRIMARY, SURFACE } from '../week-04/palette';
import type { ZoneFeatures } from '../week-08/useHandoffMapData';
import { BrushOverlay } from '../week-10/BrushOverlay';
import type { FeetRect } from '../week-10/renderBrushOverlay';
import { zoneAt } from '../week-12/model';
import { renderZones } from '../week-12/renderZones';
import type { LabZone } from './lab';

const PADDING = 6;
export const LAB_HATCH_ID = 'lab-quiet-hatch';

export type Tool = 'pick' | 'area';

export interface LabMapProps {
  outlines: ZoneFeatures;
  zones: LabZone[];
  width: number;
  height: number;
  fillOf: (zoneId: number) => string | null;
  selected: Set<number>;
  highlightedId: number | null;
  tool: Tool;
  /** Bumped to rebuild the area brush empty when the selection changes another way. */
  brushEpoch: number;
  onArea: (rect: FeetRect | null) => void;
  onPick: (zoneId: number) => void;
  onHover: (zoneId: number | null, at?: { x: number; y: number }) => void;
  svgRef?: Ref<SVGSVGElement>;
}

/**
 * The map has two tools, as a drawing program does. "Pick" toggles one zone per click,
 * so a reader can build any place, however oddly shaped. "Area" is Week 10's brush:
 * drag a rectangle and every busy zone whose centre is inside becomes the place. In
 * both, hover is answered by hit-testing the pointer in State Plane feet (Week 12), so
 * it keeps working under the brush.
 */
export function LabMap({
  outlines,
  zones,
  width,
  height,
  fillOf,
  selected,
  highlightedId,
  tool,
  brushEpoch,
  onArea,
  onPick,
  onHover,
  svgRef,
}: LabMapProps) {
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
  const pathById = useMemo(
    () => new Map(outlines.features.map((f) => [f.properties.zone_id, path(f) ?? ''])),
    [outlines, path],
  );

  useEffect(() => {
    if (!zonesRef.current) return;
    renderZones(select(zonesRef.current), {
      features: outlines.features,
      path,
      fillOf,
      kept: null,
      hatchId: LAB_HATCH_ID,
    });
  }, [outlines, path, fillOf]);

  const zoneUnder = (event: MouseEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const x = event.clientX - box.left;
    const y = event.clientY - box.top;
    const feet = projection.invert?.([x, y]);
    return { zone: feet ? zoneAt(zones, feet as [number, number]) : null, x, y };
  };

  return (
    <svg
      ref={svgRef}
      xmlns="http://www.w3.org/2000/svg"
      width={width}
      height={height}
      role="img"
      aria-label="Map of New York taxi zones. Click zones, or switch to the area tool and drag, to build a place to read. The table below lists every value."
      onMouseMove={(event) => {
        const { zone, x, y } = zoneUnder(event);
        onHover(zone ? zone.zone.zoneId : null, { x, y });
      }}
      onMouseLeave={() => onHover(null)}
      onClick={(event) => {
        if (tool !== 'pick') return;
        const { zone } = zoneUnder(event);
        if (zone?.readable) onPick(zone.zone.zoneId);
      }}
      className={`block ${tool === 'pick' ? 'cursor-pointer' : ''}`}
    >
      <defs>
        <pattern
          id={LAB_HATCH_ID}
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
      {/* The place being read: a white halo under an ink line, so it shows on any fill. */}
      <g pointerEvents="none" fill="none" strokeLinejoin="round">
        {[...selected].map((id) => (
          <path key={`halo-${id}`} d={pathById.get(id)} stroke={SURFACE} strokeWidth={3.5} />
        ))}
        {[...selected].map((id) => (
          <path key={`line-${id}`} d={pathById.get(id)} stroke={INK_PRIMARY} strokeWidth={1.5} />
        ))}
        {highlightedId !== null && (
          <path d={pathById.get(highlightedId)} stroke={INK_PRIMARY} strokeWidth={2.5} />
        )}
      </g>
      {tool === 'area' && (
        <BrushOverlay
          key={brushEpoch}
          projection={projection}
          width={width}
          height={height}
          range={null}
          onBrush={onArea}
        />
      )}
    </svg>
  );
}
