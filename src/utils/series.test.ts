/**
 * SEN0415 Advanced Web Programming - Final Project
 * Unit tests - Developed by Busenaz Elik (2100005914), Fall 2026
 */
import { createDataFrame, FieldType } from '@grafana/data';
import { extractSeries, nearestIndex } from './series';

const frame = () =>
  createDataFrame({
    fields: [
      { name: 'time', type: FieldType.time, values: [1000, 2000, 3000, 4000] },
      { name: 'value', type: FieldType.number, values: [1, 2, NaN, 4] },
      { name: 'spike', type: FieldType.number, values: [0, 1, 0, 0] },
    ],
  });

describe('extractSeries', () => {
  it('returns every numeric field when no truth field is set', () => {
    const series = extractSeries([frame()]);
    expect(series.map((s) => s.name)).toEqual(['value', 'spike']);
  });

  it('skips non-finite values', () => {
    const [value] = extractSeries([frame()]);
    expect(value.points).toEqual([
      { t: 1000, v: 1 },
      { t: 2000, v: 2 },
      { t: 4000, v: 4 },
    ]);
  });

  it('uses the truth field as labels instead of drawing it', () => {
    const series = extractSeries([frame()], 'spike');
    expect(series).toHaveLength(1);
    expect(series[0].name).toBe('value');
    expect(series[0].truth).toEqual([false, true, false]);
  });

  it('ignores frames without a time field', () => {
    const noTime = createDataFrame({ fields: [{ name: 'value', type: FieldType.number, values: [1, 2] }] });
    expect(extractSeries([noTime])).toEqual([]);
  });
});

describe('nearestIndex', () => {
  const points = [0, 10, 20, 30].map((t) => ({ t, v: 0 }));

  it('finds the closest point', () => {
    expect(nearestIndex(points, 12)).toBe(1);
    expect(nearestIndex(points, 18)).toBe(2);
  });

  it('prefers the earlier point on a tie', () => {
    expect(nearestIndex(points, 15)).toBe(1);
  });

  it('clamps to the first and last point', () => {
    expect(nearestIndex(points, -5)).toBe(0);
    expect(nearestIndex(points, 100)).toBe(3);
  });

  it('returns -1 for no points', () => {
    expect(nearestIndex([], 5)).toBe(-1);
  });
});
