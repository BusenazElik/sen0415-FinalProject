/**
 * SEN0415 Advanced Web Programming - Final Project
 * Developed by Busenaz Elik (2100005914), Fall 2026
 *
 * React hook for anomaly detection.
 * - Trains the AI model when settings change, on "Retrain", as soon as enough
 *   (live) data has arrived, and again each time the data doubles
 *   (progressive learning: 36 -> 72 -> 144 ... points).
 * - Every data refresh is scored with the existing model (cheap, no training).
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { AiMethod } from '../types';
import { Series } from '../utils/series';
import { DetectionResult, rollingZScore } from './detectors';
import { ForecastModel, scoreWithModel, trainForecaster } from './forecaster';

export const MAX_AI_SERIES = 3;
export const MAX_TRAIN_POINTS = 2000;

export interface SeriesDetection {
  ai?: DetectionResult;
  z?: DetectionResult;
}

export interface TrainingState {
  active: boolean;
  epoch: number;
  name: string;
  error?: string;
}

interface Params {
  series: Series[];
  enabled: boolean;
  method: AiMethod;
  windowSize: number;
  epochs: number;
  k: number; // AI threshold
  kz: number; // z-score threshold
  retrainToken: number;
  robust: boolean;
}

export function useAnomalyDetection({ series, enabled, method, windowSize, epochs, k, kz, retrainToken, robust }: Params) {
  // Refs are only touched inside effects (never during render)
  const modelStore = useRef(new Map<string, ForecastModel>());
  const latestSeries = useRef(series);

  // State used for rendering
  const [models, setModels] = useState<ReadonlyMap<string, ForecastModel>>(() => new Map());
  const [training, setTraining] = useState<TrainingState>({ active: false, epoch: 0, name: '' });

  const useAi = enabled && method !== 'zscore';
  const targets = series.slice(0, MAX_AI_SERIES);
  const namesKey = targets.map((s) => s.name).join('|');
  const need = windowSize + 30;
  const have = targets.length > 0 ? Math.min(...targets.map((s) => s.points.length)) : 0;
  const enoughData = targets.length > 0 && have >= need;

  // Changes each time the available data doubles (36, 72, 144, ... points) -> triggers retraining
  const growthStep = enoughData ? Math.floor(Math.log2(Math.min(have, MAX_TRAIN_POINTS) / need)) : -1;

  // Keep the newest data available to the training effect
  useEffect(() => {
    latestSeries.current = series;
  }, [series]);

  // Free GPU memory when the panel is removed
  useEffect(() => {
    const store = modelStore.current;
    return () => {
      store.forEach((m) => m.model.dispose());
      store.clear();
    };
  }, []);

  // (Re)train
  useEffect(() => {
    if (!useAi || !enoughData) {
      return;
    }
    let cancelled = false;

    const run = async () => {
      const store = modelStore.current;
      store.forEach((m) => m.model.dispose());
      store.clear();
      setModels(new Map());

      try {
        for (const s of latestSeries.current.slice(0, MAX_AI_SERIES)) {
          if (cancelled) {
            return;
          }
          setTraining({ active: true, epoch: 0, name: s.name });
          const values = s.points.slice(-MAX_TRAIN_POINTS).map((p) => p.v);
          const fm = await trainForecaster(values, windowSize, epochs, robust, (epoch) => {
            if (!cancelled) {
              setTraining((t) => ({ ...t, epoch }));
            }
          });
          if (cancelled) {
            fm.model.dispose();
            return;
          }
          store.set(s.name, fm);
          setModels(new Map(store));
        }
        if (!cancelled) {
          setTraining({ active: false, epoch: 0, name: '' });
        }
      } catch (e) {
        if (!cancelled) {
          setTraining({ active: false, epoch: 0, name: '', error: e instanceof Error ? e.message : String(e) });
        }
      }
    };

    run();
    return () => {
      cancelled = true;
    };
  }, [useAi, enoughData, windowSize, epochs, retrainToken, growthStep, namesKey, robust]);

  // Score the current data on every refresh (no training here)
  const detections = useMemo(() => {
    const out: Record<string, SeriesDetection> = {};
    if (!enabled) {
      return out;
    }
    for (const s of series.slice(0, MAX_AI_SERIES)) {
      const values = s.points.map((p) => p.v);
      const det: SeriesDetection = {};
      if (method !== 'ai') {
        det.z = rollingZScore(values, windowSize, kz);
      }
      const fm = models.get(s.name);
      if (method !== 'zscore' && fm && fm.windowSize === windowSize && fm.robust === robust) {
        det.ai = scoreWithModel(fm, values, k);
      }
      out[s.name] = det;
    }
    return out;
  }, [series, enabled, method, windowSize, k, kz, models, robust]);

  const waiting = useAi && !enoughData ? { have, need } : null;
  return { detections, training, waiting };
}
