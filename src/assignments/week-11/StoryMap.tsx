import { useMemo, type MouseEvent } from 'react';
import { geoIdentity, geoPath } from 'd3-geo';
import { GRIDLINE, INK_PRIMARY, SURFACE } from '../week-04/palette';
import type { ZoneFeatures } from '../week-08/useHandoffMapData';
import { projectRect, type FeetRect } from '../week-10/renderBrushOverlay';
import { QUIET_PATTERN_ID } from './shareScale';

const PADDING = 6;

export interface StoryMapProps {
  outlines: ZoneFeatures;
  width: number;
  height: number;
  /** Each zone's fill for the current step. */
  fillOf: (zoneId: number) => string;
  /** When set, zones outside it recede. */
  emphasis: Set<number> | null;
  /** A region to mark, in the State Plane feet Week 10's brush uses. */
  region: FeetRect | null;
  /** A region to zoom to, in the same feet; null shows the whole city. */
  focus: FeetRect | null;
  /** Zones to name on the map, with a darker outline. */
  labelled: { zoneId: number; text: string }[];
  hoveredId: number | null;
  /** Hover is only live in the explore step; elsewhere the map is a picture. */
  interactive: boolean;
  onHover: (zoneId: number | null, at?: { x: number; y: number }) => void;
  label: string;
  /** Fill changes tween unless the reader has asked for less motion. */
  animate: boolean;
}

/**
 * The story's one map. Week 8's choropleth reduced to what a narrative needs: a fill
 * per zone that the step decides, an emphasis set, and an optional marked region.
 * Every step redraws the same paths, so moving between steps recolours the city in
 * place rather than replacing one picture with another - the reader's eye stays on
 * the neighbourhood it was already looking at.
 */
export function StoryMap({
  outlines,
  width,
  height,
  fillOf,
  emphasis,
  region,
  focus,
  labelled,
  hoveredId,
  interactive,
  onHover,
  label,
  animate,
}: StoryMapProps) {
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

  const rect = region ? projectRect(region, projection) : null;

  /*
   * Zooming. The projection is planar and linear, so zooming to a region is one scale
   * and one translate of the whole-city drawing - no re-projection, and so something
   * CSS can tween. The paths keep their whole-city geometry and the group around them
   * moves; strokes are non-scaling so borders stay hairlines at any zoom.
   */
  const zoom = useMemo(() => {
    const box = focus ? projectRect(focus, projection) : null;
    if (!box) return { k: 1, x: 0, y: 0 };
    const k = Math.min(width / box.width, height / box.height);
    return {
      k,
      x: width / 2 - k * (box.x + box.width / 2),
      y: height / 2 - k * (box.y + box.height / 2),
    };
  }, [focus, projection, width, height]);
  const hoveredPath = hoveredId === null ? null : paths.find((p) => p.zoneId === hoveredId)?.d;

  const labels = useMemo(() => {
    const path = geoPath(projection);
    return labelled.flatMap(({ zoneId, text }) => {
      const feature = outlines.features.find((f) => f.properties.zone_id === zoneId);
      if (!feature) return [];
      const [x, y] = path.centroid(feature);
      return [{ zoneId, text, x, y, d: path(feature) ?? '' }];
    });
  }, [labelled, outlines, projection]);

  const pointer = (event: MouseEvent<SVGPathElement>, zoneId: number) => {
    const box = event.currentTarget.ownerSVGElement?.getBoundingClientRect();
    onHover(zoneId, box ? { x: event.clientX - box.left, y: event.clientY - box.top } : undefined);
  };

  return (
    <svg
      width={width}
      height={height}
      role="img"
      aria-label={label}
      onMouseLeave={() => onHover(null)}
      className="block"
    >
      <defs>
        <pattern
          id={QUIET_PATTERN_ID}
          width={5}
          height={5}
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(45)"
        >
          <rect width={5} height={5} fill={SURFACE} />
          <line x1={0} y1={0} x2={0} y2={5} stroke={GRIDLINE} strokeWidth={1.5} />
        </pattern>
      </defs>

      <g
        style={{
          transform: `translate(${zoom.x}px, ${zoom.y}px) scale(${zoom.k})`,
          transformOrigin: '0 0',
          transition: animate ? 'transform 900ms cubic-bezier(0.65, 0, 0.35, 1)' : undefined,
        }}
      >
        {paths.map(({ zoneId, d }) => (
          <path
            key={zoneId}
            d={d}
            fill={fillOf(zoneId)}
            stroke={SURFACE}
            strokeWidth={0.6}
            vectorEffect="non-scaling-stroke"
            opacity={emphasis && !emphasis.has(zoneId) ? 0.2 : 1}
            style={{ transition: animate ? 'fill 300ms, opacity 400ms' : undefined }}
            onMouseMove={interactive ? (event) => pointer(event, zoneId) : undefined}
            pointerEvents={interactive ? 'auto' : 'none'}
          />
        ))}

        {rect && (
          <rect
            {...rect}
            fill="none"
            stroke={INK_PRIMARY}
            strokeWidth={1.5}
            strokeDasharray="5 3"
            vectorEffect="non-scaling-stroke"
            pointerEvents="none"
          />
        )}
        {/*
         * Labels live inside the zoomed group so they stay pinned to their zone, and
         * counter-scale their type so they read at the same size at any zoom.
         */}
        {labels.map((label) => (
          <g key={label.zoneId} pointerEvents="none">
            <path
              d={label.d}
              fill="none"
              stroke={INK_PRIMARY}
              strokeWidth={2}
              vectorEffect="non-scaling-stroke"
            />
            <text
              x={label.x}
              y={label.y}
              dy="0.35em"
              textAnchor="middle"
              fontSize={12 / zoom.k}
              fontWeight={600}
              fill={INK_PRIMARY}
              stroke={SURFACE}
              strokeWidth={3 / zoom.k}
              paintOrder="stroke"
              style={{ transition: animate ? 'font-size 900ms, stroke-width 900ms' : undefined }}
            >
              {label.text}
            </text>
          </g>
        ))}
        {hoveredPath && (
          <path
            d={hoveredPath}
            fill="none"
            stroke={INK_PRIMARY}
            strokeWidth={1.5}
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
            pointerEvents="none"
          />
        )}
      </g>
    </svg>
  );
}
