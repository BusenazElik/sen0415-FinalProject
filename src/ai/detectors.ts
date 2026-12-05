/**
 * SEN0415 Advanced Web Programming - Final Project
 * Developed by Busenaz Elik (2100005914), Fall 2026
 *
 * Pure statistical helpers (no TensorFlow): baseline detector and comparison metrics.
 */
export interface DetectionResult {
  scores: number[]; // anomaly score per point (in σ units)
  flags: boolean[]; // true = anomaly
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
