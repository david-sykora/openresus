import { describe, expect, it } from "vitest";

import { TOCK_MS } from "./constants.js";
import { send, snapshotOf } from "./harness.test-support.js";
import { deriveLeds, ledOf } from "./leds.js";
import { runningMetronome, selectRow } from "./metronome-rig.test-support.js";
import { manualMachine, tap } from "./therapy-rig.test-support.js";

import type { Harness } from "./harness.test-support.js";

function cprLed(harness: Harness): ReturnType<typeof ledOf> {
  return ledOf(deriveLeds(snapshotOf(harness), harness.clock.now()), "cpr");
}

describe("CPR LED", () => {
  it("L15-CPR-012 is off while the metronome is off", () => {
    expect(cprLed(manualMachine()).lit).toBe(false);
  });

  it("L15-CPR-012 L15-CTL-083 lights steadily from the key press while the metronome runs", () => {
    const harness = manualMachine();
    tap(harness, "cpr");
    expect(cprLed(harness)).toEqual({ lit: true, flash: undefined });
    harness.clock.advanceBy(TOCK_MS * 7);
    expect(cprLed(harness)).toEqual({ lit: true, flash: undefined });
  });

  it("L15-CPR-012 stays lit during the pause for the ventilations", () => {
    const harness = runningMetronome();
    harness.clock.advanceBy(30 * TOCK_MS + 1000);
    expect(cprLed(harness).lit).toBe(true);
  });

  it("L15-CPR-012 goes off when the metronome stops from the menu", () => {
    const harness = runningMetronome();
    selectRow(harness, 2);
    expect(cprLed(harness).lit).toBe(false);
  });

  it("L15-CPR-012 ME09 is off while the metronome is silenced and lit again on resume", () => {
    const harness = runningMetronome();
    send(harness, { type: "metronome.silenceToggle" });
    expect(cprLed(harness).lit).toBe(false);
    send(harness, { type: "metronome.silenceToggle" });
    expect(cprLed(harness).lit).toBe(true);
  });

  it("L15-CPR-012 ME07 goes off with a metronome.stop", () => {
    const harness = runningMetronome();
    send(harness, { type: "metronome.stop" });
    expect(cprLed(harness).lit).toBe(false);
  });
});
