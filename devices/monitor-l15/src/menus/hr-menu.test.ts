import { describe, expect, it } from "vitest";

import {
  profileWith,
  send,
  snapshotOf,
  holdOnToPowerOff,
  powerOn,
} from "../machine/harness.test-support.js";
import {
  homeMachine,
  definedMenu,
  editingKind,
  highlightedRow,
  openAreaMenu,
  openMenuId,
  pressDial,
  rowIds,
  rowValue,
  sawEvent,
  turn,
} from "./area-menu-rig.test-support.js";
import { HR_MENU, QRS_VOLUME_MAX, QRS_VOLUME_ROW, hrMenuState, qrsVolumeOf } from "./hr-menu.js";

import type { Harness } from "../machine/harness.test-support.js";

function qrsVolume(harness: Harness): number {
  return snapshotOf(harness).context.monitoring.ecg.qrsVolume;
}

/** A device with the HR menu open and the volume row in edit. */
function editingMachine(): Harness {
  const harness = homeMachine();
  openAreaMenu(harness, "hr");
  pressDial(harness);
  return harness;
}

describe("the HR area menu", () => {
  it("L15-ECG-008 L15-SCR-050 UI03 opens from the HR area with the single row QRS Volume highlighted at 0", () => {
    const harness = homeMachine();
    openAreaMenu(harness, "hr");
    expect(openMenuId(harness)).toBe("hr");
    expect(rowIds(harness)).toEqual([QRS_VOLUME_ROW]);
    expect(highlightedRow(harness)).toBe(QRS_VOLUME_ROW);
    expect(rowValue(harness, QRS_VOLUME_ROW)).toBe(0);
    expect(HR_MENU.titleKey).toBe("device.monitorL15.menu.hr.title");
  });

  it("L15-ECG-008 UI18 a press starts the edit, a turn changes the volume at once and a press ends the edit", () => {
    const harness = homeMachine();
    openAreaMenu(harness, "hr");
    expect(editingKind(harness)).toBeUndefined();
    pressDial(harness);
    expect(editingKind(harness)).toBe("numeric");
    turn(harness, 1, 3);
    expect(qrsVolume(harness)).toBe(3);
    expect(sawEvent(harness, "ui.qrsVolume")).toBe(true);
    turn(harness, -1);
    expect(qrsVolume(harness)).toBe(2);
    pressDial(harness);
    expect(editingKind(harness)).toBeUndefined();
    expect(openMenuId(harness)).toBe("hr");
    expect(qrsVolume(harness)).toBe(2);
    expect(rowValue(harness, QRS_VOLUME_ROW)).toBe(2);
  });

  it("L15-ECG-008 EC19 stops at the ends of the 11 steps: 0 and 10", () => {
    const harness = editingMachine();
    turn(harness, -1, 3);
    expect(qrsVolume(harness)).toBe(0);
    turn(harness, 1, QRS_VOLUME_MAX + 5);
    expect(qrsVolume(harness)).toBe(QRS_VOLUME_MAX);
    expect(QRS_VOLUME_MAX).toBe(10);
  });

  it("L15-ECG-008 a turn without the edit does not change the volume", () => {
    const harness = homeMachine();
    openAreaMenu(harness, "hr");
    turn(harness, 1, 4);
    expect(qrsVolume(harness)).toBe(0);
  });

  it("L15-ECG-008 opens at the volume in force", () => {
    const harness = editingMachine();
    turn(harness, 1, 7);
    send(harness, { type: "press.home" });
    openAreaMenu(harness, "hr");
    expect(rowValue(harness, QRS_VOLUME_ROW)).toBe(7);
  });

  it("L15-ECG-008 resets the QRS volume to 0 at every power on", () => {
    const harness = editingMachine();
    turn(harness, 1, 6);
    expect(qrsVolume(harness)).toBe(6);
    holdOnToPowerOff(harness);
    powerOn(harness);
    expect(qrsVolume(harness)).toBe(0);
    openAreaMenu(harness, "hr");
    expect(rowValue(harness, QRS_VOLUME_ROW)).toBe(0);
  });

  it("L15-SCR-053 UI13 HOME closes the HR menu at once and removes the outline", () => {
    const harness = editingMachine();
    turn(harness, 1, 2);
    send(harness, { type: "press.home" });
    expect(openMenuId(harness)).toBeUndefined();
    expect(snapshotOf(harness).context.outline).toBeUndefined();
    expect(qrsVolume(harness)).toBe(2);
  });

  it("L15-SCR-052 UI14 closes the HR menu after the setup timeout, 5, 10 and 30 s, restarted by every turn", () => {
    for (const seconds of [5, 10, 30] as const) {
      const harness = homeMachine({ setup: profileWith({ menuTimeoutS: seconds }) });
      openAreaMenu(harness, "hr");
      pressDial(harness);
      harness.clock.advanceBy(seconds * 1000 - 1);
      turn(harness, 1);
      harness.clock.advanceBy(seconds * 1000 - 1);
      expect(openMenuId(harness), `${String(seconds)} s`).toBe("hr");
      harness.clock.advanceBy(1);
      expect(openMenuId(harness), `${String(seconds)} s`).toBeUndefined();
      expect(qrsVolume(harness)).toBe(1);
    }
  });

  it("L15-SCR-051 UI09 replaces an open menu with the HR menu and is replaced by another", () => {
    const harness = homeMachine();
    send(harness, { type: "press.options" });
    send(harness, { type: "ui.open", id: "hr" });
    expect(openMenuId(harness)).toBe("hr");
    expect(definedMenu(harness).id).toBe("hr");
    send(harness, { type: "press.options" });
    expect(openMenuId(harness)).toBe("options");
  });
});

describe("the decoding of the HR menu", () => {
  it("L15-ECG-008 reads the steps 0 to 10 of the row and nothing else", () => {
    expect(qrsVolumeOf(QRS_VOLUME_ROW, 0)).toBe(0);
    expect(qrsVolumeOf(QRS_VOLUME_ROW, 10)).toBe(10);
    expect(qrsVolumeOf(QRS_VOLUME_ROW, -1)).toBeUndefined();
    expect(qrsVolumeOf(QRS_VOLUME_ROW, 11)).toBeUndefined();
    expect(qrsVolumeOf(QRS_VOLUME_ROW, 2.5)).toBeUndefined();
    expect(qrsVolumeOf(QRS_VOLUME_ROW, "3")).toBeUndefined();
    expect(qrsVolumeOf(QRS_VOLUME_ROW, undefined)).toBeUndefined();
    expect(qrsVolumeOf("other", 3)).toBeUndefined();
  });

  it("L15-ECG-008 opens the state with the volume of the device", () => {
    expect(hrMenuState(4).values.get(QRS_VOLUME_ROW)).toBe(4);
  });
});
