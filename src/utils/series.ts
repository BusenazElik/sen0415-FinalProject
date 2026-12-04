/**
 * SEN0415 Advanced Web Programming - Final Project
 * Developed by Busenaz Elik (2100005914), Fall 2026
 *
 * Converts Grafana DataFrames into simple { t, v } point series.
 */
import { DataFrame, FieldType, getFieldDisplayName } from '@grafana/data';

export interface Point {
  t: number; // timestamp (ms)
  v: number; // value
}

export interface Series {
  name: string;
  points: Point[];
}

export function extractSeries(frames: DataFrame[]): Series[] {
  const result: Series[] = [];

  for (const frame of frames) {
    const timeField = frame.fields.find((f) => f.type === FieldType.time);
    if (!timeField) {
      continue;
    }

    for (const field of frame.fields) {
      if (field.type !== FieldType.number) {
        continue;
      }

      const points: Point[] = [];
      for (let i = 0; i < frame.length; i++) {
        const t = timeField.values[i];
        const v = field.values[i];
        if (typeof t === 'number' && typeof v === 'number' && Number.isFinite(v)) {
          points.push({ t, v });
        }
      }

      if (points.length > 0) {
        result.push({ name: getFieldDisplayName(field, frame, frames), points });
      }
    }
  }

  return result;
}

/**
 * Returns the index of the point whose time is closest to t (binary search).
 * Points must be sorted by time (Grafana time series are). Returns -1 if empty.
 */
export function nearestIndex(points: Point[], t: number): number {
  if (points.length === 0) {
    return -1;
  }
  let lo = 0;
  let hi = points.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (points[mid].t < t) {
      lo = mid + 1;
    } else {
      hi = mid;
    }
  }
  if (lo > 0 && Math.abs(points[lo - 1].t - t) <= Math.abs(points[lo].t - t)) {
    return lo - 1;
  }
  return lo;
}
