import { describe, expect, it } from "vitest";

import {
  click,
  ecg12Of,
  ecg12Rig,
  dialPress,
  editRow,
  labelsOf,
  phaseOf,
  rotate,
  send,
  snapshotOf,
  toAnalysing,
  toDialog,
  toMeasured,
} from "./ecg12-rig.test-support.js";
import { click as clickKey } from "./harness.test-support.js";
import { ecg12DisplayOf } from "./selectors/ecg12.js";

import type { Harness } from "./harness.test-support.js";

/** Turns the dial to the `Age` row, edits it with `detents` detents and ends the edit. */
function setAge(harness: Harness, delta: 1 | -1, detents: number): void {
  rotate(harness, 1);
  editRow(harness, delta, detents);
  dialPress(harness);
}

describe("DG09 C3-L12-027 C3-L12-030 the dialog opens with Sex highlighted", () => {
  it("DG09 C3-L12-027 C3-L12-030 MD-10 the first 12-lead ECG after a switch-on opens with both values unset (---) and Sex highlighted", () => {
    const harness = ecg12Rig();

    toDialog(harness);

    expect(ecg12Of(harness)).toMatchObject({
      dialogRow: "sex",
      sex: undefined,
      age: undefined,
      lastSex: undefined,
      lastAge: undefined,
    });
    expect(ecg12DisplayOf(snapshotOf(harness), harness.clock.now()).dialog?.rows).toMatchObject([
      { id: "sex", highlighted: true, editing: false },
      { id: "age", highlighted: false, editing: false },
    ]);
    expect(labelsOf(harness)).toEqual(["-", "-", "-", "-", "-", "ok", "-"]);
  });

  it("DG09 DG16 C3-L12-030 the next 12-lead ECG opens with the values the user confirmed at the previous one", () => {
    const harness = ecg12Rig();
    toDialog(harness);
    editRow(harness, 1, 1);
    dialPress(harness);
    setAge(harness, 1, 4);
    expect(ecg12Of(harness)).toMatchObject({ sex: "male", age: 53 });
    click(harness, "soft6");
    harness.clock.advanceBy(2500);

    click(harness, "soft3");
    harness.clock.advanceBy(10_000);
    click(harness, "soft6");

    expect(phaseOf(harness)).toBe("patientData.select");
    expect(ecg12Of(harness)).toMatchObject({ dialogRow: "sex", sex: "male", age: 53 });
  });

  it("DG16 C3-L12-030 a value that was a default stays unset at the next 12-lead ECG", () => {
    const harness = ecg12Rig();
    toAnalysing(harness);
    harness.clock.advanceBy(2500);
    expect(ecg12Of(harness)).toMatchObject({ lastSex: undefined, lastAge: undefined });

    click(harness, "soft3");
    harness.clock.advanceBy(10_000);
    click(harness, "soft6");

    expect(ecg12Of(harness)).toMatchObject({ sex: undefined, age: undefined });
  });

  it("DG16 C3-L12-030 only the value the user set is kept: the sex set, the age left unset", () => {
    const harness = ecg12Rig();
    toDialog(harness);
    editRow(harness, -1, 1);
    dialPress(harness);

    click(harness, "soft6");

    expect(ecg12Of(harness)).toMatchObject({ lastSex: "male", lastAge: undefined });
    expect(ecg12Of(harness).result).toEqual({
      ageYears: 50,
      ageDefaulted: true,
      sex: "male",
      sexDefaulted: false,
    });
  });
});

describe("DG11 C3-L12-028 OQ-836 the highlight", () => {
  it("DG11 C3-L12-028 a rotation moves the highlight to the other row and wraps, in both directions", () => {
    const harness = ecg12Rig();
    toDialog(harness);

    rotate(harness, 1);
    expect(ecg12Of(harness).dialogRow).toBe("age");
    rotate(harness, 1);
    expect(ecg12Of(harness).dialogRow).toBe("sex");
    rotate(harness, -1);
    expect(ecg12Of(harness).dialogRow).toBe("age");
    rotate(harness, -1);
    expect(ecg12Of(harness).dialogRow).toBe("sex");
    expect(phaseOf(harness)).toBe("patientData.select");
  });

  it("DG11 DG12 C3-L12-028 the dial opens no field highlight, no menu and no main menu in the dialog", () => {
    const harness = ecg12Rig();
    toDialog(harness);

    rotate(harness, 1, 3);
    dialPress(harness);
    dialPress(harness);

    const { ui } = snapshotOf(harness).context;
    expect([ui.highlight, ui.menu, ui.list, ui.softkeyMenu]).toEqual([
      undefined,
      undefined,
      undefined,
      undefined,
    ]);
  });
});

describe("DG12 DG13 DG14 C3-L12-028 OQ-836 editing", () => {
  it("DG12 C3-L12-028 a jog press edits the highlighted row", () => {
    const harness = ecg12Rig();
    toDialog(harness);

    dialPress(harness);

    expect(phaseOf(harness)).toBe("patientData.edit");
    expect(ecg12DisplayOf(snapshotOf(harness), 0).dialog?.rows).toMatchObject([
      { id: "sex", highlighted: true, editing: true },
      { id: "age", highlighted: false, editing: false },
    ]);
  });

  it("DG13 C3-L12-028 Sex goes from --- to Male at the first detent in either direction, then Male and Female alternate", () => {
    for (const delta of [1, -1] as const) {
      const harness = ecg12Rig();
      toDialog(harness);
      dialPress(harness);
      const seen = [ecg12Of(harness).sex];

      for (let detent = 0; detent < 4; detent += 1) {
        rotate(harness, delta);
        seen.push(ecg12Of(harness).sex);
      }

      expect(seen).toEqual([undefined, "male", "female", "male", "female"]);
    }
  });

  it("DG13 C3-L12-028 Age goes from --- to 50 at the first detent in either direction, then one year per detent, clockwise larger", () => {
    for (const delta of [1, -1] as const) {
      const harness = ecg12Rig();
      toDialog(harness);
      rotate(harness, 1);
      dialPress(harness);

      rotate(harness, delta);
      expect(ecg12Of(harness).age).toBe(50);
      rotate(harness, 1, 3);
      expect(ecg12Of(harness).age).toBe(53);
      rotate(harness, -1, 5);
      expect(ecg12Of(harness).age).toBe(48);
    }
  });

  it("DG13 C3-L12-028 TE-07 the age is clamped to 0..120: 1 -> 0 -> 0 and 119 -> 120 -> 120", () => {
    const low = ecg12Rig();
    toDialog(low);
    rotate(low, 1);
    dialPress(low);
    rotate(low, 1);
    rotate(low, -1, 49);
    expect(ecg12Of(low).age).toBe(1);
    rotate(low, -1);
    expect(ecg12Of(low).age).toBe(0);
    rotate(low, -1);
    expect(ecg12Of(low).age).toBe(0);

    const high = ecg12Rig();
    toDialog(high);
    rotate(high, 1);
    dialPress(high);
    rotate(high, 1, 70);
    expect(ecg12Of(high).age).toBe(119);
    rotate(high, 1);
    expect(ecg12Of(high).age).toBe(120);
    rotate(high, 1);
    expect(ecg12Of(high).age).toBe(120);
  });

  it("DG14 C3-L12-028 a jog press ends the edit with the shown value and the highlight stays on the row", () => {
    const harness = ecg12Rig();
    toDialog(harness);
    rotate(harness, 1);
    editRow(harness, 1, 3);

    dialPress(harness);

    expect(phaseOf(harness)).toBe("patientData.select");
    expect(ecg12Of(harness)).toMatchObject({ dialogRow: "age", age: 52 });
  });

  it("DG15 C3-SCR-070 C3-L12-028 Back ends the edit with the value from before it, an unset value included, and the dialog stays open", () => {
    const harness = ecg12Rig();
    toDialog(harness);
    editRow(harness, 1, 2);
    expect(ecg12Of(harness).sex).toBe("female");
    clickKey(harness, "back");
    expect(phaseOf(harness)).toBe("patientData.select");
    expect(ecg12Of(harness).sex).toBeUndefined();

    editRow(harness, 1, 1);
    dialPress(harness);
    rotate(harness, 1);
    editRow(harness, 1, 6);
    clickKey(harness, "back");
    expect(ecg12Of(harness)).toMatchObject({
      phase: "patientData.select",
      sex: "male",
      age: undefined,
    });
    editRow(harness, 1, 1);
    expect(ecg12Of(harness).age).toBe(50);
    dialPress(harness);
    editRow(harness, 1, 4);
    clickKey(harness, "back");
    expect(ecg12Of(harness).age).toBe(50);
  });
});

describe("DG16 C3-L12-029 C3-L12-031 OK", () => {
  it("DG16 C3-L12-029 takes the shown values and starts the analysis with all softkeys empty", () => {
    const harness = ecg12Rig();
    toDialog(harness);
    editRow(harness, 1, 2);
    dialPress(harness);
    setAge(harness, 1, 8);

    click(harness, "soft6");

    expect(phaseOf(harness)).toBe("analysing");
    expect(ecg12Of(harness).result).toEqual({
      ageYears: 57,
      ageDefaulted: false,
      sex: "female",
      sexDefaulted: false,
    });
    expect(ecg12Of(harness)).toMatchObject({ lastSex: "female", lastAge: 57 });
    expect(labelsOf(harness)).toEqual(["-", "-", "-", "-", "-", "-", "-"]);
  });

  it("DG16 C3-L12-029 OK during the editing takes the shown value, not the one from before the edit", () => {
    const harness = ecg12Rig();
    toDialog(harness);
    rotate(harness, 1);
    editRow(harness, 1, 3);
    expect(phaseOf(harness)).toBe("patientData.edit");

    click(harness, "soft6");

    expect(phaseOf(harness)).toBe("analysing");
    expect(ecg12Of(harness).result).toMatchObject({ ageYears: 52, ageDefaulted: false });
    expect(ecg12Of(harness).lastAge).toBe(52);
  });

  it("DG16 C3-L12-029 OQ-836 unset values are taken as male and 50 years and marked as defaults", () => {
    const harness = ecg12Rig();
    toDialog(harness);

    click(harness, "soft6");

    expect(ecg12Of(harness).result).toEqual({
      ageYears: 50,
      ageDefaulted: true,
      sex: "male",
      sexDefaulted: true,
    });
  });

  it("DG16 C3-L12-029 each value is marked on its own: a sex entered with an age defaulted, and the reverse", () => {
    const sexOnly = ecg12Rig();
    toDialog(sexOnly);
    editRow(sexOnly, 1, 2);
    click(sexOnly, "soft6");
    expect(ecg12Of(sexOnly).result).toMatchObject({
      sex: "female",
      sexDefaulted: false,
      ageDefaulted: true,
    });

    const ageOnly = ecg12Rig();
    toDialog(ageOnly);
    rotate(ageOnly, 1);
    editRow(ageOnly, 1, 1);
    click(ageOnly, "soft6");
    expect(ecg12Of(ageOnly).result).toMatchObject({
      ageYears: 50,
      ageDefaulted: false,
      sexDefaulted: true,
    });
  });
});

describe("C3-L12-039 C3-L12-028 OQ-832 the dialog is state of the region ecg12, not a ui menu", () => {
  it("C3-L12-039 OQ-832 the dialog has no timeout: 31 s (the menu timeout) and 120 s later it is open", () => {
    const harness = ecg12Rig();
    toDialog(harness);

    harness.clock.advanceBy(31_000);
    expect(phaseOf(harness)).toBe("patientData.select");
    harness.clock.advanceBy(89_000);
    expect(phaseOf(harness)).toBe("patientData.select");
  });

  it("C3-L12-039 ui.menu.close and a menu timeout do not close the dialog", () => {
    const harness = ecg12Rig();
    toDialog(harness);
    editRow(harness, 1, 1);

    send(harness, { type: "ui.menu.close" });
    send(harness, { type: "timer.menu" });
    send(harness, { type: "timer.highlight" });
    send(harness, { type: "timer.softkeyMenu" });

    expect(phaseOf(harness)).toBe("patientData.edit");
    expect(ecg12Of(harness).sex).toBe("male");
  });

  it("DG16 C3-L12-031 the dialog is closed by OK: after the measured state it is gone", () => {
    const harness = ecg12Rig();
    toMeasured(harness);

    expect(ecg12DisplayOf(snapshotOf(harness), 0).dialog).toBeUndefined();
  });
});
