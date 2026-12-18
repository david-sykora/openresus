import { describe, expect, it } from "vitest";

import { lozengeOn, stimOf } from "./pacer-markers.js";
import { freshPacer } from "./pacer-model.js";

import type { PacerState } from "./pacer-model.js";

/** A running pacer at 60 /min, started at 0, whose last pulse was at 1000 ms. */
function pacer(patch: Partial<PacerState> = {}): PacerState {
  return {
    ...freshPacer(),
    therapy: "running",
    intensityMa: 10,
    frequency: 60,
    startedAtMs: 0,
    firstPending: false,
    lastPulseAtMs: 1000,
    pulses: [{ atMs: 1000, captured: false }],
    ...patch,
  };
}

describe("stimOf", () => {
  it("C3-PAC-042 OQ-815 is hidden unless the pacer runs", () => {
    for (const therapy of [
      "inactive",
      "circuitOpen",
      "paused",
      "ecgPrompt",
      "ecgPaused",
    ] as const) {
      expect(stimOf(pacer({ therapy }), 1200)).toBe("hidden");
    }
  });

  it("C3-PAC-042 OQ-815 flashes from 0.1 s after a pulse for 0.4 s", () => {
    expect(stimOf(pacer(), 1099)).toBe("off");
    expect(stimOf(pacer(), 1100)).toBe("on");
    expect(stimOf(pacer(), 1499)).toBe("on");
    expect(stimOf(pacer(), 1500)).toBe("off");
  });

  it("C3-PAC-042 OQ-815 above 120 /min the flashes of the pulses overlap: STIM stays lit between the pulses at 150 /min and at an OVERDRIVE rate of 165 /min", () => {
    for (const [frequency, intervalMs] of [
      [150, 400],
      [165, 364],
      [300, 200],
    ] as const) {
      const pulses = [0, 1, 2, 3, 4].map((n) => ({ atMs: 1000 + n * intervalMs, captured: false }));
      const state = pacer({
        frequency,
        mode: "overdrive",
        pulses,
        lastPulseAtMs: pulses.at(-1)?.atMs ?? 0,
      });
      const last = pulses.at(-1)?.atMs ?? 0;
      for (let at = last + 100; at < last + intervalMs; at += 7) {
        expect(stimOf(state, at), `${String(frequency)} /min at +${String(at - last)}`).toBe("on");
      }
      expect(stimOf(state, last + 50)).toBe("on");
    }
  });

  it("C3-PAC-042 OQ-815 at 70 /min the flash of one pulse ends before the next pulse starts its own", () => {
    const pulses = [1000, 1857].map((atMs) => ({ atMs, captured: false }));
    const state = pacer({ pulses, lastPulseAtMs: 1857, frequency: 70 });
    expect(stimOf(state, 1857 + 99)).toBe("off");
    expect(stimOf(state, 1857 + 100)).toBe("on");
  });

  it("C3-PAC-043 OQ-728 an extra flash lasts 0.4 s from its start", () => {
    const extra = pacer({ extraFlashAtMs: 1600 });
    expect(stimOf(extra, 1599)).toBe("off");
    expect(stimOf(extra, 1600)).toBe("on");
    expect(stimOf(extra, 1999)).toBe("on");
    expect(stimOf(extra, 2000)).toBe("off");
  });

  it("C3-PAC-040 PA55 OQ-727 is steady after more than two escape intervals without a pulse, counted from the start before the first pulse", () => {
    expect(stimOf(pacer(), 3000)).toBe("off");
    expect(stimOf(pacer(), 3001)).toBe("steady");
    const first = pacer({ firstPending: true, lastPulseAtMs: undefined, startedAtMs: 500 });
    expect(stimOf(first, 2500)).toBe("off");
    expect(stimOf(first, 2501)).toBe("steady");
  });
});

describe("lozengeOn", () => {
  it("C3-PAC-044 OQ-815 stands from the pulse until its end time while the pacer runs", () => {
    const state = pacer({ lozengeUntilMs: 1400 });
    expect(lozengeOn(state, 999)).toBe(false);
    expect(lozengeOn(state, 1000)).toBe(true);
    expect(lozengeOn(state, 1399)).toBe(true);
    expect(lozengeOn(state, 1400)).toBe(false);
    expect(lozengeOn({ ...state, therapy: "paused" }, 1100)).toBe(false);
    expect(lozengeOn(pacer(), 1100)).toBe(false);
  });
});
