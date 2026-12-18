import { advanceTogether } from "./monitor-d3-steps.js";

import type { MonitorD3Page } from "../pages/monitor-d3.page.js";
import type { ServerControl } from "./server-control.js";

/**
 * The capture time of the alarm baselines, counted from the turn of the knob: 40.7 s. Every capture
 * of an alarm that starts at a time t0 lies a fixed time after it, so the alarm starts at
 * {@link CAPTURE_MS} minus that time. At 40.7 s the sinus beats of 75 per minute (a beat every
 * 800 ms, at 40.2 s and 41.0 s) have their hearts off, 300 ms from the next beat, and the whole
 * seconds of the runtime and of the date and time (the turn is at 12:00:00.5)
 * lie 200 ms before and 800 ms after the capture; each test asserts that the heart is not drawn.
 */
export const CAPTURE_MS = 40_700;

/** Captures in the drawn phase of the flashing numerics (500 ms) and the lit phase of the medium lamp (800 ms): 300 ms after the start, 200 ms from the numeric edge at 500 ms and 500 ms from the lamp edge. */
export const MEDIUM_LIT_AFTER_MS = 300;

/** A capture in the not drawn phase of the flashing numerics and the lit phase of the medium lamp: 650 ms after the start, 150 ms from the numeric edge at 500 ms and from the lamp edge at 800 ms, 350 ms from the numeric edge at 1000 ms. */
export const MEDIUM_DARK_AFTER_MS = 650;

/** A capture in the lit phase of the high lamp (250 ms on, 250 ms off) and the drawn phase of the numerics: 125 ms after the start, 125 ms from the lamp edge at 250 ms and from the start. */
export const HIGH_LIT_AFTER_MS = 125;

/** The time after the turn of the knob at which the alarm starts, for a capture the given time after it. */
export function startMsFor(afterMs: number): number {
  return CAPTURE_MS - afterMs;
}

/** The detents that take an HR high limit of 120 to 74, one below the HR of 75 of the sinus rhythm. */
const HR_HIGH_TO_74 = -46;

/** What `openAlarmTable` leaves: the table `Para. Alarm` open on its first cell. */
export async function openAlarmTable(device: MonitorD3Page): Promise<void> {
  await device.pressKey("Menu");
  await device.pressKnob();
  await device.turnKnob(3);
  await device.pressKnob();
}

/** Lowers the HR high limit to 74 in the open table: the alarm `HR Too High` starts in the frame of the last detent (D3-ALM-007). */
export async function lowerHrHigh(device: MonitorD3Page): Promise<void> {
  await device.turnKnob(3);
  await device.pressKnob();
  await device.turnKnob(HR_HIGH_TO_74);
  await device.pressKnob();
}

/** Sets the level of the HR row to `High` in the open table, from the first cell. */
export async function setHrLevelHigh(device: MonitorD3Page): Promise<void> {
  await device.turnKnob(1);
  await device.pressKnob();
  await device.turnKnob(-1);
  await device.pressKnob();
}

/** Closes the open menu with the Menu key (D3-SCR-075); no time passes. */
export async function closeMenu(device: MonitorD3Page): Promise<void> {
  await device.pressKey("Menu");
}

/** Lets `ms` pass on the page clock and the server clock together, in one step. */
export async function passMs(
  device: MonitorD3Page,
  serverControl: ServerControl,
  ms: number,
): Promise<void> {
  await advanceTogether(device, serverControl, ms);
}

/** The step in which a journey waits for a message to start or to end. */
const WAIT_STEP_MS = 100;

/**
 * Moves the page clock and the server clock together in short steps until `done` holds, at most
 * `maxMs`; the test fails when it does not. The condition is read after every step, so the frame it
 * sees is at most one step after the change (TE-03: the wait is for a state, not for a time).
 */
export async function advanceUntil(
  device: MonitorD3Page,
  serverControl: ServerControl,
  done: () => Promise<boolean>,
  maxMs: number,
): Promise<void> {
  for (let passed = 0; passed < maxMs; passed += WAIT_STEP_MS) {
    if (await done()) {
      return;
    }
    await advanceTogether(device, serverControl, WAIT_STEP_MS);
  }
  if (!(await done())) {
    throw new Error(`The state did not come within ${String(maxMs)} ms of the clocks.`);
  }
}
