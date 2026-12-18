import { fileURLToPath } from "node:url";

import { expect } from "../fixtures/test.js";

import type { Page } from "@playwright/test";

/**
 * Baselines are only reproducible in the pinned Playwright image (TE-10). The
 * image runner and CI set this variable; anywhere else the suite refuses to
 * run, so a host-rendered baseline can never be compared against or written.
 */
export function requireVisualContainer(): void {
  if (process.env["E2E_VISUAL_CONTAINER"] !== "1") {
    throw new Error(
      "The visual suite must run in the pinned Playwright image: use `pnpm e2e:visual` " +
        "(compare) or `pnpm e2e:visual:update` (regenerate baselines).",
    );
  }
}

/**
 * The screenshot stylesheet that hides the menu button of the device page, so the device-page
 * baselines keep their pixels (DM-15). Every capture of a device page passes it.
 */
export const HIDE_DEVICE_MENU_STYLE = fileURLToPath(
  new URL("./hide-device-menu.css", import.meta.url),
);

/** Viewport of an app-page baseline. 1180 is between the split and wide breakpoints; 1920 is the large one. */
export interface AppScreenshotSize {
  /** Viewport width in CSS pixels. */
  readonly width: number;
  /** Viewport height in CSS pixels. */
  readonly height: number;
}

/**
 * The two sizes every app page is captured at. `notebook` is the notebook size of the landing page
 * (1280 x 800, LL-19); only the landing page uses it.
 */
export const APP_SCREENSHOT_SIZES = {
  compact: { width: 1180, height: 820 },
  large: { width: 1920, height: 1080 },
  notebook: { width: 1280, height: 800 },
} as const satisfies Record<string, AppScreenshotSize>;

/** Whether the capture is the viewport or the whole scroll height. */
export interface AppScreenshotCapture {
  /**
   * Capture the whole scroll height. App pages leave this unset and capture the
   * viewport, so a fixed header or bottom bar stays at the edge of the image.
   * The gallery sets it, because its fixed demos sit in a frame in the flow.
   */
  readonly fullPage: boolean;
}

/**
 * Compares an app page at one size. The name is `name-WIDTHxHEIGHT` so the two sizes of one page
 * stay next to each other. The default is the viewport; pass `fullPage` only for the gallery.
 */
export async function expectAppScreenshot(
  page: Page,
  name: string,
  size: AppScreenshotSize,
  capture?: AppScreenshotCapture,
): Promise<void> {
  await page.setViewportSize({ width: size.width, height: size.height });
  await expect(page).toHaveScreenshot(`${name}-${String(size.width)}x${String(size.height)}.png`, {
    fullPage: capture?.fullPage === true,
    animations: "disabled",
    caret: "hide",
  });
}

/**
 * Compares the whole 1920x1080 page: the device art with the screen, the lamps and the buttons.
 * The file name starts with the device prefix, `monitor-l15` unless a test of another device
 * names its own.
 */
export async function expectScreenshot(
  page: Page,
  name: string,
  devicePrefix = "monitor-l15",
): Promise<void> {
  await expect(page).toHaveScreenshot(`${devicePrefix}-${name}-1920x1080.png`, {
    animations: "disabled",
    maxDiffPixelRatio: 0.001,
    stylePath: HIDE_DEVICE_MENU_STYLE,
  });
}
