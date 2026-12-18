import { describe, expect, it } from "vitest";

import { profileWith, send, snapshotOf } from "../machine/harness.test-support.js";
import { selectMonitoring } from "../machine/monitoring-view.js";
import { SPO2_VIEW_MS } from "../monitoring/index.js";
import { monitoredMachine, monitoringOf } from "../monitoring/rig.test-support.js";
import {
  chooseEntry,
  dropDownValues,
  editingKind,
  highlightedRow,
  homeMachine,
  openAreaMenu,
  openMenuId,
  pressDial,
  rowIds,
  rowValue,
  turn,
} from "./area-menu-rig.test-support.js";
import {
  SPO2_AVERAGING_ORDER,
  SPO2_MENU,
  SPO2_ROWS,
  spo2MenuState,
  spo2SelectionClosesMenu,
  spo2SelectionOf,
} from "./spo2-menu.js";

import type { Harness } from "../machine/harness.test-support.js";
import type { Spo2Parameter } from "../monitoring/index.js";

function parameterShown(harness: Harness): Spo2Parameter {
  return selectMonitoring(snapshotOf(harness)).spo2View;
}

function spo2Of(harness: Harness): ReturnType<typeof monitoringOf>["spo2"] {
  return monitoringOf(harness).spo2;
}

/** The SpO2 menu with `Parameter` highlighted, on a device that has a patient. */
function spo2Menu(): Harness {
  const harness = monitoredMachine();
  openAreaMenu(harness, "spo2");
  return harness;
}

describe("the SpO2 area menu", () => {
  it("L15-SPO-006 L15-SCR-050 UI03 opens from the SpO2 area titled SpO2_COHb_MetHb with the rows in order, on Parameter", () => {
    const harness = spo2Menu();
    expect(openMenuId(harness)).toBe("spo2");
    expect(rowIds(harness)).toEqual(["parameter", "volume", "sensitivity", "averaging"]);
    expect(highlightedRow(harness)).toBe(SPO2_ROWS.parameter);
    expect(SPO2_MENU.titleKey).toBe("device.monitorL15.menu.spo2.title");
  });

  it("L15-SPO-006 opens with the values in force: SpO2, volume 0, Normal and 8 Seconds", () => {
    const harness = spo2Menu();
    expect(rowValue(harness, "parameter")).toBe("spo2");
    expect(rowValue(harness, "volume")).toBe(0);
    expect(rowValue(harness, "sensitivity")).toBe("normal");
    expect(rowValue(harness, "averaging")).toBe("8");
    expect(spo2Of(harness).averagingS).toBe(8);
  });

  it("L15-SPO-006 UI10 the dial moves the highlight over the four rows and stops at the ends", () => {
    const harness = spo2Menu();
    const seen: (string | undefined)[] = [highlightedRow(harness)];
    for (let step = 0; step < 5; step += 1) {
      turn(harness, 1);
      seen.push(highlightedRow(harness));
    }
    expect(seen).toEqual([
      "parameter",
      "volume",
      "sensitivity",
      "averaging",
      "averaging",
      "averaging",
    ]);
    turn(harness, -1, 9);
    expect(highlightedRow(harness)).toBe("parameter");
  });

  it("L15-SPO-006 SP10 lists SpO2, COHb and MetHb in a drop-down that stops at its ends", () => {
    const harness = spo2Menu();
    pressDial(harness);
    expect(editingKind(harness)).toBe("choice");
    expect(dropDownValues(harness)).toEqual(["spo2", "cohb", "methb"]);
    turn(harness, -1);
    turn(harness, 1, 5);
    pressDial(harness);
    expect(parameterShown(harness)).toBe("methb");
  });

  it("L15-SPO-006 SP10 choosing COHb closes the whole menu and the area shows COHb for 10 s, then SpO2", () => {
    const harness = spo2Menu();
    chooseEntry(harness, "cohb");
    expect(openMenuId(harness)).toBeUndefined();
    expect(snapshotOf(harness).context.outline).toBeUndefined();
    expect(parameterShown(harness)).toBe("cohb");
    harness.clock.advanceBy(SPO2_VIEW_MS - 1);
    expect(parameterShown(harness)).toBe("cohb");
    harness.clock.advanceBy(1);
    expect(parameterShown(harness)).toBe("spo2");
    expect(SPO2_VIEW_MS).toBe(10_000);
  });

  it("L15-SPO-006 SP10 choosing MetHb closes the whole menu and the area shows MetHb", () => {
    const harness = spo2Menu();
    chooseEntry(harness, "methb");
    expect(openMenuId(harness)).toBeUndefined();
    expect(parameterShown(harness)).toBe("methb");
  });

  it("L15-SPO-006 SP10 choosing SpO2 keeps the menu open on the Parameter row", () => {
    const harness = spo2Menu();
    chooseEntry(harness, "spo2");
    expect(openMenuId(harness)).toBe("spo2");
    expect(editingKind(harness)).toBeUndefined();
    expect(highlightedRow(harness)).toBe("parameter");
    expect(parameterShown(harness)).toBe("spo2");
  });

  it("L15-SPO-006 OQ-356 opens with Parameter on the parameter the area shows now", () => {
    const harness = spo2Menu();
    chooseEntry(harness, "cohb");
    openAreaMenu(harness, "spo2");
    expect(rowValue(harness, "parameter")).toBe("cohb");
    send(harness, { type: "ui.open", id: "options" });
    harness.clock.advanceBy(SPO2_VIEW_MS);
    send(harness, { type: "ui.open", id: "spo2" });
    expect(rowValue(harness, "parameter")).toBe("spo2");
  });

  it("L15-SPO-006 SP16 SpO2 Volume is a value bar: a press edits, a turn changes it at once, 0 to 10", () => {
    const harness = spo2Menu();
    turn(harness, 1);
    expect(highlightedRow(harness)).toBe("volume");
    pressDial(harness);
    expect(editingKind(harness)).toBe("numeric");
    turn(harness, 1, 4);
    expect(spo2Of(harness).volume).toBe(4);
    turn(harness, 1, 20);
    expect(spo2Of(harness).volume).toBe(10);
    turn(harness, -1, 20);
    expect(spo2Of(harness).volume).toBe(0);
    pressDial(harness);
    expect(editingKind(harness)).toBeUndefined();
    expect(openMenuId(harness)).toBe("spo2");
  });

  it("L15-SPO-006 SP16 Sensitivity offers Normal and High", () => {
    const harness = spo2Menu();
    turn(harness, 1, 2);
    expect(highlightedRow(harness)).toBe("sensitivity");
    pressDial(harness);
    expect(dropDownValues(harness)).toEqual(["normal", "high"]);
    turn(harness, 1);
    pressDial(harness);
    expect(spo2Of(harness).sensitivity).toBe("high");
    expect(openMenuId(harness)).toBe("spo2");
  });

  it("L15-SPO-006 SP16 Averaging Time offers 4, 8, 12 and 16 Seconds and opens on the one in force", () => {
    const harness = spo2Menu();
    turn(harness, 1, 3);
    expect(highlightedRow(harness)).toBe("averaging");
    pressDial(harness);
    expect(dropDownValues(harness)).toEqual(["4", "8", "12", "16"]);
    turn(harness, 1, 2);
    pressDial(harness);
    expect(spo2Of(harness).averagingS).toBe(16);
    pressDial(harness);
    expect(dropDownValues(harness)).toEqual(["4", "8", "12", "16"]);
    expect(rowValue(harness, "averaging")).toBe("16");
    expect(SPO2_AVERAGING_ORDER).toEqual([4, 8, 12, 16]);
  });

  it("L15-SPO-008 OQ-192 the pulse tone plays once the volume is raised in the menu", () => {
    const harness = spo2Menu();
    send(harness, { type: "pulse.beat" });
    expect(harness.tones).not.toContain("tone-spo2-pulse");
    turn(harness, 1);
    pressDial(harness);
    turn(harness, 1, 5);
    harness.clock.advanceBy(21_000);
    send(harness, { type: "pulse.beat" });
    expect(harness.tones).toContain("tone-spo2-pulse");
  });

  it("L15-SCR-053 UI13 HOME closes the menu and keeps what was set", () => {
    const harness = spo2Menu();
    turn(harness, 1);
    pressDial(harness);
    turn(harness, 1, 2);
    send(harness, { type: "press.home" });
    expect(openMenuId(harness)).toBeUndefined();
    expect(spo2Of(harness).volume).toBe(2);
  });

  it("L15-SCR-052 UI14 closes the menu on the setup timeout, 5, 10 and 30 s, also from a drop-down", () => {
    for (const seconds of [5, 10, 30] as const) {
      const harness = homeMachine({ setup: profileWith({ menuTimeoutS: seconds }) });
      openAreaMenu(harness, "spo2");
      pressDial(harness);
      harness.clock.advanceBy(seconds * 1000 - 1);
      expect(openMenuId(harness), `${String(seconds)} s`).toBe("spo2");
      harness.clock.advanceBy(1);
      expect(openMenuId(harness), `${String(seconds)} s`).toBeUndefined();
    }
  });
});

describe("the decoding of the SpO2 menu", () => {
  it("L15-SPO-006 reads every row and refuses a value the row does not allow", () => {
    expect(spo2SelectionOf("parameter", "methb")).toEqual({ row: "parameter", parameter: "methb" });
    expect(spo2SelectionOf("parameter", "other")).toBeUndefined();
    expect(spo2SelectionOf("volume", 10)).toEqual({ row: "volume", volume: 10 });
    expect(spo2SelectionOf("volume", 11)).toBeUndefined();
    expect(spo2SelectionOf("volume", -1)).toBeUndefined();
    expect(spo2SelectionOf("volume", 1.5)).toBeUndefined();
    expect(spo2SelectionOf("sensitivity", "high")).toEqual({
      row: "sensitivity",
      sensitivity: "high",
    });
    expect(spo2SelectionOf("sensitivity", "low")).toBeUndefined();
    expect(spo2SelectionOf("averaging", "12")).toEqual({ row: "averaging", averagingS: 12 });
    expect(spo2SelectionOf("averaging", "10")).toBeUndefined();
    expect(spo2SelectionOf("unknown", "x")).toBeUndefined();
  });

  it("L15-SPO-006 only COHb and MetHb close the menu", () => {
    expect(spo2SelectionClosesMenu({ row: "parameter", parameter: "cohb" })).toBe(true);
    expect(spo2SelectionClosesMenu({ row: "parameter", parameter: "methb" })).toBe(true);
    expect(spo2SelectionClosesMenu({ row: "parameter", parameter: "spo2" })).toBe(false);
    expect(spo2SelectionClosesMenu({ row: "volume", volume: 3 })).toBe(false);
  });

  it("L15-SPO-006 opens the state with the values given", () => {
    const state = spo2MenuState({
      parameter: "methb",
      volume: 7,
      sensitivity: "high",
      averagingS: 12,
    });
    expect([...state.values.entries()]).toEqual([
      ["parameter", "methb"],
      ["volume", 7],
      ["sensitivity", "high"],
      ["averaging", "12"],
    ]);
  });
});
