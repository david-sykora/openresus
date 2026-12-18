import { describe, expect, it } from "vitest";

import { REPORT_ID, inputAt, stateIn } from "./ecg12-fixtures.test-support.js";
import { stepEcg12 } from "./ecg12-step.js";

import type { Ecg12Phase } from "./ecg12-model.js";
import type { Ecg12Event } from "./ecg12-step-types.js";

const ANALYSIS_TIMER: Ecg12Event = { kind: "timer", name: "ecg12Analysis" };
const SOFT = (slot: 1 | 2 | 3 | 4 | 5 | 6 | 7): Ecg12Event => ({ kind: "softkey", slot });

const ANALYSING = stateIn("analysing", {
  windowStartMs: 5000,
  result: { ageYears: 71, ageDefaulted: false, sex: "female", sexDefaulted: true },
});

describe("DG17 C3-L12-032 C3-L12-043", () => {
  it("makes the record effect with the id from the input, the clock time and the values, and shows the measured state", () => {
    const step = stepEcg12(ANALYSING, ANALYSIS_TIMER, inputAt(18_500));

    expect(step.state).toMatchObject({ phase: "measured", reportId: REPORT_ID });
    expect(step.effects).toEqual([
      {
        kind: "record",
        reportId: REPORT_ID,
        at: 18_500,
        ageYears: 71,
        ageDefaulted: false,
        sex: "female",
        sexDefaulted: true,
      },
    ]);
  });

  it("draws the id once", () => {
    let draws = 0;

    stepEcg12(ANALYSING, ANALYSIS_TIMER, {
      ...inputAt(0),
      newReportId: () => {
        draws += 1;
        return REPORT_ID;
      },
    });

    expect(draws).toBe(1);
  });

  it("does nothing when the timer fires in another state or without values", () => {
    for (const phase of [
      "closed",
      "preview.filling",
      "preview.ready",
      "patientData.select",
      "patientData.edit",
      "measured",
    ] as const satisfies readonly Ecg12Phase[]) {
      const state = stateIn(phase);
      expect(stepEcg12(state, ANALYSIS_TIMER, inputAt(0))).toEqual({ state, effects: [] });
    }
    const withoutResult = stateIn("analysing");
    expect(stepEcg12(withoutResult, ANALYSIS_TIMER, inputAt(0))).toEqual({
      state: withoutResult,
      effects: [],
    });
  });

  it("C3-CTL-031 all seven softkeys of the analysis are empty", () => {
    for (const slot of [1, 2, 3, 4, 5, 6, 7] as const) {
      expect(stepEcg12(ANALYSING, SOFT(slot), inputAt(0))).toEqual({
        state: ANALYSING,
        effects: [],
      });
    }
  });
});

describe("DG18 DG19 DG21 C3-L12-036 C3-L12-040", () => {
  const MEASURED = stateIn("measured", { reportId: REPORT_ID });

  it("DG18 Print asks for the view of the record and changes nothing", () => {
    expect(stepEcg12(MEASURED, SOFT(5), inputAt(0))).toEqual({
      state: MEASURED,
      effects: [{ kind: "openView", reportId: REPORT_ID }],
    });
  });

  it("DG18 Print without a report id asks for nothing", () => {
    const state = stateIn("measured");
    expect(stepEcg12(state, SOFT(5), inputAt(0))).toEqual({ state, effects: [] });
  });

  it.each([1, 6] as const)("DG19 softkey %s asks for the Not Implemented notice", (slot) => {
    expect(stepEcg12(MEASURED, SOFT(slot), inputAt(0))).toEqual({
      state: MEASURED,
      effects: [{ kind: "notice" }],
    });
  });

  it("C3-CTL-031 softkey 2 of the measured state is empty", () => {
    expect(stepEcg12(MEASURED, SOFT(2), inputAt(0))).toEqual({ state: MEASURED, effects: [] });
  });

  it("DG21 Cancel closes and keeps what the user left for the next 12-lead ECG", () => {
    const step = stepEcg12({ ...MEASURED, lastSex: "male", lastAge: 40 }, SOFT(7), inputAt(0));

    expect(step.state).toMatchObject({
      phase: "closed",
      reportId: undefined,
      lastSex: "male",
      lastAge: 40,
    });
  });
});

describe("DG22 DG23 DG25 DG27", () => {
  const PHASES = [
    "preview.filling",
    "preview.ready",
    "patientData.select",
    "patientData.edit",
    "analysing",
    "measured",
  ] as const satisfies readonly Ecg12Phase[];

  it.each(PHASES)(
    "DG22 the short release of Monitor or Home closes %s and stops both timers",
    (phase) => {
      const step = stepEcg12(stateIn(phase), { kind: "close" }, inputAt(0));

      expect(step.state.phase).toBe("closed");
      expect(step.effects).toEqual([
        { kind: "timer", name: "ecg12Ready", delayMs: undefined },
        { kind: "timer", name: "ecg12Analysis", delayMs: undefined },
      ]);
    },
  );

  it.each(PHASES)(
    "DG23 a mode key closes %s and raises the key again after the timers stopped",
    (phase) => {
      const step = stepEcg12(stateIn(phase), { kind: "modeKey" }, inputAt(0));

      expect(step.state.phase).toBe("closed");
      expect(step.effects.at(-1)).toEqual({ kind: "reraise" });
      expect(step.effects).toHaveLength(3);
    },
  );

  it.each(PHASES)("DG25 pacer.start closes %s and shows the refusal", (phase) => {
    const step = stepEcg12(stateIn(phase), { kind: "pacerStart" }, inputAt(0));

    expect(step.state.phase).toBe("closed");
    expect(step.effects.at(-1)).toEqual({ kind: "refusal" });
  });

  it("DG22 DG23 DG25 a closed 12-lead ECG does not react", () => {
    const closed = stateIn("closed");
    for (const event of [
      { kind: "close" },
      { kind: "modeKey" },
      { kind: "pacerStart" },
      { kind: "back" },
    ] as const) {
      expect(stepEcg12(closed, event, inputAt(0))).toEqual({ state: closed, effects: [] });
    }
  });

  it("DG22 closing discards the window, the dialog values and the result, and keeps the values of the earlier 12-lead ECG", () => {
    const step = stepEcg12(
      stateIn("analysing", {
        windowStartMs: 1,
        sex: "female",
        age: 3,
        dialogRow: "age",
        lastSex: "male",
        lastAge: 44,
        result: { ageYears: 3, ageDefaulted: false, sex: "female", sexDefaulted: false },
      }),
      { kind: "close" },
      inputAt(0),
    );

    expect(step.state).toMatchObject({
      windowStartMs: undefined,
      sex: undefined,
      age: undefined,
      dialogRow: "sex",
      result: undefined,
      lastSex: "male",
      lastAge: 44,
    });
  });
});
