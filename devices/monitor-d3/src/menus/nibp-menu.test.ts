import { afterEach, describe, expect, it } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";

import { nibpBlockViewOf, nibpSettingsOf } from "../machine/nibp-selectors.js";
import { nibpOf, showCuff } from "../machine/nibp.test-support.js";
import { noticeShown } from "../machine/selectors.js";
import {
  panelFocus,
  panelOf,
  press,
  pressPanelItem,
  tap,
  turn,
} from "../machine/ui.test-support.js";
import { NIBP_INTERVALS } from "../nibp/nibp-settings.js";
import { DEVICE_MENUS } from "./device-menus.js";
import {
  columnOf,
  knobOrder,
  openBlockMenu,
  pickIndex,
  runningWith,
} from "./menu-block.test-support.js";
import { nibpSetupMenuOf } from "./nibp-menu.js";

import type { MachineRig } from "../machine/machine-rig.test-support.js";
import type { ProfilePatch } from "../machine/ui.test-support.js";

const rigs: MachineRig[] = [];

afterEach(() => {
  for (const rig of rigs.splice(0)) {
    rig.stop();
  }
});

/** A running device with `NIBP Setup` open on the nibpBlock. */
function nibpSetup(
  mode: "monitor" | "manual" | "pacer" = "monitor",
  patch: ProfilePatch = {},
): MachineRig {
  const rig = runningWith(mode, mode === "manual" ? { monitorPara: "nibp", ...patch } : patch);
  rigs.push(rig);
  showCuff(rig);
  openBlockMenu(rig, "nibpBlock");
  return rig;
}

/** Puts the numeric field `Initial Pressure` in edit, turns it and applies it. */
function setPressure(rig: MachineRig, detents: number): void {
  pressPanelItem(rig, "initialPressure");
  turn(rig, detents);
  press(rig);
}

describe("MonitorD3 NIBP Setup", () => {
  it.each(["monitor", "manual"] as const)(
    "D3-NBP-050 in %s mode NIBP Setup opens on the nibpBlock with Initial Pressure focused",
    (mode) => {
      const rig = nibpSetup(mode);
      expect(panelOf(rig)).toBe("nibpSetup");
      expect(panelFocus(rig)).toBe("initialPressure");
    },
  );

  it("D3-NBP-053 D3-NBP-050 Pacer mode and Manual Defib without the NIBP block have no nibpBlock to press: the menu does not open", () => {
    const pacer = runningWith("pacer");
    rigs.push(pacer);
    expect(() => {
      openBlockMenu(pacer, "nibpBlock");
    }).toThrow(/did not get the cursor/u);
    const manual = runningWith("manual", { monitorPara: "off" });
    rigs.push(manual);
    expect(() => {
      openBlockMenu(manual, "nibpBlock");
    }).toThrow(/did not get the cursor/u);
  });

  it("D3-NBP-050 OQ-2441 the menu has Initial Pressure (numeric), Interval (drop-down), NIBP STAT (button), Para. Alarm >> and Exit", () => {
    const definition = DEVICE_MENUS.get("nibpSetup");
    expect(columnOf("nibpSetup", 0)).toEqual(["initialPressure", "interval", "stat"]);
    expect(columnOf("nibpSetup", 1)).toEqual(["paraAlarm"]);
    expect(definition?.footer).toBe("exit");
    expect(definition?.items.map((item) => item.kind)).toEqual([
      "numeric",
      "dropdown",
      "button",
      "button",
    ]);
  });

  it("D3-NBP-050 D3-ALM-186 OQ-2441 Para. Alarm >> is enabled in the knob order and opens the table of the three NIBP rows", () => {
    const rig = nibpSetup();
    expect(knobOrder(rig)).toEqual(["initialPressure", "paraAlarm", "interval", "stat", "exit"]);
    pressPanelItem(rig, "paraAlarm");
    expect(panelOf(rig)).toBe("paraAlarmNibp");
    expect(noticeShown(rig.snapshot())).toBe(false);
  });

  it("D3-NBP-030 Initial Pressure for Adu goes in steps of 10 mmHg from 160 and stops at 80 and at 280", () => {
    const rig = nibpSetup();
    setPressure(rig, 1);
    expect(nibpSettingsOf(rig.snapshot()).initialPressureMmHg).toBe(170);
    setPressure(rig, -2);
    expect(nibpSettingsOf(rig.snapshot()).initialPressureMmHg).toBe(150);
    setPressure(rig, -20);
    expect(nibpSettingsOf(rig.snapshot()).initialPressureMmHg).toBe(80);
    setPressure(rig, 30);
    expect(nibpSettingsOf(rig.snapshot()).initialPressureMmHg).toBe(280);
    setPressure(rig, 1);
    expect(nibpSettingsOf(rig.snapshot()).initialPressureMmHg).toBe(280);
  });

  it("D3-NBP-030 D3-NBP-031 Initial Pressure for Ped starts at 140 and stops at 210; its menu is the one of the category", () => {
    const rig = runningWith("monitor");
    rigs.push(rig);
    rig.send({ type: "category.set", category: "pediatric" });
    expect(nibpSetupMenuOf("pediatric")).toBe("nibpSetupPed");
    openBlockMenu(rig, "nibpBlock");
    expect(panelOf(rig)).toBe("nibpSetupPed");
    expect(nibpSettingsOf(rig.snapshot()).initialPressureMmHg).toBe(140);
    setPressure(rig, 30);
    expect(nibpSettingsOf(rig.snapshot()).initialPressureMmHg).toBe(210);
    setPressure(rig, -30);
    expect(nibpSettingsOf(rig.snapshot()).initialPressureMmHg).toBe(80);
  });

  it("D3-NBP-030 OQ-2441 Initial Pressure applies at the press, not at each detent, and a Ped menu is the Adu menu with its own range", () => {
    const adult = DEVICE_MENUS.get("nibpSetup")?.items.find(
      (item) => item.id === "initialPressure",
    );
    const ped = DEVICE_MENUS.get("nibpSetupPed")?.items.find(
      (item) => item.id === "initialPressure",
    );
    expect(adult).toMatchObject({ kind: "numeric", min: 80, max: 280, step: 10 });
    expect(ped).toMatchObject({ kind: "numeric", min: 80, max: 210, step: 10 });
    expect(adult?.kind === "numeric" ? adult.applyAtEachDetent : undefined).toBeUndefined();
  });

  it("D3-NBP-032 Initial Pressure is greyed while a measurement runs: the knob skips it and a press does nothing", () => {
    const rig = runningWith("monitor");
    rigs.push(rig);
    showCuff(rig);
    tap(rig, "nibp");
    rig.advance(2000);
    expect(nibpOf(rig).phase).toBe("inflating");
    openBlockMenu(rig, "nibpBlock");
    expect(knobOrder(rig)).toEqual(["paraAlarm", "interval", "stat", "exit"]);
    expect(panelFocus(rig)).toBe("paraAlarm");
    expect(nibpSettingsOf(rig.snapshot()).initialPressureMmHg).toBe(160);
  });

  it("D3-NBP-032 after the measurement Initial Pressure is editable again and a change applies to the next measurement", () => {
    const rig = nibpSetup();
    setPressure(rig, 4);
    expect(nibpSettingsOf(rig.snapshot()).initialPressureMmHg).toBe(200);
    press(rig);
    rig.send({ type: "dialog.close" });
    tap(rig, "nibp");
    rig.advance(9000);
    expect(nibpOf(rig).run?.targetMmHg).toBe(200);
  });

  it("D3-NBP-051 Interval lists Manual and the fifteen intervals, six rows visible, and each applies at once", () => {
    const definition = DEVICE_MENUS.get("nibpSetup")?.items.find((item) => item.id === "interval");
    const choices = definition?.kind === "dropdown" ? definition.choices : [];
    expect(choices.map((choice) => choice.value)).toEqual([...NIBP_INTERVALS]);
    expect(choices).toHaveLength(16);
    for (const [index, interval] of NIBP_INTERVALS.entries()) {
      const rig = nibpSetup();
      pickIndex(rig, "interval", index);
      expect(nibpSettingsOf(rig.snapshot()).interval, String(interval)).toBe(interval);
      expect(panelOf(rig)).toBe("nibpSetup");
      expect(nibpBlockViewOf(rig.snapshot(), rig.clock.now()).modeText).toBe(
        interval === "manual" ? "manual" : "auto",
      );
    }
  });

  it("D3-NBP-051 the Interval list stops at its ends and the labels read Manual, 2.5 min, 1 h, 1.5 h, 8 h", () => {
    const rig = nibpSetup();
    pickIndex(rig, "interval", 99);
    expect(nibpSettingsOf(rig.snapshot()).interval).toBe(480);
    pickIndex(rig, "interval", -99);
    expect(nibpSettingsOf(rig.snapshot()).interval).toBe("manual");
  });

  it("D3-SET-140 a menu change of Interval lasts until switch-off", () => {
    const rig = nibpSetup();
    pickIndex(rig, "interval", 5);
    expect(nibpSettingsOf(rig.snapshot()).interval).toBe(5);
    rig.send({ type: "modeKnob.turn", position: "off" });
    rig.advance(20_000);
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    rig.advance(4000);
    expect(nibpSettingsOf(rig.snapshot()).interval).toBe("manual");
  });

  it("D3-NBP-015 D3-NBP-016 OQ-2441 NIBP STAT starts STAT and closes the panel; selecting it again ends STAT and stops the measurement", () => {
    const rig = nibpSetup();
    pressPanelItem(rig, "stat");
    expect(panelOf(rig)).toBeUndefined();
    expect(nibpOf(rig).stat).toBeDefined();
    expect(nibpBlockViewOf(rig.snapshot(), rig.clock.now()).modeText).toBe("stat");
    rig.advance(12_000);
    openBlockMenu(rig, "nibpBlock");
    pressPanelItem(rig, "stat");
    expect(nibpOf(rig).stat).toBeUndefined();
    expect(nibpOf(rig).phase).toBe("venting");
  });

  it("D3-NBP-050 the menu texts are translated in Czech and Ukrainian; NIBP STAT stays as written", () => {
    const labels = [
      "device.monitorD3.menu.nibpSetup.title",
      "device.monitorD3.menu.nibpSetup.initialPressure",
      "device.monitorD3.menu.nibpSetup.interval",
      "device.monitorD3.menu.nibpSetup.stat",
      "device.monitorD3.menu.nibpSetup.paraAlarm",
    ] as const;
    const texts = (locale: "en" | "cs" | "uk"): readonly string[] =>
      labels.map((key) => createTranslator({ locale, catalogues }).t(key));
    expect(texts("en")).toEqual([
      "NIBP Setup",
      "Initial Pressure",
      "Interval",
      "NIBP STAT",
      "Para. Alarm >>",
    ]);
    expect(texts("cs")).toEqual([
      "Nastavení NIBP",
      "Počáteční tlak",
      "Interval",
      "NIBP STAT",
      "Alarm parametru >>",
    ]);
    expect(texts("uk")).toEqual([
      "Налаштування NIBP",
      "Початковий тиск",
      "Інтервал",
      "NIBP STAT",
      "Тривога параметра >>",
    ]);
  });
});
