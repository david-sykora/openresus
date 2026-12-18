import { describe, expect, it } from "vitest";

import { monitoredMachine } from "../monitoring/rig.test-support.js";
import { factoryProfile } from "../setup-profile.js";
import { aedTrainingProfile } from "../setup-profiles.js";
import { TOCK_MS } from "./constants.js";
import { holdOnToPowerOff, messageKeys, send, snapshotOf } from "./harness.test-support.js";
import {
  cprActions,
  inMetronome,
  metronomeLogs,
  ratiosProfile,
  runningMetronome,
  selectRow,
  settingOf,
} from "./metronome-rig.test-support.js";

import type { Harness } from "./harness.test-support.js";

function tocksOf(harness: Harness): number {
  return harness.tones.filter((tone) => tone === "tone-metronome-tock").length;
}

/** A device in AED mode, where the AED protocol drives the metronome. */
function aedMachine(): Harness {
  return monitoredMachine({}, { setup: aedTrainingProfile });
}

describe("the entry points of the AED protocol", () => {
  it("ME08 L15-CPR-006 metronome.start starts Adult - No Airway 30:2 without a menu", () => {
    const harness = aedMachine();
    send(harness, { type: "metronome.start" });
    expect(inMetronome(harness, "compressions")).toBe(true);
    expect(settingOf(harness)).toBe("adultNoAirway");
    expect(snapshotOf(harness).context.menu).toBeUndefined();
    expect(messageKeys(harness)).toContain("cprRatio");
    expect(cprActions(harness)).toEqual([
      { type: "cprMetronome", on: true, ratio: "30:2", at: expect.any(Number) as number },
    ]);
    expect(metronomeLogs(harness)).toEqual(["Metronome on"]);
  });

  it("ME08 L15-CPR-006 the ratio of the AED interval is the one of the setup for adult no airway", () => {
    const harness = monitoredMachine(
      {},
      {
        setup: {
          ...aedTrainingProfile,
          metronome: { ...aedTrainingProfile.metronome, adultNoAirwayRatio: "15:2" },
        },
      },
    );
    send(harness, { type: "metronome.start" });
    expect(cprActions(harness)).toEqual([
      { type: "cprMetronome", on: true, ratio: "15:2", at: expect.any(Number) as number },
    ]);
  });

  it("ME08 L15-SET-050 metronome.start does nothing while the setup Metronome is off", () => {
    const harness = monitoredMachine(
      {},
      {
        setup: {
          ...aedTrainingProfile,
          metronome: { ...aedTrainingProfile.metronome, metronome: false },
        },
      },
    );
    send(harness, { type: "metronome.start" });
    expect(inMetronome(harness, "off")).toBe(true);
  });

  it("ME09 L15-CPR-006 metronome.silenceToggle silences the tocks and the voice and resumes them", () => {
    const harness = aedMachine();
    send(harness, { type: "metronome.start" });
    send(harness, { type: "metronome.silenceToggle" });
    expect(inMetronome(harness, "silenced")).toBe(true);
    const tocks = tocksOf(harness);
    harness.voices.length = 0;
    harness.clock.advanceBy(60_000);
    expect(tocksOf(harness)).toBe(tocks);
    expect(harness.voices.filter((voice) => voice.startsWith("voice-ventilate"))).toEqual([]);
    expect(messageKeys(harness)).toContain("cprRatio");
    send(harness, { type: "metronome.silenceToggle" });
    expect(inMetronome(harness, "compressions")).toBe(true);
    expect(tocksOf(harness)).toBe(tocks + 1);
    harness.clock.advanceBy(TOCK_MS);
    expect(tocksOf(harness)).toBe(tocks + 2);
  });

  it("ME09 L15-CPR-006 silencing stops a ventilation voice that is playing", () => {
    const harness = aedMachine();
    send(harness, { type: "metronome.start" });
    const stopped: string[] = [];
    harness.actor.on("stopVoice", () => stopped.push("stopVoice"));
    send(harness, { type: "metronome.silenceToggle" });
    expect(stopped).toEqual(["stopVoice"]);
  });

  it("ME07 L15-CPR-006 metronome.stop stops a silenced metronome", () => {
    const harness = aedMachine();
    send(harness, { type: "metronome.start" });
    send(harness, { type: "metronome.silenceToggle" });
    send(harness, { type: "metronome.stop" });
    expect(inMetronome(harness, "off")).toBe(true);
    expect(messageKeys(harness)).not.toContain("cprRatio");
    expect(metronomeLogs(harness)).toEqual(["Metronome on", "Metronome off"]);
  });

  it("ME07 L15-CPR-006 metronome.stop with the metronome off does nothing", () => {
    const harness = aedMachine();
    send(harness, { type: "metronome.stop" });
    expect(metronomeLogs(harness)).toEqual([]);
    expect(cprActions(harness)).toEqual([]);
  });

  it("L15-CPR-006 CPR does not change an AED metronome and opens no menu", () => {
    const harness = aedMachine();
    send(harness, { type: "metronome.start" });
    send(harness, { type: "press.cpr" });
    send(harness, { type: "release.cpr" });
    expect(inMetronome(harness, "compressions")).toBe(true);
    expect(snapshotOf(harness).context.menu).toBeUndefined();
  });
});

describe("the power off", () => {
  it("TOP11 L15-CPR-009 power off stops the metronome, reports it and logs it", () => {
    const harness = runningMetronome();
    holdOnToPowerOff(harness);
    expect(snapshotOf(harness).value).toBe("off");
    expect(
      cprActions(harness).map((action) => (action.type === "cprMetronome" ? action.on : undefined)),
    ).toEqual([true, false]);
    expect(metronomeLogs(harness)).toEqual(["Metronome on", "Metronome off"]);
    const tocks = tocksOf(harness);
    harness.clock.advanceBy(10_000);
    expect(tocksOf(harness)).toBe(tocks);
  });

  it("TOP11 L15-CPR-004 power off with the metronome off logs nothing", () => {
    const harness = monitoredMachine();
    holdOnToPowerOff(harness);
    expect(metronomeLogs(harness)).toEqual([]);
  });

  it("TOP11 L15-CPR-004 power off resets the setting to Adult - No Airway", () => {
    const harness = runningMetronome();
    selectRow(harness, 4);
    holdOnToPowerOff(harness);
    expect(snapshotOf(harness).context.metronome.setting).toBe("adultNoAirway");
  });

  it("TOP11 L15-CPR-004 a silenced metronome also stops at power off", () => {
    const harness = aedMachine();
    send(harness, { type: "metronome.start" });
    send(harness, { type: "metronome.silenceToggle" });
    holdOnToPowerOff(harness);
    expect(metronomeLogs(harness)).toEqual(["Metronome on", "Metronome off"]);
  });
});

describe("what the alarm suppression reads", () => {
  it("L15-CPR-007 the metronome counts as running during the compressions and the ventilations, not when silenced", () => {
    const harness = runningMetronome();
    const running = (): boolean => snapshotOf(harness).matches({ on: { metronome: "running" } });
    expect(running()).toBe(true);
    harness.clock.advanceBy(30 * TOCK_MS);
    expect(inMetronome(harness, "ventilations")).toBe(true);
    expect(running()).toBe(true);
    send(harness, { type: "metronome.silenceToggle" });
    expect(running()).toBe(false);
  });
});

describe("the profile", () => {
  it("L15-CPR-002 the factory ratios are 30:2, 10:1, 15:2 and 10:1", () => {
    expect(factoryProfile.metronome).toMatchObject({
      adultNoAirwayRatio: "30:2",
      adultAirwayRatio: "10:1",
      youthNoAirwayRatio: "15:2",
      youthAirwayRatio: "10:1",
    });
    expect(ratiosProfile({}).metronome).toEqual(factoryProfile.metronome);
  });
});
