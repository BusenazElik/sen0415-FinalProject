/**
 * SEN0415 Advanced Web Programming - Final Project
 * Developed by Busenaz Elik (2100005914), Fall 2026
 */
export type DrawMode = 'line' | 'points' | 'area';
export type AiMethod = 'ai' | 'zscore' | 'both';

export interface SimpleOptions {
  drawMode: DrawMode;
  lineWidth: number;
  showLegend: boolean;
  showTooltip: boolean;
  showSeriesCount: boolean;
  showThreshold: boolean;
  thresholdValue: number;
  thresholdColor: string;
  aiEnabled: boolean;
  aiMethod: AiMethod;
  aiSensitivity: number;
  zSensitivity: number;
  aiWindow: number;
  aiEpochs: number;
  aiRobust: boolean;
  truthField: string;
}
