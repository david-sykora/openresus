import { cleanup, render } from "@solidjs/testing-library";
import { vi } from "vitest";

import { FixedStage } from "@openresus/device-sdk/stage";
import type { StageSize } from "@openresus/device-sdk/stage";
import { catalogues, createTranslator } from "@openresus/i18n";

import { ManualScheduler, installCanvasStub, restoreCanvas } from "./canvas.test-support.js";
import { createTestHost } from "./host.test-support.js";
import { MonitorG1View } from "./MonitorG1View.js";
import { createMonitorG1Runtime } from "./runtime.js";
import { stubHostSize } from "./stage-observer.test-support.js";

import type { RecordedCanvas } from "./canvas.test-support.js";
import type { TestHost } from "./host.test-support.js";
import type { MonitorG1Runtime } from "./runtime.js";
import type { HostSizeControl } from "./stage-observer.test-support.js";

/** The landscape host of the tests: the landscape stage at scale 1. */
export const LANDSCAPE_HOST: StageSize = { width: 1280, height: 720 };

/** The portrait host of the tests: the portrait stage at scale 1. */
export const PORTRAIT_HOST: StageSize = { width: 390, height: 844 };

/** The runtimes that the rendered screens started; {@link cleanupScreens} stops them. */
const RUNNING: MonitorG1Runtime[] = [];

/** A screen rendered inside a `FixedStage`. */
export interface RenderedScreen {
  readonly host: TestHost;
  readonly runtime: MonitorG1Runtime;
  readonly container: HTMLElement;
  /** Fires the frames of the three sweeps that were requested since the last call. */
  readonly frame: () => void;
  /** The canvases of the sweeps in the order of the rows: ECG, SpO2, CO2; each with what was drawn on it. */
  readonly canvases: readonly RecordedCanvas[];
  /** Tells the stage that its host has this size, as a browser does after a resize. */
  readonly resize: HostSizeControl["report"];
}

/**
 * Renders the screen of a MonitorG1 inside a `FixedStage` with both stages of the manifest and
 * reports a host size, so the orientation is the one of that size. jsdom has no canvas, so every
 * canvas records its strokes and the sweeps draw only when the test fires a frame.
 *
 * @param locale - The language of the screen.
 * @param size - The size of the host; the landscape host by default.
 * @returns The rendered screen and what the device reported.
 */
export function renderScreen(
  locale: "en" | "cs" | "uk" = "en",
  size: StageSize = LANDSCAPE_HOST,
): RenderedScreen {
  const control = stubHostSize();
  const recorded = installCanvasStub();
  const scheduler = new ManualScheduler();
  const host = createTestHost(locale);
  const runtime = createMonitorG1Runtime(host.context);
  const i18n = createTranslator({ locale, catalogues });
  const rendered = render(() => (
    <FixedStage stage={LANDSCAPE_HOST} portraitStage={PORTRAIT_HOST}>
      <MonitorG1View runtime={runtime} i18n={i18n} scheduler={scheduler} />
    </FixedStage>
  ));
  control.report(size.width, size.height);
  RUNNING.push(runtime);
  return {
    host,
    runtime,
    container: rendered.container,
    frame: (): void => {
      scheduler.fire();
    },
    // A copy: the stub list is shared and a second screen of the same test starts it again.
    canvases: [...recorded],
    resize: control.report,
  };
}

/** Removes every rendered screen, stops its runtime and removes the stubbed `ResizeObserver`; call it in `afterEach`. */
export function cleanupScreens(): void {
  cleanup();
  restoreCanvas();
  for (const runtime of RUNNING.splice(0)) {
    runtime.dispose();
  }
  vi.unstubAllGlobals();
}
