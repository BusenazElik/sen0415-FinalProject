/**
 * SEN0415 Advanced Web Programming - Final Project
 * E2E tests for busenazelik-anomaly-panel
 * Developed by Busenaz Elik (2100005914), Fall 2026
 */
import { test, expect } from '@grafana/plugin-e2e';

const DEVELOPER_NAME = 'Busenaz Elik';

test('shows "No data" and the developer name when panel data is empty', async ({
  gotoPanelEditPage,
  readProvisionedDashboard,
  page,
}) => {
  const dashboard = await readProvisionedDashboard({ fileName: 'dashboard.json' });
  const panelEditPage = await gotoPanelEditPage({ dashboard, id: '2' });
  await expect(panelEditPage.panel.locator).toContainText('No data');
  await expect(page.getByTestId('developer-credit')).toContainText(DEVELOPER_NAME);
});

test('draws the chart and shows the developer name when data is passed', async ({
  panelEditPage,
  readProvisionedDataSource,
  page,
}) => {
  const ds = await readProvisionedDataSource({ fileName: 'datasources.yml' });
  await panelEditPage.datasource.set(ds.name);
  await panelEditPage.setVisualization('Anomaly-Panel');
  await expect(page.getByTestId('anomaly-chart')).toBeVisible();
  await expect(page.getByTestId('developer-credit')).toContainText(DEVELOPER_NAME);
});

test('shows the legend by default', async ({ gotoPanelEditPage, readProvisionedDashboard, page }) => {
  const dashboard = await readProvisionedDashboard({ fileName: 'dashboard.json' });
  await gotoPanelEditPage({ dashboard, id: '1' });
  await expect(page.getByTestId('anomaly-legend')).toBeVisible();
});

test('shows a tooltip when hovering the chart', async ({ gotoPanelEditPage, readProvisionedDashboard, page }) => {
  const dashboard = await readProvisionedDashboard({ fileName: 'dashboard.json' });
  await gotoPanelEditPage({ dashboard, id: '1' });
  await page.getByTestId('hover-overlay').hover();
  await expect(page.getByTestId('anomaly-tooltip')).toBeVisible();
});

test('shows series counter when "Show series counter" option is enabled', async ({
  gotoPanelEditPage,
  readProvisionedDashboard,
  page,
}) => {
  const dashboard = await readProvisionedDashboard({ fileName: 'dashboard.json' });
  const panelEditPage = await gotoPanelEditPage({ dashboard, id: '1' });
  const options = panelEditPage.getCustomOptions('Display');
  await options.getSwitch('Show series counter').check();
  await expect(page.getByTestId('simple-panel-series-counter')).toBeVisible();
});

test('draws the threshold line when "Show threshold line" option is enabled', async ({
  gotoPanelEditPage,
  readProvisionedDashboard,
  page,
}) => {
  const dashboard = await readProvisionedDashboard({ fileName: 'dashboard.json' });
  const panelEditPage = await gotoPanelEditPage({ dashboard, id: '1' });
  const options = panelEditPage.getCustomOptions('Threshold');
  await options.getSwitch('Show threshold line').check();
  await expect(page.getByTestId('threshold-line')).toBeVisible();
});
