import { describe, expect, it } from "vitest";

import { TWELVE_LEAD_WINDOW_MS } from "@openresus/device-sdk/twelve-lead";

import {
  ECG12_ALT_LOW_PASS_HZ,
  ECG12_ANALYSIS_MS,
  ECG12_DEFAULT_AGE_YEARS,
  ECG12_DEFAULT_GAIN,
  ECG12_DEFAULT_SEX,
  ECG12_GAINS,
  ECG12_HIGH_PASS_HZ,
  ECG12_LOW_PASS_HZ,
  ECG12_MAX_AGE_YEARS,
  ECG12_MIN_AGE_YEARS,
  ECG12_PREVIEW_SPEED_MM_PER_S,
  ECG12_READY_MS,
  PACER_ACTIVE_ECG12_MS,
} from "./ecg12-constants.js";
import { REPORT_ID, inputAt, stateIn } from "./ecg12-fixtures.test-support.js";
import { FRESH_ECG12, isEcg12Open, isDialog, isPreview } from "./ecg12-model.js";
import { stepEcg12 } from "./ecg12-step.js";

import type { Ecg12Phase } from "./ecg12-model.js";
import type { Ecg12Event } from "./ecg12-step-types.js";

const SOFT = (slot: 1 | 2 | 3 | 4 | 5 | 6 | 7): Ecg12Event => ({ kind: "softkey", slot });
const READY_TIMER: Ecg12Event = { kind: "timer", name: "ecg12Ready" };

describe("C3-L12-001 C3-L12-002 C3-L12-003 the constants", () => {
  it("C3-L12-002 the preview is 6.25 mm/s, the band 0.05 to 150 Hz, the alternative low pass 40 Hz", () => {
    expect(ECG12_PREVIEW_SPEED_MM_PER_S).toBe(6.25);
    expect(ECG12_HIGH_PASS_HZ).toBe(0.05);
    expect(ECG12_LOW_PASS_HZ).toBe(150);
    expect(ECG12_ALT_LOW_PASS_HZ).toBe(40);
  });

  it("C3-L12-001 C3-L12-021 C3-L12-031 the preview is ready after 10 s, the analysis takes 2.5 s, the window is that of the shared view", () => {
    expect(ECG12_READY_MS).toBe(10_000);
    expect(ECG12_ANALYSIS_MS).toBe(2500);
    expect(TWELVE_LEAD_WINDOW_MS).toBe(10_000);
  });

  it("C3-L12-022 C3-L12-029 C3-L12-028 the gains, the defaults and the age range", () => {
    expect(ECG12_GAINS).toEqual([0.25, 0.5, 1, 2]);
    expect(ECG12_DEFAULT_GAIN).toBe(1);
    expect(ECG12_DEFAULT_AGE_YEARS).toBe(50);
    expect(ECG12_DEFAULT_SEX).toBe("male");
    expect([ECG12_MIN_AGE_YEARS, ECG12_MAX_AGE_YEARS]).toEqual([0, 120]);
    expect(PACER_ACTIVE_ECG12_MS).toBe(3000);
  });

  it("C3-L12-003 the memory card is never full: no state refuses Start for it", () => {
    const ready = stateIn("preview.ready");
    expect(stepEcg12(ready, SOFT(6), inputAt(30_000)).state.phase).toBe("patientData.select");
  });

  it("DG26 starts closed with the defaults and no value of an earlier 12-lead ECG", () => {
    expect(FRESH_ECG12).toMatchObject({
      phase: "closed",
      gain: 1,
      lowPassHz: 150,
      lastSex: undefined,
      lastAge: undefined,
    });
    expect(isEcg12Open(FRESH_ECG12)).toBe(false);
  });

  it.each([
    ["closed", false, false, false],
    ["preview.filling", true, true, false],
    ["preview.ready", true, true, false],
    ["patientData.select", true, false, true],
    ["patientData.edit", true, false, true],
    ["analysing", true, false, false],
    ["measured", true, false, false],
  ] as const)("the phase %s is open %s, preview %s, dialog %s", (phase, open, preview, dialog) => {
    expect(isEcg12Open(stateIn(phase))).toBe(open);
    expect(isPreview(phase)).toBe(preview);
    expect(isDialog(phase)).toBe(dialog);
  });
});

describe("DG01 DG02 C3-L12-004 C3-L12-006", () => {
  it("DG01 C3-L12-004 opens the preview at x1 and 150 Hz, previewStartMs at the clock, and starts the 10 s timer", () => {
    const step = stepEcg12(stateIn("closed", { gain: 2, lowPassHz: 40 }), SOFT(5), inputAt(1234));

    expect(step.state).toMatchObject({
      phase: "preview.filling",
      gain: 1,
      lowPassHz: 150,
      previewStartMs: 1234,
      windowStartMs: undefined,
    });
    expect(step.effects).toEqual([{ kind: "timer", name: "ecg12Ready", delayMs: 10_000 }]);
  });

  it("DG01 C3-L12-030 keeps the values of the earlier 12-lead ECG of the mission", () => {
    const step = stepEcg12(
      stateIn("closed", { lastSex: "female", lastAge: 33 }),
      SOFT(5),
      inputAt(0),
    );

    expect(step.state).toMatchObject({ lastSex: "female", lastAge: 33 });
  });

  it("DG02 C3-L12-006 shows the refusal and changes nothing while the pacer is active", () => {
    const closed = stateIn("closed");

    const step = stepEcg12(closed, SOFT(5), inputAt(1000, true));

    expect(step.state).toBe(closed);
    expect(step.effects).toEqual([{ kind: "refusal" }]);
  });

  it.each([1, 2, 3, 4, 6, 7] as const)(
    "C3-L12-004 softkey %s of a closed 12-lead ECG does nothing",
    (slot) => {
      const closed = stateIn("closed");
      expect(stepEcg12(closed, SOFT(slot), inputAt(0))).toEqual({ state: closed, effects: [] });
    },
  );
});

describe("DG03 DG04 DG05 DG06 C3-L12-022 C3-L12-023", () => {
  it.each([
    [0.25, 1, 0.5],
    [0.5, 1, 1],
    [1, 1, 2],
    [2, 1, 2],
    [2, -1, 1],
    [1, -1, 0.5],
    [0.5, -1, 0.25],
    [0.25, -1, 0.25],
  ] as const)("gain %s with direction %s gives %s", (gain, direction, expected) => {
    const state = stateIn("preview.ready", { gain, previewStartMs: 100 });

    const step = stepEcg12(state, SOFT(direction === 1 ? 1 : 2), inputAt(5000));

    expect(step.state.gain).toBe(expected);
    if (expected === gain) {
      expect(step.state).toBe(state);
      expect(step.effects).toEqual([]);
    } else {
      expect(step.state).toMatchObject({ phase: "preview.filling", previewStartMs: 5000 });
      expect(step.effects).toEqual([{ kind: "timer", name: "ecg12Ready", delayMs: 10_000 }]);
    }
  });

  it("DG06 C3-L12-023 Filter toggles 150 -> 40 -> 150 and restarts", () => {
    const first = stepEcg12(stateIn("preview.ready"), SOFT(5), inputAt(7000));
    const second = stepEcg12(first.state, SOFT(5), inputAt(8000));

    expect(first.state).toMatchObject({
      lowPassHz: 40,
      phase: "preview.filling",
      previewStartMs: 7000,
    });
    expect(second.state).toMatchObject({ lowPassHz: 150, previewStartMs: 8000 });
    expect(second.effects).toEqual([{ kind: "timer", name: "ecg12Ready", delayMs: 10_000 }]);
  });
});

describe("DG07 DG08 DG09 DG10 DG20", () => {
  it("DG07 C3-L12-021 the timer makes the filling preview ready and does nothing in another state", () => {
    expect(stepEcg12(stateIn("preview.filling"), READY_TIMER, inputAt(0)).state.phase).toBe(
      "preview.ready",
    );
    for (const phase of [
      "closed",
      "preview.ready",
      "patientData.select",
      "analysing",
      "measured",
    ] as const satisfies readonly Ecg12Phase[]) {
      const state = stateIn(phase);
      expect(stepEcg12(state, READY_TIMER, inputAt(0)).state).toBe(state);
    }
  });

  it("DG08 C3-L12-016 the greyed Start has no effect while Preview... shows", () => {
    const state = stateIn("preview.filling");
    expect(stepEcg12(state, SOFT(6), inputAt(0))).toEqual({ state, effects: [] });
  });

  it.each([3, 4] as const)(
    "C3-CTL-031 the empty softkey %s of the preview has no effect",
    (slot) => {
      const state = stateIn("preview.ready");
      expect(stepEcg12(state, SOFT(slot), inputAt(0))).toEqual({ state, effects: [] });
    },
  );

  it("DG09 C3-L12-026 Start saves the 10 s that end at the press and opens the dialog with the earlier values", () => {
    const state = stateIn("preview.ready", { lastSex: "female", lastAge: 71, dialogRow: "age" });

    const step = stepEcg12(state, SOFT(6), inputAt(31_234));

    expect(step.state).toMatchObject({
      phase: "patientData.select",
      windowStartMs: 21_234,
      dialogRow: "sex",
      sex: "female",
      age: 71,
    });
    expect(step.effects).toEqual([{ kind: "windowSaved", windowStartMs: 21_234 }]);
  });

  it("DG10 C3-L12-024 Cancel closes the preview and stops the timer, without a record", () => {
    const step = stepEcg12(stateIn("preview.ready", { gain: 2 }), SOFT(7), inputAt(0));

    expect(step.state.phase).toBe("closed");
    expect(step.effects).toEqual([
      { kind: "timer", name: "ecg12Ready", delayMs: undefined },
      { kind: "timer", name: "ecg12Analysis", delayMs: undefined },
    ]);
  });

  it("DG20 C3-L12-037 OQ-839 Cont. starts a new preview at x1 and 150 Hz and forgets the old window and id", () => {
    const state = stateIn("measured", {
      gain: 0.25,
      lowPassHz: 40,
      windowStartMs: 1000,
      reportId: REPORT_ID,
    });

    const step = stepEcg12(state, SOFT(3), inputAt(40_000));

    expect(step.state).toMatchObject({
      phase: "preview.filling",
      gain: 1,
      lowPassHz: 150,
      previewStartMs: 40_000,
      windowStartMs: undefined,
      reportId: undefined,
    });
    expect(step.effects).toEqual([{ kind: "timer", name: "ecg12Ready", delayMs: 10_000 }]);
  });
});
