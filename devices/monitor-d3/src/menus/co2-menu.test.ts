import { afterEach, describe, expect, it } from "vitest";

import { co2SettingsOf } from "../machine/measurement-selectors.js";
import { co2FactsFor, co2PromptKeys } from "../machine/monitoring.test-support.js";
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

/** A running device with `CO2 Setup` open on the co2Block. */
function co2Setup(
  mode: "monitor" | "manual" | "pacer" = "monitor",
  patch: ProfilePatch = {},
): MachineRig {
  const wave2 = { display: { wave2ThreeLead: "co2", wave3ThreeLead: "pleth" } } as const;
  const rig = runningWith(
    mode,
    mode === "manual"
      ? { monitorPara: "co2", ...patch }
      : mode === "pacer"
        ? { ...wave2, ...patch }
        : patch,
  );
  rigs.push(rig);
  openBlockMenu(rig, "co2Block");
  return rig;
}

describe("MonitorD3 CO2 Setup", () => {
  it.each(["monitor", "manual", "pacer"] as const)(
    "D3-CO2-014 in %s mode CO2 Setup opens on the co2Block with its first item focused",
    (mode) => {
      const rig = co2Setup(mode);
      expect(panelOf(rig)).toBe("co2Setup");
      expect(panelFocus(rig)).toBe("sweep");
    },
  );

  it("D3-CO2-014 the left column has Sweep, Scale, Operating Mode, Apnea Time; the right column Para. Alarm >> and Others >>; Exit across the bottom", () => {
    expect(columnOf("co2Setup", 0)).toEqual(["sweep", "scale", "operatingMode", "apneaTime"]);
    expect(columnOf("co2Setup", 1)).toEqual(["paraAlarm", "others"]);
    expect(DEVICE_MENUS.get("co2Setup")?.footer).toBe("exit");
    expect(
      DEVICE_MENUS.get("co2Setup")
        ?.items.filter((item) => item.kind === "dropdown")
        .map((item) => item.id),
    ).toEqual(["sweep", "scale", "operatingMode", "apneaTime"]);
  });

  it("D3-CO2-014 D3-ALM-186 Para. Alarm >> is enabled in the knob order and opens the table of the CO2 rows: EtCO2, FiCO2, awRR on two pages", () => {
    const rig = co2Setup();
    expect(knobOrder(rig)).toEqual([
      "sweep",
      "paraAlarm",
      "scale",
      "others",
      "operatingMode",
      "apneaTime",
      "exit",
    ]);
    pressPanelItem(rig, "paraAlarm");
    expect(panelOf(rig)).toBe("paraAlarmCo2");
    expect(noticeShown(rig.snapshot())).toBe(false);
  });

  it.each([
    [0, 6.25],
    [1, 12.5],
    [2, 25],
  ] as const)(
    "D3-CO2-010 the choice %i of Sweep applies at once and the menu stays open: %f mm/s",
    (index, speed) => {
      const rig = co2Setup();
      pickIndex(rig, "sweep", index);
      expect(co2SettingsOf(rig.snapshot()).sweepMmPerS).toBe(speed);
      expect(panelOf(rig)).toBe("co2Setup");
    },
  );

  it("D3-CO2-010 the Sweep list stops at 6.25 and 25 mm/s", () => {
    const rig = co2Setup();
    pickIndex(rig, "sweep", 9);
    expect(co2SettingsOf(rig.snapshot()).sweepMmPerS).toBe(25);
    pickIndex(rig, "sweep", -9);
    expect(co2SettingsOf(rig.snapshot()).sweepMmPerS).toBe(6.25);
  });

  it.each([
    [0, 15],
    [1, 20],
    [2, 25],
    [3, 40],
    [4, 50],
    [5, 60],
    [6, 80],
  ] as const)(
    "D3-CO2-011 with mmHg the choice %i of Scale is %i and applies at once",
    (index, scale) => {
      const rig = co2Setup();
      pickIndex(rig, "scale", index);
      expect(co2SettingsOf(rig.snapshot()).scale).toBe(scale);
    },
  );

  it.each([
    [0, 2],
    [1, 2.5],
    [2, 3.5],
    [3, 5],
    [4, 7],
    [5, 8],
    [6, 10],
  ] as const)(
    "D3-CO2-011 D3-CO2-012 with kPa the choice %i of Scale is %f kPa: the kPa list opens when the profile unit is kPa",
    (index, scale) => {
      const rig = co2Setup("monitor", { co2: { unit: "kPa" } });
      expect(panelOf(rig)).toBe("co2SetupKpa");
      pickIndex(rig, "scale", index);
      expect(co2SettingsOf(rig.snapshot()).scale).toBe(scale);
    },
  );

  it("D3-CO2-011 each Scale list stops at its ends: 15 and 80 mmHg, 2.0 and 10.0 kPa", () => {
    const mmHg = co2Setup();
    pickIndex(mmHg, "scale", -9);
    expect(co2SettingsOf(mmHg.snapshot()).scale).toBe(15);
    pickIndex(mmHg, "scale", 9);
    expect(co2SettingsOf(mmHg.snapshot()).scale).toBe(80);
    const kpa = co2Setup("monitor", { co2: { unit: "kPa" } });
    pickIndex(kpa, "scale", -9);
    expect(co2SettingsOf(kpa.snapshot()).scale).toBe(2);
    pickIndex(kpa, "scale", 9);
    expect(co2SettingsOf(kpa.snapshot()).scale).toBe(10);
  });

  it("D3-CO2-011 the Scale field opens on the scale in force: the profile value in each unit", () => {
    const mmHg = co2Setup("monitor", { co2: { scaleMmHg: 25 } });
    pressPanelItem(mmHg, "scale");
    expect(mmHg.snapshot().context.panel?.edit).toMatchObject({ kind: "list", index: 2 });
    const kpa = co2Setup("monitor", { co2: { unit: "kPa", scaleKpa: 3.5 } });
    pressPanelItem(kpa, "scale");
    expect(kpa.snapshot().context.panel?.edit).toMatchObject({ kind: "list", index: 2 });
  });

  it.each([
    [0, "measure"],
    [1, "standby"],
  ] as const)(
    "D3-CO2-015 the choice %i of Operating Mode is %s and applies at once",
    (index, mode) => {
      const rig = co2Setup();
      pickIndex(rig, "operatingMode", index);
      expect(co2SettingsOf(rig.snapshot()).operatingMode).toBe(mode);
    },
  );

  it("D3-CO2-015 D3-CO2-002 Standby gives no prompt and Measure again runs the start-up again", () => {
    const rig = co2Setup();
    pickIndex(rig, "operatingMode", 1);
    expect(co2PromptKeys(rig)).toEqual([]);
    expect(co2FactsFor(rig).measuring).toBe(false);
    pickIndex(rig, "operatingMode", 0);
    expect(co2PromptKeys(rig)).toEqual(["co2Startup"]);
  });

  it.each([
    [0, 10],
    [1, 15],
    [2, 20],
    [3, 25],
    [4, 30],
    [5, 35],
    [6, 40],
  ] as const)(
    "D3-CO2-016 the choice %i of Apnea Time is %i s and applies at once",
    (index, seconds) => {
      const rig = co2Setup();
      pickIndex(rig, "apneaTime", index);
      expect(co2SettingsOf(rig.snapshot()).apneaTimeS).toBe(seconds);
    },
  );

  it("D3-CO2-016 the Apnea Time list stops at 10 s and 40 s", () => {
    const rig = co2Setup();
    pickIndex(rig, "apneaTime", -9);
    expect(co2SettingsOf(rig.snapshot()).apneaTimeS).toBe(10);
    pickIndex(rig, "apneaTime", 9);
    expect(co2SettingsOf(rig.snapshot()).apneaTimeS).toBe(40);
  });

  it("D3-CO2-010 OQ-2424 a Sweep change keeps the write position of the capnogram row and the other rows keep their origin", () => {
    const rig = co2Setup();
    rig.advance(3000);
    const before = rig.snapshot().context.rowOrigins;
    const positionBefore = (((rig.clock.now() - (before.wave3 ?? 0)) * 6.25 * 5.25) / 1000) % 513;
    pickIndex(rig, "sweep", 2);
    const after = rig.snapshot().context.rowOrigins;
    const positionAfter = (((rig.clock.now() - (after.wave3 ?? 0)) * 25 * 5.25) / 1000) % 513;
    expect(positionAfter).toBeCloseTo(positionBefore, 6);
    expect(after.wave1).toBe(before.wave1);
    expect(after.wave2).toBe(before.wave2);
  });

  it("D3-CO2-014 Exit closes the panel and gives the cursor back to the block", () => {
    const rig = co2Setup();
    turn(rig, 6);
    expect(panelFocus(rig)).toBe("exit");
    press(rig);
    expect(panelOf(rig)).toBeUndefined();
    expect(rig.snapshot().context.focus).toBe("co2Block");
  });
});
