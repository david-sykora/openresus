import { describe, expect, it } from "vitest";

import { hold } from "./harness.test-support.js";
import {
  PADS_OFF,
  changePatient,
  click,
  instructionOf,
  labelsOf,
  logLines,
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

import type { Harness } from "./harness.test-support.js";

const RUNNING_LABELS = ["-", "-", "intens", "mode", "freq", "pause", "off"];
const PAUSED_LABELS = ["-", "-", "-", "continuePacing", "-", "-", "off"];
const YES_NO = ["-", "-", "yes", "-", "no", "-", "-"];

/** A way to open a prompt of the running pacer. */
type Open = (harness: Harness) => void;

const PROMPTS: readonly (readonly [string, Open])[] = [
  [
    "Pause pacing?",
    (harness): void => {
      click(harness, "soft6");
    },
  ],
  [
    "Continue pacing?",
    (harness): void => {
      click(harness, "soft6");
      click(harness, "soft3");
      click(harness, "soft4");
    },
  ],
  [
    "Switch off pacer?",
    (harness): void => {
      click(harness, "soft7");
    },
  ],
];

function paused(): Harness {
  const harness = runningRig();
  click(harness, "soft6");
  click(harness, "soft3");
  return harness;
}

describe("Pause pacing?", () => {
  it("C3-PAC-049 PA21 softkey 6 Pause shows Pause pacing? with Yes at 3 and No at 5, and pacing continues meanwhile", () => {
    const harness = runningRig();
    expect(labelsOf(harness)).toEqual(RUNNING_LABELS);
    click(harness, "soft6");
    expect(pacerOf(harness).prompt).toEqual({ kind: "pause" });
    expect(instructionOf(harness)).toBe("pausePacing");
    expect(labelsOf(harness)).toEqual(YES_NO);
    const pulses = pulseTimes(harness).length;
    harness.clock.advanceBy(5000);
    expect(pulseTimes(harness).length).toBeGreaterThan(pulses);
    expect(pacerOf(harness).therapy).toBe("running");
  });

  it("C3-PAC-050 PA22 C3-PAC-099 Yes stops the pulses completely: STIM goes, the instruction is Pause, the pacer stays active and reports a stopped pause", () => {
    const harness = runningRig();
    harness.clock.advanceBy(3000);
    click(harness, "soft6");
    click(harness, "soft3");
    const pulses = pulseTimes(harness).length;
    expect(pacerOf(harness)).toMatchObject({
      therapy: "paused",
      intensityMa: 10,
      frequency: 70,
      mode: "demand",
    });
    expect(instructionOf(harness)).toBe("pause");
    expect(labelsOf(harness)).toEqual(PAUSED_LABELS);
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

  it("C3-PAC-050 PA23 No returns to the running panel unchanged", () => {
    const harness = runningRig();
    click(harness, "soft6");
    click(harness, "soft5");
    expect(pacerOf(harness)).toMatchObject({
      prompt: undefined,
      therapy: "running",
      panel: "basic",
    });
    expect(instructionOf(harness)).toBe("pacing");
    expect(pacingPayloads(harness)).toHaveLength(1);
  });

  it.each(PROMPTS)(
    "C3-PAC-054 PA23 OQ-731 %s closes after 10 s as No; 9.999 s keep it open",
    (_name, open) => {
      const harness = runningRig();
      open(harness);
      harness.clock.advanceBy(9999);
      expect(pacerOf(harness).prompt).toBeDefined();
      harness.clock.advanceBy(1);
      expect(pacerOf(harness).prompt).toBeUndefined();
      expect(pacerOf(harness).intensityMa).toBe(10);
      expect(pacerOf(harness).therapy).not.toBe("inactive");
    },
  );
});

describe("Continue pacing?", () => {
  it("C3-PAC-051 PA24 softkey 4 Continue pacing shows Continue pacing? with Yes and No; No keeps the paused state", () => {
    const harness = paused();
    click(harness, "soft4");
    expect(instructionOf(harness)).toBe("continuePacing");
    expect(labelsOf(harness)).toEqual(YES_NO);
    click(harness, "soft5");
    expect(pacerOf(harness)).toMatchObject({ therapy: "paused", prompt: undefined });
    expect(labelsOf(harness)).toEqual(PAUSED_LABELS);
  });

  it("C3-PAC-051 PA25 C3-PAC-043 C3-PAC-037 Yes resumes with the kept values: Pacing, the running softkeys, an extra STIM flash and the first pulse two escape intervals later in DEMAND", () => {
    const harness = paused();
    harness.clock.advanceBy(7000);
    click(harness, "soft4");
    click(harness, "soft3");
    const resumed = harness.clock.now();
    expect(pacerOf(harness)).toMatchObject({ therapy: "running", intensityMa: 10, frequency: 70 });
    expect(instructionOf(harness)).toBe("pacing");
    expect(labelsOf(harness)).toEqual(RUNNING_LABELS);
    expect(stimNow(harness)).toBe("on");
    const pulses = pulseTimes(harness).length;
    harness.clock.advanceBy(1714);
    expect(pulseTimes(harness)).toHaveLength(pulses);
    harness.clock.advanceBy(1);
    expect(pulseTimes(harness).at(-1)).toBe(resumed + 1715);
    expect(pacingPayloads(harness).at(-1)).toMatchObject({ paused: false, on: true });
    expect(pacingPayloads(harness).at(-1)).not.toHaveProperty("pauseKind");
  });

  it("C3-PAC-052 C3-PAC-075 OQ-740 PA25 resuming logs Pacer pause with the duration of the stop as m:ss", () => {
    const harness = paused();
    harness.clock.advanceBy(65_000);
    click(harness, "soft4");
    click(harness, "soft3");
    expect(logLines(harness).at(-1)).toBe("Pacer pause 1:05");
    click(harness, "soft6");
    click(harness, "soft3");
    harness.clock.advanceBy(9000);
    click(harness, "soft4");
    click(harness, "soft3");
    expect(logLines(harness).at(-1)).toBe("Pacer pause 0:09");
  });
});

describe("the duration of the stop", () => {
  it("C3-PAC-052 OQ-813 an open circuit alone does not start the stop; a pause given in that state does", () => {
    const harness = runningRig();
    changePatient(harness, PADS_OFF);
    harness.clock.advanceBy(20_000);
    click(harness, "soft6");
    click(harness, "soft3");
    harness.clock.advanceBy(5000);
    click(harness, "soft4");
    click(harness, "soft3");
    expect(logLines(harness).at(-1)).toBe("Pacer pause 0:05");
  });
});

describe("Switch off pacer?", () => {
  it("C3-PAC-053 PA26 softkey 7 Off shows Switch off pacer? with Yes and No in the running and the paused state", () => {
    for (const harness of [runningRig(), paused()]) {
      click(harness, "soft7");
      expect(pacerOf(harness).prompt).toEqual({ kind: "off" });
      expect(instructionOf(harness)).toBe("switchOffPacer");
      expect(labelsOf(harness)).toEqual(YES_NO);
    }
  });

  it("C3-PAC-053 PA23 No keeps everything unchanged", () => {
    const harness = runningRig();
    click(harness, "soft7");
    click(harness, "soft5");
    expect(pacerOf(harness)).toMatchObject({
      prompt: undefined,
      therapy: "running",
      intensityMa: 10,
    });
  });

  it("C3-PAC-053 C3-PAC-086 C3-PAC-075 PA27 Yes resets the pacer to DEMAND, 0 mA and 70/min, shows Pacer off for 3 s, logs it and reports off", () => {
    const harness = runningRig();
    click(harness, "soft5");
    send(harness, { type: "dial.rotate", delta: 1 });
    click(harness, "soft7");
    click(harness, "soft4");
    click(harness, "soft3");
    click(harness, "soft7");
    click(harness, "soft3");
    expect(pacerOf(harness)).toMatchObject({
      therapy: "inactive",
      mode: "demand",
      intensityMa: 0,
      frequency: 70,
      panel: "basic",
      note: true,
    });
    expect(instructionOf(harness)).toBe("pacerOff");
    expect(labelsOf(harness)).toEqual(["-", "-", "intens", "mode", "freq", "-", "-"]);
    expect(logLines(harness).at(-1)).toBe("Pacer off");
    expect(pacingPayloads(harness).at(-1)).toEqual({
      on: false,
      rateBpm: 70,
      currentMa: 0,
      mode: "demand",
      paused: false,
      overdrive: false,
    });
    harness.clock.advanceBy(2999);
    expect(instructionOf(harness)).toBe("pacerOff");
    harness.clock.advanceBy(1);
    expect(instructionOf(harness)).toBe("selectIntensityFrequency");
    expect(pacerOf(harness).note).toBe(false);
  });

  it("C3-PAC-053 PA27 Yes from the paused state resets too, with the stop action once", () => {
    const harness = paused();
    click(harness, "soft7");
    click(harness, "soft3");
    expect(pacerOf(harness)).toMatchObject({ therapy: "inactive", intensityMa: 0 });
    expect(pacingPayloads(harness).filter((payload) => !payload.on)).toHaveLength(1);
    harness.clock.advanceBy(60_000);
    expect(pacingPayloads(harness).filter((payload) => !payload.on)).toHaveLength(1);
  });

  it("C3-PAC-086 the note Pacer off ends at once when the pacer is started again", () => {
    const harness = runningRig();
    click(harness, "soft7");
    click(harness, "soft3");
    harness.clock.advanceBy(1000);
    setIntensity(harness, 10);
    expect(pacerOf(harness).therapy).toBe("running");
    harness.clock.advanceBy(2000);
    expect(instructionOf(harness)).toBe("pacing");
  });
});

describe("the other keys during a prompt", () => {
  it.each(["back", "home", "shock"] as const)(
    "C3-PAC-095 PA52 %s closes Pause pacing? as No and does nothing more",
    (key) => {
      const harness = runningRig();
      click(harness, "soft6");
      click(harness, key);
      expect(pacerOf(harness)).toMatchObject({ prompt: undefined, therapy: "running" });
      expect(snapshotOf(harness).context.mode).toBe("pacer");
      expect(pacerOf(harness).panel).toBe("basic");
    },
  );

  it("C3-PAC-095 PA52 the jog dial closes the prompt as No and does not highlight a field", () => {
    const harness = runningRig();
    click(harness, "soft6");
    send(harness, { type: "dial.rotate", delta: 1 });
    expect(pacerOf(harness).prompt).toBeUndefined();
    expect(snapshotOf(harness).context.ui.highlight).toBeUndefined();
    click(harness, "soft7");
    send(harness, { type: "dial.press" });
    expect(pacerOf(harness).prompt).toBeUndefined();
  });

  it("C3-PAC-095 PA52 the Monitor key closes the prompt as No and then leaves to monitoring mode; pacing goes on", () => {
    const harness = runningRig();
    click(harness, "soft6");
    click(harness, "monitor");
    expect(snapshotOf(harness).context.mode).toBe("monitoring");
    expect(pacerOf(harness)).toMatchObject({
      prompt: undefined,
      therapy: "running",
      panel: "hidden",
    });
  });

  it("C3-PAC-095 PA52 C3-PWR-029 the On/Off key closes the prompt as No and opens the power prompt of the active pacer", () => {
    const harness = runningRig();
    click(harness, "soft7");
    hold(harness, "on", 100);
    expect(pacerOf(harness).prompt).toBeUndefined();
    expect(snapshotOf(harness).matches({ on: { prompt: { offPrompt: "pacer" } } })).toBe(true);
    expect(textKeys(harness)).toContain("switchOffPacerPowerOff");
  });

  it("C3-PAC-095 C3-PAC-094 the empty softkeys and the keys without a function have no effect during a prompt", () => {
    const harness = runningRig();
    click(harness, "soft6");
    for (const key of [
      "soft1",
      "soft2",
      "soft4",
      "soft6",
      "soft7",
      "alarm",
      "event",
      "browser",
    ] as const) {
      click(harness, key);
    }
    expect(pacerOf(harness).prompt).toEqual({ kind: "pause" });
    expect(pacerOf(harness).therapy).toBe("running");
  });
});
