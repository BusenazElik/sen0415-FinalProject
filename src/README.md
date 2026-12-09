# Anomaly-Panel

Time series panel for Grafana with **in-browser AI anomaly detection**.

Developed by **Busenaz Elik (2100005914)** – SEN0415 Advanced Web Programming, Final Project, Fall 2026.

## Features

- Draws time series from any Grafana query (line / points / area), with tooltip, clickable legend and threshold line.
- Trains a small neural network with TensorFlow.js directly in the browser on the panel's own data and marks anomalies; compares it with a rolling z-score baseline.
- Works with live data streamed over WebSocket (Grafana Live).
- If the data contains a 0/1 ground truth field (default name `spike`), shows precision, recall and F1 of both detectors and the best threshold of each.

## Usage

1. Add a visualization and choose **Anomaly-Panel**.
2. Select a query that returns time series (for example TestData *Random Walk*, or *-- Grafana --* → *Live Measurements*).
3. Adjust the options in the **Display**, **Threshold** and **AI anomaly detection** sections.

Markers: red ring = AI anomaly, orange diamond = z-score anomaly, grey triangle = true (injected) spike.

## Links

- Source code and full documentation: https://github.com/BusenazElik/sen0415-FinalProject
- Demo video: https://youtu.be/zAiWbuCASwQ
