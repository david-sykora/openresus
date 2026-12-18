import { describe, expect, it } from "vitest";

import {
  profileWith,
  send,
  snapshotOf,
  holdOnToPowerOff,
  powerOn,
} from "../machine/harness.test-support.js";
import { selectMonitoring } from "../machine/monitoring-view.js";
import { monitoredMachine } from "../monitoring/rig.test-support.js";
import { co2ScaleMax } from "../screen/channels/channel-plan.js";
import {
  chooseEntry,
  dropDownValue,
  dropDownValues,
  editingKind,
  highlightedRow,
  openAreaMenu,
  openMenuId,
  pressDial,
  rowIds,
  rowValue,
  turn,
} from "./area-menu-rig.test-support.js";
import { CO2_MENU, CO2_SCALE_ORDER, CO2_SCALE_ROW, co2MenuState, co2ScaleOf } from "./co2-menu.js";

import type { Harness } from "../machine/harness.test-support.js";

function scaleOf(harness: Harness): unknown {
  return selectMonitoring(snapshotOf(harness)).co2Scale;
}

/** The CO2 menu with `Scale` highlighted. */
function co2Menu(options = {}): Harness {
  const harness = monitoredMachine({}, options);
  openAreaMenu(harness, "co2");
  return harness;
}

describe("the CO2 area menu", () => {
  it("L15-CO2-003 L15-SCR-050 UI03 opens from the EtCO2 area titled CO2 with the single row Scale on Autoscale (OQ-125)", () => {
    const harness = co2Menu();
    expect(openMenuId(harness)).toBe("co2");
    expect(rowIds(harness)).toEqual([CO2_SCALE_ROW]);
    expect(highlightedRow(harness)).toBe(CO2_SCALE_ROW);
    expect(rowValue(harness, CO2_SCALE_ROW)).toBe("autoscale");
    expect(CO2_MENU.titleKey).toBe("device.monitorL15.menu.co2.title");
  });

  it("L15-CO2-003 UI25 the drop-down lists Autoscale, 0-20, 0-50 and 0-100 and opens on the scale in force", () => {
    const harness = co2Menu();
    pressDial(harness);
    expect(editingKind(harness)).toBe("choice");
    expect(dropDownValues(harness)).toEqual(["autoscale", "20", "50", "100"]);
    expect(dropDownValue(harness)).toBe("autoscale");
    expect(CO2_SCALE_ORDER).toEqual(["autoscale", 20, 50, 100]);
  });

  it("L15-CO2-003 CO10 choosing a span sets the scale of the CO2 channel and leaves the menu open", () => {
    for (const span of [20, 50, 100] as const) {
      const harness = co2Menu();
      chooseEntry(harness, String(span));
      expect(scaleOf(harness), String(span)).toBe(span);
      expect(co2ScaleMax(selectMonitoring(snapshotOf(harness)), 5)).toBe(span);
      expect(openMenuId(harness)).toBe("co2");
      expect(editingKind(harness)).toBeUndefined();
    }
  });

  it("L15-CO2-003 CO10 choosing Autoscale again lets the smallest scale that fits decide", () => {
    const harness = co2Menu();
    chooseEntry(harness, "100");
    chooseEntry(harness, "autoscale");
    expect(scaleOf(harness)).toBe("autoscale");
    expect(co2ScaleMax(selectMonitoring(snapshotOf(harness)), 5)).toBe(20);
  });

  it("L15-CO2-003 the drop-down stops at its first and last entry (no wrap)", () => {
    const harness = co2Menu();
    pressDial(harness);
    turn(harness, -1, 3);
    expect(dropDownValue(harness)).toBe("autoscale");
    turn(harness, 1, 9);
    expect(dropDownValue(harness)).toBe("100");
  });

  it("L15-CO2-003 opens on the scale in force and starts with Autoscale at every power on", () => {
    const harness = co2Menu();
    chooseEntry(harness, "50");
    send(harness, { type: "press.home" });
    openAreaMenu(harness, "co2");
    expect(rowValue(harness, CO2_SCALE_ROW)).toBe("50");
    send(harness, { type: "press.home" });
    holdOnToPowerOff(harness);
    powerOn(harness);
    openAreaMenu(harness, "co2");
    expect(rowValue(harness, CO2_SCALE_ROW)).toBe("autoscale");
  });

  it("L15-SCR-053 UI13 HOME closes the menu and a drop-down that is open", () => {
    const harness = co2Menu();
    pressDial(harness);
    send(harness, { type: "press.home" });
    expect(openMenuId(harness)).toBeUndefined();
    expect(scaleOf(harness)).toBe("autoscale");
  });

  it("L15-SCR-052 UI14 closes the menu on the setup timeout, 5, 10 and 30 s", () => {
    for (const seconds of [5, 10, 30] as const) {
      const harness = co2Menu({ setup: profileWith({ menuTimeoutS: seconds }) });
      harness.clock.advanceBy(seconds * 1000 - 1);
      expect(openMenuId(harness), `${String(seconds)} s`).toBe("co2");
      harness.clock.advanceBy(1);
      expect(openMenuId(harness), `${String(seconds)} s`).toBeUndefined();
    }
  });
});

describe("the decoding of the CO2 menu", () => {
  it("L15-CO2-003 reads Autoscale and the three spans and nothing else", () => {
    expect(co2ScaleOf(CO2_SCALE_ROW, "autoscale")).toBe("autoscale");
    expect(co2ScaleOf(CO2_SCALE_ROW, "20")).toBe(20);
    expect(co2ScaleOf(CO2_SCALE_ROW, "50")).toBe(50);
    expect(co2ScaleOf(CO2_SCALE_ROW, "100")).toBe(100);
    expect(co2ScaleOf(CO2_SCALE_ROW, "30")).toBeUndefined();
    expect(co2ScaleOf(CO2_SCALE_ROW, 50)).toBeUndefined();
    expect(co2ScaleOf("other", "50")).toBeUndefined();
  });

  it("L15-CO2-003 opens the state with the scale given", () => {
    expect(co2MenuState(100).values.get(CO2_SCALE_ROW)).toBe("100");
    expect(co2MenuState("autoscale").values.get(CO2_SCALE_ROW)).toBe("autoscale");
  });
});
