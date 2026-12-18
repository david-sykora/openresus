import { describe, expect, it } from "vitest";

import { forgetEffects, inAed, logTexts, messagesOf } from "./aed-rig.test-support.js";
import { send, snapshotOf } from "./harness.test-support.js";
import { deriveLeds, ledOf } from "./leds.js";
import { inMetronome } from "./metronome-rig.test-support.js";
import { chargeUp, inManual, manualMachine, tap } from "./therapy-rig.test-support.js";

import type { Harness } from "./harness.test-support.js";

function channel1Of(harness: Harness): string | undefined {
  return snapshotOf(harness).context.monitoring.ecg.timeline.at(-1)?.source;
}

describe("ANALYZE in the Manual mode", () => {
  it("TH014 L15-AED-001 ANALYZE in Manual starts the analysis with channel 1 on Paddles for 3 s", () => {
    const harness = manualMachine();
    expect(channel1Of(harness)).toBe("II");
    forgetEffects(harness);
    tap(harness, "analyze");
    expect(inAed(harness, "analyzing")).toBe(true);
    expect(snapshotOf(harness).context.mode).toBe("aed");
    expect(channel1Of(harness)).toBe("paddles");
    expect(messagesOf(harness)).toContain("switchingToPaddles");
    expect(harness.voices).toEqual(["voice-analyzing"]);
    harness.clock.advanceBy(3000);
    expect(messagesOf(harness)).not.toContain("switchingToPaddles");
  });

  it("TH013 L15-AED-001 ANALYZE in Manual with the pads off shows Connect electrodes", () => {
    const harness = manualMachine({ attachments: { pads: false } });
    tap(harness, "analyze");
    expect(inAed(harness, "connectElectrodes")).toBe(true);
  });

  it("TH012 L15-AED-001 ANALYZE in Manual with a faulty cable shows Connect cable", () => {
    const harness = manualMachine();
    send(harness, { type: "server.cableFault" });
    tap(harness, "analyze");
    expect(inAed(harness, "connectCable")).toBe(true);
  });

  it("TH014 L15-AED-001 a Manual charge is removed without Disarming... or an event", () => {
    const harness = manualMachine();
    chargeUp(harness);
    expect(inManual(harness, "charged")).toBe(true);
    forgetEffects(harness);
    tap(harness, "analyze");
    expect(inAed(harness, "analyzing")).toBe(true);
    expect(messagesOf(harness)).not.toContain("disarming");
    expect(logTexts(harness)).not.toContain("Charge removed");
    expect(harness.stoppedTones).toContain("tone-charged");
    expect(snapshotOf(harness).context.therapy.chargedAtMs).toBeUndefined();
    expect(ledOf(deriveLeds(snapshotOf(harness), harness.clock.now()), "shock").lit).toBe(false);
  });

  it("TH014 L15-AED-001 a Manual charge that is still running stops with its tone", () => {
    const harness = manualMachine();
    tap(harness, "charge");
    harness.clock.advanceBy(2000);
    forgetEffects(harness);
    tap(harness, "analyze");
    expect(inAed(harness, "analyzing")).toBe(true);
    expect(harness.stoppedTones).toContain("tone-charging");
    harness.clock.advanceBy(10_000);
    expect(harness.tones).not.toContain("tone-charged");
  });

  it("TH014 L15-AED-001 the metronome of Manual stops (OQ-198)", () => {
    const harness = manualMachine();
    tap(harness, "cpr");
    expect(inMetronome(harness, "off")).toBe(false);
    tap(harness, "analyze");
    expect(inMetronome(harness, "off")).toBe(true);
  });

  it("TH014 L15-AED-001 ANALYZE does nothing during the 0.3 s of the discharge", () => {
    const harness = manualMachine();
    chargeUp(harness);
    tap(harness, "shock");
    expect(inManual(harness, "discharge")).toBe(true);
    tap(harness, "analyze");
    expect(inManual(harness, "discharge")).toBe(true);
  });
});
