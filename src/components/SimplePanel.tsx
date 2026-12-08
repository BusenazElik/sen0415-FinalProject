/**
 * SEN0415 Advanced Web Programming - Final Project
 * Grafana Panel Plugin: busenazelik-anomaly-panel
 * Developed by Busenaz Elik (2100005914), Fall 2026
 */
import React, { useMemo, useState } from 'react';
import { dateTimeFormat, GrafanaTheme2, PanelProps } from '@grafana/data';
import { SimpleOptions } from 'types';
import { css, cx } from '@emotion/css';
import { useStyles2, useTheme2 } from '@grafana/ui';
import { PanelDataErrorView } from '@grafana/runtime';
import { extractSeries, nearestIndex, Point } from '../utils/series';
import { niceTicks, timeTicks } from '../utils/ticks';
import { useAnomalyDetection, SeriesDetection } from '../ai/useAnomalyDetection';
import { bestThreshold, countFlags, evaluate, EvalResult, jaccard, withRates } from '../ai/detectors';

interface Props extends PanelProps<SimpleOptions> {}

export const DEVELOPER_CREDIT = 'Developed by Busenaz Elik (2100005914) · SEN0415 Fall 2026';

const PADDING = { top: 32, right: 16, bottom: 28, left: 56 };
const LEGEND_HEIGHT = 26;
const TOOLTIP_WIDTH = 230;

interface ColoredSeries {
  name: string;
  color: string;
  points: Point[];
  truth?: boolean[];
}

interface HoverRow {
  name: string;
  color: string;
  value: number;
  aiScore?: number;
  zScore?: number;
  isTrueSpike?: boolean;
}

interface Counts {
  tp: number;
  fp: number;
  fn: number;
}

const getStyles = (theme: GrafanaTheme2) => {
  return {
    wrapper: css`
      font-family: ${theme.typography.fontFamily};
      position: relative;
      overflow: hidden;
    `,
    svg: css`
      position: absolute;
      top: 0;
      left: 0;
      display: block;
    `,
    header: css`
      position: absolute;
      top: 4px;
      left: 8px;
      right: 8px;
      z-index: 1;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      font-size: ${theme.typography.bodySmall.fontSize};
    `,
    info: css`
      display: flex;
      align-items: center;
      gap: 10px;
      min-width: 0;
      overflow: hidden;
      white-space: nowrap;
      color: ${theme.colors.text.secondary};
      & > span {
        overflow: hidden;
        text-overflow: ellipsis;
      }
    `,
    infoError: css`
      color: ${theme.colors.error.text};
    `,
    retrain: css`
      flex-shrink: 0;
      cursor: pointer;
      font: inherit;
      color: ${theme.colors.text.primary};
      background: ${theme.colors.background.secondary};
      border: 1px solid ${theme.colors.border.medium};
      border-radius: ${theme.shape.radius.default};
      padding: 0 6px;
      &:hover {
        border-color: ${theme.colors.border.strong};
      }
    `,
    credit: css`
      flex-shrink: 0;
      max-width: 100%;
      overflow: hidden;
      text-overflow: ellipsis;
      color: ${theme.colors.text.secondary};
      background: ${theme.colors.background.secondary};
      padding: 2px 8px;
      border-radius: ${theme.shape.radius.pill};
      white-space: nowrap;
    `,
    axisText: css`
      fill: ${theme.colors.text.secondary};
      font-size: 11px;
    `,
    grid: css`
      stroke: ${theme.colors.border.weak};
      stroke-width: 1;
    `,
    hoverLine: css`
      stroke: ${theme.colors.text.secondary};
      stroke-dasharray: 3 3;
      pointer-events: none;
    `,
    legend: css`
      position: absolute;
      left: ${PADDING.left}px;
      right: 8px;
      bottom: 0;
      height: ${LEGEND_HEIGHT}px;
      display: flex;
      align-items: center;
      gap: 14px;
      overflow-x: auto;
      white-space: nowrap;
      font-size: ${theme.typography.bodySmall.fontSize};
    `,
    legendItem: css`
      display: inline-flex;
      align-items: center;
      gap: 6px;
      cursor: pointer;
      background: none;
      border: none;
      padding: 0;
      font: inherit;
      color: ${theme.colors.text.primary};
      &:hover {
        color: ${theme.colors.text.maxContrast};
      }
    `,
    legendItemHidden: css`
      opacity: 0.4;
      text-decoration: line-through;
    `,
    markerKey: css`
      display: inline-flex;
      align-items: center;
      gap: 4px;
      color: ${theme.colors.text.secondary};
    `,
    evalText: css`
      margin-left: auto;
      padding-left: 12px;
      color: ${theme.colors.text.primary};
      font-weight: ${theme.typography.fontWeightMedium};
    `,
    swatch: css`
      display: inline-block;
      width: 12px;
      height: 3px;
      border-radius: 2px;
      flex-shrink: 0;
    `,
    tooltip: css`
      position: absolute;
      z-index: 2;
      pointer-events: none;
      width: ${TOOLTIP_WIDTH}px;
      padding: 6px 8px;
      background: ${theme.colors.background.primary};
      border: 1px solid ${theme.colors.border.medium};
      border-radius: ${theme.shape.radius.default};
      box-shadow: ${theme.shadows.z2};
      font-size: ${theme.typography.bodySmall.fontSize};
    `,
    tooltipTime: css`
      color: ${theme.colors.text.secondary};
      margin-bottom: 4px;
    `,
    tooltipRow: css`
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    `,
    tooltipName: css`
      display: inline-flex;
      align-items: center;
      gap: 6px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    `,
    tooltipFlag: css`
      padding-left: 18px;
      font-weight: ${theme.typography.fontWeightMedium};
    `,
  };
};

const Credit: React.FC<{ className: string }> = ({ className }) => (
  <div className={className} data-testid="developer-credit">
    {DEVELOPER_CREDIT}
  </div>
);

/** Number of decimals that matches the tick step (e.g. step 0.5 -> 1 decimal). */
function formatTick(v: number, step: number): string {
  const decimals = step > 0 ? Math.min(Math.max(0, -Math.floor(Math.log10(step))), 4) : 1;
  return v.toFixed(decimals);
}

function formatEval(label: string, c: Counts): string {
  const r = withRates(c.tp, c.fp, c.fn);
  return `${label} P ${Math.round(r.precision * 100)}% R ${Math.round(r.recall * 100)}% F1 ${r.f1.toFixed(2)}`;
}

export const SimplePanel: React.FC<Props> = ({ options, data, width, height, fieldConfig, id, timeRange, timeZone }) => {
  const theme = useTheme2();
  const styles = useStyles2(getStyles);
  const truthField = options.truthField ?? '';
  const series = useMemo(() => extractSeries(data.series, truthField), [data.series, truthField]);
  const [hidden, setHidden] = useState<Set<string>>(() => new Set());
  const [hoverX, setHoverX] = useState<number | null>(null);
  const [retrainToken, setRetrainToken] = useState(0);

  const { detections, training, waiting } = useAnomalyDetection({
    series,
    enabled: options.aiEnabled,
    method: options.aiMethod,
    windowSize: options.aiWindow,
    epochs: options.aiEpochs,
    k: options.aiSensitivity,
    kz: options.zSensitivity,
    retrainToken,
    robust: options.aiRobust,
  });

  const sizeClass = css`
    width: ${width}px;
    height: ${height}px;
  `;

  if (series.length === 0) {
    return (
      <div className={cx(styles.wrapper, sizeClass)}>
        <div className={styles.header}>
          <div className={styles.info} />
          <Credit className={styles.credit} />
        </div>
        <PanelDataErrorView fieldConfig={fieldConfig} panelId={id} data={data} needsTimeField needsNumberField />
      </div>
    );
  }

  const aiColor = theme.colors.error.main;
  const zColor = theme.colors.warning.main;
  const truthColor = theme.colors.text.secondary;
  const usesAi = options.aiEnabled && options.aiMethod !== 'zscore';
  const usesZ = options.aiEnabled && options.aiMethod !== 'ai';

  // ---- Colors and visibility --------------------------------------------
  const palette = theme.visualization.palette;
  const colored: ColoredSeries[] = series.map((s, i) => ({
    ...s,
    color: theme.visualization.getColorByName(palette[i % palette.length]),
  }));
  const visible = colored.filter((s) => !hidden.has(s.name));
  const anyTruth = colored.some((s) => s.truth !== undefined);

  const toggleSeries = (name: string) => {
    setHidden((prev) => {
      const next = new Set(prev);
      if (next.has(name)) {
        next.delete(name);
      } else {
        next.add(name);
      }
      return next;
    });
  };

  // ---- AI status text -----------------------------------------------------
  let statusText = '';
  let statusIsError = false;
  if (options.aiEnabled) {
    if (training.error) {
      statusText = `AI error: ${training.error}`;
      statusIsError = true;
    } else if (training.active) {
      statusText = `AI: training on ${training.name} · epoch ${training.epoch}/${options.aiEpochs}`;
    } else if (waiting) {
      statusText = `AI: waiting for data (${waiting.have}/${waiting.need} points)`;
    } else {
      let aiCount = 0;
      let zCount = 0;
      const aAll: boolean[] = [];
      const zAll: boolean[] = [];
      Object.values(detections).forEach((det: SeriesDetection) => {
        if (det.ai) {
          aiCount += countFlags(det.ai.flags);
        }
        if (det.z) {
          zCount += countFlags(det.z.flags);
        }
        if (det.ai && det.z) {
          aAll.push(...det.ai.flags);
          zAll.push(...det.z.flags);
        }
      });
      const parts: string[] = [];
      if (usesAi) {
        parts.push(`AI: ${aiCount} anomalies`);
      }
      if (usesZ) {
        parts.push(`z-score: ${zCount}`);
      }
      // Agreement is only meaningful when at least one detector flagged something
      if (usesAi && usesZ && aAll.length > 0 && aiCount + zCount > 0) {
        parts.push(`agreement ${Math.round(jaccard(aAll, zAll) * 100)}%`);
      }
      statusText = parts.join(' · ');
    }
  }

    // ---- Evaluation against ground truth (only if the data has a truth field)
  let evalText = '';
  if (options.aiEnabled && anyTruth && !training.active && !waiting) {
    const aiSum: Counts = { tp: 0, fp: 0, fn: 0 };
    const zSum: Counts = { tp: 0, fp: 0, fn: 0 };
    const add = (acc: Counts, e: EvalResult) => {
      acc.tp += e.tp;
      acc.fp += e.fp;
      acc.fn += e.fn;
    };
    // Scores and labels of all series, for the threshold sweep
    const aiScores: number[] = [];
    const aiTruth: boolean[] = [];
    const zScores: number[] = [];
    const zTruth: boolean[] = [];
    let trueSpikes = 0;
    let hasAi = false;
    let hasZ = false;
    for (const s of colored) {
      const det = detections[s.name];
      if (!s.truth || !det) {
        continue;
      }
      const start = options.aiWindow;
      trueSpikes += countFlags(s.truth.slice(start));
      if (det.ai) {
        hasAi = true;
        add(aiSum, evaluate(det.ai.flags, s.truth, start));
        aiScores.push(...det.ai.scores.slice(start));
        aiTruth.push(...s.truth.slice(start));
      }
      if (det.z) {
        hasZ = true;
        add(zSum, evaluate(det.z.flags, s.truth, start));
        zScores.push(...det.z.scores.slice(start));
        zTruth.push(...s.truth.slice(start));
      }
    }
    const parts = [`${trueSpikes} true spikes`];
    if (hasAi) {
      parts.push(formatEval('AI', aiSum));
    }
    if (hasZ) {
      parts.push(formatEval('z', zSum));
    }
    // Threshold sweep: best F1 of each detector over several thresholds
    const best: string[] = [];
    if (hasAi) {
      const b = bestThreshold(aiScores, aiTruth);
      best.push(`AI F1 ${b.result.f1.toFixed(2)} @${b.k}σ`);
    }
    if (hasZ) {
      const b = bestThreshold(zScores, zTruth);
      best.push(`z F1 ${b.result.f1.toFixed(2)} @${b.k}σ`);
    }
    evalText = `${parts.join(' · ')} | best: ${best.join(', ')}`;
  }

  // ---- Scales -------------------------------------------------------------
  const chartHeight = options.showLegend ? height - LEGEND_HEIGHT : height;
  const tMin = timeRange.from.valueOf();
  // Live data can arrive after the query's "to" time, so extend the axis to the last point
  let lastPointT = -Infinity;
  for (const s of colored) {
    if (s.points.length > 0) {
      lastPointT = Math.max(lastPointT, s.points[s.points.length - 1].t);
    }
  }
  const tMax = Math.max(timeRange.to.valueOf(), lastPointT);

  let vMin = Infinity;
  let vMax = -Infinity;
  for (const s of visible.length > 0 ? visible : colored) {
    for (const p of s.points) {
      vMin = Math.min(vMin, p.v);
      vMax = Math.max(vMax, p.v);
    }
  }
  if (options.showThreshold) {
    vMin = Math.min(vMin, options.thresholdValue);
    vMax = Math.max(vMax, options.thresholdValue);
  }
  if (vMin === vMax) {
    vMin -= 1;
    vMax += 1;
  }
  const vPad = (vMax - vMin) * 0.05;
  vMin -= vPad;
  vMax += vPad;

  const innerW = Math.max(width - PADDING.left - PADDING.right, 1);
  const innerH = Math.max(chartHeight - PADDING.top - PADDING.bottom, 1);
  const bottomY = PADDING.top + innerH;
  const x = (t: number) => PADDING.left + ((t - tMin) / (tMax - tMin || 1)) * innerW;
  const y = (v: number) => bottomY - ((v - vMin) / (vMax - vMin)) * innerH;

  // Responsive, "nice" ticks: their number depends on the panel size
  const { ticks: xTicks, format: xFormat } = timeTicks(tMin, tMax, Math.max(2, Math.floor(innerW / 110)));
  const yTicks = niceTicks(vMin, vMax, Math.max(2, Math.floor(innerH / 45)));
  const yStep = yTicks.length > 1 ? yTicks[1] - yTicks[0] : vMax - vMin;
  const clipId = `anomaly-clip-${id}`;

  // ---- Hover --------------------------------------------------------------
  let hover: { x: number; t: number; rows: HoverRow[] } | null = null;
  if (options.showTooltip && hoverX !== null && visible.length > 0) {
    const tAtMouse = tMin + ((hoverX - PADDING.left) / innerW) * (tMax - tMin);
    const rows: HoverRow[] = [];
    let snapT = tAtMouse;
    visible.forEach((s, n) => {
      const idx = nearestIndex(s.points, tAtMouse);
      if (idx >= 0) {
        const p = s.points[idx];
        if (n === 0) {
          snapT = p.t;
        }
        const det = detections[s.name];
        rows.push({
          name: s.name,
          color: s.color,
          value: p.v,
          aiScore: det?.ai?.flags[idx] ? det.ai.scores[idx] : undefined,
          zScore: det?.z?.flags[idx] ? det.z.scores[idx] : undefined,
          isTrueSpike: s.truth ? s.truth[idx] : undefined,
        });
      }
    });
    hover = { x: x(snapT), t: snapT, rows };
  }
  const tooltipLeft =
    hover && hover.x + 12 + TOOLTIP_WIDTH > width ? Math.max(hover.x - 12 - TOOLTIP_WIDTH, 0) : (hover?.x ?? 0) + 12;

  const onMouseMove = (e: React.MouseEvent<SVGRectElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const mx = e.clientX - r.left + PADDING.left;
    setHoverX(Math.min(Math.max(mx, PADDING.left), PADDING.left + innerW));
  };

  // ---- Drawing helpers ----------------------------------------------------
  const linePath = (points: Point[]) =>
    points.map((p, j) => `${j === 0 ? 'M' : 'L'}${x(p.t).toFixed(1)},${y(p.v).toFixed(1)}`).join(' ');

  const renderSeries = (s: ColoredSeries) => {
    if (options.drawMode === 'points') {
      const r = Math.max(options.lineWidth, 1.5);
      return (
        <g key={s.name}>
          {s.points.map((p, j) => (
            <circle key={j} cx={x(p.t)} cy={y(p.v)} r={r} fill={s.color} />
          ))}
        </g>
      );
    }
    const d = linePath(s.points);
    const first = s.points[0];
    const last = s.points[s.points.length - 1];
    return (
      <g key={s.name}>
        {options.drawMode === 'area' && (
          <path
            d={`${d} L${x(last.t).toFixed(1)},${bottomY} L${x(first.t).toFixed(1)},${bottomY} Z`}
            fill={s.color}
            fillOpacity={0.15}
            stroke="none"
          />
        )}
        <path d={d} fill="none" stroke={s.color} strokeWidth={options.lineWidth} />
      </g>
    );
  };

  const renderAnomalies = (s: ColoredSeries) => {
    const det = detections[s.name];
    if (!det) {
      return null;
    }
    const z = det.z;
    const ai = det.ai;
    return (
      <g key={`anomalies-${s.name}`} pointerEvents="none">
        {z &&
          s.points.map((p, j) =>
            z.flags[j] ? (
              <rect
                key={`z-${j}`}
                x={x(p.t) - 3}
                y={y(p.v) - 3}
                width={6}
                height={6}
                fill={zColor}
                transform={`rotate(45 ${x(p.t)} ${y(p.v)})`}
              />
            ) : null
          )}
        {ai &&
          s.points.map((p, j) =>
            ai.flags[j] ? (
              <circle key={`ai-${j}`} cx={x(p.t)} cy={y(p.v)} r={6} fill="none" stroke={aiColor} strokeWidth={2} />
            ) : null
          )}
      </g>
    );
  };

  // Ground truth: small triangles on the bottom axis where a real spike was injected
  const renderTruth = (s: ColoredSeries) => {
    const truth = s.truth;
    if (!truth) {
      return null;
    }
    return (
      <g key={`truth-${s.name}`} pointerEvents="none" data-testid="ground-truth">
        {s.points.map((p, j) =>
          truth[j] ? (
            <path
              key={`t-${j}`}
              d={`M${x(p.t) - 4},${bottomY} L${x(p.t)},${bottomY - 7} L${x(p.t) + 4},${bottomY} Z`}
              fill={truthColor}
            />
          ) : null
        )}
      </g>
    );
  };

  const thresholdColor = theme.visualization.getColorByName(options.thresholdColor);

  return (
    <div className={cx(styles.wrapper, sizeClass)}>
      <div className={styles.header}>
        <div className={styles.info}>
          {options.showSeriesCount && (
            <span data-testid="simple-panel-series-counter">Number of series: {series.length}</span>
          )}
          {statusText && (
            <span className={cx(statusIsError && styles.infoError)} data-testid="ai-status" title={statusText}>
              {statusText}
            </span>
          )}
          {usesAi && !training.active && (
            <button
              type="button"
              className={styles.retrain}
              onClick={() => setRetrainToken((t) => t + 1)}
              title="Retrain the AI model on the current data"
              data-testid="ai-retrain"
            >
              ↻ Retrain
            </button>
          )}
        </div>
        <Credit className={styles.credit} />
      </div>

      <svg className={styles.svg} width={width} height={chartHeight} data-testid="anomaly-chart">
        <defs>
          <clipPath id={clipId}>
            <rect x={PADDING.left} y={PADDING.top} width={innerW} height={innerH} />
          </clipPath>
        </defs>

        {/* Y grid + labels */}
        {yTicks.map((v) => {
          const yy = y(v);
          return (
            <g key={`y-${v}`}>
              <line className={styles.grid} x1={PADDING.left} x2={PADDING.left + innerW} y1={yy} y2={yy} />
              <text className={styles.axisText} x={PADDING.left - 6} y={yy} textAnchor="end" dominantBaseline="middle">
                {formatTick(v, yStep)}
              </text>
            </g>
          );
        })}

        {/* X labels */}
        {xTicks.map((t) => (
          <text key={`x-${t}`} className={styles.axisText} x={x(t)} y={chartHeight - 8} textAnchor="middle">
            {dateTimeFormat(t, { format: xFormat, timeZone })}
          </text>
        ))}

        {/* Series, anomaly markers and ground truth */}
        <g clipPath={`url(#${clipId})`}>
          {visible.map(renderSeries)}
          {visible.map(renderAnomalies)}
          {visible.map(renderTruth)}
        </g>

        {/* Threshold line */}
        {options.showThreshold && (
          <g data-testid="threshold-line">
            <line
              x1={PADDING.left}
              x2={PADDING.left + innerW}
              y1={y(options.thresholdValue)}
              y2={y(options.thresholdValue)}
              stroke={thresholdColor}
              strokeWidth={1.5}
              strokeDasharray="6 4"
            />
            <text
              x={PADDING.left + innerW - 4}
              y={y(options.thresholdValue) - 4}
              textAnchor="end"
              fill={thresholdColor}
              fontSize={11}
            >
              {options.thresholdValue}
            </text>
          </g>
        )}

        {/* Hover crosshair */}
        {hover && (
          <g pointerEvents="none">
            <line className={styles.hoverLine} x1={hover.x} x2={hover.x} y1={PADDING.top} y2={bottomY} />
            {hover.rows.map((r) => (
              <circle
                key={r.name}
                cx={hover!.x}
                cy={y(r.value)}
                r={4}
                fill={r.color}
                stroke={theme.colors.background.primary}
                strokeWidth={1.5}
              />
            ))}
          </g>
        )}

        {/* Transparent layer that captures mouse events */}
        <rect
          x={PADDING.left}
          y={PADDING.top}
          width={innerW}
          height={innerH}
          fill="transparent"
          style={{ pointerEvents: 'all' }}
          onMouseMove={onMouseMove}
          onMouseLeave={() => setHoverX(null)}
          data-testid="hover-overlay"
        />
      </svg>

      {hover && hover.rows.length > 0 && (
        <div className={styles.tooltip} style={{ left: tooltipLeft, top: PADDING.top }} data-testid="anomaly-tooltip">
          <div className={styles.tooltipTime}>{dateTimeFormat(hover.t, { format: 'YYYY-MM-DD HH:mm:ss', timeZone })}</div>
          {hover.rows.map((r) => (
            <div key={r.name}>
              <div className={styles.tooltipRow}>
                <span className={styles.tooltipName}>
                  <span className={styles.swatch} style={{ background: r.color }} />
                  {r.name}
                </span>
                <strong>{r.value.toFixed(2)}</strong>
              </div>
              {r.aiScore !== undefined && (
                <div className={styles.tooltipFlag} style={{ color: aiColor }}>
                  ⚠ AI anomaly · {r.aiScore.toFixed(1)}σ
                </div>
              )}
              {r.zScore !== undefined && (
                <div className={styles.tooltipFlag} style={{ color: zColor }}>
                  ◆ z-score anomaly · {r.zScore.toFixed(1)}σ
                </div>
              )}
              {r.isTrueSpike && (
                <div className={styles.tooltipFlag} style={{ color: truthColor }}>
                  ▲ injected spike (ground truth)
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {options.showLegend && (
        <div className={styles.legend} data-testid="anomaly-legend">
          {colored.map((s) => {
            const isHidden = hidden.has(s.name);
            return (
              <button
                type="button"
                key={s.name}
                className={cx(styles.legendItem, isHidden && styles.legendItemHidden)}
                onClick={() => toggleSeries(s.name)}
                title={isHidden ? 'Click to show' : 'Click to hide'}
              >
                <span className={styles.swatch} style={{ background: s.color }} />
                {s.name}
              </button>
            );
          })}
          {usesAi && (
            <span className={styles.markerKey}>
              <svg width="12" height="12">
                <circle cx="6" cy="6" r="4.5" fill="none" stroke={aiColor} strokeWidth="2" />
              </svg>
              AI anomaly
            </span>
          )}
          {usesZ && (
            <span className={styles.markerKey}>
              <svg width="12" height="12">
                <rect x="3" y="3" width="6" height="6" fill={zColor} transform="rotate(45 6 6)" />
              </svg>
              z-score anomaly
            </span>
          )}
          {anyTruth && (
            <span className={styles.markerKey}>
              <svg width="12" height="12">
                <path d="M2,11 L6,4 L10,11 Z" fill={truthColor} />
              </svg>
              true spike
            </span>
          )}
          {evalText && (
            <span className={styles.evalText} data-testid="ai-eval" title={evalText}>
              {evalText}
            </span>
          )}
        </div>
      )}
    </div>
  );
};
