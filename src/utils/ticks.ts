/**
 * SEN0415 Advanced Web Programming - Final Project
 * Developed by Busenaz Elik (2100005914), Fall 2026
 *
 * "Nice" axis ticks: round times (…:00, …:30) and round numbers (40, 45, 50).
 */
const SEC = 1000;
const MIN = 60 * SEC;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

const TIME_STEPS = [
  ...[1, 2, 5, 10, 15, 30].map((s) => s * SEC),
  ...[1, 2, 5, 10, 15, 30].map((m) => m * MIN),
  ...[1, 2, 3, 6, 12].map((h) => h * HOUR),
  ...[1, 2, 7].map((d) => d * DAY),
];

/** Round time ticks between tMin and tMax (at most maxTicks) and a matching label format. */
export function timeTicks(tMin: number, tMax: number, maxTicks: number): { ticks: number[]; format: string } {
  const span = Math.max(tMax - tMin, 1);
  const step = TIME_STEPS.find((s) => span / s <= maxTicks) ?? TIME_STEPS[TIME_STEPS.length - 1];
  const ticks: number[] = [];
  for (let t = Math.ceil(tMin / step) * step; t <= tMax; t += step) {
    ticks.push(t);
  }
  let format = 'HH:mm';
  if (step < MIN) {
    format = 'HH:mm:ss';
  } else if (step >= DAY) {
    format = 'MM/DD';
  } else if (span > DAY) {
    format = 'MM/DD HH:mm';
  }
  return { ticks, format };
}

/** Round number ticks (step 1, 2 or 5 × 10^n) between min and max. */
export function niceTicks(min: number, max: number, maxTicks: number): number[] {
  const span = max - min;
  if (!(span > 0) || maxTicks < 1) {
    return [min];
  }
  const rough = span / maxTicks;
  const mag = Math.pow(10, Math.floor(Math.log10(rough)));
  const norm = rough / mag;
  let nice = 10;
  if (norm <= 1) {
    nice = 1;
  } else if (norm <= 2) {
    nice = 2;
  } else if (norm <= 5) {
    nice = 5;
  }
  const step = nice * mag;
  const ticks: number[] = [];
  for (let v = Math.ceil(min / step) * step; v <= max + step * 1e-9; v += step) {
    ticks.push(Number(v.toFixed(10)));
  }
  return ticks;
}
