/**
 * SEN0415 Advanced Web Programming - Final Project
 * Unit tests - Developed by Busenaz Elik (2100005914), Fall 2026
 */
import { bestThreshold, countFlags, evaluate, hampel, jaccard, median, robustStats, rollingZScore, withRates } from './detectors';

// Deterministic "noisy" signal around 10 with one spike at index 30
const makeSignal = () => Array.from({ length: 60 }, (_, i) => 10 + 0.5 * Math.sin(i));
const SPIKE_INDEX = 30;

describe('median', () => {
  it('handles odd and even lengths', () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 3, 2])).toBe(2.5);
  });

  it('returns 0 for an empty array', () => {
    expect(median([])).toBe(0);
  });
});

describe('robustStats', () => {
  it('is not pulled away by an outlier', () => {
    const { center } = robustStats([1, 2, 3, 4, 100]);
    expect(center).toBe(3);
  });

  it('never returns a zero spread', () => {
    expect(robustStats([5, 5, 5, 5]).spread).toBeGreaterThan(0);
  });
});

describe('rollingZScore', () => {
  it('flags only the injected spike', () => {
    const values = makeSignal();
    values[SPIKE_INDEX] = 30;
    const result = rollingZScore(values, 16, 4);
    expect(result.flags[SPIKE_INDEX]).toBe(true);
    expect(countFlags(result.flags)).toBe(1);
  });

  it('does not score the first window', () => {
    const result = rollingZScore(makeSignal(), 16, 3);
    expect(result.scores.slice(0, 16).every((s) => s === 0)).toBe(true);
  });
});

describe('hampel', () => {
  it('replaces a spike with the local median', () => {
    const values = makeSignal();
    values[SPIKE_INDEX] = 30;
    const cleaned = hampel(values);
    expect(cleaned[SPIKE_INDEX]).toBeLessThan(12);
  });

  it('leaves (almost) all normal points unchanged', () => {
    const values = makeSignal();
    const cleaned = hampel(values);
    const changed = cleaned.filter((v, i) => v !== values[i]).length;
    expect(changed).toBeLessThanOrEqual(2);
  });

  it('does not modify its input array', () => {
    const values = makeSignal();
    values[SPIKE_INDEX] = 30;
    hampel(values);
    expect(values[SPIKE_INDEX]).toBe(30);
  });
});

describe('jaccard', () => {
  it('computes |A ∩ B| / |A ∪ B|', () => {
    expect(jaccard([true, false, true], [true, true, false])).toBeCloseTo(1 / 3);
  });

  it('returns 1 when both are empty', () => {
    expect(jaccard([false, false], [false, false])).toBe(1);
  });
});

describe('evaluate / withRates', () => {
  const flags = [false, true, true, false, false];
  const truth = [false, true, false, false, true];

  it('counts true positives, false positives and false negatives', () => {
    const r = evaluate(flags, truth);
    expect([r.tp, r.fp, r.fn]).toEqual([1, 1, 1]);
    expect(r.precision).toBeCloseTo(0.5);
    expect(r.recall).toBeCloseTo(0.5);
    expect(r.f1).toBeCloseTo(0.5);
  });

  it('ignores points before start', () => {
    const r = evaluate(flags, truth, 2);
    expect([r.tp, r.fp, r.fn]).toEqual([0, 1, 1]);
  });

  it('returns zeros instead of NaN when there is nothing to count', () => {
    expect(withRates(0, 0, 0)).toEqual({ tp: 0, fp: 0, fn: 0, precision: 0, recall: 0, f1: 0 });
  });
});


describe('bestThreshold', () => {
  it('picks the threshold with the highest F1', () => {
    const scores = [0.5, 5, 1, 3.2, 0.2, 4.8];
    const truth = [false, true, false, false, false, true];
    const best = bestThreshold(scores, truth, [2, 3, 4]);
    // k = 4 flags exactly the two true spikes (F1 = 1); k = 2 or 3 also flags 3.2
    expect(best.k).toBe(4);
    expect(best.result.f1).toBe(1);
  });
});
