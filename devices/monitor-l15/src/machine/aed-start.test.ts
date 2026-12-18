import { describe, expect, it } from "vitest";

import {
  advisoryMachine,
  aedMachine,
  aedMachineWithFaultyCable,
  forgetEffects,
  inAed,
  logTexts,
  messagesOf,
  padsOff,
  padsOn,
  voicesOf,
} from "./aed-rig.test-support.js";
import { send, snapshotOf } from "./harness.test-support.js";
import { tap } from "./therapy-rig.test-support.js";

import type { Harness } from "./harness.test-support.js";

/** The source channel 1 draws now. */
function channel1Of(harness: Harness): string | undefined {
  return snapshotOf(harness).context.monitoring.ecg.timeline.at(-1)?.source;
}

describe("the start of the AED protocol", () => {
  it("TH002 L15-AED-011 start.aed with a faulty cable shows Connect cable and says nothing", () => {
    const harness = aedMachineWithFaultyCable();
    expect(inAed(harness, "connectCable")).toBe(true);
    expect(snapshotOf(harness).context.mode).toBe("aed");
    expect(harness.voices).toEqual([]);
    expect(harness.tones.filter((tone) => tone !== "tone-power-on")).toEqual([]);
  });

  it("TH003 L15-AED-010 start.aed with the pads off shows Connect electrodes with voice and event", () => {
    const harness = aedMachine({ attachments: { pads: false } });
    expect(inAed(harness, "connectElectrodes")).toBe(true);
    expect(harness.voices).toEqual(["voice-connect-electrodes"]);
    expect(logTexts(harness)).toContain("Connect electrodes");
  });

  it("TH004 L15-AED-012 start.aed with cable and pads shows Push ANALYZE with its voice", () => {
    const harness = aedMachine();
    expect(inAed(harness, "pushAnalyze")).toBe(true);
    expect(snapshotOf(harness).context.mode).toBe("aed");
    expect(harness.voices).toEqual(["voice-push-analyze"]);
  });

  it("TH006 L15-AED-070 start.advisory shows Advisory Mode-Monitoring", () => {
    const harness = advisoryMachine();
    expect(snapshotOf(harness).matches({ on: { therapy: { advisory: "monitoring" } } })).toBe(true);
    expect(snapshotOf(harness).context.mode).toBe("advisory");
    expect(messagesOf(harness)).toContain("advisoryMonitoring");
    expect(harness.voices).toEqual([]);
  });
});

describe("the prompts of the AED protocol", () => {
  it("TH020 L15-AED-011 the cable is back with the pads off: Connect electrodes", () => {
    const harness = aedMachineWithFaultyCable({ attachments: { pads: false } });
    send(harness, { type: "server.cableOk" });
    expect(inAed(harness, "connectElectrodes")).toBe(true);
  });

  it("TH021 L15-AED-011 the cable is back with the pads on: Push ANALYZE", () => {
    const harness = aedMachineWithFaultyCable();
    send(harness, { type: "server.cableOk" });
    expect(inAed(harness, "pushAnalyze")).toBe(true);
    expect(harness.voices).toEqual(["voice-push-analyze"]);
  });

  it("TH022 L15-AED-010 the pads go on: Push ANALYZE", () => {
    const harness = aedMachine({ attachments: { pads: false } });
    forgetEffects(harness);
    padsOn(harness);
    expect(inAed(harness, "pushAnalyze")).toBe(true);
    expect(harness.voices).toEqual(["voice-push-analyze"]);
  });

  it("TH023 L15-AED-010 Connect electrodes repeats its voice every 15 s (Timings)", () => {
    const harness = aedMachine({ attachments: { pads: false } });
    harness.clock.advanceBy(14_999);
    expect(voicesOf(harness, "voice-connect-electrodes")).toHaveLength(1);
    harness.clock.advanceBy(1);
    expect(voicesOf(harness, "voice-connect-electrodes")).toHaveLength(2);
    harness.clock.advanceBy(15_000);
    expect(voicesOf(harness, "voice-connect-electrodes")).toHaveLength(3);
  });

  it("TH023 L15-AED-010 the repetition stops when the pads go on", () => {
    const harness = aedMachine({ attachments: { pads: false } });
    padsOn(harness);
    forgetEffects(harness);
    harness.clock.advanceBy(60_000 - 1);
    expect(voicesOf(harness, "voice-connect-electrodes")).toEqual([]);
  });

  it("TH024 L15-AED-012 Push ANALYZE repeats its voice every 20 s (Timings)", () => {
    const harness = aedMachine();
    harness.clock.advanceBy(19_999);
    expect(voicesOf(harness, "voice-push-analyze")).toHaveLength(1);
    harness.clock.advanceBy(1);
    expect(voicesOf(harness, "voice-push-analyze")).toHaveLength(2);
    harness.clock.advanceBy(20_000);
    expect(voicesOf(harness, "voice-push-analyze")).toHaveLength(3);
  });

  it("TH025 L15-AED-012 the pads come off at Push ANALYZE: Connect electrodes, no more Push ANALYZE", () => {
    const harness = aedMachine();
    forgetEffects(harness);
    padsOff(harness);
    expect(inAed(harness, "connectElectrodes")).toBe(true);
    expect(harness.voices).toEqual(["voice-connect-electrodes"]);
    forgetEffects(harness);
    harness.clock.advanceBy(15_000);
    expect(harness.voices).toEqual(["voice-connect-electrodes"]);
  });

  it("TH027 L15-AED-011 the cable is lost at Push ANALYZE: Connect cable and no repetition", () => {
    const harness = aedMachine();
    forgetEffects(harness);
    send(harness, { type: "server.cableFault" });
    expect(inAed(harness, "connectCable")).toBe(true);
    harness.clock.advanceBy(60_000);
    expect(harness.voices).toEqual([]);
  });

  it("TH027 L15-AED-011 the cable is lost at Connect electrodes: Connect cable", () => {
    const harness = aedMachine({ attachments: { pads: false } });
    send(harness, { type: "server.cableFault" });
    expect(inAed(harness, "connectCable")).toBe(true);
    harness.clock.advanceBy(60_000);
    expect(voicesOf(harness, "voice-connect-electrodes")).toHaveLength(1);
  });

  it("L15-AED-011 Connect cable ignores the loss of the pads and the cable that is already lost", () => {
    const harness = aedMachineWithFaultyCable();
    send(harness, { type: "server.cableFault" });
    padsOff(harness);
    expect(inAed(harness, "connectCable")).toBe(true);
    send(harness, { type: "server.cableOk" });
    expect(inAed(harness, "connectElectrodes")).toBe(true);
  });
});

describe("the controls that have no function in the AED protocol", () => {
  it("TH115 L15-AED-002 SYNC has no effect in the AED protocol", () => {
    const harness = aedMachine();
    forgetEffects(harness);
    tap(harness, "sync");
    expect(inAed(harness, "pushAnalyze")).toBe(true);
    expect(harness.tones).toEqual([]);
    expect(harness.voices).toEqual([]);
  });

  it("TH115 L15-AED-076 SYNC has no effect in advisory monitoring", () => {
    const harness = advisoryMachine();
    tap(harness, "sync");
    expect(snapshotOf(harness).matches({ on: { therapy: { advisory: "monitoring" } } })).toBe(true);
    expect(messagesOf(harness)).not.toContain("syncMode");
  });

  it("L15-AED-002 LEAD does not switch the lead of channel 1 in the AED protocol", () => {
    const harness = aedMachine();
    expect(channel1Of(harness)).toBe("paddles");
    tap(harness, "lead");
    expect(channel1Of(harness)).toBe("paddles");
    expect(snapshotOf(harness).context.menu).toBeUndefined();
  });

  it("L15-AED-002 OPTIONS and 12-LEAD have no effect in the AED protocol", () => {
    const harness = aedMachine();
    forgetEffects(harness);
    tap(harness, "options");
    tap(harness, "twelveLead");
    expect(snapshotOf(harness).context.menu).toBeUndefined();
    expect(inAed(harness, "pushAnalyze")).toBe(true);
    expect(harness.voices).toEqual([]);
    expect(harness.tones).toEqual([]);
  });

  it("L15-AED-027 HOME SCREEN does not close the AED panel", () => {
    const harness = aedMachine();
    tap(harness, "home");
    expect(inAed(harness, "pushAnalyze")).toBe(true);
    expect(snapshotOf(harness).context.mode).toBe("aed");
  });
});
