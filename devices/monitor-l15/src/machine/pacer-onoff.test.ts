import { describe, expect, it } from "vitest";

import { ASYSTOLE_RHYTHM } from "../screen/patient.test-support.js";
import { forgetEffects, inAed, logTexts, messagesOf, padsOff } from "./aed-rig.test-support.js";
import { holdOnToPowerOff, send, snapshotOf } from "./harness.test-support.js";
import { deriveLeds, ledOf } from "./leds.js";
import {
  inView,
  pacerIsOn,
  pacerMachine,
  pacerOf,
  pacingNow,
  pacingProfile,
  pacingReports,
  pulseTimes,
} from "./pacer-rig.test-support.js";
import { inManual, tap } from "./therapy-rig.test-support.js";

import type { Harness } from "./harness.test-support.js";

function pacerLedLit(harness: Harness): boolean {
  return ledOf(deriveLeds(snapshotOf(harness), harness.clock.now()), "pacer").lit;
}

describe("PC01 PACER turns the pacer on", () => {
  it("PC01 L15-PAC-010 L15-CTL-020 PACER with cable and pads turns pacing on: the LED is lit and the dialog opens on Rate", () => {
    const harness = pacerMachine();
    expect(pacerLedLit(harness)).toBe(false);
    tap(harness, "pacer");
    expect(pacerIsOn(harness)).toBe(true);
    expect(inView(harness, "dialog")).toBe(true);
    expect(pacerOf(harness).dialogLabel).toBe("rate");
    expect(pacerLedLit(harness)).toBe(true);
  });

  it("PC01 L15-PAC-001 L15-SET-060 L15-SET-061 starts at the setup values: 60 PPM and 0 mA by default", () => {
    const harness = pacingNow();
    expect(pacerOf(harness)).toMatchObject({ rateBpm: 60, currentMa: 0, modeSetting: "demand" });
  });

  it("PC01 L15-PAC-003 L15-SET-060 L15-SET-061 L15-SET-062 starts at the rate, current and mode of the setup profile", () => {
    const harness = pacingNow(
      {},
      { setup: pacingProfile({ ratePpm: 90, currentMa: 50, mode: "nonDemand" }) },
    );
    expect(pacerOf(harness)).toMatchObject({
      rateBpm: 90,
      currentMa: 50,
      modeSetting: "nonDemand",
    });
    expect(pacingReports(harness)).toEqual([
      expect.objectContaining({ on: true, rateBpm: 90, currentMa: 50, mode: "nonDemand" }),
    ]);
  });

  it("PC01 L15-PAC-016 sends pacingChanged with the set values and paused false when the pacer turns on", () => {
    const harness = pacingNow();
    expect(pacingReports(harness)).toEqual([
      {
        type: "pacingChanged",
        on: true,
        rateBpm: 60,
        currentMa: 0,
        mode: "demand",
        paused: false,
        at: 11_000,
      },
    ]);
  });

  it("PC01 L15-PAC-025 OQ-335 logs Pacing Started when the pacer turns on with a current above 0 and nothing at 0 mA", () => {
    expect(logTexts(pacingNow({}, { setup: pacingProfile({ currentMa: 40 }) }))).toEqual([
      "Pacing Started",
    ]);
    expect(logTexts(pacingNow())).toEqual([]);
  });

  it("PC01 L15-PAC-010 delivers no pulse at 0 mA", () => {
    const harness = pacingNow({ rhythm: ASYSTOLE_RHYTHM });
    harness.clock.advanceBy(10_000);
    expect(pulseTimes(harness)).toEqual([]);
    expect(pacerLedLit(harness)).toBe(true);
  });

  it("PC01 PACER closes the energy dialog and the CPR menu", () => {
    const energy = pacerMachine();
    tap(energy, "energyUp");
    expect(inManual(energy, "energySelect")).toBe(true);
    tap(energy, "pacer");
    expect(inManual(energy, "idle")).toBe(true);
    expect(pacerIsOn(energy)).toBe(true);
    const menu = pacerMachine();
    tap(menu, "cpr");
    menuIs(menu, "cpr");
    tap(menu, "pacer");
    expect(snapshotOf(menu).context.menu).toBeUndefined();
    expect(pacerIsOn(menu)).toBe(true);
  });

  it("PC01 TH070 PACER in the discharge display does nothing", () => {
    const harness = pacerMachine();
    tap(harness, "charge");
    harness.clock.advanceBy(5700);
    send(harness, { type: "press.shock" });
    send(harness, { type: "release.shock" });
    expect(inManual(harness, "discharge")).toBe(true);
    tap(harness, "pacer");
    expect(pacerIsOn(harness)).toBe(false);
  });

  it("PC01 L15-AED-060 P04 PACER in the AED mode does not turn pacing on", () => {
    const harness = pacerMachine();
    tap(harness, "analyze");
    expect(inAed(harness, "analyzing")).toBe(true);
    tap(harness, "pacer");
    expect(pacerIsOn(harness)).toBe(false);
  });

  it("PC01 L15-PAC-001 starts with a fresh pacer after a stop: the values of the last session do not carry over", () => {
    const harness = pacingNow();
    tap(harness, "rateUp");
    tap(harness, "pacer");
    tap(harness, "pacer");
    expect(pacerOf(harness).rateBpm).toBe(60);
  });
});

function menuIs(harness: Harness, id: string): void {
  expect(snapshotOf(harness).context.menu?.id).toBe(id);
}

describe("PC18 PACER again turns the pacer off", () => {
  it("PC18 L15-PAC-019 L15-CTL-020 OQ-151 PACER while on turns it off: the LED is dark, no message stays", () => {
    const harness = pacingNow();
    forgetEffects(harness);
    tap(harness, "pacer");
    expect(pacerIsOn(harness)).toBe(false);
    expect(pacerLedLit(harness)).toBe(false);
    expect(messagesOf(harness)).toEqual([]);
  });

  it("PC18 L15-PAC-016 L15-PAC-019 L15-PAC-025 sends pacingChanged on false with the last values and logs Pacing Stopped", () => {
    const harness = pacingNow();
    tap(harness, "rateUp");
    tap(harness, "pacer");
    expect(pacingReports(harness).at(-1)).toMatchObject({
      on: false,
      rateBpm: 70,
      currentMa: 0,
      paused: false,
    });
    expect(logTexts(harness)).toContain("Pacing Stopped");
  });

  it("PC18 L15-PAC-019 stops the pulses at once", () => {
    const harness = pacingNow(
      { rhythm: ASYSTOLE_RHYTHM },
      { setup: pacingProfile({ currentMa: 50 }) },
    );
    harness.clock.advanceBy(2500);
    const before = pulseTimes(harness).length;
    tap(harness, "pacer");
    harness.clock.advanceBy(10_000);
    expect(pulseTimes(harness)).toHaveLength(before);
    expect(harness.clock.pendingTimerCount()).toBeLessThan(10);
  });

  it("OQ-073 L15-PAC-019 reducing the current to 0 does not turn the pacer off", () => {
    const harness = pacingNow({}, { setup: pacingProfile({ currentMa: 20 }) });
    tap(harness, "currentUp");
    tap(harness, "currentDown");
    tap(harness, "currentDown");
    tap(harness, "currentDown");
    expect(pacerOf(harness).currentMa).toBe(0);
    expect(pacerIsOn(harness)).toBe(true);
    expect(pacerLedLit(harness)).toBe(true);
  });

  it("PC18 OQ-151 removes the Pacing Stopped message of the pads-off case", () => {
    const harness = pacingNow({ rhythm: ASYSTOLE_RHYTHM });
    padsOff(harness, { rhythm: ASYSTOLE_RHYTHM });
    expect(messagesOf(harness)).toContain("pacingStopped");
    tap(harness, "pacer");
    expect(messagesOf(harness)).not.toContain("pacingStopped");
  });
});

describe("PC19 CHARGE while pacing", () => {
  it("PC19 L15-PAC-022 L15-MAN-016 CHARGE stops pacing at the press, Pacing Stopped shows and the charge starts", () => {
    const harness = pacingNow();
    forgetEffects(harness);
    tap(harness, "charge");
    expect(pacerIsOn(harness)).toBe(false);
    expect(pacerLedLit(harness)).toBe(false);
    expect(inManual(harness, "charging")).toBe(true);
    expect(messagesOf(harness)).toContain("pacingStopped");
    expect(logTexts(harness)).toContain("Pacing Stopped");
    expect(pacingReports(harness).at(-1)).toMatchObject({ on: false });
  });

  it("PC19 OQ-339 Pacing Stopped after CHARGE stays 6 s", () => {
    const harness = pacingNow();
    tap(harness, "charge");
    harness.clock.advanceBy(5999);
    expect(messagesOf(harness)).toContain("pacingStopped");
    harness.clock.advanceBy(1);
    expect(messagesOf(harness)).not.toContain("pacingStopped");
  });

  it("PC19 L15-PAC-022 OQ-159 pacing is stopped also when the charge is refused (pads off)", () => {
    const harness = pacingNow();
    padsOff(harness);
    tap(harness, "charge");
    expect(pacerIsOn(harness)).toBe(false);
    expect(inManual(harness, "connectElectrodes")).toBe(true);
    expect(messagesOf(harness)).toContain("pacingStopped");
  });

  it("PC19 L15-PAC-022 OQ-159 pacing is stopped also when the charge is refused (cable fault)", () => {
    const harness = pacingNow();
    send(harness, { type: "server.cableFault" });
    tap(harness, "charge");
    expect(pacerIsOn(harness)).toBe(false);
    expect(inManual(harness, "connectCable")).toBe(true);
  });

  it("PC04 TH084 L15-PAC-022 L15-MAN-016 PACER while charged starts pacing at the press and the charge is disarmed in parallel", () => {
    const harness = pacerMachine();
    tap(harness, "charge");
    harness.clock.advanceBy(5700);
    expect(inManual(harness, "charged")).toBe(true);
    tap(harness, "pacer");
    expect(pacerIsOn(harness)).toBe(true);
    expect(inView(harness, "dialog")).toBe(true);
    expect(inManual(harness, "disarming")).toBe(true);
    harness.clock.advanceBy(2800);
    expect(inManual(harness, "idle")).toBe(true);
    expect(pacerIsOn(harness)).toBe(true);
  });

  it("PC04 TH084 L15-MAN-020 PACER while charging starts pacing and disarms", () => {
    const harness = pacerMachine();
    tap(harness, "charge");
    harness.clock.advanceBy(2000);
    tap(harness, "pacer");
    expect(pacerIsOn(harness)).toBe(true);
    expect(inManual(harness, "disarming")).toBe(true);
  });
});

describe("PC25 ANALYZE while pacing", () => {
  it("PC25 L15-AED-001 OQ-171 ANALYZE stops pacing, shows Pacing Stopped and enters the AED mode", () => {
    const harness = pacingNow();
    forgetEffects(harness);
    tap(harness, "analyze");
    expect(pacerIsOn(harness)).toBe(false);
    expect(snapshotOf(harness).context.mode).toBe("aed");
    expect(messagesOf(harness)).toContain("pacingStopped");
    expect(pacingReports(harness).at(-1)).toMatchObject({ on: false });
  });

  it("PC25 OQ-339 Pacing Stopped after ANALYZE stays 6 s", () => {
    const harness = pacingNow();
    tap(harness, "analyze");
    harness.clock.advanceBy(5999);
    expect(messagesOf(harness)).toContain("pacingStopped");
    harness.clock.advanceBy(1);
    expect(messagesOf(harness)).not.toContain("pacingStopped");
  });
});

describe("pacing and power off", () => {
  it("PC20 X01 L15-PAC-021 holding ON for 2 s does not turn the device off while the pacer is on", () => {
    const harness = pacingNow();
    forgetEffects(harness);
    holdOnToPowerOff(harness);
    expect(snapshotOf(harness).matches("on")).toBe(true);
    expect(pacerIsOn(harness)).toBe(true);
    expect(harness.actions).toEqual([]);
  });

  it("L15-PAC-016 battery exhaustion with the pacer on reports pacing off before the power action", () => {
    const harness = pacingNow();
    send(harness, { type: "server.setAux", on: false });
    forgetEffects(harness);
    send(harness, { type: "server.setBattery", well: 1, level: "absent" });
    send(harness, { type: "server.setBattery", well: 2, level: "absent" });
    expect(harness.actions.map((action) => action.type)).toEqual(["pacingChanged", "powerChanged"]);
    expect(pacingReports(harness)[0]).toMatchObject({ on: false });
    expect(snapshotOf(harness).matches("off")).toBe(true);
  });

  it("L15-PAC-016 power off with the pacer off sends no pacingChanged", () => {
    const harness = pacerMachine();
    forgetEffects(harness);
    holdOnToPowerOff(harness);
    expect(harness.actions.map((action) => action.type)).toEqual(["powerChanged"]);
  });

  it("L15-PAC-001 the pacer starts again from the setup after the device went off", () => {
    const harness = pacingNow();
    tap(harness, "rateUp");
    send(harness, { type: "server.setAux", on: false });
    send(harness, { type: "server.setBattery", well: 1, level: "absent" });
    send(harness, { type: "server.setBattery", well: 2, level: "absent" });
    expect(pacerOf(harness)).toMatchObject({ on: false, rateBpm: 60, currentMa: 0, pulses: [] });
  });
});
