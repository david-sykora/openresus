import { describe, expect, it } from "vitest";

import { ASYSTOLE_RHYTHM } from "../screen/patient.test-support.js";
import { forgetEffects, messagesOf, padsOff } from "./aed-rig.test-support.js";
import { DEFAULT_MESSAGE_MS } from "./constants.js";
import { holdOnToPowerOff, send, snapshotOf } from "./harness.test-support.js";
import { deriveLeds, ledOf } from "./leds.js";
import { inMetronome } from "./metronome-rig.test-support.js";
import {
  inView,
  pacerIsOn,
  pacerMachine,
  pacerOf,
  pacingNow,
  pacingProfile,
  pulseTimes,
} from "./pacer-rig.test-support.js";
import { inManual, tap } from "./therapy-rig.test-support.js";

import type { Harness } from "./harness.test-support.js";

const ASYSTOLE = { rhythm: ASYSTOLE_RHYTHM } as const;

function syncIsOn(harness: Harness): boolean {
  return snapshotOf(harness).context.therapy.syncOn;
}

function syncLedLit(harness: Harness): boolean {
  return ledOf(deriveLeds(snapshotOf(harness), harness.clock.now()), "sync").lit;
}

/** Every state of the pacer in which the refusals must hold. */
function pacerStates(): readonly (readonly [string, Harness])[] {
  const dialog = pacingNow(ASYSTOLE);
  const line = pacingNow(ASYSTOLE);
  tap(line, "home");
  const paused = pacingNow(ASYSTOLE);
  send(paused, { type: "press.pause" });
  const behindPanel = pacingNow(ASYSTOLE);
  padsOff(behindPanel, ASYSTOLE);
  return [
    ["dialog", dialog],
    ["line", line],
    ["paused", paused],
    ["noElectrodes", behindPanel],
  ];
}

describe("PC20 ON while pacing", () => {
  it("PC20 L15-PAC-021 X01 ON pressed refuses with tone-alert and Pacing in Progress for 3 s; the device stays on", () => {
    for (const [name, harness] of pacerStates()) {
      forgetEffects(harness);
      send(harness, { type: "press.on" });
      send(harness, { type: "release.on" });
      expect(harness.tones, name).toContain("tone-alert");
      expect(messagesOf(harness), name).toContain("pacingInProgress");
      harness.clock.advanceBy(DEFAULT_MESSAGE_MS - 1);
      expect(messagesOf(harness), name).toContain("pacingInProgress");
      harness.clock.advanceBy(1);
      expect(messagesOf(harness), name).not.toContain("pacingInProgress");
      expect(snapshotOf(harness).matches("on"), name).toBe(true);
    }
  });

  it("PC20 L15-PAC-021 holding ON for 2 s does not turn the device off", () => {
    const harness = pacingNow(ASYSTOLE);
    holdOnToPowerOff(harness);
    harness.clock.advanceBy(10_000);
    expect(snapshotOf(harness).matches("on")).toBe(true);
    expect(pacerIsOn(harness)).toBe(true);
  });

  it("PC20 L15-PAC-021 the device turns off by the 2 s hold after the pacer was turned off", () => {
    const harness = pacingNow(ASYSTOLE);
    tap(harness, "pacer");
    holdOnToPowerOff(harness);
    expect(snapshotOf(harness).matches("off")).toBe(true);
  });
});

describe("PC23 SYNC while pacing", () => {
  it("PC23 L15-SYN-002 L15-PAC-023 SYNC is refused with tone-alert and Pacing in Progress; Sync stays off and its LED dark", () => {
    for (const [name, harness] of pacerStates()) {
      forgetEffects(harness);
      tap(harness, "sync");
      expect(syncIsOn(harness), name).toBe(false);
      expect(syncLedLit(harness), name).toBe(false);
      expect(harness.tones, name).toEqual(["tone-alert"]);
      expect(messagesOf(harness), name).toContain("pacingInProgress");
      expect(messagesOf(harness), name).not.toContain("syncMode");
      expect(harness.actions, name).toEqual([]);
    }
  });

  it("PC23 L15-SYN-002 the refusal is shown for 3 s", () => {
    const harness = pacingNow(ASYSTOLE);
    tap(harness, "sync");
    harness.clock.advanceBy(DEFAULT_MESSAGE_MS);
    expect(messagesOf(harness)).not.toContain("pacingInProgress");
  });

  it("PC04 TH113 L15-SYN-012 L15-PAC-023 PACER with Sync on turns Sync off and pacing starts", () => {
    const harness = pacerMachine(ASYSTOLE);
    tap(harness, "sync");
    expect(syncIsOn(harness)).toBe(true);
    tap(harness, "pacer");
    expect(syncIsOn(harness)).toBe(false);
    expect(syncLedLit(harness)).toBe(false);
    expect(messagesOf(harness)).not.toContain("syncMode");
    expect(pacerIsOn(harness)).toBe(true);
    expect(
      harness.actions.flatMap((action) =>
        action.type === "syncChanged" || action.type === "pacingChanged" ? [action.type] : [],
      ),
    ).toEqual(["syncChanged", "syncChanged", "pacingChanged"]);
  });

  it("PC04 TH113 TH084 L15-SYN-012 PACER with Sync on and a charge present disarms, turns Sync off and starts pacing", () => {
    const harness = pacerMachine(ASYSTOLE);
    tap(harness, "sync");
    tap(harness, "charge");
    harness.clock.advanceBy(5700);
    tap(harness, "pacer");
    expect(syncIsOn(harness)).toBe(false);
    expect(pacerIsOn(harness)).toBe(true);
    expect(inManual(harness, "disarming")).toBe(true);
  });

  it("L15-SYN-002 L15-SYN-012 a pacer that is turned off lets SYNC work again", () => {
    const harness = pacingNow(ASYSTOLE);
    tap(harness, "pacer");
    tap(harness, "sync");
    expect(syncIsOn(harness)).toBe(true);
  });
});

describe("L15-PAC-024 the pacer as a guard of the alarm system", () => {
  it("L15-PAC-024 AL03 the guard pacerOn that the deferred alarm system will read is true exactly while the pacer is on", () => {
    const harness = pacerMachine(ASYSTOLE);
    const guardIsTrue = (): boolean => snapshotOf(harness).context.pacer.on;
    expect(guardIsTrue()).toBe(false);
    tap(harness, "pacer");
    expect(guardIsTrue()).toBe(true);
    expect(pacerIsOn(harness)).toBe(true);
    tap(harness, "pacer");
    expect(guardIsTrue()).toBe(false);
    expect(pacerIsOn(harness)).toBe(false);
  });
});

describe("PC24 CPR while pacing", () => {
  it("PC24 ME14 L15-PAC-033 OQ-162 CPR is refused with tone-alert and Pacing in Progress; the metronome stays off", () => {
    for (const [name, harness] of pacerStates()) {
      forgetEffects(harness);
      tap(harness, "cpr");
      expect(harness.tones, name).toEqual(["tone-alert"]);
      expect(messagesOf(harness), name).toContain("pacingInProgress");
      expect(inMetronome(harness, "off"), name).toBe(true);
      expect(harness.actions, name).toEqual([]);
    }
  });

  it("PC24 ME14 L15-PAC-033 the metronome state does not change: a running metronome keeps running", () => {
    const harness = pacerMachine(ASYSTOLE);
    tap(harness, "cpr");
    send(harness, { type: "press.home" });
    expect(inMetronome(harness, "compressions")).toBe(true);
    tap(harness, "pacer");
    forgetEffects(harness);
    tap(harness, "cpr");
    expect(inMetronome(harness, "compressions")).toBe(true);
    expect(harness.tones).toContain("tone-alert");
    expect(harness.tones.filter((id) => id === "tone-alert")).toHaveLength(1);
    expect(harness.actions.filter((action) => action.type === "cprMetronome")).toEqual([]);
  });

  it("PC24 L15-PAC-033 CPR works again when the pacer is off", () => {
    const harness = pacingNow(ASYSTOLE);
    tap(harness, "pacer");
    tap(harness, "cpr");
    expect(inMetronome(harness, "compressions")).toBe(true);
  });
});

describe("PC32 LEAD while pacing", () => {
  it("PC32 EC03 L15-PAC-032 OQ-161 LEAD opens the lead menu at once and the lead does not change", () => {
    const harness = pacingNow(ASYSTOLE);
    tap(harness, "home");
    forgetEffects(harness);
    tap(harness, "lead");
    expect(snapshotOf(harness).context.menu?.id).toBe("lead");
    expect(snapshotOf(harness).context.settings.channel1).toBe("II");
  });

  it("PC32 PC10 an open pacing dialog gives way to the lead menu", () => {
    const harness = pacingNow(ASYSTOLE);
    tap(harness, "lead");
    expect(inView(harness, "line")).toBe(true);
    expect(snapshotOf(harness).context.menu?.id).toBe("lead");
  });

  it("PC32 EC04 EC05 L15-PAC-032 OQ-161 OQ-342 Paddles is not an entry of the lead menu while the pacer is on", () => {
    const harness = pacingNow(ASYSTOLE);
    tap(harness, "lead");
    const menu = snapshotOf(harness).context.menu;
    expect(menu?.kind).toBe("list");
    const entries = menu?.kind === "list" ? menu.items : [];
    const sources = entries.flatMap((item) =>
      item.kind === "lead" && item.entry.kind === "source" ? [item.entry.source] : [],
    );
    expect(sources).not.toContain("paddles");
    expect(sources).toEqual(expect.arrayContaining(["I", "II", "III"]));
  });

  it("PC32 EC04 L15-PAC-032 the highlight never reaches Paddles and the source stays a lead when LEAD is pressed repeatedly", () => {
    const harness = pacingNow(ASYSTOLE);
    tap(harness, "lead");
    for (let step = 0; step < 6; step += 1) {
      send(harness, { type: "dial.rotate", delta: -1 });
    }
    expect(snapshotOf(harness).context.settings.channel1).not.toBe("paddles");
  });

  it("L15-ECG-002 with the pacer off the lead menu still has Paddles", () => {
    const harness = pacerMachine(ASYSTOLE);
    tap(harness, "lead");
    harness.clock.advanceBy(100);
    const menu = snapshotOf(harness).context.menu;
    const entries = menu?.kind === "list" ? menu.items : [];
    expect(
      entries.some(
        (item) =>
          item.kind === "lead" && item.entry.kind === "source" && item.entry.source === "paddles",
      ),
    ).toBe(true);
  });
});

describe("L15-PAC-035 OQ-153 pacing has no sound of its own", () => {
  it("L15-PAC-035 turning on, changing, pulses and turning off play no tone", () => {
    const harness = pacerMachine(ASYSTOLE, { setup: pacingProfile({ currentMa: 50 }) });
    forgetEffects(harness);
    tap(harness, "pacer");
    tap(harness, "rateUp");
    tap(harness, "currentUp");
    tap(harness, "currentUp");
    send(harness, { type: "press.pause" });
    send(harness, { type: "release.pause" });
    harness.clock.advanceBy(5000);
    expect(pulseTimes(harness).length).toBeGreaterThan(2);
    tap(harness, "pacer");
    expect(harness.tones).toEqual([]);
    expect(harness.voices).toEqual([]);
  });

  it("L15-PAC-035 the QRS tone still sounds when the QRS volume is above 0", () => {
    const harness = pacingNow();
    send(harness, { type: "ui.qrsVolume", volume: 5 });
    forgetEffects(harness);
    send(harness, { type: "qrs.detected", at: harness.clock.now(), qrsMs: 90 });
    expect(harness.tones).toEqual(["tone-qrs"]);
  });

  it("PC02 PC03 PC20 PC23 PC24 L15-PAC-035 the refusals use tone-alert", () => {
    const harness = pacingNow(ASYSTOLE);
    forgetEffects(harness);
    send(harness, { type: "press.on" });
    tap(harness, "sync");
    tap(harness, "cpr");
    expect(harness.tones).toEqual(["tone-alert", "tone-alert", "tone-alert"]);
    expect(pacerOf(harness).on).toBe(true);
  });
});
