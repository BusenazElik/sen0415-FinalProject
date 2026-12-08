/* global process */
/**
 * SEN0415 Advanced Web Programming - Final Project
 * Developed by Busenaz Elik (2100005914), Fall 2026
 *
 * Live data generator for Grafana Live (WebSocket).
 * Pushes one "sensor" value per second to Grafana's HTTP push API;
 * Grafana streams it to dashboards over WebSocket.
 *
 * Signal = random walk + slow wave + (rarely) an injected spike.
 * Injected spikes are printed to the console as ground truth.
 *
 * Usage:
 *   export GRAFANA_TOKEN=glsa_...   (service account token, never commit it)
 *   npm run live
 */
const GRAFANA_URL = process.env.GRAFANA_URL ?? 'http://localhost:3000';
const TOKEN = process.env.GRAFANA_TOKEN;
const STREAM = process.env.STREAM ?? 'anomaly';
const INTERVAL_MS = Number(process.env.INTERVAL_MS ?? 1000);
const SPIKE_PROB = Number(process.env.SPIKE_PROB ?? 0.03);

if (!TOKEN) {
  console.error('GRAFANA_TOKEN is not set. Run: export GRAFANA_TOKEN=glsa_...');
  process.exit(1);
}

let level = 50;
let tick = 0;
let spikes = 0;

// Standard normal random number (Box-Muller)
function gaussian() {
  const u = 1 - Math.random();
  const v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

async function pushOne() {
  tick++;
  level += gaussian() * 0.4; // random walk
  let value = level + 4 * Math.sin(tick / 40); // slow wave (normal behaviour)

  let spike = 0;
  if (tick > 60 && Math.random() < SPIKE_PROB) {
    spike = (Math.random() < 0.5 ? -1 : 1) * (6 + Math.random() * 6);
    value += spike;
    spikes++;
  }

  // Influx line protocol: <measurement> <field>=<value>
    const body = `sensor value=${value.toFixed(3)},spike=${spike !== 0 ? 1 : 0}`;
  try {
    const res = await fetch(`${GRAFANA_URL}/api/live/push/${STREAM}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'text/plain' },
      body,
    });
    if (!res.ok) {
      console.error(`Push failed: HTTP ${res.status} ${await res.text()}`);
      return;
    }
  } catch (err) {
    console.error(`Grafana not reachable at ${GRAFANA_URL}: ${err.message}`);
    return;
  }

  const time = new Date().toLocaleTimeString();
  if (spike !== 0) {
    console.log(`${time}  SPIKE #${spikes}  ${spike > 0 ? '+' : ''}${spike.toFixed(2)}  -> ${value.toFixed(2)}`);
  } else if (tick % 10 === 0) {
    console.log(`${time}  sent ${tick} points (spikes so far: ${spikes})`);
  }
}

console.log(`Pushing to ${GRAFANA_URL}  channel: stream/${STREAM}/sensor  every ${INTERVAL_MS} ms`);
setInterval(pushOne, INTERVAL_MS);
