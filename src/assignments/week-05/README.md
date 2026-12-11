# Week 5: an interactive colour legend

Week 5 adds an interactive colour legend to the Week 4 chart. Pointing at a marital
status previews it and the circles retarget immediately; clicking keeps it, and clicking
it again returns to everyone. The whole attribute can be read by sweeping along the
legend without having to click back out of each state.

Three things made it work rather than just move:

- **The total stays on screen.** Filtering normally destroys what you are comparing
  against, so each cell keeps a grey outline at its full count and draws the selected
  group inside it. Share becomes two concentric areas rather than a memory test.
- **The scales never move.** Positions and circle areas are built from every cell, not
  from the selection, so nine respondents draw at the size nine respondents draw at in
  every state of the chart.
- **The label ink is measured, not chosen.** Each series picks white or near-black by
  WCAG contrast ratio, so the count inside a circle clears 4.5:1 on whatever fill the
  legend has just given it.

The legend lives inside the SVG, which keeps Week 4's promise that the chart explains
itself as an image but costs the platform behaviour that HTML buttons get free: the
chips carry their own `tabindex`, `role`, and `aria-pressed`, and the focus ring is a
CSS rule rather than an attribute, because a redraw would wipe an attribute in the same
frame that focus set it.
