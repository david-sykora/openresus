import { describe, expect, it } from "vitest";

import type { MonitorC3SetupProfile } from "@openresus/protocol";

import { DEVICE_AREA_HOOKS } from "../menus/device-hooks.js";
import { MANUAL_ENTRY_MS } from "../therapy/therapy-times.js";
import {
  click,
  dialPress,
  hold,
  inState,
  powerOn,
  press,
  profileWith,
  rotate,
  send,
  sendPatient,
  snapshotOf,
  startMachine,
} from "./harness.test-support.js";
import {
  PADS_OFF,
  PADS_ON,
  chargeToReady,
  idleRig,
  instructionOf,
  labelsOf,
  logTexts,
  manualRig,
  monitoredPatient,
  selectSync,
  therapyOf,
} from "./manual-rig.test-support.js";
import { shownModeOf } from "./menu-view.js";
import { statusOf } from "./selectors/status.js";
import { therapyDisplayOf } from "./selectors/therapy.js";

import type { Harness } from "./harness.test-support.js";

function mode(harness: Harness): string {
  return snapshotOf(harness).context.mode;
}

function shown(harness: Harness): string {
  return shownModeOf(snapshotOf(harness).context);
}

describe("entering manual mode", () => {
  it.each([
    ["monitoring", undefined],
    ["aed", "aed"],
    ["pacer", "pacer"],
  ] as const)(
    "C3-MAN-001 C3-MAN-004 C3-CTL-048 MA01 the Manual key in %s mode selects manual mode: the previous screen stays 1.5 s, then the panel",
    (from, key) => {
      const harness = manualRig();
      if (key !== undefined) {
        click(harness, key);
      }
      click(harness, "manual");
      expect(mode(harness)).toBe("manual");
      expect(therapyOf(harness).phase).toBe("entering");
      expect(shown(harness)).toBe(from);
      harness.clock.advanceBy(MANUAL_ENTRY_MS - 1);
      expect(therapyOf(harness).phase).toBe("entering");
      expect(shown(harness)).toBe(from);
      harness.clock.advanceBy(1);
      expect(therapyOf(harness).phase).toBe("idle");
      expect(shown(harness)).toBe("manual");
    },
  );

  it("C3-MAN-001 UI31 closes an open field highlight, a parameter menu and a main menu when manual mode is selected", () => {
    const harness = manualRig();
    rotate(harness, 1);
    expect(snapshotOf(harness).context.ui.highlight).toBe("curve1");
    click(harness, "manual");
    expect(snapshotOf(harness).context.ui.highlight).toBeUndefined();
    harness.clock.advanceBy(MANUAL_ENTRY_MS);
    click(harness, "monitor");
    rotate(harness, 1);
    dialPress(harness);
    expect(snapshotOf(harness).context.ui.menu).toBeDefined();
    click(harness, "charge");
    expect(snapshotOf(harness).context.ui.menu).toBeUndefined();
  });

  it("C3-MAN-003 C3-CTL-049 MA01 the Charge key selects manual mode like the Manual key and does not charge; a further press charges", () => {
    for (const from of [undefined, "aed", "pacer"] as const) {
      const harness = manualRig();
      if (from !== undefined) {
        click(harness, from);
      }
      click(harness, "charge");
      expect(mode(harness)).toBe("manual");
      expect(therapyOf(harness).phase).toBe("entering");
      harness.clock.advanceBy(MANUAL_ENTRY_MS);
      expect(therapyOf(harness).phase).toBe("idle");
      expect(therapyOf(harness).charge).toBeUndefined();
      click(harness, "charge");
      expect(therapyOf(harness).phase).toBe("charging");
    }
  });

  it("C3-MAN-004 OQ-681 MA38 ignores every key, softkey and jog input while the panel switches in, except On/Off", () => {
    const harness = manualRig();
    click(harness, "manual");
    harness.clock.advanceBy(MANUAL_ENTRY_MS - 100);
    const before = therapyOf(harness);
    for (const key of [
      "charge",
      "shock",
      "soft3",
      "soft4",
      "soft6",
      "soft7",
      "back",
      "home",
    ] as const) {
      click(harness, key);
    }
    rotate(harness, 1, 3);
    dialPress(harness);
    expect(therapyOf(harness)).toBe(before);
    expect(snapshotOf(harness).context.ui.highlight).toBeUndefined();
    press(harness, "on");
    expect(inState(harness, { on: { prompt: "offPrompt" } })).toBe(true);
    expect(therapyOf(harness).phase).toBe("entering");
  });

  it("C3-MAN-004 draws the screen of the previous mode with its softkeys during the switch", () => {
    const harness = manualRig();
    click(harness, "manual");
    expect(labelsOf(harness)[0]).toBe("qrsPt");
    expect(instructionOf(harness)).toBeUndefined();
    harness.clock.advanceBy(MANUAL_ENTRY_MS);
    expect(labelsOf(harness)).toEqual([
      "metronome",
      "sync",
      "100",
      "200",
      "-",
      "connect",
      "contCpr",
    ]);
  });

  it("C3-MAN-002 C3-CTL-014 MA04 the Manual key switches the device on into manual mode after the shortened start-up", () => {
    const harness = startMachine({ hooks: DEVICE_AREA_HOOKS });
    powerOn(harness, "manual");
    expect(mode(harness)).toBe("manual");
    expect(therapyOf(harness)).toMatchObject({ phase: "idle", energyJ: 200, shockCount: 0 });
    expect(therapyOf(harness).cpr).toEqual({ running: false, seconds: 0 });
    expect(therapyOf(harness).modeClockS).toBe(0);
  });

  it("C3-MAN-002 C3-CTL-049 C3-CTL-050 Charge and Shock do not switch the device on", () => {
    const harness = startMachine({ hooks: DEVICE_AREA_HOOKS });
    click(harness, "charge");
    click(harness, "shock");
    expect(snapshotOf(harness).value).toBe("off");
  });

  it("C3-MAN-002 every switch-on starts a new mission: shock counter, mode clock, CPR timer and energy start fresh", () => {
    const harness = idleRig();
    click(harness, "soft3");
    click(harness, "soft7");
    harness.clock.advanceBy(5000);
    expect(therapyOf(harness)).toMatchObject({ energyJ: 100 });
    expect(therapyOf(harness).cpr.seconds).toBe(5);
    click(harness, "on");
    click(harness, "soft4");
    harness.clock.advanceBy(6000);
    expect(snapshotOf(harness).value).toBe("off");
    powerOn(harness, "manual");
    expect(therapyOf(harness)).toMatchObject({ energyJ: 200, shockCount: 0, modeClockS: 0 });
    expect(therapyOf(harness).cpr).toEqual({ running: false, seconds: 0 });
  });

  it("C3-MAN-055 C3-PWR-071 re-entering manual mode keeps the energy and assigns the jog dial to it again", () => {
    const harness = idleRig();
    rotate(harness, -1, 3);
    dialPress(harness);
    expect(therapyOf(harness)).toMatchObject({ energyJ: 185, jogOnEnergy: false });
    click(harness, "monitor");
    click(harness, "manual");
    harness.clock.advanceBy(MANUAL_ENTRY_MS);
    expect(therapyOf(harness)).toMatchObject({ energyJ: 185, jogOnEnergy: true });
  });

  it("C3-MAN-058 writes Defibrillator activated (Man.) when the panel is drawn and Defibrillator deactivated when manual mode is left", () => {
    const harness = manualRig();
    click(harness, "manual");
    expect(logTexts(harness)).toEqual([]);
    harness.clock.advanceBy(MANUAL_ENTRY_MS);
    expect(logTexts(harness)).toEqual(["Defibrillator activated (Man.)"]);
    click(harness, "monitor");
    expect(logTexts(harness)).toEqual([
      "Defibrillator activated (Man.)",
      "Defibrillator deactivated",
    ]);
  });

  it("C3-MAN-058 C3-MAN-065 MA36 switching off in manual mode writes Defibrillator deactivated before powerChanged off", () => {
    const harness = idleRig();
    click(harness, "on");
    click(harness, "soft4");
    const types = harness.effects.map((effect) =>
      effect.type === "sendAction" ? effect.action.type : effect.type,
    );
    expect(logTexts(harness).at(-1)).toBe("Defibrillator deactivated");
    expect(types.at(-1)).toBe("powerChanged");
    expect(types.lastIndexOf("logEvent")).toBeLessThan(types.lastIndexOf("powerChanged"));
  });

  it("C3-MAN-058 writes no deactivation for a switch-off while the panel switches in", () => {
    const harness = manualRig();
    click(harness, "manual");
    click(harness, "on");
    click(harness, "soft4");
    expect(logTexts(harness)).toEqual([]);
  });
});

function withoutReminder(): MonitorC3SetupProfile {
  const base = profileWith({});
  return { ...base, defib: { ...base.defib, reminderAnalyse: false } };
}

describe("the first instruction of manual mode", () => {
  it("C3-MAN-061 MA05 OQ-682 shows Assess heart rhythm with the jog symbol at every entry while the reminder is enabled, until the first input", () => {
    const harness = idleRig();
    expect(instructionOf(harness)).toEqual({ text: "assessHeartRhythm", jog: true });
    click(harness, "monitor");
    click(harness, "manual");
    harness.clock.advanceBy(MANUAL_ENTRY_MS);
    expect(instructionOf(harness)).toEqual({ text: "assessHeartRhythm", jog: true });
    rotate(harness, 1);
    expect(instructionOf(harness)).toEqual({ text: "selectChargeEnergy", jog: true });
  });

  it("C3-MAN-061 MA05 the panel draw raises manual.entered once and the 1.5 s switch does not", () => {
    const harness = manualRig();
    harness.events.length = 0;
    click(harness, "manual");
    harness.clock.advanceBy(MANUAL_ENTRY_MS - 1);
    expect(harness.events.filter((type) => type === "manual.entered")).toHaveLength(0);
    harness.clock.advanceBy(1);
    expect(harness.events.filter((type) => type === "manual.entered")).toHaveLength(1);
    harness.clock.advanceBy(10_000);
    expect(harness.events.filter((type) => type === "manual.entered")).toHaveLength(1);
  });

  it("C3-MAN-061 C3-SET-082 shows Select energy / Charge energy at the entry when the reminder is disabled", () => {
    const harness = idleRig(undefined, { setup: withoutReminder() });
    expect(instructionOf(harness)).toEqual({ text: "selectChargeEnergy", jog: true });
  });

  it("C3-MAN-061 no voice at the entry text", () => {
    const harness = idleRig();
    expect(harness.effects.filter((effect) => effect.type === "playVoice")).toEqual([]);
  });
});

const CODE_LENGTH = 4;

describe("the access code and the status", () => {
  /** The factory code is `0000`: the digit 0 is softkey 1 of the first page. */
  const CODED = profileWith({ access: { manualDefibCodeRequired: true } });

  it("C3-MAN-056 C3-PWR-085 with the code required the Manual key opens the prompt; the correct code enters manual mode, Cancel keeps the mode", () => {
    const harness = manualRig(undefined, { setup: CODED });
    click(harness, "manual");
    expect(inState(harness, { on: { prompt: { codePrompt: "entry" } } })).toBe(true);
    expect(mode(harness)).toBe("monitoring");
    click(harness, "soft7");
    expect(mode(harness)).toBe("monitoring");
    click(harness, "charge");
    for (let digit = 0; digit < CODE_LENGTH; digit += 1) {
      click(harness, "soft1");
    }
    expect(mode(harness)).toBe("manual");
    expect(therapyOf(harness).phase).toBe("entering");
    harness.clock.advanceBy(MANUAL_ENTRY_MS);
    expect(therapyOf(harness).phase).toBe("idle");
  });

  it("C3-MAN-045 C3-PWR-065 reports the shock count while the device is on and the selected energy in manual mode only", () => {
    const harness = idleRig();
    expect(statusOf(snapshotOf(harness))).toMatchObject({
      mode: "manual",
      selectedEnergyJ: 200,
      shockCount: 0,
    });
    click(harness, "soft3");
    expect(statusOf(snapshotOf(harness)).selectedEnergyJ).toBe(100);
    click(harness, "monitor");
    const status = statusOf(snapshotOf(harness));
    expect(status).toMatchObject({ mode: "monitoring", shockCount: 0 });
    expect(status).not.toHaveProperty("selectedEnergyJ");
  });

  it("C3-MAN-045 C3-PWR-065 reports the shock count after a delivered shock", () => {
    const harness = idleRig();
    chargeToReady(harness);
    selectSync(harness, "async");
    hold(harness, "shock", 200);
    expect(statusOf(snapshotOf(harness))).toMatchObject({ mode: "manual", shockCount: 1 });
  });

  it("C3-PWR-065 reports no energy and no shock count while the device is off", () => {
    const harness = startMachine();
    const status = statusOf(snapshotOf(harness));
    expect(status).not.toHaveProperty("selectedEnergyJ");
    expect(status).not.toHaveProperty("shockCount");
  });
});

describe("the technical texts and the therapy cable", () => {
  function technical(harness: Harness): readonly string[] {
    return snapshotOf(harness)
      .context.messages.technical.map((entry) => entry.key)
      .filter((key) => key === "connectTherapyElectrAlarm" || key === "therapyElectrodesLoose");
  }

  it("C3-MAN-063 MA33 MA35 SC-236 the pads unplugged from the device show Connect therapy electr. in manual mode and the text goes when they are plugged in", () => {
    const harness = idleRig();
    expect(technical(harness)).toEqual([]);
    send(harness, { type: "patient.cableOff" });
    expect(technical(harness)).toEqual(["connectTherapyElectrAlarm"]);
    send(harness, { type: "patient.cableOff" });
    expect(technical(harness)).toEqual(["connectTherapyElectrAlarm"]);
    send(harness, { type: "patient.cableOn" });
    expect(technical(harness)).toEqual([]);
  });

  it("C3-MAN-063 shows the text in manual mode only: not during the switch, not in monitoring mode, and it goes when manual mode is left", () => {
    const harness = manualRig();
    send(harness, { type: "patient.cableOff" });
    expect(technical(harness)).toEqual([]);
    click(harness, "manual");
    expect(technical(harness)).toEqual([]);
    harness.clock.advanceBy(MANUAL_ENTRY_MS);
    expect(technical(harness)).toEqual(["connectTherapyElectrAlarm"]);
    click(harness, "monitor");
    expect(technical(harness)).toEqual([]);
  });

  it("C3-MAN-010 SC-236 the pads plugged in but off the patient after they had contact show Therapy electrodes loose; pads on again remove it", () => {
    const harness = idleRig();
    sendPatient(harness, monitoredPatient(PADS_OFF));
    expect(technical(harness)).toEqual(["therapyElectrodesLoose"]);
    sendPatient(harness, monitoredPatient(PADS_ON));
    expect(technical(harness)).toEqual([]);
  });

  it("C3-MAN-010 OQ-768 shows no text for pads that never had contact, and unplugging replaces the text", () => {
    const never = idleRig(PADS_OFF);
    expect(technical(never)).toEqual([]);
    const harness = idleRig();
    sendPatient(harness, monitoredPatient(PADS_OFF));
    send(harness, { type: "patient.cableOff" });
    expect(technical(harness)).toEqual(["connectTherapyElectrAlarm"]);
  });

  it("C3-MAN-010 shows the impedance HIGH for pads off the patient, OK for pads on, none without a cable", () => {
    const harness = idleRig();
    const impedance = (): string | undefined =>
      therapyDisplayOf(snapshotOf(harness), harness.clock.now())?.impedance;
    expect(impedance()).toBe("ok");
    sendPatient(harness, monitoredPatient(PADS_OFF));
    expect(impedance()).toBe("high");
    send(harness, { type: "patient.cableOff" });
    expect(impedance()).toBe("none");
  });

  it("C3-MAN-063 OQ-769 the pads are plugged in until the instructor says otherwise, and the cable is kept across a switch-off", () => {
    const harness = startMachine();
    expect(snapshotOf(harness).context.therapyCableConnected).toBe(true);
    send(harness, { type: "patient.cableOff" });
    powerOn(harness);
    expect(snapshotOf(harness).context.therapyCableConnected).toBe(false);
    click(harness, "on");
    click(harness, "soft4");
    harness.clock.advanceBy(6000);
    expect(snapshotOf(harness).context.therapyCableConnected).toBe(false);
    send(harness, { type: "patient.cableOn" });
    expect(snapshotOf(harness).context.therapyCableConnected).toBe(true);
  });
});
