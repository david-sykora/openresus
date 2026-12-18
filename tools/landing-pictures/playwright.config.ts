import { defineConfig, devices } from "@playwright/test";

import { PREVIEW_ORIGIN } from "../../e2e/support/e2e-addresses.js";
import { CAPTURE_DENSITY } from "./src/picture-set.js";

/** The whole set takes a few minutes: every device boots in page time and the panel is seeded. */
const RUN_TIMEOUT_MS = 1_800_000;

/** Pixel density of every picture. */
const DEVICE_SCALE_FACTOR = CAPTURE_DENSITY;

/** Playwright configuration of `pnpm landing:pictures`; it is not part of `pnpm gate`. */
export default defineConfig({
  testDir: "capture",
  testMatch: "**/*.spec.ts",
  // One worker, one session server: the set is made from one session.
  workers: 1,
  fullyParallel: false,
  retries: 0,
  // A committed `test.only` fails the run.
  forbidOnly: true,
  timeout: RUN_TIMEOUT_MS,
  outputDir: "../../test-results/landing-pictures",
  // The same build step as the end-to-end setup.
  globalSetup: "../../e2e/support/global-setup.config.ts",
  reporter: [["list"]],
  use: {
    baseURL: PREVIEW_ORIGIN,
    // Every capture stores its own theme and language; the browser stays English.
    locale: "en-US",
    // The devices show the local time: a fixed zone gives the same pictures on every machine.
    timezoneId: "UTC",
    deviceScaleFactor: DEVICE_SCALE_FACTOR,
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"], deviceScaleFactor: DEVICE_SCALE_FACTOR },
    },
  ],
});
