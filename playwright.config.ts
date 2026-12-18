import { defineConfig, devices } from "@playwright/test";

import { PREVIEW_ORIGIN } from "./e2e/support/e2e-addresses.js";
import { describeWorkerMachine, resolveWorkerCount } from "./tools/e2e-config/src/index.js";

/** One test can advance the fake clock by minutes of device time and take full-size screenshots. */
const TEST_TIMEOUT_MS = 60_000;

/** Largest share of pixels that may differ from a committed baseline (0.1 %). */
const MAX_DIFF_PIXEL_RATIO = 0.001;

const isCi = process.env["CI"] !== undefined && process.env["CI"] !== "";

export default defineConfig({
  testDir: "e2e",
  testMatch: "**/*.spec.ts",
  // A test moves the fake clock of its session server past the rate limit windows
  // (e2e/support/clock-control.ts), so two tests can never share a session server. Every worker has
  // its own session server, fake clock and preview server (e2e/fixtures/worker-environment.ts),
  // and every page still sees PREVIEW_ORIGIN, so the tests run in parallel and baselines do not
  // depend on the worker. The count follows the machine up to the proven 8 and is 2 in CI and on a
  // small machine (see worker-count.ts); E2E_WORKERS overrides it.
  fullyParallel: true,
  workers: resolveWorkerCount({ env: process.env, machine: describeWorkerMachine() }),
  // The host journeys and the visual run (in the container, handed back to
  // test-results/visual-docker/) never clear each other's results.
  outputDir: "test-results/e2e",
  // The web app is built once per run; the preview servers of the workers serve that build.
  globalSetup: "./e2e/support/global-setup.config.ts",
  timeout: TEST_TIMEOUT_MS,
  // A committed `test.only` fails the run everywhere, not only in CI.
  forbidOnly: true,
  // TE-12: no silent retries locally; one retry in CI, reported through the HTML report.
  retries: isCi ? 1 : 0,
  reporter: isCi ? [["list"], ["html", { open: "never" }]] : [["list"]],
  expect: {
    toHaveScreenshot: {
      maxDiffPixelRatio: MAX_DIFF_PIXEL_RATIO,
      animations: "disabled",
      caret: "hide",
    },
  },
  use: {
    baseURL: PREVIEW_ORIGIN,
    // The UI language follows the browser language; the journeys query the English texts.
    locale: "en-US",
    // The devices show the local time: a fixed zone gives the same screens on every machine.
    timezoneId: "UTC",
    trace: "on-first-retry",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
