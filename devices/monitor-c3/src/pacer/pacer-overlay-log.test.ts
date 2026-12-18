import { describe, expect, it } from "vitest";

import { refractoryMsForRate } from "@openresus/waveforms";

import {
  MODE_ACTIVATED_TEXT,
  MODE_DEACTIVATED_TEXT,
  OFF_TEXT,
  frequencyText,
  intensityText,
  modeText,
  pauseText,
} from "./pacer-log.js";
import { overlayOf, withPulse } from "./pacer-overlay.js";
import { PACER_PULSE_HISTORY_MS } from "./pacer-times.js";

describe("the pacing overlay", () => {
  it("C3-PAC-038 has no overlay without a pulse", () => {
    expect(overlayOf([], 10, 70)).toBeUndefined();
  });

  it("C3-PAC-038 C3-PAC-045 C3-PAC-102 lists the pulses and the capturing ones, draws no spike of its own and carries a fixed threshold of 0", () => {
    expect(
      overlayOf(
        [
          { atMs: 100, captured: false },
          { atMs: 900, captured: true },
        ],
        20,
        70,
      ),
    ).toEqual({
      pulseTimesMs: [100, 900],
      currentMa: 20,
      captureThresholdMa: 0,
      refractoryMs: refractoryMsForRate(70),
      capturedPulseTimesMs: [900],
      spikes: false,
    });
  });

  it("TS-70 keeps the pulses of the latest 20 s", () => {
    const history = [{ atMs: 0, captured: false }];
    const kept = withPulse(history, { atMs: PACER_PULSE_HISTORY_MS, captured: true });
    expect(kept.map((pulse) => pulse.atMs)).toEqual([0, PACER_PULSE_HISTORY_MS]);
    const dropped = withPulse(history, { atMs: PACER_PULSE_HISTORY_MS + 1, captured: true });
    expect(dropped.map((pulse) => pulse.atMs)).toEqual([PACER_PULSE_HISTORY_MS + 1]);
  });
});

describe("the log texts", () => {
  it("C3-PAC-075 C3-PAC-006 C3-PAC-086 writes the event texts of the specification", () => {
    expect(MODE_ACTIVATED_TEXT).toBe("Pacer mode activated");
    expect(MODE_DEACTIVATED_TEXT).toBe("Pacer mode deactivated");
    expect(OFF_TEXT).toBe("Pacer off");
    expect(intensityText(75)).toBe("Pacer intensity 75 mA selected");
    expect(frequencyText(145)).toBe("Pacer frequency 145/min selected");
  });

  it("C3-PAC-035 OQ-740 names the modes FIX, DEMAND and OVERDRIVE", () => {
    expect(modeText("fix")).toBe("Pacer mode FIX selected");
    expect(modeText("demand")).toBe("Pacer mode DEMAND selected");
    expect(modeText("overdrive")).toBe("Pacer mode OVERDRIVE selected");
  });

  it.each([
    [0, "Pacer pause 0:00"],
    [999, "Pacer pause 0:00"],
    [9000, "Pacer pause 0:09"],
    [59_999, "Pacer pause 0:59"],
    [60_000, "Pacer pause 1:00"],
    [65_000, "Pacer pause 1:05"],
    [3_600_000, "Pacer pause 60:00"],
    [-5, "Pacer pause 0:00"],
  ])("C3-PAC-052 C3-PAC-075 a stop of %i ms is written %s", (ms, expected) => {
    expect(pauseText(ms)).toBe(expected);
  });
});
