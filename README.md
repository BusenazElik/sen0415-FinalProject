# Anomaly Panel – a Grafana panel plugin with in-browser AI anomaly detection

**SEN0415 Advanced Web Programming – Final Project (Fall 2026)**

**Developed by Busenaz Elik – 2100005914** (individual project)

A Grafana **panel plugin** that draws time series, adds interactive features
(options, tooltip, clickable legend, threshold line) and detects anomalies **in the browser**
with a small neural network trained by **TensorFlow.js** on the data Grafana provides.
It can run on live data streamed over **WebSocket (Grafana Live)** and measures its own
accuracy (precision / recall / F1) against ground truth.

![Validation experiment: AI v3 vs v1 vs z-score on live data](docs/img/screenshot-validation.png)

- **Demo video (YouTube):** https://youtu.be/zAiWbuCASwQ
- Plugin ID: `busenazelik-anomaly-panel`

---

## Contents

1. [Features](#features)
2. [Architecture](#architecture)
3. [Installation and running](#installation-and-running)
4. [Using the panel](#using-the-panel)
5. [The AI part: method](#the-ai-part-method)
6. [Experiments and results](#experiments-and-results)
7. [Limitations and future work](#limitations-and-future-work)
8. [Tests and code quality](#tests-and-code-quality)
9. [Project structure](#project-structure)
10. [Requested bonuses](#requested-bonuses)

---

## Features

**Required part**
- Builds with the official Grafana plugin tooling and loads in Grafana.
- The developer name is always visible in the panel: *"Developed by Busenaz Elik (2100005914) · SEN0415 Fall 2026"*
  (also when the panel has no data).

**Panel**
- Draws real data from any Grafana query (tested with *TestData* and *Grafana Live*), multiple series, own SVG renderer.
- Options: draw mode (line / points / area), line width, legend, tooltip, series counter, threshold line (value + color).
- Interactivity: hover tooltip with crosshair (time, values, anomaly scores), clickable legend (hide / show a series; the Y axis rescales).
- Responsive: number of axis ticks follows the panel size, "nice" ticks (round minutes and round numbers), tooltip never leaves the panel, header text shortens instead of overlapping.

**Live data (WebSocket)**
- `scripts/live-generator.mjs` pushes one value per second to Grafana's HTTP push API; Grafana streams it to the panel over WebSocket (Grafana Live).
- The generator injects random spikes and sends a `spike` (0/1) field as **ground truth**.

**AI (in the browser)**
- A neural forecaster (TensorFlow.js) is trained in the browser on the panel's own data; no server, no API key, no data leaves the dashboard.
- Compared with a classic statistical baseline (rolling z-score); separate thresholds per detector.
- Progressive learning on live data: trains as soon as enough points arrived and retrains each time the data doubles.
- **Automatic evaluation**: when a ground truth field is present, the panel shows precision / recall / F1 of both detectors and a **threshold sweep** (best F1 per detector).
- TensorFlow.js is **lazy-loaded** in a separate chunk (`module.js` 890 KB → 28 KB).

---

## Architecture

```mermaid
flowchart LR
  G[live-generator.mjs<br/>value + spike label] -- HTTP push --> GL[Grafana Live]
  TD[TestData DB] --> Q
  GL -- WebSocket --> Q[Panel query<br/>DataFrames]
  Q --> E[extractSeries<br/>series + ground truth]
  E --> R[SVG chart<br/>tooltip, legend, threshold]
  E --> H[useAnomalyDetection hook]
  H --> Z[rolling z-score<br/>baseline]
  H --> F[TF.js forecaster<br/>train in browser]
  Z --> M[anomaly markers]
  F --> M
  M --> R
  E --> V[evaluate<br/>P / R / F1, threshold sweep]
  V --> R
```

| File | Responsibility |
|---|---|
| `src/components/SimplePanel.tsx` | Rendering, interaction, status line, evaluation display |
| `src/module.ts`, `src/types.ts` | Panel options |
| `src/utils/series.ts` | DataFrame → series (+ ground truth), nearest point search |
| `src/utils/ticks.ts` | Nice time / number ticks |
| `src/ai/detectors.ts` | z-score, Hampel filter, robust statistics, evaluation, threshold sweep (pure functions) |
| `src/ai/forecaster.ts` | TensorFlow.js model: windows, training, calibration, scoring |
| `src/ai/useAnomalyDetection.ts` | React hook: when to train, when to score |
| `scripts/live-generator.mjs` | Live data + ground truth generator |

---

## Installation and running

### Requirements
- Node.js **24.5+** (see `.nvmrc`) and npm
- Docker with Docker Compose (Docker Desktop on Windows/macOS)
- On Windows: WSL 2 (Ubuntu 22.04); keep the project inside the WSL home folder

### Build and start

```bash
git clone https://github.com/BusenazElik/sen0415-FinalProject.git
cd sen0415-FinalProject
npm install

# Terminal 1 – build the plugin and rebuild on every change
npm run dev

# Terminal 2 – start Grafana in Docker with the plugin mounted
npm run server
```

Open <http://localhost:3000> (anonymous admin access is enabled by the dev setup; if asked, `admin` / `admin`).

Production build: `npm run build` (output in `dist/`).

### Live data (optional, for the WebSocket and evaluation features)

1. In Grafana: **Administration → Users and access → Service accounts → Add service account** (role *Admin*) → **Add service account token** → copy the token.
2. In a third terminal:

```bash
export GRAFANA_TOKEN=glsa_...   # never commit this token
npm run live
```

Optional environment variables: `GRAFANA_URL` (default `http://localhost:3000`), `STREAM` (`anomaly`), `INTERVAL_MS` (`1000`), `SPIKE_PROB` (`0.03`).

### Demo dashboard

`provisioning/dashboards/anomaly-live-demo.json` contains the dashboard used for the experiments
(two panels on the live stream: *AI v3 (robust)* and *AI v1*). It is provisioned automatically by `npm run server`.

---

## Using the panel

1. Add a visualization and choose **Anomaly-Panel**.
2. Data:
   - **TestData DB** → *Random Walk* (static data), or
   - **-- Grafana --** → *Live Measurements* → channel `stream/anomaly/sensor` (live data, needs the generator).
3. Options:

| Category | Option | Default |
|---|---|---|
| Display | Draw mode (line / points / area), line width, legend, tooltip, series counter | line, 1.5, on, on, off |
| Threshold | Threshold line, value, color | off, 50, red |
| AI anomaly detection | Enable, detector (AI / z-score / compare both) | on, compare both |
| | AI threshold (σ), z-score threshold (σ) | 6, 4 |
| | Window size, training epochs | 16, 30 |
| | Robust inputs (v2) | on |
| | Ground truth field | `spike` |

Markers: **red ring** = AI anomaly, **orange diamond** = z-score anomaly, **grey triangle** on the X axis = injected spike (ground truth).
The **↻ Retrain** button retrains the model on the current data.

![Name visible in the panel (first version)](docs/img/screenshot-name-visible.png)
![Rendering TestData series](docs/img/screenshot-timeseries.png)

---

## The AI part: method

### Idea
Instead of sending data to an external AI service, the panel **trains a small model on the data Grafana already gives it, inside the browser**.
The model learns what "normal" looks like for *this* series and flags points it cannot explain.
Everything is measured against a classic baseline and, on live data, against ground truth.

### Detectors

**Baseline – rolling z-score.** For each point, the mean and standard deviation of the previous *W* points are computed;
the score is `|x − mean| / std`.

**AI – neural forecaster (TensorFlow.js).**
- Input: the previous *W* = 16 values, each shifted by the last value of the window and divided by the typical step size
  (robust spread of first differences). The network therefore learns the *shape of recent change*, not the absolute level, which makes it robust to drift.
- Model: Dense(32, ReLU) → Dense(16, ReLU) → Dense(1), Adam (lr 0.01), 30 epochs, batch 32.
- Output: the predicted next step. The anomaly score is the **prediction error** in robust standard deviations.

### Three versions (each one fixes a problem measured in the previous one)

| Version | Change | Problem it fixes |
|---|---|---|
| **v1** | Raw input windows, MSE loss, threshold calibrated on training residuals | – |
| **v2** | **Hampel filter** on the *input* history (spikes replaced by the local median) + **Huber loss** | "Echo": a spike stays inside the input window for 16 steps and corrupts the next predictions → clusters of false alarms after each spike |
| **v3** | Time-ordered split: train on the first 80 % of windows, **calibrate the threshold on the last 20 % (never seen by the model)** | Overfitting: with little data the training error is unrealistically small → almost every new point looks anomalous |

Additional design decisions:
- Robust statistics (median / MAD) for all thresholds, so anomalies do not hide themselves by inflating the spread.
- Training only when settings change, on *Retrain*, or when the live data has doubled; every refresh is only *scored* (cheap inference), which keeps a 1 Hz live stream smooth.
- Separate thresholds for AI and z-score, because the two scores are scaled differently (see results).

### Evaluation
The generator labels every injected spike. The panel compares each detector's flags point by point with these labels
(TP / FP / FN → precision, recall, F1) and runs a **threshold sweep** (2 … 12 σ) to report each detector's best F1,
so detectors can be compared independently of one threshold.

---

## Experiments and results

All live experiments use the same generator: random walk + slow sine wave + single-point spikes of ±6…12 (probability 3 % per second),
1 point per second, *W* = 16.

### Experiment 1 – Static data without real anomalies (TestData Random Walk, 2 series, 6 h)

| Threshold | AI flags | z-score flags |
|---|---|---|
| 3 σ | **0** | 37 |
| 2 σ | 54 | 259 |
| 5 σ | 0 | 0 |

A random walk has no real anomalies. The z-score marks trend changes as anomalies (false positives); the AI model learned the normal step size and stays quiet.

![Experiment 1, 3σ](docs/img/exp1-randomwalk-k3.png)

### Experiment 2 – Live data, v1 and the "echo" problem (counted manually)

| Run | True spikes | AI flags | AI recall | AI precision | z-score precision |
|---|---|---|---|---|---|
| v1, first minutes | 8 | 45 | 100 % | 18 % | 57 % |
| v2 | 6 | 18 | 100 % | 33 % | 46 % |
| v1, later | 10 | 35 | 100 % | 29 % | ≈ 45 % |

Both detectors find every spike, but v1 produces clusters of false alarms right after each spike (echo).
v2 removes the clusters; however, the manual counts were small and taken at different times, so the differences were not reliable.
This motivated **automatic evaluation against ground truth**.

![v1 echo clusters](docs/img/screenshot-live-v1-echo.png)

### Experiment 3 – Automatic evaluation, side-by-side panels on the same live stream

**Overfitting found.** Right after restarting the stream (≈ 70 points), v2 calibrated on its own training data gave
precision **3 %** (38 false alarms on a normal descending segment). → **v3** (held-out calibration).

![v2 overfitting](docs/img/exp3-v2-overfitting.png)

**v3 vs v1 vs z-score (same data, same threshold 3σ for both detectors):**

| Snapshot | True spikes | AI v3 F1 | AI v1 F1 | z-score F1 |
|---|---|---|---|---|
| 21:09 | 22 | **0.88** (P 79 %, R 100 %) | 0.70 | 0.64 (R 86 %) |
| 21:10 | 22 | **0.79** (P 65 %, R 100 %) | 0.61 | 0.63 (R 86 %) |
| 21:11 | 21 | **0.79** (P 66 %, R 100 %) | 0.63 | 0.61 (R 86 %) |

![Experiment 3](docs/img/screenshot-experiment3-v3-vs-v1.png)

**Same threshold is not a fair comparison.** At 3.5σ the z-score's precision rose from ≈ 50 % to 76 % (F1 0.79) while the AI's precision did not change (F1 0.77):

![Threshold 3.5σ](docs/img/exp3-threshold-3_5.png)

**Threshold sweep (best F1 per detector, 22 true spikes):**

| Detector | F1 at 3σ | Best F1 | Best threshold |
|---|---|---|---|
| AI v3 (robust) | 0.71 | **0.98** | 6 σ |
| AI v1 | 0.39 | 0.52 | 6 σ |
| z-score | 0.69 | 0.84 | 4 σ |

![Threshold sweep](docs/img/exp3-threshold-sweep.png)

### Validation – fixed thresholds on new data (main result)

The best thresholds above were chosen *on the evaluated data*, which overestimates performance.
To get an honest number, the thresholds were fixed (**AI 6σ, z-score 4σ**) and both panels ran for 15 minutes on **new** data:

| Detector | True spikes | Precision | Recall | **F1** |
|---|---|---|---|---|
| **AI v3 (robust)** | 16 | 89 % | **100 %** | **0.94** |
| AI v1 | 16 | 79 % | 94 % | 0.86 |
| z-score | 16 | 86 % | 75 % | 0.80 |

![Validation](docs/img/screenshot-validation.png)

### Conclusions
1. The in-browser AI detector (v3) **outperforms the statistical baseline** on held-out live data (F1 0.94 vs 0.80).
   The difference comes mainly from **recall**: the z-score misses spikes that arrive close together
   (the first spike inflates the window's standard deviation), the AI misses none.
2. **Robust inputs (Hampel + Huber) are the most important component**: they improved F1 in every paired measurement at the same threshold (+0.08 … +0.32).
3. **Calibration matters as much as the model**: calibrating on training data (v2) produced 3 % precision; held-out calibration (v3) fixed it.
4. **Comparisons must be threshold-independent**: at a single shared threshold the methods looked equal or reversed; the sweep and the held-out validation show the real difference.

---

## Limitations and future work

- Synthetic data with single-point spikes only; level shifts, slow drifts or seasonal anomalies were not tested.
- Each evaluation window contains only 16–30 spikes; results vary between snapshots (e.g. AI v3 F1 0.79–0.88 at 3σ). Longer runs with fixed seeds would give confidence intervals.
- The best threshold moves between sessions (AI 6–8σ, z-score 4–4.5σ); an automatic, held-out threshold choice would be better than a fixed slider.
- Remaining AI false alarms are at sharp turning points of the wave and right next to spikes.
- Evaluation is an exact point match; a tolerance window would be needed for real data.
- A short pause of the generator (seen once in the data) produces a straight line and a burst of points.
- At most 3 series are analysed by the AI; TensorFlow.js adds ≈ 1 MB (lazy-loaded).

---

## Tests and code quality

```bash
npm run typecheck   # TypeScript
npm run lint        # ESLint (incl. React hooks rules)
npm run test:ci     # 29 unit tests (Jest)
npm run e2e         # end-to-end tests (Playwright, needs `npm run server`)
```

- **Unit tests** (`src/**/*.test.ts`): z-score, Hampel filter, robust statistics, Jaccard, precision / recall / F1, threshold sweep, DataFrame → series with ground truth, nearest point search, nice ticks.
- **End-to-end tests** (`tests/panel.spec.ts`): developer name visible with and without data, chart, legend, tooltip on hover, series counter, threshold line.
- **GitHub Actions** runs type checking, lint, unit tests, build and e2e tests on every push.
- Pure logic is separated from rendering and from TensorFlow (testable without a browser); every source file has a header with the author.

---

## Project structure

```
src/
  components/SimplePanel.tsx    panel UI
  ai/detectors.ts               baseline, Hampel, metrics (pure)
  ai/forecaster.ts              TensorFlow.js forecaster (lazy-loaded)
  ai/useAnomalyDetection.ts     training / scoring hook
  utils/series.ts               DataFrame -> series
  utils/ticks.ts                axis ticks
  module.ts, types.ts           options
  **/*.test.ts                  unit tests
scripts/live-generator.mjs      live data + ground truth
tests/panel.spec.ts             e2e tests
provisioning/                   Grafana datasources and dashboards for development
docs/img/                       screenshots
```

---

## Requested bonuses

| Bonus (from the assignment) | What was done | Requested |
|---|---|---|
| Datasource usage | Real data from TestData and Grafana Live (`-- Grafana --` data source) | 1 |
| Panel ops | 8 options (draw mode, width, legend, tooltip, counter, threshold value/color), hover tooltip + crosshair, clickable legend, responsive ticks/layout, custom SVG renderer, anomaly markers, ground truth markers, evaluation line | up to 15 |
| WebSocket | Live data over Grafana Live (WebSocket) with own generator | 5 |
| AI | In-browser TF.js forecaster trained on Grafana data; baseline comparison; three measured iterations (echo → robust inputs, overfitting → held-out calibration); automatic evaluation with ground truth; threshold sweep; held-out validation | up to 10 |
| GitHub | Repository: https://github.com/BusenazElik/sen0415-FinalProject | 1 |
| Documentation | This README | 1 |
| Good code | TypeScript, separated pure logic, React hooks rules, lazy loading, CI | up to 3 |
| Test | 29 unit tests + 6 e2e tests, run in CI | 1 |
| YouTube | Demo video: https://youtu.be/zAiWbuCASwQ | 1 |
| VBB | Original idea (model trained on the dashboard's own data, in the browser), research method (baseline, ablation, ground truth, held-out validation), iterative working style visible in the commit history | – |

---

*Developed by Busenaz Elik (2100005914) – SEN0415 Advanced Web Programming, İstanbul Kültür University, Fall 2026.*
