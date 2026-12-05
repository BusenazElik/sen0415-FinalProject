/**
 * SEN0415 Advanced Web Programming - Final Project
 * Developed by Busenaz Elik (2100005914), Fall 2026
 *
 * AI detector: a small neural network trained in the browser with TensorFlow.js.
 * It learns to predict the next value from the previous `windowSize` values.
 * Points the model cannot predict (large residual) are flagged as anomalies.
 */
import * as tf from '@tensorflow/tfjs';
import { DetectionResult, robustStats } from './detectors';

export interface ForecastModel {
  model: tf.Sequential;
  windowSize: number;
  scale: number; // typical step size of the series, used for normalisation
  residualCenter: number; // robust center of training residuals
  residualSpread: number; // robust spread of training residuals
  finalLoss: number;
}

/** Robust typical step size (spread of first differences). */
export function diffScale(values: number[]): number {
  const diffs: number[] = [];
  for (let i = 1; i < values.length; i++) {
    diffs.push(values[i] - values[i - 1]);
  }
  return diffs.length > 0 ? robustStats(diffs).spread : 1;
}

/**
 * Builds (window -> next value) training pairs.
 * Each window is shifted by its own last value, so the network learns the
 * shape of recent change instead of the absolute level (robust to drift).
 */
export function buildWindows(values: number[], windowSize: number, scale: number): { xs: number[][]; ys: number[] } {
  const xs: number[][] = [];
  const ys: number[] = [];
  for (let i = windowSize; i < values.length; i++) {
    const last = values[i - 1];
    const w: number[] = [];
    for (let j = i - windowSize; j < i; j++) {
      w.push((values[j] - last) / scale);
    }
    xs.push(w);
    ys.push((values[i] - last) / scale);
  }
  return { xs, ys };
}

export function predictResiduals(model: tf.Sequential, values: number[], windowSize: number, scale: number): number[] {
  const { xs, ys } = buildWindows(values, windowSize, scale);
  if (xs.length === 0) {
    return [];
  }
  const out = tf.tidy(() => (model.predict(tf.tensor2d(xs)) as tf.Tensor).flatten());
  const preds = Array.from(out.dataSync());
  out.dispose();
  return ys.map((y, i) => Math.abs(preds[i] - y));
}

export async function trainForecaster(
  values: number[],
  windowSize: number,
  epochs: number,
  onEpoch?: (epoch: number, loss: number) => void
): Promise<ForecastModel> {
  await tf.ready();

  const scale = diffScale(values);
  const { xs, ys } = buildWindows(values, windowSize, scale);
  if (xs.length < 20) {
    throw new Error(`need at least ${windowSize + 20} points to train`);
  }

  const model = tf.sequential();
  model.add(tf.layers.dense({ inputShape: [windowSize], units: 32, activation: 'relu' }));
  model.add(tf.layers.dense({ units: 16, activation: 'relu' }));
  model.add(tf.layers.dense({ units: 1 }));
  model.compile({ optimizer: tf.train.adam(0.01), loss: 'meanSquaredError' });

  const xT = tf.tensor2d(xs);
  const yT = tf.tensor2d(ys, [ys.length, 1]);
  let finalLoss = NaN;
  try {
    await model.fit(xT, yT, {
      epochs,
      batchSize: 32,
      shuffle: true,
      verbose: 0,
      callbacks: {
        onEpochEnd: (epoch, logs) => {
          finalLoss = logs?.loss ?? NaN;
          onEpoch?.(epoch + 1, finalLoss);
        },
      },
    });
  } finally {
    xT.dispose();
    yT.dispose();
  }

  const { center, spread } = robustStats(predictResiduals(model, values, windowSize, scale));
  return { model, windowSize, scale, residualCenter: center, residualSpread: spread, finalLoss };
}

/** Scores every point with an already trained model (fast, no training). */
export function scoreWithModel(fm: ForecastModel, values: number[], k: number): DetectionResult {
  const n = values.length;
  const scores = new Array<number>(n).fill(0);
  const flags = new Array<boolean>(n).fill(false);
  const residuals = predictResiduals(fm.model, values, fm.windowSize, fm.scale);
  for (let j = 0; j < residuals.length; j++) {
    const i = j + fm.windowSize;
    scores[i] = (residuals[j] - fm.residualCenter) / fm.residualSpread;
    flags[i] = scores[i] > k;
  }
  return { scores, flags };
}
