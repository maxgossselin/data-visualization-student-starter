import type { ComponentType } from 'react';
import { ConstellationPlot } from './week-01/ConstellationPlot';
import { DatasetSummary } from './week-02/DatasetSummary';
import { AgeFamilyScatter } from './week-03/AgeFamilyScatter';
import { AgeFamilySizePlot } from './week-04/AgeFamilySizePlot';
import { AgeFamilyStatusPlot } from './week-05/AgeFamilyStatusPlot';
import { RhythmHandoffPlot } from './week-06/RhythmHandoffPlot';
import { SortedStreamPlot } from './week-07/SortedStreamPlot';
import { HandoffMapPlot } from './week-08/HandoffMapPlot';
import { HandoffBrushPlot } from './week-10/HandoffBrushPlot';
import { HandoffStory } from './week-11/HandoffStory';
import { HandoffCrossfilter } from './week-12/HandoffCrossfilter';
import { HandoffLab } from './week-13/HandoffLab';
import { IncomeStripPlot } from './vizhub/IncomeStripPlot';

export interface Assignment {
  id: string;
  name: string;
  component: ComponentType;
}

export const assignments: Assignment[] = [
  {
    id: '1',
    name: 'Week 1',
    component: ConstellationPlot,
  },
  {
    id: '2',
    name: 'Week 2',
    component: DatasetSummary,
  },
  {
    id: '3',
    name: 'Week 3',
    component: AgeFamilyScatter,
  },
  {
    id: '4',
    name: 'Week 4',
    component: AgeFamilySizePlot,
  },
  {
    id: '5',
    name: 'Week 5',
    component: AgeFamilyStatusPlot,
  },
  {
    id: '6',
    name: 'Week 6',
    component: RhythmHandoffPlot,
  },
  {
    id: '7',
    name: 'Week 7',
    component: SortedStreamPlot,
  },
  {
    id: '8',
    name: 'Week 8',
    component: HandoffMapPlot,
  },
  {
    id: '10',
    name: 'Week 10',
    component: HandoffBrushPlot,
  },
  {
    id: '11',
    name: 'Week 11',
    component: HandoffStory,
  },
  {
    id: '12',
    name: 'Week 12',
    component: HandoffCrossfilter,
  },
  {
    id: '13',
    name: 'Week 13',
    component: HandoffLab,
  },
  {
    id: 'vizhub',
    name: 'VizHub',
    component: IncomeStripPlot,
  },
];

export const assignmentsMap = new Map(assignments.map((ex) => [ex.id, ex]));

export const defaultAssignment = '13';
