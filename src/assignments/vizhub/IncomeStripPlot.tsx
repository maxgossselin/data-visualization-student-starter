import { useEffect, useMemo, useRef } from 'react';
import { select } from 'd3-selection';
import { useDataset } from '../week-02/useDataset';
import { useDimensions } from '../week-03/useDimensions';
import { renderMarks, type Respondent } from './renderMarks';

/**
 * Ordinal ordering of the Monthly Income band, as the values are spelled in the CSV.
 *
 * The VizHub original listed the middle two bands as "10001-20000" and "20001-50000",
 * which appear nowhere in the file - it spells them "10001 to 25000" and
 * "25001 to 50000". Every respondent in those bands failed the match and was dropped,
 * so the chart drew two empty rows and reported n = 274 of the 388 respondents. These
 * are the file's own values, so all 388 are drawn.
 */
const INCOME_ORDER = [
  'No Income',
  'Below Rs.10000',
  '10001 to 25000',
  '25001 to 50000',
  'More than 50000',
];

/** Ported from the VizHub viz "Data Analysis — Project Datasets"; see README.md. */
export function IncomeStripPlot() {
  // Week 2's loader reads the same dataset from public/ and trims every value, which
  // covers the trailing whitespace the VizHub version trimmed by hand.
  const { data: dataset, error } = useDataset();
  const { ref: divRef, dimensions } = useDimensions();
  const svgRef = useRef<SVGSVGElement>(null);

  const data = useMemo<Respondent[] | null>(() => {
    if (!dataset) return null;
    return dataset.rows
      .map((row) => ({ age: Number(row['Age']), income: row['Monthly Income'] ?? '' }))
      .filter((d) => Number.isFinite(d.age) && INCOME_ORDER.includes(d.income));
  }, [dataset]);

  useEffect(() => {
    if (!svgRef.current || data === null) return;
    if (dimensions.width === 0 || dimensions.height === 0) return;
    renderMarks(select(svgRef.current), {
      data,
      width: dimensions.width,
      height: dimensions.height,
      incomeOrder: INCOME_ORDER,
    });
  }, [data, dimensions]);

  return (
    <div ref={divRef} className="vizhub-strip relative h-full w-full">
      {error && <p className="p-6 text-sm text-red-700">Could not load the dataset: {error}</p>}
      <svg ref={svgRef} className="absolute top-0 left-0 block" />
    </div>
  );
}
