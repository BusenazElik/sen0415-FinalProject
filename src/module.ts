/**
 * SEN0415 Advanced Web Programming - Final Project
 * Developed by Busenaz Elik (2100005914), Fall 2026
 */
import { PanelPlugin } from '@grafana/data';
import { SimpleOptions } from './types';
import { SimplePanel } from './components/SimplePanel';

export const plugin = new PanelPlugin<SimpleOptions>(SimplePanel).setPanelOptions((builder) => {
  return builder
    .addRadio({
      path: 'drawMode',
      name: 'Draw mode',
      category: ['Display'],
      defaultValue: 'line',
      settings: {
        options: [
          { value: 'line', label: 'Line' },
          { value: 'points', label: 'Points' },
          { value: 'area', label: 'Area' },
        ],
      },
    })
    .addSliderInput({
      path: 'lineWidth',
      name: 'Line width / point size',
      category: ['Display'],
      defaultValue: 1.5,
      settings: { min: 0.5, max: 5, step: 0.5 },
    })
    .addBooleanSwitch({
      path: 'showLegend',
      name: 'Show legend',
      description: 'Click a legend item to hide or show that series',
      category: ['Display'],
      defaultValue: true,
    })
    .addBooleanSwitch({
      path: 'showTooltip',
      name: 'Show tooltip on hover',
      category: ['Display'],
      defaultValue: true,
    })
    .addBooleanSwitch({
      path: 'showSeriesCount',
      name: 'Show series counter',
      category: ['Display'],
      defaultValue: false,
    })
    .addBooleanSwitch({
      path: 'showThreshold',
      name: 'Show threshold line',
      category: ['Threshold'],
      defaultValue: false,
    })
    .addNumberInput({
      path: 'thresholdValue',
      name: 'Threshold value',
      category: ['Threshold'],
      defaultValue: 50,
      showIf: (o) => o.showThreshold,
    })
    .addColorPicker({
      path: 'thresholdColor',
      name: 'Threshold color',
      category: ['Threshold'],
      defaultValue: 'red',
      showIf: (o) => o.showThreshold,
    });
});
