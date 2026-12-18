import { afterEach, describe, expect, it } from "vitest";

import { spo2SettingsOf } from "../machine/measurement-selectors.js";
import { spo2FactsFor } from "../machine/monitoring.test-support.js";
import { noticeShown } from "../machine/selectors.js";
import { panelFocus, panelOf, press, pressPanelItem, turn } from "../machine/ui.test-support.js";
import { DEVICE_MENUS } from "./device-menus.js";
import {
  columnOf,
  knobOrder,
  openBlockMenu,
  pickIndex,
  runningWith,
} from "./menu-block.test-support.js";

import type { MachineRig } from "../machine/machine-rig.test-support.js";
import type { ProfilePatch } from "../machine/ui.test-support.js";

const rigs: MachineRig[] = [];

afterEach(() => {
  for (const rig of rigs.splice(0)) {
    rig.stop();
  }
});

/** A running device with `SpO2 Setup` open on the spo2Block. */
function spo2Setup(
  mode: "monitor" | "manual" | "pacer" = "monitor",
  patch: ProfilePatch = {},
): MachineRig {
  const rig = runningWith(mode, mode === "manual" ? { monitorPara: "spo2", ...patch } : patch);
  rigs.push(rig);
  openBlockMenu(rig, "spo2Block");
  return rig;
}

describe("MonitorD3 SpO2 Setup", () => {
  it.each(["monitor", "manual", "pacer"] as const)(
    "D3-SPO-020 in %s mode SpO2 Setup opens on the spo2Block with its first item focused",
    (mode) => {
      const rig = spo2Setup(mode);
      expect(panelOf(rig)).toBe("spo2Setup");
      expect(panelFocus(rig)).toBe("sweep");
    },
  );

  it("D3-SPO-020 the menu has Sweep, Sensitivity and NIBP Simul as drop-down fields, Para. Alarm >> and Exit", () => {
    const definition = DEVICE_MENUS.get("spo2Setup");
    expect(columnOf("spo2Setup", 0)).toEqual(["sweep", "sensitivity", "nibpSimul"]);
    expect(columnOf("spo2Setup", 1)).toEqual(["paraAlarm"]);
    expect(definition?.footer).toBe("exit");
    expect(
      definition?.items.filter((item) => item.kind === "dropdown").map((item) => item.id),
    ).toEqual(["sweep", "sensitivity", "nibpSimul"]);
  });

  it("D3-SPO-020 D3-ALM-186 Para. Alarm >> is enabled in the knob order and opens the table of the SpO2 rows: SpO2 and Desat on one page", () => {
    const rig = spo2Setup();
    expect(knobOrder(rig)).toEqual(["sweep", "paraAlarm", "sensitivity", "nibpSimul", "exit"]);
    pressPanelItem(rig, "paraAlarm");
    expect(panelOf(rig)).toBe("paraAlarmSpo2");
    expect(noticeShown(rig.snapshot())).toBe(false);
    expect(
      DEVICE_MENUS.get("spo2Setup")?.items.find((item) => item.id === "paraAlarm")?.notice,
    ).toBeUndefined();
  });

  it.each([
    [0, 12.5],
    [1, 25],
  ] as const)(
    "D3-SPO-010 the choice %i of Sweep applies at once and the menu stays open: %f mm/s",
    (index, speed) => {
      const rig = spo2Setup();
      pickIndex(rig, "sweep", index);
      expect(spo2SettingsOf(rig.snapshot()).sweepMmPerS).toBe(speed);
      expect(panelOf(rig)).toBe("spo2Setup");
      expect(rig.snapshot().context.panel?.edit).toBeUndefined();
    },
  );

  it("D3-SPO-010 the Sweep list has two choices and stops at its ends: no wrap", () => {
    const rig = spo2Setup();
    pickIndex(rig, "sweep", 9);
    expect(spo2SettingsOf(rig.snapshot()).sweepMmPerS).toBe(25);
    pickIndex(rig, "sweep", -9);
    expect(spo2SettingsOf(rig.snapshot()).sweepMmPerS).toBe(12.5);
  });

  it.each([
    [0, "high"],
    [1, "med"],
    [2, "low"],
  ] as const)(
    "D3-SPO-021 the choice %i of Sensitivity is %s and applies at once",
    (index, level) => {
      const rig = spo2Setup();
      pickIndex(rig, "sensitivity", index);
      expect(spo2SettingsOf(rig.snapshot()).sensitivity).toBe(level);
      expect(panelOf(rig)).toBe("spo2Setup");
    },
  );

  it("D3-SPO-021 the Sensitivity list stops at High and Low", () => {
    const rig = spo2Setup();
    pickIndex(rig, "sensitivity", 9);
    expect(spo2SettingsOf(rig.snapshot()).sensitivity).toBe("low");
    pickIndex(rig, "sensitivity", -9);
    expect(spo2SettingsOf(rig.snapshot()).sensitivity).toBe("high");
  });

  it("D3-SPO-022 D3-SET-132 NIBP Simul On and Off: the setting is exposed to the alarm system", () => {
    const rig = spo2Setup();
    expect(spo2FactsFor(rig).nibpSimul).toBe(false);
    pickIndex(rig, "nibpSimul", 0);
    expect(spo2FactsFor(rig).nibpSimul).toBe(true);
    pickIndex(rig, "nibpSimul", 1);
    expect(spo2FactsFor(rig).nibpSimul).toBe(false);
  });

  it("D3-SPO-020 D3-SET-130 D3-SET-131 a field opens on the value in force: a profile with 12.5 mm/s and Low starts the lists on them", () => {
    const rig = spo2Setup("monitor", { spo2: { sensitivity: "low", sweepMmPerS: 12.5 } });
    pressPanelItem(rig, "sweep");
    expect(rig.snapshot().context.panel?.edit).toMatchObject({ kind: "list", index: 0 });
    press(rig);
    pressPanelItem(rig, "sensitivity");
    expect(rig.snapshot().context.panel?.edit).toMatchObject({ kind: "list", index: 2 });
  });

  it("D3-SPO-020 Exit closes the panel and gives the cursor back to the block", () => {
    const rig = spo2Setup();
    turn(rig, 4);
    expect(panelFocus(rig)).toBe("exit");
    press(rig);
    expect(panelOf(rig)).toBeUndefined();
    expect(rig.snapshot().context.focus).toBe("spo2Block");
  });

  it("D3-SPO-010 OQ-2424 a Sweep change keeps the write position of the pleth row and the trace runs at the new speed from there; the other rows keep their origin", () => {
    const rig = spo2Setup();
    rig.advance(3000);
    const before = rig.snapshot().context.rowOrigins;
    const positionBefore = (((rig.clock.now() - (before.wave2 ?? 0)) * 25 * 5.25) / 1000) % 513;
    pickIndex(rig, "sweep", 0);
    const after = rig.snapshot().context.rowOrigins;
    const positionAfter = (((rig.clock.now() - (after.wave2 ?? 0)) * 12.5 * 5.25) / 1000) % 513;
    expect(positionAfter).toBeCloseTo(positionBefore, 6);
    expect(after.wave1).toBe(before.wave1);
    expect(after.wave3).toBe(before.wave3);
  });

  it("D3-SPO-010 OQ-2424 a Sweep change of the pleth leaves every row that is not a pleth row alone, also in Manual Defib with the pleth in the auxiliary row", () => {
    const rig = spo2Setup("manual");
    rig.advance(3000);
    const before = rig.snapshot().context.rowOrigins;
    pickIndex(rig, "sweep", 0);
    const after = rig.snapshot().context.rowOrigins;
    expect(after.wave1).toBe(before.wave1);
    expect(after.auxWave).not.toBe(before.auxWave);
  });
});
