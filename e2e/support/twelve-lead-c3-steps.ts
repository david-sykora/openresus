import { expect } from "../fixtures/test.js";
import { SINUS_RATE_BPM } from "./monitor-c3-steps.js";
import { attachSinusOnCable } from "./twelve-lead-steps.js";

import type { MonitorC3Page } from "../pages/monitor-c3.page.js";
import type { InstructorConnection } from "./instructor-connection.js";

/** Page time after the lead is valid until HR shows (C3-ECG-018: 5 s) and the values settle, in ms. */
export const C3_HR_SETTLE_MS = 5_200;

/** Page time after the preview opened at which `Start` is pressed: 10 s (C3-L12-021) plus a margin, in ms. */
export const ECG12_START_AFTER_MS = 10_200;

/** The analysis (C3-L12-031) with a margin of 200 ms, in ms. */
export const ECG12_ANALYSIS_ENDED_MS = 2_700;

/**
 * Switches the device on and gives it sinus rhythm on the 6-pole cable; the screen has applied the
 * patient when the lead label shows, and the heart rate has settled after {@link C3_HR_SETTLE_MS}.
 */
export async function bootOnEcg12Cable(
  device: MonitorC3Page,
  instructor: InstructorConnection,
): Promise<void> {
  await device.boot();
  await attachSinusOnCable(instructor, SINUS_RATE_BPM, "twelveLead");
  await expect(device.screen().getByText("IIauto", { exact: true })).toBeVisible();
  await device.advance(C3_HR_SETTLE_MS);
}

/** Presses `D-ECG` (softkey 5) and waits for the grid of the preview. */
export async function openEcg12Preview(device: MonitorC3Page): Promise<void> {
  await device.press("Softkey 5");
  await expect(device.ecg12Grid()).toBeVisible();
}

/**
 * Presses `Start` (softkey 6) of a preview that is ready, waits for the patient dialog and confirms
 * it with `OK` (softkey 6) with both values unset: the analysis begins (C3-L12-026, C3-L12-029).
 */
export async function startWithDefaults(device: MonitorC3Page): Promise<void> {
  await device.press("Softkey 6");
  await expect(device.ecg12Dialog()).toBeVisible();
  await device.press("Softkey 6");
  await expect(device.ecg12Dialog()).toHaveCount(0);
}

/** Lets the analysis end and waits for the measured state `D-ECG measured` (C3-L12-035). */
export async function finishAnalysis(device: MonitorC3Page): Promise<void> {
  await device.advance(ECG12_ANALYSIS_ENDED_MS);
  await expect(device.ecg12Band().getByText("D-ECG measured")).toBeVisible();
}

/** Lets a running preview become ready, then `Start`, `OK` with the defaults and the analysis; the measured state shows at the end. */
export async function measureFromPreview(device: MonitorC3Page): Promise<void> {
  await device.advance(ECG12_START_AFTER_MS);
  await startWithDefaults(device);
  await finishAnalysis(device);
}

/** A whole 12-lead ECG with the defaults: the preview, then {@link measureFromPreview}. */
export async function measureWithDefaults(device: MonitorC3Page): Promise<void> {
  await openEcg12Preview(device);
  await measureFromPreview(device);
}
