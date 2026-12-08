/**
 * SEN0415 Advanced Web Programming - Final Project
 * Developed by Busenaz Elik (2100005914), Fall 2026
 *
 * Pure statistical helpers (no TensorFlow): baseline detector, input cleaning,
 * comparison and evaluation metrics.
 */
export interface DetectionResult {
  scores: number[]; // anomaly score per point (in σ units)
  flags: boolean[]; // true = anomaly
}

export interface EvalResult {
  tp: number; // flagged and really an anomaly
  fp: number; // flagged but normal (false alarm)
  fn: number; // real anomaly that was missed
  precision: number;
  recall: number;
  f1: number;
}

export function median(values: number[]): number {
  if (values.length === 0) {
    return 0;
  }
  const s = [...values].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 === 0 ? (s[mid - 1] + s[mid]) / 2 : s[mid];
}

/**
 * Robust center and spread: median and scaled MAD.
 * For normal data the spread ≈ standard deviation, but unlike std it is not
 * inflated by the anomalies we are trying to find.
 */
export function robustStats(values: number[]): { center: number; spread: number } {
  const center = median(values);
  const spread = 1.4826 * median(values.map((v) => Math.abs(v - center)));
  if (spread > 1e-9) {
    return { center, spread };
  }
  const mean = values.reduce((a, b) => a + b, 0) / Math.max(values.length, 1);
  const std = Math.sqrt(values.reduce((a, b) => a + (b - mean) * (b - mean), 0) / Math.max(values.length, 1));
  return { center, spread: std > 1e-9 ? std : 1 };
}

/**
 * Baseline: rolling z-score. Each point is compared with the mean and std
 * of the previous `windowSize` points.
 */
export function rollingZScore(values: number[], windowSize: number, k: number): DetectionResult {
  const n = values.length;
  const scores = new Array<number>(n).fill(0);
  const flags = new Array<boolean>(n).fill(false);

  for (let i = windowSize; i < n; i++) {
    let sum = 0;
    let sumSq = 0;
    for (let j = i - windowSize; j < i; j++) {
      sum += values[j];
      sumSq += values[j] * values[j];
    }
    const mean = sum / windowSize;
    const std = Math.sqrt(Math.max(sumSq / windowSize - mean * mean, 0));
    if (std > 1e-9) {
      scores[i] = Math.abs(values[i] - mean) / std;
      flags[i] = scores[i] > k;
    }
  }
  return { scores, flags };
}

/**
 * Hampel filter: replaces points that deviate more than t × (scaled MAD) from
 * the median of their neighbourhood (±half points) with that median.
 * Used to clean the model's *input* history, so that a single spike does not
 * distort the next predictions ("echo" false positives).
 */
export function hampel(values: number[], half = 3, t = 3): number[] {
  const out = values.slice();
  for (let i = 0; i < values.length; i++) {
    const neigh = values.slice(Math.max(0, i - half), Math.min(values.length, i + half + 1));
    const med = median(neigh);
    const mad = 1.4826 * median(neigh.map((v) => Math.abs(v - med)));
    if (mad > 0 && Math.abs(values[i] - med) > t * mad) {
      out[i] = med;
    }
  }
  return out;
}

/** Jaccard similarity of two flag arrays: |A ∩ B| / |A ∪ B| (1 when both are empty). */
export function jaccard(a: boolean[], b: boolean[]): number {
  let inter = 0;
  let union = 0;
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) {
    if (a[i] || b[i]) {
      union++;
      if (a[i] && b[i]) {
        inter++;
      }
    }
  }
  return union === 0 ? 1 : inter / union;
}

export function countFlags(flags: boolean[]): number {
  return flags.reduce((c, f) => c + (f ? 1 : 0), 0);
}

/** Precision, recall and F1 from raw counts. */
export function withRates(tp: number, fp: number, fn: number): EvalResult {
  const precision = tp + fp > 0 ? tp / (tp + fp) : 0;
  const recall = tp + fn > 0 ? tp / (tp + fn) : 0;
  const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;
  return { tp, fp, fn, precision, recall, f1 };
}

/**
 * Compares detector flags with the ground truth, point by point.
 * Points before `start` are ignored (detectors cannot score them).
 */
export function evaluate(flags: boolean[], truth: boolean[], start = 0): EvalResult {
  let tp = 0;
  let fp = 0;
  let fn = 0;
  const n = Math.min(flags.length, truth.length);
  for (let i = start; i < n; i++) {
    if (flags[i] && truth[i]) {
      tp++;
    } else if (flags[i]) {
      fp++;
    } else if (truth[i]) {
      fn++;
    }
  }
  return withRates(tp, fp, fn);
}


/** Thresholds tried by the threshold sweep (in σ). */
export const SWEEP_KS = [2, 2.5, 3, 3.5, 4, 4.5, 5, 6, 7, 8, 10, 12];

/**
 * Threshold sweep: evaluates the scores at several thresholds and returns the one
 * with the best F1. Lets us compare detectors independently of a single threshold.
 */
export function bestThreshold(scores: number[], truth: boolean[], ks: number[] = SWEEP_KS): { k: number; result: EvalResult } {
  let best = { k: ks[0], result: withRates(0, 0, 0) };
  for (const k of ks) {
    const result = evaluate(
      scores.map((s) => s > k),
      truth
    );
    if (result.f1 > best.result.f1) {
      best = { k, result };
    }
  }
  return best;
}
