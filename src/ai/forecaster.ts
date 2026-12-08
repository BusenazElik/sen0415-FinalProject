/**
 * SEN0415 Advanced Web Programming - Final Project
 * Developed by Busenaz Elik (2100005914), Fall 2026
 *
 * AI detector: a small neural network trained in the browser with TensorFlow.js.
 * It learns to predict the next value from the previous `windowSize` values.
 * Points the model cannot predict (large residual) are flagged as anomalies.
 *
 * v1: raw input windows, MSE loss.
 * v2 (robust): Hampel-cleaned input windows + Huber loss. This removes the
 *     "echo" false positives that appear after every spike in v1.
 * v3: threshold calibrated on held-out (most recent 20%) windows, not on training data.
 *
 * TensorFlow.js is loaded lazily (separate chunk) the first time a model is trained,
 * so the panel opens fast and z-score-only mode never downloads it.
 */
import type * as TF from '@tensorflow/tfjs';
import { DetectionResult, hampel, robustStats } from './detectors';

type Tf = typeof TF;
let tfPromise: Promise<Tf> | null = null;

/** Loads TensorFlow.js once, on first use. */
export function loadTf(): Promise<Tf> {
  if (!tfPromise) {
    tfPromise = import(/* webpackChunkName: "tfjs" */ '@tensorflow/tfjs');
  }
  return tfPromise;
}

export interface ForecastModel {
  tf: Tf;
  model: TF.Sequential;
  windowSize: number;
  robust: boolean;
  scale: number; // typical step size of the series, used for normalisation
  residualCenter: number; // robust center of held-out residuals
  residualSpread: number; // robust spread of held-out residuals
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
 * Builds (window -> next value) pairs.
 * Windows are taken from `inputs` (raw in v1, Hampel-cleaned in v2) and are
 * shifted by their own last value, so the network learns the shape of recent
 * change instead of the absolute level (robust to drift).
 * Targets always come from the real `targets` values, so real spikes stay detectable.
 */
export function buildWindows(
  targets: number[],
  inputs: number[],
  windowSize: number,
  scale: number
): { xs: number[][]; ys: number[] } {
  const xs: number[][] = [];
  const ys: number[] = [];
  for (let i = windowSize; i < targets.length; i++) {
    const last = inputs[i - 1];
    const w: number[] = [];
    for (let j = i - windowSize; j < i; j++) {
      w.push((inputs[j] - last) / scale);
    }
    xs.push(w);
    ys.push((targets[i] - last) / scale);
  }
  return { xs, ys };
}

function prepareInputs(values: number[], robust: boolean): number[] {
  return robust ? hampel(values) : values;
}

function predictAbsResiduals(tf: Tf, model: TF.Sequential, xs: number[][], ys: number[]): number[] {
  if (xs.length === 0) {
    return [];
  }
  const out = tf.tidy(() => (model.predict(tf.tensor2d(xs)) as TF.Tensor).flatten());
  const preds = Array.from(out.dataSync());
  out.dispose();
  return ys.map((y, i) => Math.abs(preds[i] - y));
}

export async function trainForecaster(
  values: number[],
  windowSize: number,
  epochs: number,
  robust: boolean,
  onEpoch?: (epoch: number, loss: number) => void
): Promise<ForecastModel> {
  const tf = await loadTf();
  await tf.ready();

  const scale = diffScale(values);
  const { xs, ys } = buildWindows(values, prepareInputs(values, robust), windowSize, scale);

  // v3: time-ordered split. The model is trained on the first 80% of the windows and the
  // anomaly threshold is calibrated on the last 20%, which the model has never seen.
  // Calibrating on the training data itself underestimates the error (overfitting) and
  // produces many false alarms on new data.
  const nCal = Math.max(10, Math.floor(xs.length * 0.2));
  const nTrain = xs.length - nCal;
  if (nTrain < 20) {
    throw new Error(`need at least ${windowSize + 30} points to train`);
  }

  const model = tf.sequential();
  model.add(tf.layers.dense({ inputShape: [windowSize], units: 32, activation: 'relu' }));
  model.add(tf.layers.dense({ units: 16, activation: 'relu' }));
  model.add(tf.layers.dense({ units: 1 }));
  const huber = (yTrue: TF.Tensor, yPred: TF.Tensor) => tf.losses.huberLoss(yTrue, yPred);
  model.compile({ optimizer: tf.train.adam(0.01), loss: robust ? huber : 'meanSquaredError' });

  const xT = tf.tensor2d(xs.slice(0, nTrain));
  const yT = tf.tensor2d(ys.slice(0, nTrain), [nTrain, 1]);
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

  // Calibrate the residual distribution on the held-out windows
  const calibration = predictAbsResiduals(tf, model, xs.slice(nTrain), ys.slice(nTrain));
  const { center, spread } = robustStats(calibration);

  return { tf, model, windowSize, robust, scale, residualCenter: center, residualSpread: spread, finalLoss };
}

/** Scores every point with an already trained model (fast, no training). */
export function scoreWithModel(fm: ForecastModel, values: number[], k: number): DetectionResult {
  const n = values.length;
  const scores = new Array<number>(n).fill(0);
  const flags = new Array<boolean>(n).fill(false);
  const { xs, ys } = buildWindows(values, prepareInputs(values, fm.robust), fm.windowSize, fm.scale);
  const residuals = predictAbsResiduals(fm.tf, fm.model, xs, ys);
  for (let j = 0; j < residuals.length; j++) {
    const i = j + fm.windowSize;
    scores[i] = (residuals[j] - fm.residualCenter) / fm.residualSpread;
    flags[i] = scores[i] > k;
  }
  return { scores, flags };
}
