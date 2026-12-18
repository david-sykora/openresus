import { describe, expect, it } from "vitest";

import {
  NO_ECG_CABLE,
  PACER_PATIENT,
  changePatient,
  click,
  detents,
  giveHr,
  instructionOf,
  labelsOf,
  logLines,
  pacerModeRig,
  pacerOf,
  pacingPayloads,
  pulseTimes,
  runningRig,
  setIntensity,
  snapshotOf,
  stimNow,
  textKeys,
} from "./pacer-rig.test-support.js";

import type { PatientOverrides } from "../monitoring/fixtures.test-support.js";
import type { Harness } from "./harness.test-support.js";

const YES_NO = ["-", "-", "yes", "-", "no", "-", "-"];
const PAUSED_LABELS = ["-", "-", "-", "continuePacing", "-", "-", "off"];

/** Electrode LL of lead II is off: the 4-pole cable stays, lead II is not valid. */
const LEAD_II_OFF: PatientOverrides = {
  attachments: { pads: true, ecgLeads: { set: "limb5", off: ["LL"] } },
};

function ecgLabel(harness: Harness): string {
  return snapshotOf(harness).context.monitoring.ecg.label;
}

/** A DEMAND pacer at 10 mA with the FIX prompt open after lead II was lost. */
function promptOpen(): Harness {
  const harness = runningRig();
  harness.clock.advanceBy(3000);
  changePatient(harness, LEAD_II_OFF);
  return harness;
}

describe("loss of lead II in DEMAND", () => {
  it("C3-PAC-055 PA30 C3-PAC-099 the pulses stop at once and Switch pacer to FIX mode? opens with Yes and No; the pacer reports a stopped pause", () => {
    const harness = promptOpen();
    const pulses = pulseTimes(harness).length;
    expect(pacerOf(harness)).toMatchObject({
      therapy: "ecgPrompt",
      intensityMa: 10,
      mode: "demand",
    });
    expect(instructionOf(harness)).toBe("switchPacerFix");
    expect(labelsOf(harness)).toEqual(YES_NO);
    expect(stimNow(harness)).toBe("hidden");
    harness.clock.advanceBy(9000);
    expect(pulseTimes(harness)).toHaveLength(pulses);
    expect(pacingPayloads(harness).at(-1)).toEqual({
      on: true,
      rateBpm: 70,
      currentMa: 10,
      mode: "demand",
      paused: true,
      overdrive: false,
      pauseKind: "stopped",
    });
  });

  it("C3-PAC-055 C3-PAC-008 EC27 curve field 1 changes to DEauto when lead II is lost", () => {
    const harness = runningRig();
    expect(ecgLabel(harness)).toBe("ii");
    changePatient(harness, LEAD_II_OFF);
    expect(ecgLabel(harness)).toBe("de");
  });

  it("C3-PAC-055 PA30 an open selection and the mode selection end with the prompt", () => {
    const selecting = runningRig();
    click(selecting, "soft5");
    detents(selecting, 1);
    changePatient(selecting, LEAD_II_OFF);
    expect(pacerOf(selecting)).toMatchObject({
      panel: "basic",
      therapy: "ecgPrompt",
      frequency: 75,
    });
    expect(logLines(selecting)).toContain("Pacer frequency 75/min selected");
    const mode = runningRig();
    click(mode, "soft4");
    changePatient(mode, LEAD_II_OFF);
    expect(pacerOf(mode)).toMatchObject({ panel: "basic", therapy: "ecgPrompt" });
  });

  it("C3-PAC-055 OQ-810 PA30 an open Pause pacing? is replaced by the FIX prompt", () => {
    const harness = runningRig();
    click(harness, "soft6");
    changePatient(harness, LEAD_II_OFF);
    expect(pacerOf(harness)).toMatchObject({ prompt: undefined, therapy: "ecgPrompt" });
  });

  it("C3-PAC-055 PA30 the 4-pole cable taken off is a loss of lead II too", () => {
    const harness = runningRig();
    changePatient(harness, NO_ECG_CABLE);
    expect(pacerOf(harness).therapy).toBe("ecgPrompt");
  });

  it("C3-PAC-032 FIX needs no lead II: its pulses go on when lead II is lost", () => {
    const harness = pacerModeRig();
    click(harness, "soft4");
    click(harness, "soft3");
    setIntensity(harness, 10);
    changePatient(harness, LEAD_II_OFF);
    harness.clock.advanceBy(5000);
    expect(pacerOf(harness).therapy).toBe("running");
    expect(pulseTimes(harness)).toHaveLength(5);
  });

  it("C3-PAC-055 PA30 OVERDRIVE is a demand mode: losing lead II opens the prompt too", () => {
    const harness = pacerModeRig();
    giveHr(harness, 100);
    click(harness, "soft4");
    click(harness, "soft5");
    setIntensity(harness, 10);
    changePatient(harness, LEAD_II_OFF);
    expect(pacerOf(harness)).toMatchObject({ therapy: "ecgPrompt", mode: "overdrive" });
  });
});

describe("the answers to Switch pacer to FIX mode?", () => {
  it("C3-PAC-056 PA31 C3-PAC-084 Yes continues in FIX with the same intensity and frequency; OVERDRIVE ends; the first pulse is one escape interval later", () => {
    const harness = promptOpen();
    const answered = harness.clock.now();
    click(harness, "soft3");
    expect(pacerOf(harness)).toMatchObject({
      therapy: "running",
      mode: "fix",
      intensityMa: 10,
      frequency: 70,
    });
    expect(logLines(harness).at(-1)).toBe("Pacer mode FIX selected");
    expect(pacingPayloads(harness).at(-1)).toMatchObject({
      mode: "nonDemand",
      paused: false,
      overdrive: false,
    });
    harness.clock.advanceBy(857);
    const pulses = pulseTimes(harness).filter((time) => time > answered);
    expect(pulses).toEqual([]);
    harness.clock.advanceBy(1);
    expect(pulseTimes(harness).at(-1)).toBe(answered + 858);
    expect(textKeys(harness)).not.toContain("noEcgCablePacerAlarm");
  });

  it("C3-PAC-056 C3-PAC-084 Yes ends OVERDRIVE: a frequency above 150 becomes 150", () => {
    const harness = pacerModeRig();
    giveHr(harness, 150);
    click(harness, "soft4");
    click(harness, "soft5");
    click(harness, "soft5");
    detents(harness, 1, 23);
    click(harness, "soft7");
    setIntensity(harness, 10);
    expect(pacerOf(harness).frequency).toBe(163);
    changePatient(harness, LEAD_II_OFF);
    click(harness, "soft3");
    expect(pacerOf(harness)).toMatchObject({ mode: "fix", frequency: 150 });
  });

  it("C3-PAC-058 PA33 OQ-737 No stops the therapy: No ECG cable in DEMAND mode, Continue pacing and Off, the values kept", () => {
    const harness = promptOpen();
    click(harness, "soft5");
    expect(pacerOf(harness)).toMatchObject({
      therapy: "ecgPaused",
      mode: "demand",
      intensityMa: 10,
      frequency: 70,
    });
    expect(instructionOf(harness)).toBe("noEcgCableDemand");
    expect(labelsOf(harness)).toEqual(PAUSED_LABELS);
    expect(stimNow(harness)).toBe("hidden");
  });

  it("C3-PAC-058 PA33 no answer within 10 s gives the same state; 9.999 s keep the prompt", () => {
    const harness = promptOpen();
    harness.clock.advanceBy(9999);
    expect(pacerOf(harness).therapy).toBe("ecgPrompt");
    harness.clock.advanceBy(1);
    expect(pacerOf(harness).therapy).toBe("ecgPaused");
    expect(instructionOf(harness)).toBe("noEcgCableDemand");
  });

  it("C3-PAC-061 the status line shows No ECG cable (Pacer) as information during the prompt and the ECG-loss stop, and removes it with lead II", () => {
    const harness = promptOpen();
    expect(textKeys(harness)).toContain("noEcgCablePacerAlarm");
    harness.clock.advanceBy(10_000);
    expect(textKeys(harness)).toContain("noEcgCablePacerAlarm");
    changePatient(harness, PACER_PATIENT);
    expect(textKeys(harness)).not.toContain("noEcgCablePacerAlarm");
  });

  it("C3-PAC-061 PA31 the text goes with Yes; the other modes and the inactive pacer never show it", () => {
    const harness = promptOpen();
    click(harness, "soft3");
    expect(textKeys(harness)).not.toContain("noEcgCablePacerAlarm");
    const inactive = pacerModeRig();
    changePatient(inactive, NO_ECG_CABLE);
    expect(textKeys(inactive)).not.toContain("noEcgCablePacerAlarm");
  });
});

describe("lead II comes back", () => {
  it("C3-PAC-057 PA32 C3-PAC-008 EC28 during the prompt the prompt goes and DEMAND continues at once; curve field 1 returns to IIauto although DE stays valid", () => {
    const harness = promptOpen();
    harness.clock.advanceBy(4000);
    const back = harness.clock.now();
    changePatient(harness, PACER_PATIENT);
    expect(pacerOf(harness)).toMatchObject({ therapy: "running", mode: "demand" });
    expect(ecgLabel(harness)).toBe("ii");
    expect(instructionOf(harness)).toBe("pacing");
    expect(pacingPayloads(harness).at(-1)).toMatchObject({ paused: false, mode: "demand" });
    harness.clock.advanceBy(10_000);
    expect(pacerOf(harness).therapy).toBe("running");
    expect(pulseTimes(harness).find((time) => time > back)).toBe(back + 1715);
  });

  it("C3-PAC-059 PA34 in the ECG-loss stop the instruction changes to Pause and the pacing does not resume by itself", () => {
    const harness = promptOpen();
    harness.clock.advanceBy(10_000);
    changePatient(harness, PACER_PATIENT);
    expect(pacerOf(harness).therapy).toBe("paused");
    expect(instructionOf(harness)).toBe("pause");
    expect(labelsOf(harness)).toEqual(PAUSED_LABELS);
    expect(ecgLabel(harness)).toBe("ii");
    const pulses = pulseTimes(harness).length;
    harness.clock.advanceBy(60_000);
    expect(pulseTimes(harness)).toHaveLength(pulses);
  });

  it("C3-PAC-059 C3-PAC-051 C3-PAC-052 OQ-813 PA25 the user resumes with Continue pacing and Yes: the stop counts from the loss of lead II", () => {
    const harness = promptOpen();
    harness.clock.advanceBy(10_000);
    changePatient(harness, PACER_PATIENT);
    click(harness, "soft4");
    click(harness, "soft3");
    expect(pacerOf(harness).therapy).toBe("running");
    expect(logLines(harness).at(-1)).toBe("Pacer pause 0:10");
  });

  it("C3-PAC-060 PA35 OQ-735 Continue pacing? Yes while lead II is still invalid opens the FIX prompt again with a new 10 s, without a new report", () => {
    const harness = promptOpen();
    harness.clock.advanceBy(10_000);
    const reports = pacingPayloads(harness).length;
    click(harness, "soft4");
    click(harness, "soft3");
    expect(pacerOf(harness).therapy).toBe("ecgPrompt");
    expect(pacingPayloads(harness)).toHaveLength(reports);
    harness.clock.advanceBy(9999);
    expect(pacerOf(harness).therapy).toBe("ecgPrompt");
    harness.clock.advanceBy(1);
    expect(pacerOf(harness).therapy).toBe("ecgPaused");
    expect(logLines(harness).filter((line) => line.startsWith("Pacer pause"))).toEqual([]);
  });

  it("C3-PAC-066 PA32 lead II back with the pads off the patient continues as circuit open", () => {
    const harness = promptOpen();
    changePatient(harness, { attachments: { pads: false, ecgLeads: { set: "limb5", off: [] } } });
    expect(pacerOf(harness).therapy).toBe("circuitOpen");
  });
});

describe("DEMAND without a valid lead II at the start", () => {
  it("C3-PAC-062 PA11 OQ-736 raising the intensity above 0 mA makes the pacer active without pulses and opens the FIX prompt; the selection ends", () => {
    const harness = pacerModeRig(NO_ECG_CABLE);
    click(harness, "soft3");
    detents(harness, 1);
    expect(pacerOf(harness)).toMatchObject({
      therapy: "ecgPrompt",
      panel: "basic",
      intensityMa: 10,
    });
    expect(logLines(harness)).toContain("Pacer intensity 10 mA selected");
    expect(pacingPayloads(harness)).toEqual([
      {
        on: true,
        rateBpm: 70,
        currentMa: 10,
        mode: "demand",
        paused: true,
        overdrive: false,
        pauseKind: "stopped",
      },
    ]);
    expect(textKeys(harness)).toContain("noEcgCablePacerAlarm");
    harness.clock.advanceBy(9999);
    expect(pulseTimes(harness)).toEqual([]);
  });

  it("C3-PAC-062 entering the pacer mode and the inactive panel are normal without lead II", () => {
    const harness = pacerModeRig(NO_ECG_CABLE);
    expect(pacerOf(harness)).toMatchObject({ therapy: "inactive", panel: "basic" });
    expect(instructionOf(harness)).toBe("selectIntensityFrequency");
  });
});
