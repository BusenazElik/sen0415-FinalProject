/**
 * SEN0415 Advanced Web Programming - Final Project
 * Grafana Panel Plugin: busenazelik-anomaly-panel
 * Developed by Busenaz Elik (2100005914), Fall 2026
 */
import React from 'react';
import { GrafanaTheme2, PanelProps } from '@grafana/data';
import { SimpleOptions } from 'types';
import { css, cx } from '@emotion/css';
import { useStyles2, useTheme2 } from '@grafana/ui';
import { PanelDataErrorView } from '@grafana/runtime';

interface Props extends PanelProps<SimpleOptions> {}

export const DEVELOPER_CREDIT = 'Developed by Busenaz Elik (2100005914) · SEN0415 Fall 2026';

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
    `,
    textBox: css`
      position: absolute;
      bottom: 0;
      left: 0;
      padding: 10px;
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
  };
};

const Credit: React.FC<{ className: string }> = ({ className }) => (
  <div className={className} data-testid="developer-credit">
    {DEVELOPER_CREDIT}
  </div>
);

export const SimplePanel: React.FC<Props> = ({ options, data, width, height, fieldConfig, id }) => {
  const theme = useTheme2();
  const styles = useStyles2(getStyles);

  const sizeClass = css`
    width: ${width}px;
    height: ${height}px;
  `;

  if (data.series.length === 0) {
    return (
      <div className={cx(styles.wrapper, sizeClass)}>
        <Credit className={styles.credit} />
        <PanelDataErrorView fieldConfig={fieldConfig} panelId={id} data={data} needsStringField />
      </div>
    );
  }

  return (
    <div className={cx(styles.wrapper, sizeClass)}>
      <Credit className={styles.credit} />
      <svg
        className={styles.svg}
        width={width}
        height={height}
        xmlns="http://www.w3.org/2000/svg"
        xmlnsXlink="http://www.w3.org/1999/xlink"
        viewBox={`-${width / 2} -${height / 2} ${width} ${height}`}
      >
        <g>
          <circle data-testid="simple-panel-circle" style={{ fill: theme.colors.primary.main }} r={100} />
        </g>
      </svg>

      <div className={styles.textBox}>
        {options.showSeriesCount && (
          <div data-testid="simple-panel-series-counter">Number of series: {data.series.length}</div>
        )}
        <div>Text option value: {options.text}</div>
      </div>
    </div>
  );
};
