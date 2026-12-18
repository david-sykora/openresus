import { change } from "./pacer-draft.js";
import { withPulse } from "./pacer-overlay.js";
import { LOZENGE_MAX_MS, LOZENGE_MIN_MS, LOZENGE_WITHOUT_HR_MS } from "./pacer-times.js";
import { pulseDueMs, refractoryMsOf } from "./pacer-timing.js";

import type { Draft } from "./pacer-draft.js";
import type { PacerInput } from "./pacer-effects.js";

const MS_PER_MINUTE = 60_000;
const HALF = 2;

/**
 * How long the large lozenge stands after a pulse: half the RR interval of the displayed HR, 0.2
 * to 1.0 s, 0.4 s without a numeric HR (C3-PAC-044, OQ-748).
 *
 * @param hr - The displayed HR, or `undefined` for the no-value bars.
 * @returns The duration in milliseconds.
 */
export function lozengeMsOf(hr: number | undefined): number {
  if (hr === undefined) {
    return LOZENGE_WITHOUT_HR_MS;
  }
  return Math.min(LOZENGE_MAX_MS, Math.max(LOZENGE_MIN_MS, MS_PER_MINUTE / hr / HALF));
}

/**
 * A pulse is delivered: its time and the capture the patient has now are recorded for the
 * waveform engine, the escape interval restarts, the large lozenge starts (PA13, C3-PAC-036,
 * C3-PAC-038, C3-PAC-044).
 *
 * @param draft - The draft.
 * @param input - What the step looks at.
 * @returns The draft.
 */
export function deliverPulse(draft: Draft, input: PacerInput): Draft {
  const { state } = draft;
  return change(draft, {
    lastPulseAtMs: input.nowMs,
    firstPending: false,
    pulses: withPulse(state.pulses, { atMs: input.nowMs, captured: input.captured }),
    lozengeUntilMs: input.nowMs + lozengeMsOf(input.hr),
  });
}

/**
 * Delivers the pulse that is due now or was due: in FIX at the escape interval, in DEMAND and
 * OVERDRIVE when no QRS restarted it (PA13). A due time in the past gives the pulse at once
 * (C3-PAC-027).
 *
 * @param draft - The draft.
 * @param input - What the step looks at.
 * @returns The draft.
 */
export function deliverDuePulse(draft: Draft, input: PacerInput): Draft {
  const due = pulseDueMs(draft.state);
  return due !== undefined && due <= input.nowMs ? deliverPulse(draft, input) : draft;
}

/**
 * A QRS of the server rhythm at a time, sensed with the shared sensing function (PA14, C3-PAC-031,
 * C3-PAC-088): in DEMAND and OVERDRIVE a QRS outside the refractory period after the last pulse
 * restarts the escape interval. A QRS inside the period is not sensed, and a captured paced
 * complex, which starts 40 ms after its pulse, lies inside it. FIX takes no notice.
 *
 * @param draft - The draft.
 * @param atMs - The time of the onset of the QRS.
 * @returns The draft.
 */
export function onQrs(draft: Draft, atMs: number): Draft {
  const { therapy, mode, lastPulseAtMs, startedAtMs, lastSensedAtMs, frequency } = draft.state;
  if (
    therapy !== "running" ||
    mode === "fix" ||
    (startedAtMs !== undefined && atMs < startedAtMs)
  ) {
    return draft;
  }
  if (lastPulseAtMs !== undefined && atMs < lastPulseAtMs + refractoryMsOf(frequency)) {
    return draft;
  }
  return change(draft, { lastSensedAtMs: Math.max(lastSensedAtMs ?? atMs, atMs) });
}
