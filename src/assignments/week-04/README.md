# Week 4: the Week 3 chart, rebuilt for legibility

Week 4 revisits the Week 3 chart with legibility as the goal. The title, subtitle, axis
labels, size key, and source credit all moved inside the SVG, so the chart explains
itself as an image rather than relying on the surrounding page. The axes are real
`d3-axis` axes, and the chart is split into `useScales` / `renderAxes` / `renderMarks` /
`renderSizeLegend` modules following this week's reference example.

Two changes came out of peer feedback on Week 3, which asked why only the largest
circles were labelled. Every circle now carries its own count whenever the label
geometrically fits inside it - 70 of 70 at full width, instead of 2 - and the mark fill
moved one step darker on the blue ramp (`#2a78d6` to `#256abf`) so that white numerals
clear the 4.5:1 WCAG AA contrast floor.
