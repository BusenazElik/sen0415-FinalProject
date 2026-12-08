/**
 * SEN0415 Advanced Web Programming - Final Project
 * Developed by Busenaz Elik (2100005914), Fall 2026
 */
import { PanelPlugin } from '@grafana/data';
import { SimpleOptions } from './types';
import { SimplePanel } from './components/SimplePanel';

const AI_CATEGORY = ['AI anomaly detection'];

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
    })
    .addBooleanSwitch({
      path: 'aiEnabled',
      name: 'Enable anomaly detection',
      description: 'Runs entirely in your browser with TensorFlow.js; no data leaves the dashboard',
      category: AI_CATEGORY,
      defaultValue: true,
    })
    .addRadio({
      path: 'aiMethod',
      name: 'Detector',
      description: 'AI = neural forecaster trained in the browser. z-score = classic statistical baseline.',
      category: AI_CATEGORY,
      defaultValue: 'both',
      settings: {
        options: [
          { value: 'ai', label: 'AI (TF.js)' },
          { value: 'zscore', label: 'z-score' },
          { value: 'both', label: 'Compare both' },
        ],
      },
      showIf: (o) => o.aiEnabled,
    })
        .addSliderInput({
      path: 'aiSensitivity',
      name: 'AI threshold (σ)',
      description:
        'A point is flagged when its AI score is above this value. Lower = more anomalies. The threshold sweep (best F1) helps to choose it.',
      category: AI_CATEGORY,
      defaultValue: 6,
      settings: { min: 1.5, max: 12, step: 0.5 },
      showIf: (o) => o.aiEnabled && o.aiMethod !== 'zscore',
    })
    .addSliderInput({
      path: 'zSensitivity',
      name: 'z-score threshold (σ)',
      description: 'A point is flagged when its z-score is above this value.',
      category: AI_CATEGORY,
      defaultValue: 4,
      settings: { min: 1.5, max: 12, step: 0.5 },
      showIf: (o) => o.aiEnabled && o.aiMethod !== 'ai',
    })
    .addSliderInput({
      path: 'aiWindow',
      name: 'Window size',
      description: 'How many previous points the detectors look at',
      category: AI_CATEGORY,
      defaultValue: 16,
      settings: { min: 4, max: 64, step: 4 },
      showIf: (o) => o.aiEnabled,
    })
    .addSliderInput({
      path: 'aiEpochs',
      name: 'Training epochs',
      category: AI_CATEGORY,
      defaultValue: 30,
      settings: { min: 5, max: 100, step: 5 },
      showIf: (o) => o.aiEnabled && o.aiMethod !== 'zscore',
    })
    .addBooleanSwitch({
      path: 'aiRobust',
      name: 'Robust inputs (v2)',
      description:
        'Cleans spikes from the model input history (Hampel filter) and trains with Huber loss. Turn off to see v1 and its "echo" false positives after each spike.',
      category: AI_CATEGORY,
      defaultValue: true,
      showIf: (o) => o.aiEnabled && o.aiMethod !== 'zscore',
    })
    .addTextInput({
      path: 'truthField',
      name: 'Ground truth field',
      description:
        'Name of a 0/1 field that marks real anomalies (e.g. "spike" from the live generator). It is not drawn; when present, precision / recall / F1 are shown.',
      category: AI_CATEGORY,
      defaultValue: 'spike',
      showIf: (o) => o.aiEnabled,
    });
});
