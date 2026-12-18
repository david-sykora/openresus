import { describe, expect, it } from "vitest";

import { ASYSTOLE_RHYTHM } from "../screen/patient.test-support.js";
import { forgetEffects, logTexts, padsOff } from "./aed-rig.test-support.js";
import { send } from "./harness.test-support.js";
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
import { tap } from "./therapy-rig.test-support.js";

import type { Harness } from "./harness.test-support.js";

const ASYSTOLE = { rhythm: ASYSTOLE_RHYTHM } as const;

/** A pacer in asystole at 60 PPM and 50 mA that has delivered its first pulse (12 000) and is 400 ms past it. */
function pacerAfterFirstPulse(ratePpm = 60): Harness {
  const harness = pacingNow(ASYSTOLE, { setup: pacingProfile({ ratePpm, currentMa: 50 }) });
  harness.clock.advanceBy(1400);
  return harness;
}

function hold(harness: Harness): void {
  send(harness, { type: "press.pause" });
}

function release(harness: Harness): void {
  send(harness, { type: "release.pause" });
}

describe("PC12 PAUSE held", () => {
  it("PC12 L15-PAC-018 L15-CTL-023 OQ-169 paces at the set rate divided by 4 while PAUSE is held: 4000 ms at 60 PPM", () => {
    const harness = pacerAfterFirstPulse();
    expect(pulseTimes(harness)).toEqual([12_000]);
    hold(harness);
    harness.clock.advanceBy(3599);
    expect(pulseTimes(harness)).toEqual([12_000]);
    harness.clock.advanceBy(1);
    expect(pulseTimes(harness)).toEqual([12_000, 16_000]);
    harness.clock.advanceBy(4000);
    expect(pulseTimes(harness)).toEqual([12_000, 16_000, 20_000]);
  });

  it("PC12 L15-PAC-018 L15-PAC-016 L15-PAC-025 sends pacingChanged with the set rate and paused true, and logs Pacing Paused", () => {
    const harness = pacerAfterFirstPulse();
    forgetEffects(harness);
    hold(harness);
    expect(pacingReports(harness)).toEqual([
      expect.objectContaining({ on: true, rateBpm: 60, currentMa: 50, paused: true }),
    ]);
    expect(logTexts(harness)).toEqual(["Pacing Paused"]);
    expect(pacerOf(harness).paused).toBe(true);
  });

  it("PC12 L15-PAC-018 OQ-169 the effective rate is not rounded: 70 PPM paused gives 3428.57 ms", () => {
    const harness = pacerAfterFirstPulse(70);
    const lastPulse = pulseTimes(harness).at(-1) ?? 0;
    hold(harness);
    harness.clock.advanceBy(5000);
    expect(pulseTimes(harness).at(-1)).toBe(Math.round(lastPulse + 60_000 / (70 / 4)));
  });

  it("PC12 L15-PAC-018 keeps the set rate reported while RATE changes during PAUSE", () => {
    const harness = pacerAfterFirstPulse();
    hold(harness);
    forgetEffects(harness);
    tap(harness, "rateUp");
    expect(pacingReports(harness)).toEqual([
      expect.objectContaining({ rateBpm: 70, paused: true }),
    ]);
  });
});

describe("PC13 PAUSE released", () => {
  it("PC13 L15-PAC-018 release restores the set rate at once: the next slot is the last slot plus the interval", () => {
    const harness = pacerAfterFirstPulse();
    hold(harness);
    harness.clock.advanceBy(600);
    release(harness);
    harness.clock.advanceBy(0);
    expect(pulseTimes(harness)).toEqual([12_000, 13_000]);
    harness.clock.advanceBy(1000);
    expect(pulseTimes(harness)).toEqual([12_000, 13_000, 14_000]);
  });

  it("PC13 L15-PAC-018 a release after the last slot plus the interval is past paces at once and moves the epoch", () => {
    const harness = pacerAfterFirstPulse();
    hold(harness);
    harness.clock.advanceBy(1100);
    const now = harness.clock.now();
    release(harness);
    harness.clock.advanceBy(0);
    expect(pulseTimes(harness)).toEqual([12_000, now]);
    expect(pacerOf(harness).epochMs).toBe(now);
  });

  it("PC13 L15-PAC-018 sends pacingChanged with paused false and logs nothing", () => {
    const harness = pacerAfterFirstPulse();
    hold(harness);
    forgetEffects(harness);
    release(harness);
    expect(pacingReports(harness)).toEqual([
      expect.objectContaining({ rateBpm: 60, paused: false }),
    ]);
    expect(logTexts(harness)).toEqual([]);
    expect(pacerOf(harness).paused).toBe(false);
  });

  it("PC13 L15-PAC-018 a second press of PAUSE after the release pauses again", () => {
    const harness = pacerAfterFirstPulse();
    hold(harness);
    release(harness);
    hold(harness);
    expect(pacerOf(harness).paused).toBe(true);
    expect(logTexts(harness).filter((text) => text === "Pacing Paused")).toHaveLength(2);
  });
});

describe("PAUSE only counts while the pacer is on", () => {
  it("PC12 L15-CTL-023 L15-PAC-018 PAUSE with the pacer off has no effect", () => {
    const harness = pacerMachine(ASYSTOLE);
    forgetEffects(harness);
    hold(harness);
    release(harness);
    expect(pacerIsOn(harness)).toBe(false);
    expect(harness.actions).toEqual([]);
    expect(harness.logs).toEqual([]);
    expect(pacerOf(harness).paused).toBe(false);
  });

  it("PC12 L15-PAC-018 a PAUSE that was pressed before the pacer turned on does not pause it", () => {
    const harness = pacerMachine(ASYSTOLE);
    hold(harness);
    tap(harness, "pacer");
    expect(pacerOf(harness).paused).toBe(false);
    release(harness);
    expect(pacingReports(harness).at(-1)).toMatchObject({ paused: false });
  });

  it("PC18 L15-PAC-018 turning the pacer off while PAUSE is held reports paused false and the next start is not paused", () => {
    const harness = pacerAfterFirstPulse();
    hold(harness);
    tap(harness, "pacer");
    expect(pacingReports(harness).at(-1)).toMatchObject({ on: false, paused: false });
    tap(harness, "pacer");
    expect(pacerOf(harness)).toMatchObject({ on: true, paused: false });
  });

  it("PC12 L15-PAC-018 PAUSE works behind the Connect electrodes panel (control matrix)", () => {
    const harness = pacerAfterFirstPulse();
    padsOff(harness, ASYSTOLE);
    expect(inView(harness, "noElectrodes")).toBe(true);
    hold(harness);
    expect(pacerOf(harness).paused).toBe(true);
    release(harness);
    expect(pacerOf(harness).paused).toBe(false);
  });
});
