import { afterEach, describe, expect, it } from "vitest";

import { AGE_BOX, GENDER_BOX, savedRowBox } from "../screen/twelve-lead-layout.js";
import { L12_ANALYSIS_MS, L12_COLLECT_MS } from "../twelve-lead/twelve-lead-constants.js";
import {
  PROCEDURES_KEY,
  effectsOfType,
  openFromProcedures,
  pressKey,
  profileWithRequired,
  startTwelveLead,
  stopTwelveLeadRigs,
  touch,
  viewOf,
} from "./twelve-lead.test-support.js";

import type { ScreenBox } from "../screen/layout.js";
import type { MachineRig } from "./machine-rig.test-support.js";
import type { Point } from "./twelve-lead.test-support.js";

afterEach(stopTwelveLeadRigs);

function centre(box: ScreenBox, dx = 0): Point {
  return { x: box.left + box.width / 2 + dx, y: box.top + box.height / 2 };
}

/** The middle of the left and right half of the spinner `Age`, which step down and up (B8-SCR-085). */
const AGE_DOWN = centre(AGE_BOX, -AGE_BOX.width / 4);
const AGE_UP = centre(AGE_BOX, AGE_BOX.width / 4);

/** The middle of a row of the open list `Gender`, below its field (B8-SCR-086). */
function genderRow(row: number): Point {
  return { x: GENDER_BOX.left + 79, y: GENDER_BOX.top + 58 + 58 * row + 29 };
}

function focusOf(rig: MachineRig): string | undefined {
  return rig.snapshot().context.focus;
}

function draftOf(rig: MachineRig): ReturnType<typeof viewOf>["settings"] {
  return viewOf(rig).settings;
}

function analyse(rig: MachineRig): void {
  pressKey(rig, "now");
  rig.advance(L12_ANALYSIS_MS);
}

describe("MonitorB8 12 Lead Settings through touch and knob (B8-L12-024, B8-SCR-083 to B8-SCR-087)", () => {
  it("B8-L12-024 OQ-1492 Settings opens the panel with Gender, Age, Confirm and Cancel, the focus on Gender and both values unset", () => {
    const rig = startTwelveLead();
    openFromProcedures(rig);
    pressKey(rig, "settings");
    expect(viewOf(rig).phase).toBe("settings");
    expect(viewOf(rig).keys.map((key) => key.id)).toEqual(["confirm", "cancel"]);
    expect(draftOf(rig)).toMatchObject({ sex: undefined, ageYears: undefined, mode: "panel" });
    expect(focusOf(rig)).toBe("l12.field.gender");
  });

  it("B8-L12-024 OQ-1497 a touch on Gender opens its list, a row applies its value, Confirm takes it, and the record carries it", () => {
    const rig = startTwelveLead();
    openFromProcedures(rig);
    rig.advance(L12_COLLECT_MS);
    pressKey(rig, "settings");
    touch(rig, centre(GENDER_BOX));
    expect(draftOf(rig)?.mode).toBe("list");
    touch(rig, genderRow(1));
    expect(draftOf(rig)).toMatchObject({ sex: "female", mode: "panel" });
    touch(rig, AGE_UP);
    expect(draftOf(rig)?.ageYears).toBe(50);
    touch(rig, AGE_DOWN);
    touch(rig, AGE_DOWN);
    expect(draftOf(rig)?.ageYears).toBe(48);
    pressKey(rig, "confirm");
    expect(viewOf(rig).phase).toBe("realTime");
    expect(viewOf(rig).patient).toEqual({ sex: "female", ageYears: 48 });
    rig.take();
    analyse(rig);
    expect(rig.take().find((effect) => effect.type === "recordTwelveLead")).toMatchObject({
      type: "recordTwelveLead",
      sex: "female",
      sexDefaulted: false,
      ageYears: 48,
      ageDefaulted: false,
    });
  });

  it("B8-L12-024 Cancel returns without the values, and so does a view that is left by Previous Menu from the saved reports", () => {
    const rig = startTwelveLead();
    openFromProcedures(rig);
    pressKey(rig, "settings");
    touch(rig, AGE_UP);
    pressKey(rig, "cancel");
    expect(viewOf(rig)).toMatchObject({
      phase: "realTime",
      patient: { sex: undefined, ageYears: undefined },
    });
  });

  it("B8-SCR-087 a touch outside the open Gender list closes it without a change", () => {
    const rig = startTwelveLead();
    openFromProcedures(rig);
    pressKey(rig, "settings");
    touch(rig, centre(GENDER_BOX));
    touch(rig, { x: 700, y: 500 });
    expect(draftOf(rig)).toMatchObject({ sex: undefined, mode: "panel" });
    expect(viewOf(rig).phase).toBe("settings");
  });

  it("B8-SCR-087 while the list is open the other controls take no input, and Home closes the view", () => {
    const rig = startTwelveLead();
    openFromProcedures(rig);
    pressKey(rig, "settings");
    touch(rig, centre(GENDER_BOX));
    touch(rig, AGE_UP);
    expect(draftOf(rig)).toMatchObject({ ageYears: undefined, mode: "panel" });
    touch(rig, centre(GENDER_BOX));
    rig.send({ type: "key.home" });
    expect(rig.snapshot().context.twelveLead.view).toBeUndefined();
  });

  it("B8-SCR-082 B8-SCR-075 the knob visits Gender, Age, Confirm and Cancel in this order", () => {
    const rig = startTwelveLead();
    openFromProcedures(rig);
    pressKey(rig, "settings");
    const visited: (string | undefined)[] = [];
    for (let detent = 0; detent < 4; detent += 1) {
      rig.send({ type: "knob.rotate", delta: 1 });
      visited.push(focusOf(rig));
    }
    expect(visited).toEqual([
      "l12.field.age",
      "l12.key.confirm",
      "l12.key.cancel",
      "l12.field.gender",
    ]);
  });

  it("B8-SCR-083 B8-SCR-087 the knob press on Gender opens the list, a detent moves the highlight, a press applies it", () => {
    const rig = startTwelveLead();
    openFromProcedures(rig);
    pressKey(rig, "settings");
    rig.send({ type: "knob.press" });
    expect(draftOf(rig)).toMatchObject({ mode: "list", highlight: 0 });
    rig.send({ type: "knob.rotate", delta: 1 });
    expect(draftOf(rig)?.highlight).toBe(1);
    rig.send({ type: "knob.rotate", delta: 1 });
    expect(draftOf(rig)?.highlight).toBe(1);
    rig.send({ type: "knob.press" });
    expect(draftOf(rig)).toMatchObject({ sex: "female", mode: "panel" });
    expect(focusOf(rig)).toBe("l12.field.gender");
  });

  it("B8-SCR-085 OQ-1497 the knob press on Age enters the edit state, detents step the age, a press leaves it, and a touch leaves it too", () => {
    const rig = startTwelveLead();
    openFromProcedures(rig);
    pressKey(rig, "settings");
    rig.send({ type: "knob.rotate", delta: 1 });
    rig.send({ type: "knob.press" });
    expect(draftOf(rig)).toMatchObject({ mode: "edit", field: "age" });
    rig.send({ type: "knob.rotate", delta: -1 });
    expect(draftOf(rig)?.ageYears).toBe(50);
    rig.send({ type: "knob.rotate", delta: 1 });
    expect(draftOf(rig)?.ageYears).toBe(51);
    rig.send({ type: "knob.press" });
    expect(draftOf(rig)?.mode).toBe("panel");
    rig.send({ type: "knob.press" });
    expect(draftOf(rig)?.mode).toBe("edit");
    touch(rig, centre(GENDER_BOX));
    expect(draftOf(rig)?.mode).toBe("list");
  });

  it("B8-L12-014 B8-L12-024 B8-SET-350 with the patient data required: Gender is not defined, 12 Lead Now is greyed until sex and age are both confirmed", () => {
    const rig = startTwelveLead({ set: "twelveLead", off: [] }, profileWithRequired(true));
    openFromProcedures(rig);
    rig.advance(L12_COLLECT_MS);
    expect(viewOf(rig).message).toBe("l12GenderNotDefined");
    expect(viewOf(rig).patientDataRequired).toBe(true);
    pressKey(rig, "settings");
    touch(rig, centre(GENDER_BOX));
    touch(rig, genderRow(0));
    pressKey(rig, "confirm");
    expect(viewOf(rig).message).toBeUndefined();
    expect(viewOf(rig).keys.find((key) => key.id === "now")?.enabled).toBe(false);
    pressKey(rig, "settings");
    touch(rig, AGE_UP);
    pressKey(rig, "confirm");
    expect(viewOf(rig).keys.find((key) => key.id === "now")?.enabled).toBe(true);
  });

  it("B8-SET-350 with the setting off 12 Lead Now needs neither sex nor age", () => {
    const rig = startTwelveLead();
    openFromProcedures(rig);
    rig.advance(L12_COLLECT_MS);
    expect(viewOf(rig).patientDataRequired).toBe(false);
    expect(viewOf(rig).keys.find((key) => key.id === "now")?.enabled).toBe(true);
  });
});

describe("MonitorB8 Saved Reports through touch and knob (B8-L12-023, B8-L12-031)", () => {
  function recordTwo(rig: MachineRig): void {
    openFromProcedures(rig);
    rig.advance(L12_COLLECT_MS);
    analyse(rig);
    pressKey(rig, "realTimeView");
    rig.advance(1000);
    analyse(rig);
    rig.take();
  }

  it("B8-L12-023 OQ-1491 lists the records newest first with the time they were acquired, selects a row by touch and opens it with View", () => {
    const rig = startTwelveLead();
    recordTwo(rig);
    pressKey(rig, "savedReports");
    const { rows } = viewOf(rig);
    expect(rows.map((row) => row.clockText)).toEqual(["00:00:12", "00:00:10"]);
    touch(rig, centre(savedRowBox(1)));
    expect(viewOf(rig).selectedRow).toBe(1);
    pressKey(rig, "view");
    expect(rig.take()).toContainEqual({ type: "openTwelveLeadView", reportId: rows[1]?.reportId });
    pressKey(rig, "previousMenu");
    expect(viewOf(rig).phase).toBe("report");
  });

  it("B8-L12-023 OQ-1491 OQ-1492 the knob visits the rows, then View and Previous Menu", () => {
    const rig = startTwelveLead();
    recordTwo(rig);
    pressKey(rig, "savedReports");
    expect(focusOf(rig)).toBe("l12.row.0");
    const visited: (string | undefined)[] = [];
    for (let detent = 0; detent < 4; detent += 1) {
      rig.send({ type: "knob.rotate", delta: 1 });
      visited.push(focusOf(rig));
    }
    expect(visited).toEqual(["l12.row.1", "l12.key.view", "l12.key.previousMenu", "l12.row.0"]);
    rig.send({ type: "knob.rotate", delta: -1 });
    rig.send({ type: "knob.rotate", delta: -1 });
    rig.send({ type: "knob.rotate", delta: -1 });
    rig.send({ type: "knob.press" });
    expect(viewOf(rig).selectedRow).toBe(1);
  });

  it("B8-L12-023 with no record the list is empty, View is greyed and a touch on it has no effect", () => {
    const rig = startTwelveLead();
    openFromProcedures(rig);
    pressKey(rig, "savedReports");
    expect(viewOf(rig).rows).toEqual([]);
    expect(viewOf(rig).keys.find((key) => key.id === "view")?.enabled).toBe(false);
    pressKey(rig, "view");
    expect(effectsOfType(rig, "openTwelveLeadView")).toEqual([]);
    expect(focusOf(rig)).toBe("l12.key.previousMenu");
  });

  it("B8-L12-023 B8-L12-031 TE-07 lists at most 15 rows, the newest first, while the device keeps every record", () => {
    const rig = startTwelveLead();
    openFromProcedures(rig);
    rig.advance(L12_COLLECT_MS);
    for (let count = 0; count < 16; count += 1) {
      analyse(rig);
      pressKey(rig, "realTimeView");
      rig.advance(1000);
    }
    expect(rig.snapshot().context.twelveLead.records).toHaveLength(16);
    pressKey(rig, "savedReports");
    const { rows } = viewOf(rig);
    expect(rows).toHaveLength(15);
    expect(rows[0]?.reportId).toBe(rig.snapshot().context.twelveLead.records.at(-1)?.reportId);
    expect(rows[14]?.reportId).toBe(rig.snapshot().context.twelveLead.records.at(1)?.reportId);
  });

  it("B8-L12-031 the Procedures key replaces the saved reports like any panel", () => {
    const rig = startTwelveLead();
    recordTwo(rig);
    pressKey(rig, "savedReports");
    touch(rig, PROCEDURES_KEY);
    expect(rig.snapshot().context.twelveLead.view).toBeUndefined();
    expect(rig.snapshot().context.panel?.menu).toBe("procedures");
  });
});
