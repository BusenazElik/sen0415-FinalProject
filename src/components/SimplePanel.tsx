/**
 * SEN0415 Advanced Web Programming - Final Project
 * Grafana Panel Plugin: busenazelik-anomaly-panel
 * Developed by Busenaz Elik (2100005914), Fall 2026
 */
import React, { useMemo } from 'react';
import { dateTimeFormat, GrafanaTheme2, PanelProps } from '@grafana/data';
import { SimpleOptions } from 'types';
import { css, cx } from '@emotion/css';
import { useStyles2, useTheme2 } from '@grafana/ui';
import { PanelDataErrorView } from '@grafana/runtime';
import { extractSeries } from '../utils/series';

interface Props extends PanelProps<SimpleOptions> {}

export const DEVELOPER_CREDIT = 'Developed by Busenaz Elik (2100005914) · SEN0415 Fall 2026';

const PADDING = { top: 32, right: 16, bottom: 28, left: 56 };
const TICK_COUNT = 5;

const getStyles = (theme: GrafanaTheme2) => {
  return {
    wrapper: css`
      font-family: ${theme.typography.fontFamily};
      position: relative;
    `,
    svg: css`
      position: absolute;
      top: 0;
      left: 0;
      display: block;
    `,
    credit: css`
      position: absolute;
      top: 4px;
      right: 8px;
      z-index: 1;
      font-size: ${theme.typography.bodySmall.fontSize};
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
    counter: css`
      position: absolute;
      top: 6px;
      left: ${PADDING.left}px;
      font-size: ${theme.typography.bodySmall.fontSize};
      color: ${theme.colors.text.secondary};
    `,
  };
};

const Credit: React.FC<{ className: string }> = ({ className }) => (
  <div className={className} data-testid="developer-credit">
    {DEVELOPER_CREDIT}
  </div>
);

function formatValue(v: number, range: number): string {
  const decimals = range >= 100 ? 0 : range >= 1 ? 1 : 3;
  return v.toFixed(decimals);
}

export const SimplePanel: React.FC<Props> = ({ options, data, width, height, fieldConfig, id, timeRange, timeZone }) => {
  const theme = useTheme2();
  const styles = useStyles2(getStyles);
  const series = useMemo(() => extractSeries(data.series), [data.series]);

  const sizeClass = css`
    width: ${width}px;
    height: ${height}px;
  `;

  if (series.length === 0) {
    return (
      <div className={cx(styles.wrapper, sizeClass)}>
        <Credit className={styles.credit} />
        <PanelDataErrorView fieldConfig={fieldConfig} panelId={id} data={data} needsTimeField needsNumberField />
      </div>
    );
  }

  // X axis follows the dashboard time range, Y axis follows the data.
  const tMin = timeRange.from.valueOf();
  const tMax = timeRange.to.valueOf();

  let vMin = Infinity;
  let vMax = -Infinity;
  for (const s of series) {
    for (const p of s.points) {
      vMin = Math.min(vMin, p.v);
      vMax = Math.max(vMax, p.v);
    }
  }
  if (vMin === vMax) {
    vMin -= 1;
    vMax += 1;
  }
  const vPad = (vMax - vMin) * 0.05;
  vMin -= vPad;
  vMax += vPad;

  const innerW = Math.max(width - PADDING.left - PADDING.right, 1);
  const innerH = Math.max(height - PADDING.top - PADDING.bottom, 1);
  const x = (t: number) => PADDING.left + ((t - tMin) / (tMax - tMin || 1)) * innerW;
  const y = (v: number) => PADDING.top + innerH - ((v - vMin) / (vMax - vMin)) * innerH;

  const ticks = Array.from({ length: TICK_COUNT }, (_, i) => i / (TICK_COUNT - 1));
  const timeFormat = tMax - tMin > 24 * 60 * 60 * 1000 ? 'MM/DD HH:mm' : 'HH:mm';
  const palette = theme.visualization.palette;
  const clipId = `anomaly-clip-${id}`;

  return (
    <div className={cx(styles.wrapper, sizeClass)}>
      <Credit className={styles.credit} />
      {options.showSeriesCount && (
        <div className={styles.counter} data-testid="simple-panel-series-counter">
          Number of series: {series.length}
        </div>
      )}

      <svg className={styles.svg} width={width} height={height} data-testid="anomaly-chart">
        <defs>
          <clipPath id={clipId}>
            <rect x={PADDING.left} y={PADDING.top} width={innerW} height={innerH} />
          </clipPath>
        </defs>

        {/* Y grid lines + labels */}
        {ticks.map((f) => {
          const v = vMin + f * (vMax - vMin);
          const yy = y(v);
          return (
            <g key={`y-${f}`}>
              <line className={styles.grid} x1={PADDING.left} x2={PADDING.left + innerW} y1={yy} y2={yy} />
              <text className={styles.axisText} x={PADDING.left - 6} y={yy} textAnchor="end" dominantBaseline="middle">
                {formatValue(v, vMax - vMin)}
              </text>
            </g>
          );
        })}

        {/* X labels */}
        {ticks.map((f) => {
          const t = tMin + f * (tMax - tMin);
          const anchor = f === 0 ? 'start' : f === 1 ? 'end' : 'middle';
          return (
            <text key={`x-${f}`} className={styles.axisText} x={x(t)} y={height - 8} textAnchor={anchor}>
              {dateTimeFormat(t, { format: timeFormat, timeZone })}
            </text>
          );
        })}

        {/* Series lines */}
        <g clipPath={`url(#${clipId})`}>
          {series.map((s, i) => {
            const d = s.points
              .map((p, j) => `${j === 0 ? 'M' : 'L'}${x(p.t).toFixed(1)},${y(p.v).toFixed(1)}`)
              .join(' ');
            const color = theme.visualization.getColorByName(palette[i % palette.length]);
            return <path key={`${s.name}-${i}`} d={d} fill="none" stroke={color} strokeWidth={1.5} />;
          })}
        </g>
      </svg>
    </div>
  );
};