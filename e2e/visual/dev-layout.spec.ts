import { expect, test } from "../fixtures/test.js";

const DEVICE_ID = "monitor-l15";
const FULL_HD_WIDTH = 1920;
const FULL_HD_HEIGHT = 1080;

/**
 * Baselines are only reproducible in the pinned Playwright image (TE-10). The
 * image runner and CI set this variable; anywhere else the suite refuses to
 * run, so a host-rendered baseline can never be compared against or written.
 */
test.beforeEach(() => {
  if (process.env["E2E_VISUAL_CONTAINER"] !== "1") {
    throw new Error(
      "The visual suite must run in the pinned Playwright image: use `pnpm e2e:visual` " +
        "(compare) or `pnpm e2e:visual:update` (regenerate baselines).",
    );
  }
});

test("the layout page at 1920x1080 matches the baseline", async ({ devLayoutPage, page }) => {
  await devLayoutPage.resize(FULL_HD_WIDTH, FULL_HD_HEIGHT);
  await devLayoutPage.open(DEVICE_ID);
  // The stage is scaled after the first resize notification; capture only the settled page.
  await expect.poll(async () => (await devLayoutPage.stageTransform()).scale).toBe(1);

  await expect(page).toHaveScreenshot("dev-layout-monitor-l15-1920x1080.png", {
    fullPage: true,
    animations: "disabled",
    maxDiffPixelRatio: 0.001,
  });
});

test("B8-CTL-012 the layout page of MonitorB8 at 1920x1080 outlines every element and fills display_area with the 1280 x 1024 test pattern", async ({
  devLayoutPage,
  page,
}) => {
  await devLayoutPage.resize(FULL_HD_WIDTH, FULL_HD_HEIGHT);
  await devLayoutPage.open("monitor-b8");
  await expect.poll(async () => (await devLayoutPage.stageTransform()).scale).toBe(1);

  await expect(page).toHaveScreenshot("dev-layout-monitor-b8-1920x1080.png", {
    fullPage: true,
    animations: "disabled",
    maxDiffPixelRatio: 0.001,
  });
});

test("D3-CTL-012 the layout page of MonitorD3 at 1920x1080 outlines every element and fills screen with the 800 x 480 test pattern", async ({
  devLayoutPage,
  page,
}) => {
  await devLayoutPage.resize(FULL_HD_WIDTH, FULL_HD_HEIGHT);
  await devLayoutPage.open("monitor-d3");
  await expect.poll(async () => (await devLayoutPage.stageTransform()).scale).toBe(1);

  await expect(page).toHaveScreenshot("dev-layout-monitor-d3-1920x1080.png", {
    fullPage: true,
    animations: "disabled",
    maxDiffPixelRatio: 0.001,
  });
});
