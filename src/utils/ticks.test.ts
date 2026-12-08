/**
 * SEN0415 Advanced Web Programming - Final Project
 * Unit tests - Developed by Busenaz Elik (2100005914), Fall 2026
 */
import { niceTicks, timeTicks } from './ticks';

const MIN = 60 * 1000;

describe('timeTicks', () => {
  it('puts ticks on whole minutes for a 5 minute range', () => {
    const start = 1_700_000_000_000 + 17_000; // not on a minute boundary
    const { ticks, format } = timeTicks(start, start + 5 * MIN, 6);
    expect(ticks.length).toBeGreaterThanOrEqual(4);
    expect(ticks.every((t) => t % MIN === 0)).toBe(true);
    expect(format).toBe('HH:mm');
  });

  it('uses seconds in the label for very short ranges', () => {
    const { format } = timeTicks(0, 20_000, 5);
    expect(format).toBe('HH:mm:ss');
  });

  it('never returns more ticks than requested', () => {
    const { ticks } = timeTicks(0, 6 * 60 * MIN, 4);
    expect(ticks.length).toBeLessThanOrEqual(4);
  });
});

describe('niceTicks', () => {
  it('uses round steps', () => {
    expect(niceTicks(0, 10, 5)).toEqual([0, 2, 4, 6, 8, 10]);
  });

  it('starts at the first multiple of the step inside the range', () => {
    expect(niceTicks(37.2, 63.1, 6)).toEqual([40, 45, 50, 55, 60]);
    expect(niceTicks(37.2, 63.1, 5)).toEqual([40, 50, 60]);
  });

  it('returns a single tick for an empty range', () => {
    expect(niceTicks(5, 5, 5)).toEqual([5]);
  });
});
