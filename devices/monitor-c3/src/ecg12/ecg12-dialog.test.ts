import { describe, expect, it } from "vitest";

import { REPORT_ID, inputAt, stateIn } from "./ecg12-fixtures.test-support.js";
import { stepEcg12 } from "./ecg12-step.js";

import type { Ecg12Event } from "./ecg12-step-types.js";

const ROTATE_UP: Ecg12Event = { kind: "jogRotate", delta: 1 };
const ROTATE_DOWN: Ecg12Event = { kind: "jogRotate", delta: -1 };
const PRESS: Ecg12Event = { kind: "jogPress" };
const BACK: Ecg12Event = { kind: "back" };
const OK: Ecg12Event = { kind: "softkey", slot: 6 };

describe("DG11 DG12 DG14 C3-L12-028", () => {
  it("DG11 moves the highlight to the other row, wrapping, with either direction", () => {
    const sex = stateIn("patientData.select");
    const age = stepEcg12(sex, ROTATE_UP, inputAt(0)).state;
    expect(age.dialogRow).toBe("age");
    expect(stepEcg12(age, ROTATE_DOWN, inputAt(0)).state.dialogRow).toBe("sex");
    expect(stepEcg12(age, ROTATE_UP, inputAt(0)).state.dialogRow).toBe("sex");
  });

  it("DG12 a press edits the highlighted row and remembers the values before the edit", () => {
    const step = stepEcg12(
      stateIn("patientData.select", { sex: "female", age: 20 }),
      PRESS,
      inputAt(0),
    );

    expect(step.state).toMatchObject({
      phase: "patientData.edit",
      editStart: { sex: "female", age: 20 },
    });
  });

  it("DG14 a press in editing keeps the shown value", () => {
    const step = stepEcg12(
      stateIn("patientData.edit", { age: 77, dialogRow: "age" }),
      PRESS,
      inputAt(0),
    );

    expect(step.state).toMatchObject({ phase: "patientData.select", age: 77, dialogRow: "age" });
  });
});

describe("DG13 C3-L12-028 OQ-836", () => {
  it("Sex: unset gives Male at the first detent, then Male and Female alternate", () => {
    let state = stateIn("patientData.edit");
    const seen = [state.sex];
    for (const event of [ROTATE_UP, ROTATE_DOWN, ROTATE_UP, ROTATE_UP]) {
      state = stepEcg12(state, event, inputAt(0)).state;
      seen.push(state.sex);
    }
    expect(seen).toEqual([undefined, "male", "female", "male", "female"]);
  });

  it.each([
    [undefined, 1, 50],
    [undefined, -1, 50],
    [50, 1, 51],
    [50, -1, 49],
    [0, -1, 0],
    [1, -1, 0],
    [119, 1, 120],
    [120, 1, 120],
    [120, -1, 119],
  ] as const)("Age %s with delta %s gives %s", (age, delta, expected) => {
    const state = stateIn("patientData.edit", { dialogRow: "age", age });

    const step = stepEcg12(state, { kind: "jogRotate", delta }, inputAt(0));

    expect(step.state.age).toBe(expected);
    expect(step.state.sex).toBeUndefined();
  });

  it("a rotation changes only the row in editing", () => {
    const step = stepEcg12(
      stateIn("patientData.edit", { dialogRow: "age", sex: "female", age: 30 }),
      ROTATE_UP,
      inputAt(0),
    );
    expect(step.state).toMatchObject({ sex: "female", age: 31 });
  });
});

describe("DG15 C3-L12-028", () => {
  it("Back in editing restores the values from before the edit and keeps the dialog", () => {
    const step = stepEcg12(
      stateIn("patientData.edit", {
        dialogRow: "age",
        sex: "female",
        age: 99,
        editStart: { sex: "female", age: undefined },
      }),
      BACK,
      inputAt(0),
    );

    expect(step.state).toMatchObject({
      phase: "patientData.select",
      sex: "female",
      age: undefined,
    });
    expect(step.effects).toEqual([]);
  });

  it("DG22 Back in the dialog without editing closes the 12-lead ECG", () => {
    expect(stepEcg12(stateIn("patientData.select"), BACK, inputAt(0)).state.phase).toBe("closed");
  });
});

describe("DG16 C3-L12-029 C3-L12-030 C3-L12-031", () => {
  it("OK takes the shown values, remembers them and starts the 2.5 s analysis", () => {
    const step = stepEcg12(
      stateIn("patientData.select", { sex: "female", age: 63 }),
      OK,
      inputAt(0),
    );

    expect(step.state).toMatchObject({
      phase: "analysing",
      lastSex: "female",
      lastAge: 63,
      result: { ageYears: 63, ageDefaulted: false, sex: "female", sexDefaulted: false },
    });
    expect(step.effects).toEqual([{ kind: "timer", name: "ecg12Analysis", delayMs: 2500 }]);
  });

  it("OK in editing takes the shown value", () => {
    const step = stepEcg12(
      stateIn("patientData.edit", { sex: "male", editStart: { sex: undefined, age: undefined } }),
      OK,
      inputAt(0),
    );
    expect(step.state.result).toMatchObject({ sex: "male", sexDefaulted: false });
  });

  it("unset values become male and 50 years, marked as defaults, and stay unset for the next 12-lead ECG", () => {
    const step = stepEcg12(stateIn("patientData.select"), OK, inputAt(0));

    expect(step.state.result).toEqual({
      ageYears: 50,
      ageDefaulted: true,
      sex: "male",
      sexDefaulted: true,
    });
    expect(step.state).toMatchObject({ lastSex: undefined, lastAge: undefined });
  });

  it("DG16 an age of 0 is a value, not a default", () => {
    const step = stepEcg12(stateIn("patientData.select", { age: 0 }), OK, inputAt(0));
    expect(step.state.result).toMatchObject({ ageYears: 0, ageDefaulted: false });
    expect(step.state.lastAge).toBe(0);
  });

  it.each([1, 2, 3, 4, 5, 7] as const)(
    "C3-CTL-031 the empty softkey %s of the dialog has no effect",
    (slot) => {
      const state = stateIn("patientData.select");
      expect(stepEcg12(state, { kind: "softkey", slot }, inputAt(0))).toEqual({
        state,
        effects: [],
      });
    },
  );

  it("DG24 the jog dial has no effect outside the dialog", () => {
    for (const phase of ["preview.filling", "preview.ready", "analysing", "measured"] as const) {
      const state = stateIn(phase, { reportId: REPORT_ID });
      expect(stepEcg12(state, ROTATE_UP, inputAt(0))).toEqual({ state, effects: [] });
      expect(stepEcg12(state, PRESS, inputAt(0))).toEqual({ state, effects: [] });
    }
  });
});
