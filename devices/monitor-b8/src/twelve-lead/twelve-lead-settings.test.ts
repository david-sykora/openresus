import { describe, expect, it } from "vitest";

import { ReportIdSchema } from "@openresus/protocol";

import { savedRowsOf } from "./saved-reports.js";
import {
  SEX_CHOICES,
  chooseRow,
  closeList,
  detentOf,
  draftOf,
  enterAgeEdit,
  leaveAgeEdit,
  openGenderList,
  patientOf,
  pressOf,
  stepAge,
} from "./twelve-lead-settings.js";

import type { RecordSummary, SettingsDraft } from "./twelve-lead-state.js";

const UNSET = draftOf({ sex: undefined, ageYears: undefined });

function withAge(ageYears: number): SettingsDraft {
  return { ...UNSET, ageYears };
}

describe("MonitorB8 12-lead settings: sex and age (B8-L12-024)", () => {
  it("B8-L12-024 opens with the confirmed values in PANEL and takes them back with Confirm", () => {
    const draft = draftOf({ sex: "female", ageYears: 33 });
    expect(draft).toMatchObject({ sex: "female", ageYears: 33, mode: "panel", field: undefined });
    expect(patientOf(draft)).toEqual({ sex: "female", ageYears: 33 });
  });

  it("B8-L12-024 offers Male and Female for Gender", () => {
    expect(SEX_CHOICES).toEqual(["male", "female"]);
  });

  it("B8-L12-024 the first change of an unset age gives 50 in either direction", () => {
    expect(stepAge(UNSET, 1).ageYears).toBe(50);
    expect(stepAge(UNSET, -1).ageYears).toBe(50);
  });

  it("B8-L12-024 TE-07 steps the age by one year and stays at the ends 0 and 120 without wrapping", () => {
    expect(stepAge(withAge(50), 1).ageYears).toBe(51);
    expect(stepAge(withAge(50), -1).ageYears).toBe(49);
    expect(stepAge(withAge(120), 1)).toEqual(withAge(120));
    expect(stepAge(withAge(0), -1)).toEqual(withAge(0));
    expect(stepAge(withAge(119), 1).ageYears).toBe(120);
    expect(stepAge(withAge(1), -1).ageYears).toBe(0);
  });

  it("B8-L12-024 B8-SCR-087 opens the Gender list at the current value, or at the first row while unset", () => {
    expect(openGenderList(UNSET)).toMatchObject({ mode: "list", field: "gender", highlight: 0 });
    expect(openGenderList({ ...UNSET, sex: "female" })).toMatchObject({
      mode: "list",
      highlight: 1,
    });
  });

  it("B8-L12-024 B8-SCR-087 a row of the open list applies its sex and closes the list; a missing row changes nothing", () => {
    const open = openGenderList(UNSET);
    expect(chooseRow(open, 1)).toMatchObject({ sex: "female", mode: "panel", field: undefined });
    expect(chooseRow(open, 0).sex).toBe("male");
    expect(chooseRow(open, 2)).toBe(open);
    expect(chooseRow(UNSET, 1)).toBe(UNSET);
  });

  it("B8-L12-024 B8-SCR-087 a touch outside the list closes it without a change", () => {
    const open = openGenderList(UNSET);
    expect(closeList(open)).toMatchObject({ sex: undefined, mode: "panel" });
    expect(closeList(UNSET)).toBe(UNSET);
  });

  it("B8-SCR-085 a knob detent in the list moves the highlight without wrapping, and in the edit state steps the age", () => {
    const open = openGenderList(UNSET);
    expect(detentOf(open, 1).highlight).toBe(1);
    expect(detentOf(detentOf(open, 1), 1).highlight).toBe(1);
    expect(detentOf(open, -1).highlight).toBe(0);
    const editing = enterAgeEdit(withAge(40));
    expect(detentOf(editing, 1).ageYears).toBe(41);
    expect(detentOf(editing, -1).ageYears).toBe(39);
    expect(detentOf(UNSET, 1)).toBe(UNSET);
  });

  it("B8-SCR-085 B8-SCR-087 a knob press applies the highlighted row of the list, or leaves the edit state", () => {
    const highlighted = detentOf(openGenderList(UNSET), 1);
    expect(pressOf(highlighted)).toMatchObject({ sex: "female", mode: "panel" });
    expect(pressOf(enterAgeEdit(UNSET))).toMatchObject({ mode: "panel", field: undefined });
    expect(leaveAgeEdit(UNSET)).toBe(UNSET);
  });
});

describe("MonitorB8 Saved Reports rows (B8-L12-023)", () => {
  function records(count: number): readonly RecordSummary[] {
    return Array.from({ length: count }, (_unused, index) => ({
      reportId: ReportIdSchema.parse(`00000000-0000-4000-8000-${String(index).padStart(12, "0")}`),
      clockText: `10:00:${String(index).padStart(2, "0")}`,
      dateText: "2026-01-01",
    }));
  }

  it("B8-L12-023 lists no row without a record", () => {
    expect(savedRowsOf([])).toEqual([]);
  });

  it("B8-L12-023 lists the newest record first", () => {
    expect(savedRowsOf(records(3)).map((row) => row.clockText)).toEqual([
      "10:00:02",
      "10:00:01",
      "10:00:00",
    ]);
  });

  it("B8-L12-023 TE-07 lists at most 15 rows: 15 records give 15 rows and 16 records give the newest 15", () => {
    expect(savedRowsOf(records(15))).toHaveLength(15);
    const sixteen = savedRowsOf(records(16));
    expect(sixteen).toHaveLength(15);
    expect(sixteen.at(0)?.clockText).toBe("10:00:15");
    expect(sixteen.at(-1)?.clockText).toBe("10:00:01");
  });
});
