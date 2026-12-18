import { describe, expect, it } from "vitest";

import { holdOnToPowerOff, powerOn, send } from "../machine/harness.test-support.js";
import {
  intervalIs,
  moduleIs,
  nibpMachine,
  nibpOf,
  nibpProfile,
  pressNibp,
  rngWithDuration,
  shown,
  viewOf,
} from "../machine/nibp-rig.test-support.js";
import { showPatient } from "../monitoring/rig.test-support.js";
import {
  chooseEntry,
  dropDownValue,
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
  NIBP_INTERVAL_ORDER,
  NIBP_MENU,
  NIBP_PRESSURE_ORDER,
  NIBP_ROWS,
  nibpMenuState,
  nibpSelectionOf,
} from "./nibp-menu.js";

import type { Harness } from "../machine/harness.test-support.js";

/** The NIBP menu with `Start` highlighted, on a device with the cuff on and the module ready. */
function nibpMenu(options = {}): Harness {
  const harness = nibpMachine({}, { rng: rngWithDuration(40_000), ...options });
  openAreaMenu(harness, "nibp");
  return harness;
}

describe("the NIBP area menu", () => {
  it("L15-NBP-005 L15-SCR-050 UI03 opens from the NIBP area titled NIBP with Start, Interval and Initial Pressure, on Start", () => {
    const harness = nibpMenu();
    expect(openMenuId(harness)).toBe("nibp");
    expect(rowIds(harness)).toEqual(["start", "interval", "initialPressure"]);
    expect(highlightedRow(harness)).toBe(NIBP_ROWS.start);
    expect(NIBP_MENU.titleKey).toBe("device.monitorL15.menu.nibp.title");
  });

  it("L15-NBP-005 UI20 NB04 Start raises nibp.start and the menu stays open while measuring", () => {
    const harness = nibpMenu();
    pressDial(harness);
    expect(moduleIs(harness, "measuring")).toBe(true);
    expect(openMenuId(harness)).toBe("nibp");
    expect(nibpOf(harness).measure?.kind).toBe("manual");
    harness.clock.advanceBy(5000);
    expect(openMenuId(harness)).toBe("nibp");
  });

  it("L15-NBP-005 OQ-349 Start while measuring does nothing: the measurement goes on", () => {
    const harness = nibpMenu();
    pressDial(harness);
    const first = nibpOf(harness).measure;
    harness.clock.advanceBy(3000);
    pressDial(harness);
    expect(moduleIs(harness, "measuring")).toBe(true);
    expect(nibpOf(harness).measure).toEqual(first);
    expect(shown(harness)).toEqual([]);
  });

  it("L15-NBP-005 NB03 Start without a cuff on the patient says NIBP Check Cuff and measures nothing", () => {
    const harness = nibpMenu();
    showPatient(harness, { attachments: { nibpCuff: false } });
    pressDial(harness);
    expect(moduleIs(harness, "idle")).toBe(true);
    expect(shown(harness)).toContain("nibpCheckCuff");
  });

  it("L15-NBP-005 NB02 Start during the module self-test says NIBP Initializing and measures nothing", () => {
    const harness = homeMachine();
    openAreaMenu(harness, "nibp");
    pressDial(harness);
    expect(moduleIs(harness, "initializing")).toBe(true);
    expect(shown(harness)).toContain("nibpInitializing");
    expect(nibpOf(harness).measure).toBeUndefined();
    expect(openMenuId(harness)).toBe("nibp");
  });

  it("L15-NBP-005 UI21 Interval lists Off, 60, 30, 15, 10, 5, 3 and 2 min in this order, opening on the interval in force", () => {
    const harness = nibpMenu();
    turn(harness, 1);
    expect(highlightedRow(harness)).toBe("interval");
    pressDial(harness);
    expect(editingKind(harness)).toBe("choice");
    expect(dropDownValues(harness)).toEqual(["off", "60", "30", "15", "10", "5", "3", "2"]);
    expect(dropDownValue(harness)).toBe("off");
    expect(NIBP_INTERVAL_ORDER).toEqual(["off", 60, 30, 15, 10, 5, 3, 2]);
  });

  it("L15-NBP-005 NB10 an interval chosen in the menu starts the countdown in the area (SC-121)", () => {
    const harness = nibpMenu();
    turn(harness, 1);
    chooseEntry(harness, "5");
    expect(nibpOf(harness).interval).toBe(5);
    expect(intervalIs(harness, "counting")).toBe(true);
    expect(viewOf(harness).countdown).toBe("05:00");
    expect(openMenuId(harness)).toBe("nibp");
    expect(rowValue(harness, "interval")).toBe("5");
  });

  it("L15-NBP-005 NB11 choosing Off removes the countdown", () => {
    const harness = nibpMenu();
    turn(harness, 1);
    chooseEntry(harness, "2");
    expect(viewOf(harness).countdown).toBe("02:00");
    chooseEntry(harness, "off");
    expect(intervalIs(harness, "off")).toBe(true);
    expect(viewOf(harness).countdown).toBeUndefined();
    expect(nibpOf(harness).interval).toBe("off");
  });

  it("L15-NBP-005 NB10 each interval of the list sets its minutes (2, 3, 5, 10, 15, 30, 60)", () => {
    for (const minutes of [60, 30, 15, 10, 5, 3, 2] as const) {
      const harness = nibpMenu();
      turn(harness, 1);
      chooseEntry(harness, String(minutes));
      expect(nibpOf(harness).interval, `${String(minutes)} min`).toBe(minutes);
    }
  });

  it("L15-NBP-005 UI21 Initial Pressure lists 180 down to 80 mmHg in steps of 20 and opens on the one in force", () => {
    const harness = nibpMenu();
    turn(harness, 1, 2);
    expect(highlightedRow(harness)).toBe("initialPressure");
    pressDial(harness);
    expect(dropDownValues(harness)).toEqual(["180", "160", "140", "120", "100", "80"]);
    expect(dropDownValue(harness)).toBe("160");
    expect(NIBP_PRESSURE_ORDER).toEqual([180, 160, 140, 120, 100, 80]);
  });

  it("L15-NBP-003 NB13 the initial pressure chosen in the menu is the target of the first inflation", () => {
    const harness = nibpMenu();
    turn(harness, 1, 2);
    chooseEntry(harness, "100");
    expect(nibpOf(harness).initialPressureMmHg).toBe(100);
    turn(harness, -1, 2);
    pressDial(harness);
    expect(nibpOf(harness).measure?.targetMmHg).toBe(100);
  });

  it("L15-NBP-005 NB13 the lowest and highest initial pressures are 80 and 180 mmHg", () => {
    for (const mmHg of [80, 180] as const) {
      const harness = nibpMenu();
      turn(harness, 1, 2);
      chooseEntry(harness, String(mmHg));
      expect(nibpOf(harness).initialPressureMmHg).toBe(mmHg);
    }
  });

  it("L15-NBP-005 OQ-351 the interval and the initial pressure start from the setup profile at every power on", () => {
    const harness = nibpMenu();
    turn(harness, 1);
    chooseEntry(harness, "3");
    turn(harness, 1);
    chooseEntry(harness, "80");
    holdOnToPowerOff(harness);
    powerOn(harness);
    expect(nibpOf(harness).interval).toBe("off");
    expect(nibpOf(harness).initialPressureMmHg).toBe(160);
    openAreaMenu(harness, "nibp");
    expect(rowValue(harness, "interval")).toBe("off");
    expect(rowValue(harness, "initialPressure")).toBe("160");
  });

  it("L15-NBP-005 opens on the values of the setup profile: Interval 15 min, Initial Pressure 120 mmHg", () => {
    const harness = nibpMenu({
      setup: nibpProfile({ nibpIntervalMin: 15, nibpInitialPressureMmHg: 120 }),
    });
    expect(rowValue(harness, "interval")).toBe("15");
    expect(rowValue(harness, "initialPressure")).toBe("120");
  });

  it("L15-NBP-005 UI12 a press after the drop-down keeps the menu open on the row", () => {
    const harness = nibpMenu();
    turn(harness, 1);
    chooseEntry(harness, "10");
    expect(editingKind(harness)).toBeUndefined();
    expect(highlightedRow(harness)).toBe("interval");
    expect(openMenuId(harness)).toBe("nibp");
  });

  it("L15-SCR-053 UI13 HOME closes the NIBP menu while a measurement runs and the measurement goes on", () => {
    const harness = nibpMenu();
    pressDial(harness);
    send(harness, { type: "press.home" });
    expect(openMenuId(harness)).toBeUndefined();
    expect(moduleIs(harness, "measuring")).toBe(true);
  });

  it("L15-SCR-052 UI14 closes the NIBP menu on the setup timeout of 30 s", () => {
    const harness = nibpMenu();
    harness.clock.advanceBy(29_999);
    expect(openMenuId(harness)).toBe("nibp");
    harness.clock.advanceBy(1);
    expect(openMenuId(harness)).toBeUndefined();
  });

  it("L15-NBP-005 NB04 the NIBP key still starts and cancels while the menu is open", () => {
    const harness = nibpMenu();
    pressNibp(harness);
    expect(moduleIs(harness, "measuring")).toBe(true);
    pressNibp(harness);
    expect(moduleIs(harness, "idle")).toBe(true);
  });
});

describe("the decoding of the NIBP menu", () => {
  it("L15-NBP-005 reads Start, every interval, every pressure and refuses other values", () => {
    expect(nibpSelectionOf("start", undefined)).toEqual({ row: "start" });
    expect(nibpSelectionOf("interval", "off")).toEqual({ row: "interval", minutes: "off" });
    expect(nibpSelectionOf("interval", "60")).toEqual({ row: "interval", minutes: 60 });
    expect(nibpSelectionOf("interval", "1")).toBeUndefined();
    expect(nibpSelectionOf("interval", "61")).toBeUndefined();
    expect(nibpSelectionOf("initialPressure", "180")).toEqual({
      row: "initialPressure",
      mmHg: 180,
    });
    expect(nibpSelectionOf("initialPressure", "80")).toEqual({ row: "initialPressure", mmHg: 80 });
    expect(nibpSelectionOf("initialPressure", "60")).toBeUndefined();
    expect(nibpSelectionOf("initialPressure", "200")).toBeUndefined();
    expect(nibpSelectionOf("other", "1")).toBeUndefined();
  });

  it("L15-NBP-005 opens the state with the interval and the pressure given", () => {
    const state = nibpMenuState({ interval: 30, initialPressureMmHg: 140 });
    expect(state.values.get("interval")).toBe("30");
    expect(state.values.get("initialPressure")).toBe("140");
  });
});
