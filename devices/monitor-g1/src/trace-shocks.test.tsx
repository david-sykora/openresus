import { fireEvent } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { monitoredPatient } from "./patient.test-support.js";
import { cleanupScreens, renderScreen } from "./render.test-support.js";

import type { RenderedScreen } from "./render.test-support.js";

afterEach(cleanupScreens);

/** The time a whole charge takes (G1-DEF-005). */
const CHARGE_MS = 2500;

/** A screen with everything attached, one frame drawn at the start. */
function monitored(): RenderedScreen {
  const screen = renderScreen("en");
  screen.host.setPatient(monitoredPatient());
  screen.frame();
  return screen;
}

/** Presses a control of the defibrillation block by its region. */
function press(screen: RenderedScreen, region: string): void {
  const element = screen.container.querySelector(`[data-region="${region}"]`);
  if (element === null) {
    throw new Error(`No element at ${region}`);
  }
  fireEvent.click(element);
}

/** Moves the session clock and draws the frame at the new time. */
function runFor(screen: RenderedScreen, ms: number): void {
  screen.host.clock.advanceBy(ms);
  screen.frame();
}

/** The y values of everything the ECG canvas drew, in px of its band. */
function ecgYs(screen: RenderedScreen): readonly number[] {
  const canvas = screen.canvases[0];
  return (canvas?.context.strokes ?? []).flatMap((stroke) => stroke.points.map((point) => point.y));
}

describe("MonitorG1 ECG trace with a delivered shock", () => {
  it("G1-ECG-011 the ECG sweep of the screen reads the shocks of the machine: after a shock the trace is clipped at the edge of its band, and it is not without the shock", () => {
    const shocked = monitored();
    press(shocked, "defi.charge");
    runFor(shocked, CHARGE_MS);
    const drawnBefore = ecgYs(shocked).length;
    press(shocked, "defi.shock");
    runFor(shocked, 100);
    const control = monitored();
    runFor(control, CHARGE_MS);
    runFor(control, 100);
    const afterShock = ecgYs(shocked).slice(drawnBefore);
    expect(afterShock.length).toBeGreaterThan(0);
    expect(Math.min(...afterShock)).toBe(0);
    expect(Math.min(...ecgYs(control))).toBeGreaterThan(0);
  });
});
