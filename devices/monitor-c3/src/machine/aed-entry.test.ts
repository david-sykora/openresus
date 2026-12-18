import { describe, expect, it } from "vitest";

import { DEVICE_AREA_HOOKS } from "../menus/device-hooks.js";
import { monitoredPatient } from "../monitoring/fixtures.test-support.js";
import { AED_CURVES_MS, AED_PANEL_MS, MANUAL_ENTRY_MS } from "../therapy/therapy-times.js";
import {
  NON_SHOCKABLE,
  PADS_OFF_PATIENT,
  SHOCKABLE,
  UNLOCKED_SETUP,
  actionsOfType,
  aedInstructionOf,
  aedLabelsOf,
  aedOf,
  aedRig,
  monitoringRig,
  startedVoices,
} from "./aed-rig.test-support.js";
import {
  SHORT_BOOT_MS,
  click,
  enterManual,
  inState,
  profileWith,
  send,
  sendPatient,
  snapshotOf,
  startMachine,
} from "./harness.test-support.js";
import { logTexts, therapyOf } from "./manual-rig.test-support.js";
import { drawnModeOf, isPanelDrawn, menuViewOf } from "./menu-view.js";
import { pacerOf, runningRig } from "./pacer-rig.test-support.js";
import { statusOf } from "./selectors/status.js";
import { therapyDisplayOf } from "./selectors/therapy.js";

import type { Harness } from "./harness.test-support.js";

function displayOf(harness: Harness): ReturnType<typeof therapyDisplayOf> {
  return therapyDisplayOf(snapshotOf(harness), harness.clock.now());
}

function technicalKeys(harness: Harness): readonly string[] {
  return snapshotOf(harness).context.messages.technical.map((entry) => entry.key);
}

describe("entering AED mode", () => {
  it.each(["monitoring", "manual", "pacer"] as const)(
    "C3-AED-001 AE01 C3-CTL-016 the AED key from %s mode enters AED mode in aed.pressAnalyse with the log line and the AED energy",
    (from) => {
      const harness = monitoringRig();
      if (from === "manual") {
        enterManual(harness);
      } else if (from === "pacer") {
        click(harness, "pacer");
      }
      click(harness, "aed");
      expect(snapshotOf(harness).context.mode).toBe("aed");
      expect(aedOf(harness)).toMatchObject({ phase: "pressAnalyse", charge: "none" });
      expect(therapyOf(harness).aedEnergyJ).toBe(200);
      expect(logTexts(harness).at(-1)).toBe("Defibrillator activated (AED)");
      expect(actionsOfType(harness, "analysisStarted")).toEqual([]);
    },
  );

  it.each(["monitoring", "manual", "pacer"] as const)(
    "C3-AED-002 C3-CTL-047 OQ-640 AE01 the Analyse key from %s mode selects AED mode exactly like the AED key and does not start the analysis",
    (from) => {
      const harness = monitoringRig();
      if (from === "manual") {
        enterManual(harness);
      } else if (from === "pacer") {
        click(harness, "pacer");
      }
      click(harness, "analyse");
      expect(aedOf(harness).phase).toBe("pressAnalyse");
      harness.clock.advanceBy(20_000);
      expect(aedOf(harness).phase).toBe("pressAnalyse");
      expect(actionsOfType(harness, "analysisStarted")).toEqual([]);
      expect(logTexts(harness)).not.toContain("ECG analysis started");
    },
  );

  it("C3-AED-001 C3-PWR-002 C3-PWR-008 C3-PWR-020 the AED key at switch-on starts directly in AED mode with a new mission", () => {
    const harness = startMachine({ hooks: DEVICE_AREA_HOOKS });
    sendPatient(harness, monitoredPatient(SHOCKABLE));
    click(harness, "aed");
    harness.clock.advanceBy(SHORT_BOOT_MS);
    expect(inState(harness, { on: { mode: "aed" } })).toBe(true);
    expect(aedOf(harness).phase).toBe("pressAnalyse");
    expect(therapyOf(harness)).toMatchObject({
      shockCount: 0,
      cpr: { running: false, seconds: 0 },
      modeClockS: 0,
      aedEnergyJ: 200,
    });
  });

  it("C3-AED-001 C3-MAN-052 a charge of manual mode is discharged by the switch to AED mode without a message", () => {
    const harness = monitoringRig();
    enterManual(harness);
    click(harness, "charge");
    harness.clock.advanceBy(6000);
    expect(therapyOf(harness).phase).toBe("ready");
    click(harness, "aed");
    expect(therapyOf(harness).charge).toBeUndefined();
    expect(logTexts(harness).slice(-2)).toEqual([
      "Defibrillator deactivated",
      "Defibrillator activated (AED)",
    ]);
    expect(actionsOfType(harness, "defibrillate")).toEqual([]);
  });

  it("C3-AED-005 OQ-667 CT05 the mode clock starts at 00:00 from monitoring mode and counts on across a switch between AED and manual mode", () => {
    const harness = monitoringRig();
    harness.clock.advanceBy(7000);
    click(harness, "aed");
    expect(therapyOf(harness).modeClockS).toBe(0);
    harness.clock.advanceBy(3000);
    expect(therapyOf(harness).modeClockS).toBe(3);
    enterManual(harness);
    expect(therapyOf(harness).modeClockS).toBe(4);
    click(harness, "aed");
    expect(therapyOf(harness).modeClockS).toBe(4);
    click(harness, "monitor");
    expect(therapyOf(harness).modeClockS).toBeUndefined();
    click(harness, "aed");
    expect(therapyOf(harness).modeClockS).toBe(0);
  });

  it("C3-AED-005 C3-AED-022 the mode clock restarts when AED mode is entered from pacer mode", () => {
    const harness = monitoringRig();
    click(harness, "aed");
    harness.clock.advanceBy(5000);
    click(harness, "pacer");
    harness.clock.advanceBy(2000);
    click(harness, "aed");
    expect(therapyOf(harness).modeClockS).toBe(0);
  });

  it("C3-AED-006 C3-SND-011 OQ-642 AE01 Press Analyse is spoken once, 0.5 s after the key, and not repeated", () => {
    const harness = monitoringRig();
    click(harness, "aed");
    expect(aedInstructionOf(harness)).toBe("pressAnalyse");
    harness.clock.advanceBy(499);
    expect(startedVoices(harness)).toEqual([]);
    harness.clock.advanceBy(1);
    expect(startedVoices(harness)).toEqual(["voice-press-analyse"]);
    harness.clock.advanceBy(60_000);
    expect(startedVoices(harness)).toEqual(["voice-press-analyse"]);
  });

  it("C3-AED-006 C3-AED-065 AE01 with unlocked energy the jog symbol precedes Press Analyse and the Energy softkeys stand", () => {
    const harness = monitoringRig(SHOCKABLE, { setup: UNLOCKED_SETUP });
    click(harness, "aed");
    const { context } = snapshotOf(harness);
    const text = context.hooks.instructionText(menuViewOf(context));
    expect(text?.jogSymbol).toBe(true);
    expect(aedLabelsOf(harness)).toEqual([
      "metronome",
      "energy",
      "100",
      "200",
      "-",
      "connect",
      "cancel",
    ]);
  });

  it("C3-AED-007 AE04 PA36 PA37 PA38 with the pacer active the AED key and Analyse ask Switch off pacer? first: Cancel keeps pacing and the mode, OK stops pacing and AED mode follows as C3-AED-001, without an analysis", () => {
    const harness = runningRig();
    click(harness, "monitor");
    for (const key of ["aed", "analyse"] as const) {
      click(harness, key);
      expect(snapshotOf(harness).context.mode).toBe("monitoring");
      expect(therapyOf(harness).aed).toBeUndefined();
      click(harness, "soft7");
      expect(pacerOf(harness).therapy).toBe("running");
    }
    click(harness, "analyse");
    click(harness, "soft4");
    expect(snapshotOf(harness).context.mode).toBe("aed");
    expect(pacerOf(harness).therapy).toBe("inactive");
    expect(therapyOf(harness).aed?.phase).toBe("pressAnalyse");
    expect(logTexts(harness)).toContain("Defibrillator activated (AED)");
  });

  it("C3-AED-008 C3-SYN-016 entering AED mode does not change the stored sync mode and the status keeps it", () => {
    const harness = monitoringRig();
    enterManual(harness);
    click(harness, "soft2");
    send(harness, { type: "dial.rotate", delta: -1 });
    send(harness, { type: "dial.press" });
    const stored = snapshotOf(harness).context.sync.mode;
    click(harness, "aed");
    expect(snapshotOf(harness).context.sync.mode).toBe(stored);
    expect(statusOf(snapshotOf(harness)).sync).toBe(stored);
    expect(displayOf(harness)?.sync).toBeUndefined();
  });

  it("C3-AED-009 C3-AED-076 AE46 AE47 leaving AED mode for monitoring or pacer mode logs Defibrillator deactivated, the switch to manual mode does not (OQ-672)", () => {
    const monitoring = monitoringRig();
    click(monitoring, "aed");
    click(monitoring, "monitor");
    expect(logTexts(monitoring)).toEqual([
      "Defibrillator activated (AED)",
      "Defibrillator deactivated",
    ]);
    const pacer = monitoringRig();
    click(pacer, "aed");
    click(pacer, "pacer");
    expect(logTexts(pacer).slice(-2)).toEqual([
      "Defibrillator deactivated",
      "Pacer mode activated",
    ]);
    const manual = monitoringRig();
    click(manual, "aed");
    click(manual, "manual");
    expect(logTexts(manual)).not.toContain("Defibrillator deactivated");
  });

  it("C3-AED-003 AE49 C3-CTL-013 the AED key in AED mode has no effect in the idle state and an open menu stays open", () => {
    const harness = monitoringRig();
    click(harness, "aed");
    click(harness, "soft1");
    expect(snapshotOf(harness).context.ui.softkeyMenu).toBeDefined();
    const before = snapshotOf(harness).context.therapy;
    click(harness, "aed");
    expect(snapshotOf(harness).context.ui.softkeyMenu).toBeDefined();
    expect(snapshotOf(harness).context.therapy).toBe(before);
    expect(snapshotOf(harness).context.mode).toBe("aed");
  });
});

describe("the staged redraw", () => {
  const stage = (harness: Harness): string => aedOf(harness).reveal;

  it("C3-AED-004 C3-AED-006 OQ-674 OQ-803 AE01 from monitoring mode the screen of monitoring mode stays 0.7 s, then curve fields 1 and 2 are drawn and the panel is complete at 1.8 s; the state and the voice are not delayed", () => {
    const harness = monitoringRig();
    click(harness, "aed");
    expect(stage(harness)).toBe("previous");
    expect(drawnModeOf(snapshotOf(harness).context)).toBe("monitoring");
    expect(aedOf(harness).phase).toBe("pressAnalyse");
    harness.clock.advanceBy(AED_CURVES_MS - 1);
    expect(stage(harness)).toBe("previous");
    expect(startedVoices(harness)).toEqual(["voice-press-analyse"]);
    harness.clock.advanceBy(1);
    expect(stage(harness)).toBe("curves");
    expect(drawnModeOf(snapshotOf(harness).context)).toBe("aed");
    expect(isPanelDrawn(snapshotOf(harness).context)).toBe(false);
    expect(displayOf(harness)).toBeUndefined();
    harness.clock.advanceBy(AED_PANEL_MS - AED_CURVES_MS - 1);
    expect(stage(harness)).toBe("curves");
    harness.clock.advanceBy(1);
    expect(stage(harness)).toBe("panel");
    expect(isPanelDrawn(snapshotOf(harness).context)).toBe(true);
    expect(displayOf(harness)).toBeDefined();
    expect(startedVoices(harness)).toEqual(["voice-press-analyse"]);
  });

  it("C3-AED-004 OQ-674 inputs act on the AED state from the key press, also while the screen of monitoring mode stays", () => {
    const harness = monitoringRig();
    click(harness, "aed");
    harness.clock.advanceBy(100);
    click(harness, "analyse");
    expect(aedOf(harness).phase).toBe("analysing");
    expect(stage(harness)).toBe("previous");
    click(harness, "soft7");
    expect(aedOf(harness).phase).toBe("cpr");
  });

  it.each(["manual", "pacer"] as const)(
    "C3-AED-004 OQ-674 OQ-803 AE01 from %s mode the whole AED screen is drawn at once",
    (from) => {
      const harness = monitoringRig();
      if (from === "manual") {
        enterManual(harness);
      } else {
        click(harness, "pacer");
      }
      click(harness, "aed");
      expect(stage(harness)).toBe("panel");
      expect(displayOf(harness)).toBeDefined();
    },
  );

  it("C3-AED-001 C3-AED-004 the switch-on with the AED key draws the whole AED screen at once", () => {
    const started = aedRig();
    expect(stage(started)).toBe("panel");
    expect(displayOf(started)).toBeDefined();
    expect(drawnModeOf(snapshotOf(started).context)).toBe("aed");
  });

  it("C3-AED-004 AE46 AE47 leaving for monitoring or pacer mode during the stages stops them and draws the new mode", () => {
    for (const [key, mode] of [
      ["monitor", "monitoring"],
      ["pacer", "pacer"],
    ] as const) {
      for (const wait of [300, 1000]) {
        const harness = monitoringRig();
        click(harness, "aed");
        harness.clock.advanceBy(wait);
        click(harness, key);
        harness.clock.advanceBy(5000);
        expect(therapyOf(harness).aed).toBeUndefined();
        expect(drawnModeOf(snapshotOf(harness).context)).toBe(mode);
        expect(isPanelDrawn(snapshotOf(harness).context)).toBe(true);
      }
    }
  });

  it.each(["manual", "charge"] as const)(
    "C3-AED-004 C3-MAN-004 OQ-805 AE42 the %s key at 0.3 s keeps the screen of monitoring mode until the manual panel at 1.5 s",
    (key) => {
      const harness = monitoringRig();
      click(harness, "aed");
      harness.clock.advanceBy(300);
      click(harness, key);
      expect(therapyOf(harness).phase).toBe("entering");
      harness.clock.advanceBy(MANUAL_ENTRY_MS - 1);
      expect(stage(harness)).toBe("previous");
      expect(drawnModeOf(snapshotOf(harness).context)).toBe("monitoring");
      expect(displayOf(harness)).toBeUndefined();
      harness.clock.advanceBy(1);
      expect(therapyOf(harness).phase).toBe("idle");
      expect(drawnModeOf(snapshotOf(harness).context)).toBe("manual");
      expect(displayOf(harness)?.variant).toBe("manual");
      harness.clock.advanceBy(5000);
      expect(drawnModeOf(snapshotOf(harness).context)).toBe("manual");
    },
  );

  it.each(["manual", "charge"] as const)(
    "C3-AED-004 C3-MAN-004 OQ-805 AE42 the %s key at 1.0 s keeps the AED curve fields with no panel until the manual panel at 1.5 s",
    (key) => {
      const harness = monitoringRig();
      click(harness, "aed");
      harness.clock.advanceBy(1000);
      expect(stage(harness)).toBe("curves");
      click(harness, key);
      harness.clock.advanceBy(MANUAL_ENTRY_MS - 1);
      expect(stage(harness)).toBe("curves");
      expect(drawnModeOf(snapshotOf(harness).context)).toBe("aed");
      expect(isPanelDrawn(snapshotOf(harness).context)).toBe(false);
      expect(displayOf(harness)).toBeUndefined();
      harness.clock.advanceBy(1);
      expect(drawnModeOf(snapshotOf(harness).context)).toBe("manual");
      expect(isPanelDrawn(snapshotOf(harness).context)).toBe(true);
      expect(displayOf(harness)?.variant).toBe("manual");
      harness.clock.advanceBy(5000);
      expect(isPanelDrawn(snapshotOf(harness).context)).toBe(true);
    },
  );

  it("C3-AED-004 C3-PWR-027 a confirmed power-off during the stages ends the mission and leaves no stage timer running", () => {
    const harness = monitoringRig();
    click(harness, "aed");
    harness.clock.advanceBy(300);
    click(harness, "on");
    click(harness, "soft4");
    harness.clock.advanceBy(6000);
    expect(snapshotOf(harness).matches("off")).toBe(true);
    expect(therapyOf(harness).aed).toBeUndefined();
    harness.clock.advanceBy(60_000);
    expect(harness.clock.pendingTimerCount()).toBe(0);
  });
});

describe("the electrodes", () => {
  it("C3-AED-026 C3-AED-014 AE03 OQ-644 without the therapy cable aed.connect shows Connect therapy electrodes, 0 J and no impedance class, silent", () => {
    const harness = monitoringRig();
    send(harness, { type: "patient.cableOff" });
    click(harness, "aed");
    harness.clock.advanceBy(AED_PANEL_MS);
    expect(aedOf(harness).phase).toBe("connect");
    expect(aedInstructionOf(harness)).toBe("connectTherapyElectrodes");
    expect(displayOf(harness)).toMatchObject({ energyJ: 0, impedance: "none" });
    expect(aedLabelsOf(harness)).toEqual(["metronome", "-", "-", "-", "-", "connect", "cancel"]);
    harness.clock.advanceBy(10_000);
    expect(startedVoices(harness)).toEqual([]);
    expect(technicalKeys(harness)).toContain("connectTherapyElectrAlarm");
  });

  it("C3-AED-026 the status reports the AED energy as selectedEnergyJ in aed.connect too: the 0 J is display only", () => {
    const harness = monitoringRig();
    send(harness, { type: "patient.cableOff" });
    click(harness, "aed");
    expect(statusOf(snapshotOf(harness))).toMatchObject({ mode: "aed", selectedEnergyJ: 200 });
  });

  it("C3-AED-028 C3-AED-015 OQ-643 AE03 with the pads plugged in but off the patient aed.connect shows the AED energy and HIGH, and the Analyse key has no effect", () => {
    const harness = monitoringRig(PADS_OFF_PATIENT);
    click(harness, "aed");
    harness.clock.advanceBy(AED_PANEL_MS);
    expect(aedOf(harness).phase).toBe("connect");
    expect(displayOf(harness)).toMatchObject({ energyJ: 200, impedance: "high" });
    click(harness, "analyse");
    expect(aedOf(harness).phase).toBe("connect");
    expect(actionsOfType(harness, "analysisStarted")).toEqual([]);
  });

  it("C3-AED-028 C3-AED-010 the loose-electrode text shows once the pads had contact and came off", () => {
    const harness = monitoringRig();
    click(harness, "aed");
    sendPatient(harness, monitoredPatient(PADS_OFF_PATIENT));
    expect(aedOf(harness).phase).toBe("connect");
    expect(technicalKeys(harness)).toContain("therapyElectrodesLoose");
    sendPatient(harness, monitoredPatient(SHOCKABLE));
    expect(technicalKeys(harness)).not.toContain("therapyElectrodesLoose");
  });

  it("C3-AED-028 C3-AED-065 with unlocked energy the energy softkeys stand in aed.connect with the cable and not without it", () => {
    const harness = monitoringRig(PADS_OFF_PATIENT, { setup: UNLOCKED_SETUP });
    click(harness, "aed");
    expect(aedLabelsOf(harness).slice(1, 4)).toEqual(["energy", "100", "200"]);
    send(harness, { type: "patient.cableOff" });
    expect(aedLabelsOf(harness).slice(1, 4)).toEqual(["-", "-", "-"]);
  });

  it("C3-AED-027 AE05 electrodes becoming usable in aed.connect lead to Press Analyse with its voice, the AED energy and OK", () => {
    const harness = monitoringRig(PADS_OFF_PATIENT);
    click(harness, "aed");
    harness.clock.advanceBy(10_000);
    expect(startedVoices(harness)).toEqual([]);
    sendPatient(harness, monitoredPatient(SHOCKABLE));
    expect(aedOf(harness).phase).toBe("pressAnalyse");
    expect(displayOf(harness)).toMatchObject({ energyJ: 200, impedance: "ok" });
    harness.clock.advanceBy(500);
    expect(startedVoices(harness)).toEqual(["voice-press-analyse"]);
  });

  it("C3-AED-027 AE05 plugging the pads into the device leads to Press Analyse", () => {
    const harness = monitoringRig();
    send(harness, { type: "patient.cableOff" });
    click(harness, "aed");
    send(harness, { type: "patient.cableOn" });
    expect(aedOf(harness).phase).toBe("pressAnalyse");
  });

  it("C3-AED-027 AE07 an event that leaves the electrodes unusable changes nothing in aed.connect", () => {
    const harness = monitoringRig(PADS_OFF_PATIENT);
    click(harness, "aed");
    harness.clock.advanceBy(AED_PANEL_MS);
    send(harness, { type: "patient.cableOff" });
    expect(aedOf(harness).phase).toBe("connect");
    expect(displayOf(harness)).toMatchObject({ energyJ: 0, impedance: "none" });
    send(harness, { type: "patient.cableOn" });
    expect(aedOf(harness).phase).toBe("connect");
    expect(displayOf(harness)).toMatchObject({ energyJ: 200, impedance: "high" });
  });

  it.each(["pressAnalyse", "cpr"] as const)(
    "C3-AED-029 AE08 losing the electrodes in aed.%s leads to aed.connect without other effects",
    (phase) => {
      const harness = monitoringRig();
      click(harness, "aed");
      if (phase === "cpr") {
        click(harness, "analyse");
        click(harness, "soft7");
      }
      expect(aedOf(harness).phase).toBe(phase);
      const decided = actionsOfType(harness, "analysisDecided").length;
      send(harness, { type: "patient.cableOff" });
      expect(aedOf(harness).phase).toBe("connect");
      expect(actionsOfType(harness, "analysisDecided")).toHaveLength(decided);
    },
  );

  it("C3-AED-029 AE08 pads taken off the patient in the idle state lead to aed.connect with HIGH", () => {
    const harness = monitoringRig();
    click(harness, "aed");
    harness.clock.advanceBy(AED_PANEL_MS);
    sendPatient(harness, monitoredPatient(PADS_OFF_PATIENT));
    expect(aedOf(harness).phase).toBe("connect");
    expect(displayOf(harness)?.impedance).toBe("high");
  });

  it("C3-AED-030 C3-AED-053 an impedance out of range does not occur: the pads off the patient lead to aed.connect, so no shock is released", () => {
    const harness = monitoringRig(NON_SHOCKABLE);
    click(harness, "aed");
    sendPatient(harness, monitoredPatient(PADS_OFF_PATIENT));
    click(harness, "shock");
    harness.clock.advanceBy(1000);
    expect(actionsOfType(harness, "defibrillate")).toEqual([]);
    expect(displayOf(harness)?.impedance).not.toBe("low");
  });
});

describe("the energy of AED mode", () => {
  it("C3-AED-064 C3-SET-083 the AED energy is the setup value at the first AED entry and stays for later entries of the mission, apart from the manual energy", () => {
    const setup = profileWith({ defib: { autoEnergyAedAdultJ: 150, autoEnergyManualAdultJ: 50 } });
    const harness = monitoringRig(SHOCKABLE, { setup });
    click(harness, "aed");
    harness.clock.advanceBy(AED_PANEL_MS);
    expect(therapyOf(harness).aedEnergyJ).toBe(150);
    expect(displayOf(harness)?.energyJ).toBe(150);
    enterManual(harness);
    expect(therapyOf(harness).energyJ).toBe(50);
    expect(therapyOf(harness).aedEnergyJ).toBe(150);
    click(harness, "monitor");
    click(harness, "aed");
    expect(therapyOf(harness).aedEnergyJ).toBe(150);
  });

  it("C3-AED-031 C3-AED-066 paediatric electrodes are not simulated: the energy softkeys are 100 and 200 only", () => {
    const harness = monitoringRig(SHOCKABLE, { setup: UNLOCKED_SETUP });
    click(harness, "aed");
    expect(aedLabelsOf(harness).slice(1, 4)).toEqual(["energy", "100", "200"]);
    click(harness, "soft3");
    expect(therapyOf(harness).aedEnergyJ).toBe(100);
  });
});
