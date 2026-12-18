import { describe, expect, it } from "vitest";

import {
  PACER_PATIENT,
  PADS_OFF,
  changePatient,
  click,
  detents,
  instructionOf,
  labelsOf,
  logLines,
  pacerModeRig,
  pacerOf,
  pacingPayloads,
  pulseTimes,
  runningRig,
  send,
  setIntensity,
  snapshotOf,
  stimNow,
  textKeys,
} from "./pacer-rig.test-support.js";

const RUNNING_LABELS = ["-", "-", "intens", "mode", "freq", "pause", "off"];

describe("pads off the patient", () => {
  it("C3-PAC-066 PA42 C3-PAC-099 the pulses stop, STIM goes and the instruction reads Circuit open - Check pacer electrodes; the running softkeys stay and the values are kept", () => {
    const harness = runningRig();
    harness.clock.advanceBy(3000);
    changePatient(harness, PADS_OFF);
    const pulses = pulseTimes(harness).length;
    expect(pacerOf(harness)).toMatchObject({
      therapy: "circuitOpen",
      intensityMa: 10,
      frequency: 70,
      mode: "demand",
    });
    expect(instructionOf(harness)).toBe("circuitOpen");
    expect(labelsOf(harness)).toEqual(RUNNING_LABELS);
    expect(stimNow(harness)).toBe("hidden");
    harness.clock.advanceBy(30_000);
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

  it("C3-PAC-089 OQ-739 the status line shows Pacer circuit open as information while the circuit is open and removes it with the pads", () => {
    const harness = runningRig();
    changePatient(harness, PADS_OFF);
    expect(textKeys(harness)).toContain("pacerCircuitOpenAlarm");
    changePatient(harness, PACER_PATIENT);
    expect(textKeys(harness)).not.toContain("pacerCircuitOpenAlarm");
  });

  it("C3-PAC-066 PA43 C3-PAC-037 pads back on the patient resume the pacing by themselves: Pacing, and the first pulse two escape intervals later in DEMAND", () => {
    const harness = runningRig();
    changePatient(harness, PADS_OFF);
    harness.clock.advanceBy(7000);
    changePatient(harness, PACER_PATIENT);
    const back = harness.clock.now();
    expect(pacerOf(harness).therapy).toBe("running");
    expect(instructionOf(harness)).toBe("pacing");
    expect(pacingPayloads(harness).at(-1)).toMatchObject({ paused: false, on: true });
    harness.clock.advanceBy(1714);
    expect(pulseTimes(harness).filter((time) => time > back)).toEqual([]);
    harness.clock.advanceBy(1);
    expect(pulseTimes(harness).at(-1)).toBe(back + 1715);
  });

  it("C3-PAC-066 PA10 the intensity raised above 0 mA with the pads off the patient opens the circuit at once", () => {
    const harness = pacerModeRig(PADS_OFF);
    setIntensity(harness, 10);
    expect(pacerOf(harness).therapy).toBe("circuitOpen");
    expect(textKeys(harness)).toContain("pacerCircuitOpenAlarm");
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
    harness.clock.advanceBy(10_000);
    expect(pulseTimes(harness)).toEqual([]);
  });

  it("C3-PAC-066 during a field selection the selection text stays until it ends, then the circuit text shows", () => {
    const harness = runningRig();
    click(harness, "soft5");
    changePatient(harness, PADS_OFF);
    expect(instructionOf(harness)).toBe("selectFrequency");
    click(harness, "soft7");
    expect(instructionOf(harness)).toBe("circuitOpen");
  });

  it("C3-PAC-066 PA21 PA22 a pause in the circuit-open state stops the pacer for good: pads back on do not resume it", () => {
    const harness = runningRig();
    changePatient(harness, PADS_OFF);
    click(harness, "soft6");
    click(harness, "soft3");
    expect(pacerOf(harness).therapy).toBe("paused");
    expect(textKeys(harness)).not.toContain("pacerCircuitOpenAlarm");
    changePatient(harness, PACER_PATIENT);
    expect(pacerOf(harness).therapy).toBe("paused");
  });

  it("C3-PAC-066 PA25 Continue pacing? Yes with the pads off the patient resumes into the circuit-open state", () => {
    const harness = runningRig();
    click(harness, "soft6");
    click(harness, "soft3");
    changePatient(harness, PADS_OFF);
    expect(pacerOf(harness).therapy).toBe("paused");
    click(harness, "soft4");
    click(harness, "soft3");
    expect(pacerOf(harness).therapy).toBe("circuitOpen");
  });

  it("C3-PAC-024 PA15 the intensity lowered to 0 mA in the circuit-open state makes the pacer inactive and removes the text", () => {
    const harness = runningRig();
    changePatient(harness, PADS_OFF);
    click(harness, "soft3");
    detents(harness, -1);
    expect(pacerOf(harness).therapy).toBe("inactive");
    expect(textKeys(harness)).not.toContain("pacerCircuitOpenAlarm");
  });

  it("C3-PAC-053 PA27 Off in the circuit-open state resets the pacer", () => {
    const harness = runningRig();
    changePatient(harness, PADS_OFF);
    click(harness, "soft7");
    click(harness, "soft3");
    expect(pacerOf(harness)).toMatchObject({ therapy: "inactive", intensityMa: 0 });
    expect(textKeys(harness)).not.toContain("pacerCircuitOpenAlarm");
  });

  it("C3-PAC-089 the inactive pacer shows no circuit text with the pads off", () => {
    const harness = pacerModeRig(PADS_OFF);
    expect(textKeys(harness)).not.toContain("pacerCircuitOpenAlarm");
  });
});

describe("pads unplugged from the device", () => {
  it("C3-PAC-065 PA44 C3-PAC-086 the active pacer switches off as after Off Yes: reset, Pacer off for 3 s and in the log, then Connect pacer cable", () => {
    const harness = runningRig();
    send(harness, { type: "patient.cableOff" });
    expect(pacerOf(harness)).toMatchObject({
      therapy: "inactive",
      mode: "demand",
      intensityMa: 0,
      frequency: 70,
      note: true,
    });
    expect(instructionOf(harness)).toBe("pacerOff");
    expect(logLines(harness).at(-1)).toBe("Pacer off");
    expect(pacingPayloads(harness).at(-1)).toEqual({
      on: false,
      rateBpm: 70,
      currentMa: 0,
      mode: "demand",
      paused: false,
      overdrive: false,
    });
    harness.clock.advanceBy(3000);
    expect(instructionOf(harness)).toBe("connectPacerCable");
  });

  it("C3-PAC-065 PA44 an open pacer prompt and a selection close with the switch-off", () => {
    const harness = runningRig();
    click(harness, "soft6");
    send(harness, { type: "patient.cableOff" });
    expect(pacerOf(harness)).toMatchObject({ prompt: undefined, therapy: "inactive" });
    const selecting = runningRig();
    click(selecting, "soft3");
    send(selecting, { type: "patient.cableOff" });
    expect(pacerOf(selecting)).toMatchObject({ panel: "basic", intensityMa: 0 });
    expect(logLines(selecting)).not.toContain("Pacer intensity 0 mA selected");
  });

  it("C3-PAC-065 PA44 in monitoring mode the switch-off shows Pacer off in the message line for 3 s", () => {
    const harness = runningRig();
    click(harness, "monitor");
    send(harness, { type: "patient.cableOff" });
    expect(snapshotOf(harness).context.messages.line.map((item) => item.key)).toEqual(["pacerOff"]);
    harness.clock.advanceBy(2999);
    expect(snapshotOf(harness).context.messages.line.map((item) => item.key)).toEqual(["pacerOff"]);
    harness.clock.advanceBy(1);
    expect(snapshotOf(harness).context.messages.line).toEqual([]);
  });

  it("C3-PAC-065 PA44 the pacer stopped by a loss of the ECG, a pause or the circuit switches off too", () => {
    const paused = runningRig();
    click(paused, "soft6");
    click(paused, "soft3");
    send(paused, { type: "patient.cableOff" });
    expect(pacerOf(paused).therapy).toBe("inactive");
    const open = runningRig();
    changePatient(open, PADS_OFF);
    send(open, { type: "patient.cableOff" });
    expect(pacerOf(open).therapy).toBe("inactive");
    expect(textKeys(open)).not.toContain("pacerCircuitOpenAlarm");
  });

  it("C3-PAC-065 C3-PAC-063 the pads plugged in again do not start the pacer; the intensity is raised again", () => {
    const harness = runningRig();
    send(harness, { type: "patient.cableOff" });
    send(harness, { type: "patient.cableOn" });
    expect(pacerOf(harness).therapy).toBe("inactive");
    harness.clock.advanceBy(4000);
    expect(instructionOf(harness)).toBe("selectIntensityFrequency");
    setIntensity(harness, 10);
    expect(pacerOf(harness).therapy).toBe("running");
  });

  it("C3-PAC-103 C3-PAC-063 the facts the pacer reads: the attachments pads and 4-pole cable and the cable condition, no pacer fault", () => {
    const harness = runningRig();
    expect(snapshotOf(harness).context.patient?.attachments.pads).toBe(true);
    expect(snapshotOf(harness).context.therapyCableConnected).toBe(true);
    harness.clock.advanceBy(120_000);
    expect(pacerOf(harness).therapy).toBe("running");
    expect(textKeys(harness)).not.toContain("pacerCircuitOpenAlarm");
  });
});
