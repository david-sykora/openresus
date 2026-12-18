import { afterEach, describe, expect, it } from "vitest";

import { gateOnAt } from "../monitoring/gate.js";
import { bottomRowFor } from "../screen/main-screen-model.js";
import { translator } from "../screen/screen.test-support.js";
import { createRig } from "./machine-rig.test-support.js";
import {
  co2ChannelOf,
  co2GateOf,
  co2SettingsOf,
  measuredContentOf,
} from "./measurement-selectors.js";
import {
  breathEnd,
  co2FactsFor,
  co2PromptKeys,
  sensorPatient,
  showPatient,
} from "./monitoring.test-support.js";
import { profileWith, runningOn } from "./ui.test-support.js";

import type { PatientOverrides } from "../monitoring/patient.test-support.js";
import type { MachineRig } from "./machine-rig.test-support.js";
import type { ProfilePatch } from "./ui.test-support.js";

const rigs: MachineRig[] = [];

afterEach(() => {
  for (const rig of rigs.splice(0)) {
    rig.stop();
  }
});

/** A running device in a mode on a profile; the CO2 module started when the main screen appeared. */
function running(
  mode: "monitor" | "manual" | "pacer" | "aed" = "monitor",
  patch: ProfilePatch = {},
): MachineRig {
  const rig = runningOn(mode, { therapyAccess: "direct", ...patch });
  rigs.push(rig);
  return rig;
}

/** A patient without an ECG cable: no relearn, so `Learning ECG` does not compete with the CO2 prompts for the prompt area (D3-MSG-004). */
const NO_CABLE: PatientOverrides = { attachments: { ecgLeads: { set: "none", off: [] } } };

/** The time the CO2 module started. */
function startOf(rig: MachineRig): number {
  return co2ChannelOf(rig.snapshot()).startAt ?? Number.NaN;
}

/** A running device with a sampling line on, `ms` after the start of the module, which is the switch-on turn (at least 4 s: the rig is ready then). */
function lined(ms: number, patch: ProfilePatch = {}, overrides: PatientOverrides = {}): MachineRig {
  const rig = running("monitor", patch);
  showPatient(rig, sensorPatient(overrides));
  rig.advance(startOf(rig) + ms - rig.clock.now());
  return rig;
}

/** The text of the prompt area now. */
function promptText(rig: MachineRig): string | undefined {
  return bottomRowFor(rig.snapshot(), rig.clock.now(), translator("en")).prompt;
}

describe("MonitorD3 CO2 start-up and zeroing in the machine", () => {
  it("D3-CO2-002 D3-MSG-004 the prompt CO2 Startup shows for 20 s from the switch-on: 19 999 ms yes, 20 000 ms CO2 Zeroing", () => {
    const rig = lined(4000, {}, NO_CABLE);
    expect(co2PromptKeys(rig)).toEqual(["co2Startup"]);
    expect(promptText(rig)).toBe("CO2 Startup");
    rig.advance(15_999);
    expect(co2PromptKeys(rig)).toEqual(["co2Startup"]);
    rig.advance(1);
    expect(co2PromptKeys(rig)).toEqual(["co2Zeroing"]);
    expect(promptText(rig)).toBe("CO2 Zeroing");
  });

  it("D3-CO2-003 D3-MSG-004 CO2 Zeroing shows for 10 s after the start-up: 29 999 ms yes, 30 000 ms nothing", () => {
    const rig = lined(29_999);
    expect(co2PromptKeys(rig)).toEqual(["co2Zeroing"]);
    rig.advance(1);
    expect(co2PromptKeys(rig)).toEqual([]);
    expect(promptText(rig)).toBeUndefined();
  });

  it("D3-CO2-002 D3-MSG-004 OQ-2432 the prompt is shown also without a sampling line, and no text is shown after the zeroing", () => {
    const rig = running();
    showPatient(rig, sensorPatient({ attachments: { co2Line: false } }));
    expect(co2PromptKeys(rig)).toEqual(["co2Startup"]);
    rig.advance(31_000);
    expect(co2PromptKeys(rig)).toEqual([]);
  });

  it("D3-MSG-004 a Learning ECG that starts after the CO2 start-up shows over it, and CO2 Startup shows again when Learning ECG ends 15 s later", () => {
    const rig = running();
    showPatient(rig, sensorPatient());
    expect(promptText(rig)).toBe("Learning ECG");
    rig.advance(15_000);
    expect(promptText(rig)).toBe("CO2 Startup");
  });

  it("D3-MSG-004 OQ-2432 the CO2 start-up and Learning ECG that start at the same instant (the main screen appears with a valid ECG source) show Learning ECG", () => {
    const rig = createRig({ setup: profileWith() });
    rigs.push(rig);
    showPatient(rig, sensorPatient());
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    rig.advance(2000);
    expect(co2PromptKeys(rig)).toEqual(["co2Startup"]);
    expect(promptText(rig)).toBe("Learning ECG");
    rig.advance(15_000);
    expect(promptText(rig)).toBe("CO2 Startup");
  });

  it("D3-MSG-004 the Not Implemented notice is above the CO2 prompt and the prompt is still there when the notice ends", () => {
    const rig = lined(4000, {}, NO_CABLE);
    rig.send({ type: "notice.show" });
    expect(promptText(rig)).toBe("Not Implemented");
    rig.advance(3000);
    expect(promptText(rig)).toBe("CO2 Startup");
  });

  it("D3-CO2-002 the values show no value and the capnogram row is flat through the start-up and the zeroing: a breath counts for nothing", () => {
    const rig = lined(5000);
    breathEnd(rig);
    expect(measuredContentOf(rig.snapshot()).co2).toEqual({
      etco2: undefined,
      awrr: undefined,
      fi: undefined,
    });
    rig.advance(21_000);
    breathEnd(rig);
    expect(co2FactsFor(rig).etco2).toBeUndefined();
    expect(gateOnAt(co2GateOf(rig.snapshot()), rig.clock.now())).toBe(false);
  });

  it("D3-CO2-003 a line attached after the zeroing zeroes for 10 s with the prompt CO2 Zeroing, a line taken off and put on again zeroes again", () => {
    const rig = running();
    showPatient(rig, sensorPatient({ attachments: { co2Line: false } }));
    rig.advance(40_000);
    showPatient(rig, sensorPatient());
    expect(co2PromptKeys(rig)).toEqual(["co2Zeroing"]);
    rig.advance(9999);
    expect(co2PromptKeys(rig)).toEqual(["co2Zeroing"]);
    rig.advance(1);
    expect(co2PromptKeys(rig)).toEqual([]);
    breathEnd(rig);
    expect(co2FactsFor(rig).etco2).toBe(38);
    showPatient(rig, sensorPatient({ attachments: { co2Line: false } }));
    showPatient(rig, sensorPatient());
    expect(co2PromptKeys(rig)).toEqual(["co2Zeroing"]);
    expect(co2FactsFor(rig).etco2).toBeUndefined();
  });
});

describe("MonitorD3 CO2 values in the machine", () => {
  it("D3-CO2-004 D3-CO2-006 the values come at the end of the first breath after the zeroing: EtCO2 and awRR of the server, FiCO2 0", () => {
    const rig = lined(30_000);
    expect(measuredContentOf(rig.snapshot()).co2.etco2).toBeUndefined();
    breathEnd(rig);
    expect(co2FactsFor(rig)).toMatchObject({
      etco2: 38,
      awrr: 12,
      fi: 0,
      lineOn: true,
      measuring: true,
    });
    expect(co2FactsFor(rig).valuesSince).toBe(rig.clock.now());
  });

  it("D3-CO2-006 OQ-2432 a breath whose exhalation rose before the zeroing ended gives no values, the next one gives them", () => {
    const rig = lined(30_500);
    breathEnd(rig, 1000);
    expect(co2FactsFor(rig).etco2).toBeUndefined();
    rig.advance(4500);
    breathEnd(rig, 1000);
    expect(co2FactsFor(rig)).toMatchObject({ etco2: 38, awrr: 12, measuring: true });
  });

  it("D3-CO2-006 OQ-2432 a breath that rose exactly when the zeroing ended counts", () => {
    const rig = lined(31_000);
    breathEnd(rig, 1000);
    expect(co2FactsFor(rig).etco2).toBe(38);
  });

  it("D3-CO2-004 the values are the ones of the server at the end of each breath: a changed EtCO2 shows from the next breath", () => {
    const rig = lined(30_000);
    breathEnd(rig);
    showPatient(rig, sensorPatient({ vitals: { etco2: 44, rr: 15 } }));
    expect(co2FactsFor(rig)).toMatchObject({ etco2: 38, awrr: 12 });
    rig.advance(4000);
    breathEnd(rig);
    expect(co2FactsFor(rig)).toMatchObject({ etco2: 44, awrr: 15 });
  });

  it("D3-CO2-005 with the line off the values show no value and a breath counts for nothing", () => {
    const rig = lined(30_000, {}, { attachments: { co2Line: false } });
    breathEnd(rig);
    expect(co2FactsFor(rig)).toMatchObject({ etco2: undefined, awrr: undefined, lineOn: false });
  });

  it("D3-CO2-006 the line taken off gives no values in that frame", () => {
    const rig = lined(30_000);
    breathEnd(rig);
    showPatient(rig, sensorPatient({ attachments: { co2Line: false } }));
    expect(co2FactsFor(rig)).toMatchObject({ etco2: undefined, awrr: undefined, fi: undefined });
    expect(gateOnAt(co2GateOf(rig.snapshot()), rig.clock.now())).toBe(false);
  });

  it("D3-CO2-004 a breath of a patient without an EtCO2 or a respiratory rate adds no value", () => {
    const rig = lined(30_000, {}, { vitals: { etco2: null, rr: null } });
    breathEnd(rig);
    expect(co2FactsFor(rig).etco2).toBeUndefined();
  });

  it("D3-CO2-007 no breath for Apnea Time shows 0 for awRR and EtCO2: 19 999 ms the values, 20 000 ms zero", () => {
    const rig = lined(30_000);
    breathEnd(rig);
    rig.advance(19_999);
    expect(co2FactsFor(rig)).toMatchObject({ etco2: 38, awrr: 12, apnea: false });
    rig.advance(1);
    expect(co2FactsFor(rig)).toMatchObject({ etco2: 0, awrr: 0, apnea: true });
    expect(measuredContentOf(rig.snapshot()).co2).toMatchObject({ etco2: 0, awrr: 0 });
    expect(gateOnAt(co2GateOf(rig.snapshot()), rig.clock.now())).toBe(false);
  });

  it("D3-CO2-007 the values return at the end of the next breath", () => {
    const rig = lined(30_000);
    breathEnd(rig);
    rig.advance(25_000);
    expect(co2FactsFor(rig).apnea).toBe(true);
    breathEnd(rig);
    expect(co2FactsFor(rig)).toMatchObject({ etco2: 38, awrr: 12, apnea: false });
    expect(gateOnAt(co2GateOf(rig.snapshot()), rig.clock.now())).toBe(true);
  });

  it("D3-CO2-007 no breath measured since the switch-on: no apnea however long it takes", () => {
    const rig = lined(30_000);
    rig.advance(300_000);
    expect(co2FactsFor(rig)).toMatchObject({ apnea: false, etco2: undefined });
  });

  it("D3-CO2-013 during CPR the EtCO2 of a breath is the one of the server", () => {
    const rig = lined(
      30_000,
      {},
      { vitals: { etco2: 18, rr: 10 }, flags: { cprInProgress: true, cprQuality: 0.7 } },
    );
    breathEnd(rig);
    expect(co2FactsFor(rig)).toMatchObject({ etco2: 18, awrr: 10 });
    expect(co2FactsFor(rig).fi).toBeGreaterThanOrEqual(0);
  });

  it("D3-ECG-248 CO2 keeps measuring in Manual Defib without a CO2 block and the values are there when the Monitor mode shows them", () => {
    const rig = running("manual", { monitorPara: "nibp" });
    showPatient(rig, sensorPatient());
    rig.advance(startOf(rig) + 30_000 - rig.clock.now());
    breathEnd(rig);
    expect(co2FactsFor(rig).etco2).toBe(38);
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    expect(measuredContentOf(rig.snapshot()).co2.etco2).toBe(38);
  });

  it("D3-ECG-248 a change of the mode keeps the module: no new start-up", () => {
    const rig = lined(30_000);
    rig.send({ type: "modeKnob.turn", position: "pacer" });
    expect(co2PromptKeys(rig)).toEqual([]);
    expect(co2ChannelOf(rig.snapshot()).phase).toBe("measuring");
  });

  it("D3-CO2-002 OQ-2432 the module counts from the switch-on turn: the start-up ends 20 s after the turn, 16 s after the main screen is ready at 4 s", () => {
    const rig = running();
    expect(startOf(rig)).toBe(rig.snapshot().context.missionStartedAt);
    rig.advance(startOf(rig) + 19_999 - rig.clock.now());
    expect(co2PromptKeys(rig)).toEqual(["co2Startup"]);
    rig.advance(1);
    expect(co2PromptKeys(rig)).toEqual(["co2Zeroing"]);
  });

  it("D3-CO2-002 OQ-2432 a cancelled switch-off countdown keeps the module's start of the switch-on: no new start-up, no values until the next breath", () => {
    const rig = lined(40_000);
    breathEnd(rig);
    rig.send({ type: "modeKnob.turn", position: "off" });
    rig.advance(3000);
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    expect(co2PromptKeys(rig)).toEqual([]);
    expect(co2FactsFor(rig)).toMatchObject({ etco2: undefined, measuring: true, lineOn: true });
    breathEnd(rig);
    expect(co2FactsFor(rig).etco2).toBe(38);
  });
});

describe("MonitorD3 CO2 settings in the machine", () => {
  it("D3-SET-151 D3-SET-152 D3-SET-154 D3-SET-155 a non-factory profile starts the settings at switch-on, the module in Measure", () => {
    const rig = running("monitor", {
      co2: { sweepMmPerS: 25, scaleMmHg: 25, apneaTimeS: 40, waveType: "fill" },
    });
    expect(co2SettingsOf(rig.snapshot())).toEqual({
      sweepMmPerS: 25,
      scale: 25,
      apneaTimeS: 40,
      waveType: "fill",
      operatingMode: "measure",
    });
  });

  it("D3-SET-150 D3-SET-153 a kPa profile starts the scale in kPa", () => {
    const rig = running("monitor", { co2: { unit: "kPa", scaleKpa: 3.5 } });
    expect(co2SettingsOf(rig.snapshot()).scale).toBe(3.5);
  });

  it("D3-SET-154 D3-CO2-007 Apnea Time from the profile sets the apnea edge: 10 s", () => {
    const rig = lined(30_000, { co2: { apneaTimeS: 10 } });
    breathEnd(rig);
    rig.advance(9999);
    expect(co2FactsFor(rig).apnea).toBe(false);
    rig.advance(1);
    expect(co2FactsFor(rig).apnea).toBe(true);
  });

  it("D3-CO2-015 Standby from the menu gives no values and no prompt, Measure again runs the start-up again", () => {
    const rig = lined(30_000);
    breathEnd(rig);
    const settings = rig.snapshot().context.traineeSettings;
    rig.send({
      type: "trainee.settingsChanged",
      settings: { ...settings, co2: { ...settings.co2, operatingMode: "standby" } },
    });
    expect(co2FactsFor(rig)).toMatchObject({ etco2: undefined, measuring: false });
    expect(co2PromptKeys(rig)).toEqual([]);
    rig.advance(100_000);
    expect(co2FactsFor(rig).apnea).toBe(false);
    rig.send({
      type: "trainee.settingsChanged",
      settings: { ...settings, co2: { ...settings.co2, operatingMode: "measure" } },
    });
    expect(co2PromptKeys(rig)).toEqual(["co2Startup"]);
    rig.advance(19_999);
    expect(co2PromptKeys(rig)).toEqual(["co2Startup"]);
    rig.advance(1);
    expect(co2PromptKeys(rig)).toEqual(["co2Zeroing"]);
  });

  it("D3-PWR-091 D3-CO2-015 Operating Mode and the other CO2 menu changes last until switch-off: Measure and the profile values come back", () => {
    const rig = running("monitor", { co2: { waveType: "fill" } });
    const settings = rig.snapshot().context.traineeSettings;
    rig.send({
      type: "trainee.settingsChanged",
      settings: {
        ...settings,
        co2: { ...settings.co2, operatingMode: "standby", waveType: "draw", scale: 20 },
      },
    });
    rig.send({ type: "modeKnob.turn", position: "off" });
    rig.advance(11_000);
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    rig.advance(4000);
    expect(co2SettingsOf(rig.snapshot())).toMatchObject({
      operatingMode: "measure",
      waveType: "fill",
      scale: 50,
    });
    expect(co2PromptKeys(rig)).toEqual(["co2Startup"]);
  });
});
