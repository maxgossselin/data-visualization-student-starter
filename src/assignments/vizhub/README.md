# VizHub: Respondent Age by Monthly Income Band

A port of the VizHub viz
[**Data Analysis — Project Datasets**](https://vizhub.com/mgosselin2022/guh2ubtohxl6)
(forked from "online food delivery dataset") into this repo's React and D3 setup, so it
appears in the sidebar as **VizHub** (`?example=vizhub`).

It is a strip plot of the online food delivery survey: one dot per respondent, age along
the x-axis and monthly income band down the y-axis, with a deterministic vertical jitter
so respondents of the same age don't stack. Pointing anywhere along a band darkens and
outlines that band's dots and bolds its label.

## What changed in the port

| VizHub file                              | Here                                                                                                              |
| ---------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `renderMarks.js`                         | `renderMarks.ts`: same layout, marks, colours and jitter, typed, with per-package d3 imports                      |
| `App.jsx`, `index.jsx`, `viz.js`         | `IncomeStripPlot.tsx`: one component that loads the data, measures its container and calls `renderMarks`          |
| `useContainerDimensions.js`              | Week 3's `useDimensions`, which does the same job                                                                 |
| `styles.css`                             | The band hover rules, scoped to `.vizhub-strip` in `src/index.css`                                                |
| `/data/online food delivery dataset.csv` | `public/data/online-food-orders/online-food-orders.csv`, the same dataset Week 2 loads, via Week 2's `useDataset` |

`renderCircles.js` and `data.csv` were empty in the VizHub version and were not ported.

## One fix

The VizHub version expects the middle income bands to be spelled `10001-20000` and
`20001-50000`. The CSV spells them `10001 to 25000` and `25001 to 50000`, so every
respondent in those bands was silently dropped. The VizHub chart shows two empty rows
and reports **n = 274**. This port uses the file's own values, so those rows fill in and
all **388** respondents are drawn:

| Monthly Income  | Respondents |
| --------------- | ----------- |
| No Income       | 187         |
| Below Rs.10000  | 25          |
| 10001 to 25000  | 45          |
| 25001 to 50000  | 69          |
| More than 50000 | 62          |

The VizHub original still has the bug. Fixing it there means changing the two labels in
its `INCOME_ORDER`.

## Source

- VizHub: <https://vizhub.com/mgosselin2022/guh2ubtohxl6>
- Dataset: [Online Food Dataset (Kaggle)](https://www.kaggle.com/datasets/sudarshan24byte/online-food-dataset),
  documented in [`public/data/online-food-orders/README.md`](../../../public/data/online-food-orders/README.md)
