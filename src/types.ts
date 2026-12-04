/**
 * SEN0415 Advanced Web Programming - Final Project
 * Developed by Busenaz Elik (2100005914), Fall 2026
 */
export type DrawMode = 'line' | 'points' | 'area';

export interface SimpleOptions {
  drawMode: DrawMode;
  lineWidth: number;
  showLegend: boolean;
  showTooltip: boolean;
  showSeriesCount: boolean;
  showThreshold: boolean;
  thresholdValue: number;
  thresholdColor: string;
}
