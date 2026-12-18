import { describe, expect, it } from "vitest";

import { showPatient } from "../monitoring/rig.test-support.js";
import { ASYSTOLE_RHYTHM } from "../screen/patient.test-support.js";
import { PACER_LED_DARK_MS, PACER_MAX_LATE_MS, PACER_PULSE_HISTORY_MS } from "./constants.js";
import { snapshotOf } from "./harness.test-support.js";
import { deriveLeds, ledOf } from "./leds.js";
import { pacingOverlayOf } from "./pacer-overlay.js";
import {
  onsetsOf,
  pacerMachine,
  pacerOf,
  pacingNow,
  pacingProfile,
  pulseTimes,
  sinusAt,
} from "./pacer-rig.test-support.js";
import {
  effectiveRateBpm,
  escapeIntervalMs,
  lastSlotMs,
  skipLateSlots,
  slotTimeMs,
  slotsAfterBeat,
  slotsAfterIntervalChange,
  slotsAfterSlot,
  slotsAtStart,
  steppedWithin,
} from "./pacer-timing.js";
import { tap } from "./therapy-rig.test-support.js";

import type { Harness } from "./harness.test-support.js";

/** The clock time at which a pacer that the tests turn on starts (the settled device). */
const START_MS = 11_000;

function ledLit(harness: Harness): boolean {
  return ledOf(deriveLeds(snapshotOf(harness), harness.clock.now()), "pacer").lit;
}

/** A pacer that is on in asystole at a rate and current: it senses nothing, so only the grid shows. */
function gridPacer(
  ratePpm: number,
  currentMa = 50,
  mode: "demand" | "nonDemand" = "demand",
): Harness {
  return pacingNow(
    { rhythm: ASYSTOLE_RHYTHM },
    { setup: pacingProfile({ ratePpm, currentMa, mode }) },
  );
}

describe("pure timing of the slot grid", () => {
  it("L15-PAC-004 the escape interval is 60 s divided by the rate: 1500 ms at 40 PPM, 1000 ms at 60, 352.94 ms at 170", () => {
    expect(escapeIntervalMs(40, false)).toBe(1500);
    expect(escapeIntervalMs(60, false)).toBe(1000);
    expect(escapeIntervalMs(170, false)).toBeCloseTo(352.941, 3);
  });

  it("L15-PAC-018 OQ-169 PAUSE divides the rate by 4 without rounding", () => {
    expect(effectiveRateBpm(60, true)).toBe(15);
    expect(effectiveRateBpm(70, true)).toBe(17.5);
    expect(escapeIntervalMs(60, true)).toBe(4000);
    expect(escapeIntervalMs(170, true)).toBeCloseTo(1411.76, 2);
    expect(effectiveRateBpm(60, false)).toBe(60);
  });

  it("PC16 slot n is round(epoch + n * interval), computed from the epoch", () => {
    const interval = escapeIntervalMs(170, false);
    const slots = { epochMs: 1000, slotIndex: 0 };
    const times = Array.from({ length: 5 }, (_unused, index) =>
      slotTimeMs({ ...slots, slotIndex: index + 1 }, interval),
    );
    expect(times).toEqual([1353, 1706, 2059, 2412, 2765]);
    expect(slotTimeMs({ epochMs: 1000, slotIndex: 1000 }, interval)).toBe(
      Math.round(1000 + 1000 * (60_000 / 170)),
    );
  });

  it("PC16 the first slot of a pacer that just turned on is one interval after the epoch; a beat moves the epoch to its onset", () => {
    expect(slotsAtStart(5000)).toEqual({ epochMs: 5000, slotIndex: 1 });
    expect(slotsAfterBeat(7123)).toEqual({ epochMs: 7123, slotIndex: 1 });
    expect(slotsAfterSlot({ epochMs: 5000, slotIndex: 3 })).toEqual({
      epochMs: 5000,
      slotIndex: 4,
    });
    expect(lastSlotMs({ epochMs: 5000, slotIndex: 4 }, 1000)).toBe(8000);
  });

  it("PC16 after a change of the interval the next slot is the last slot plus the new interval", () => {
    expect(slotsAfterIntervalChange(12_000, 857.14, 12_400)).toEqual({
      epochMs: 12_000,
      slotIndex: 1,
    });
    expect(slotTimeMs(slotsAfterIntervalChange(12_000, 857.14, 12_400), 857.14)).toBe(12_857);
  });

  it("PC16 after a change of the interval the next slot is now when last slot plus interval is already past, and the epoch moves there", () => {
    const slots = slotsAfterIntervalChange(12_000, 352.94, 12_900);
    expect(slots).toEqual({ epochMs: 12_900, slotIndex: 0 });
    expect(slotTimeMs(slots, 352.94)).toBe(12_900);
    expect(slotTimeMs(slotsAfterSlot(slots), 352.94)).toBe(13_253);
  });

  it("PC16 a next slot exactly now is not past", () => {
    expect(slotsAfterIntervalChange(12_000, 400, 12_400)).toEqual({
      epochMs: 12_000,
      slotIndex: 1,
    });
    expect(slotsAfterIntervalChange(12_000, 400, 12_401)).toEqual({
      epochMs: 12_401,
      slotIndex: 0,
    });
  });

  it("PC16 skips a slot that is more than 1 s late and keeps one that is not", () => {
    expect(PACER_MAX_LATE_MS).toBe(1000);
    const slots = { epochMs: 0, slotIndex: 1 };
    expect(skipLateSlots(slots, 1000, 2000)).toEqual(slots);
    expect(skipLateSlots(slots, 1000, 2001)).toEqual({ epochMs: 0, slotIndex: 2 });
    const skipped = skipLateSlots(slots, 1000, 60_500);
    expect(slotTimeMs(skipped, 1000)).toBe(60_000);
  });

  it("L15-PAC-002 steps a value inside its range", () => {
    expect(steppedWithin(60, 10, 40, 170)).toBe(70);
    expect(steppedWithin(165, 10, 40, 170)).toBe(170);
    expect(steppedWithin(42, -10, 40, 170)).toBe(40);
    expect(steppedWithin(40, -10, 40, 170)).toBe(40);
  });
});

describe("L15-PAC-004 PC16 pulses on the grid of the epoch", () => {
  it("PC16 L15-PAC-004 L15-PAC-013 OQ-340 60 PPM: a pulse every 1000 ms from the pacing epoch (the time PACER was pressed), the first one interval after it", () => {
    const harness = gridPacer(60);
    harness.clock.advanceBy(5000);
    expect(pulseTimes(harness)).toEqual([12_000, 13_000, 14_000, 15_000, 16_000]);
  });

  it("PC16 L15-PAC-004 40 PPM: a pulse every 1500 ms", () => {
    const harness = gridPacer(40);
    harness.clock.advanceBy(6000);
    expect(pulseTimes(harness)).toEqual([12_500, 14_000, 15_500, 17_000]);
  });

  it("PC16 L15-PAC-004 170 PPM: pulses at round(epoch + n * 352.94), never accumulated", () => {
    const harness = gridPacer(170);
    harness.clock.advanceBy(60_000);
    const interval = 60_000 / 170;
    const expected = Array.from({ length: 170 }, (_unused, index) =>
      Math.round(START_MS + (index + 1) * interval),
    );
    const delivered = pulseTimes(harness);
    expect(delivered.at(-1)).toBe(expected.at(-1));
    // Only the last 20 s stay in the history.
    expect(delivered).toEqual(expected.filter((time) => time >= 71_000 - PACER_PULSE_HISTORY_MS));
  });

  it("PC16 the pulse times do not depend on how the clock is stepped", () => {
    const coarse = gridPacer(170);
    coarse.clock.advanceBy(10_000);
    const fine = gridPacer(170);
    for (let step = 0; step < 1000; step += 1) {
      fine.clock.advanceBy(10);
    }
    expect(pulseTimes(fine)).toEqual(pulseTimes(coarse));
  });

  it("PC16 L15-PAC-013 no pulse is delivered at 0 mA, but the grid keeps running", () => {
    const harness = gridPacer(60, 0);
    harness.clock.advanceBy(2500);
    expect(pulseTimes(harness)).toEqual([]);
    expect(snapshotOf(harness).context.pacer.slotIndex).toBe(3);
  });

  it("PC16 L15-PAC-013 raising the current from 0 mA starts the pulses on the grid, not at once", () => {
    const harness = gridPacer(60, 0);
    harness.clock.advanceBy(2500);
    tap(harness, "currentUp");
    tap(harness, "currentUp");
    expect(pulseTimes(harness)).toEqual([]);
    harness.clock.advanceBy(499);
    expect(pulseTimes(harness)).toEqual([]);
    harness.clock.advanceBy(1);
    expect(pulseTimes(harness)).toEqual([14_000]);
  });

  it("PC16 a pulse is delivered at the slot time even when the machine only runs later in the same step", () => {
    const harness = gridPacer(60);
    harness.clock.advanceBy(1000);
    expect(pulseTimes(harness)).toEqual([12_000]);
    expect(pacerOf(harness).lastPulseAtMs).toBe(12_000);
  });

  it("PC16 a turned-off pacer delivers nothing and a new session starts a new grid at its own epoch", () => {
    const harness = gridPacer(60);
    harness.clock.advanceBy(2300);
    tap(harness, "pacer");
    harness.clock.advanceBy(1000);
    tap(harness, "pacer");
    expect(pacerOf(harness).epochMs).toBe(14_300);
    harness.clock.advanceBy(1000);
    expect(pulseTimes(harness).at(-1)).toBe(15_300);
  });
});

describe("a rate change moves the grid", () => {
  it("PC05 L15-PAC-002 RATE up: the next slot is the last slot plus the new interval", () => {
    const harness = gridPacer(60);
    harness.clock.advanceBy(1400);
    expect(pulseTimes(harness)).toEqual([12_000]);
    tap(harness, "rateUp");
    harness.clock.advanceBy(1000);
    expect(pulseTimes(harness)).toEqual([12_000, 12_857]);
    harness.clock.advanceBy(1000);
    expect(pulseTimes(harness).at(-1)).toBe(Math.round(12_000 + 2 * (60_000 / 70)));
  });

  it("PC05 L15-PAC-002 RATE down: the next slot is the last slot plus the longer interval", () => {
    const harness = gridPacer(60);
    harness.clock.advanceBy(1400);
    tap(harness, "rateDown");
    tap(harness, "rateDown");
    tap(harness, "rateDown");
    tap(harness, "rateDown");
    tap(harness, "rateDown");
    tap(harness, "rateDown");
    expect(pacerOf(harness).rateBpm).toBe(40);
    harness.clock.advanceBy(1099);
    expect(pulseTimes(harness)).toEqual([12_000]);
    harness.clock.advanceBy(1);
    expect(pulseTimes(harness)).toEqual([12_000, 13_500]);
  });

  it("PC05 L15-PAC-002 a new rate whose first slot is already past delivers at once and moves the epoch there", () => {
    const harness = gridPacer(60);
    harness.clock.advanceBy(1900);
    const now = harness.clock.now();
    for (let index = 0; index < 11; index += 1) {
      tap(harness, "rateUp");
    }
    expect(pacerOf(harness).rateBpm).toBe(170);
    harness.clock.advanceBy(0);
    expect(pulseTimes(harness)).toEqual([12_000, now]);
    expect(pacerOf(harness).epochMs).toBe(now);
    harness.clock.advanceBy(400);
    expect(pulseTimes(harness).at(-1)).toBe(Math.round(now + 60_000 / 170));
  });

  it("PC05 L15-PAC-002 several RATE presses in quick succession keep the last slot as the reference", () => {
    const harness = gridPacer(60);
    harness.clock.advanceBy(1100);
    tap(harness, "rateUp");
    harness.clock.advanceBy(100);
    tap(harness, "rateUp");
    expect(pacerOf(harness).epochMs).toBe(12_000);
    harness.clock.advanceBy(1000);
    expect(pulseTimes(harness)).toEqual([12_000, Math.round(12_000 + 60_000 / 80)]);
  });

  it("L15-PAC-013 a change of the current alone does not move the grid", () => {
    const harness = gridPacer(60);
    harness.clock.advanceBy(1400);
    tap(harness, "currentUp");
    tap(harness, "currentUp");
    tap(harness, "currentUp");
    harness.clock.advanceBy(1000);
    expect(pulseTimes(harness)).toEqual([12_000, 13_000]);
  });
});

describe("L15-PAC-014 OQ-072 demand inhibition by the sensing function", () => {
  it("L15-PAC-014 PC17 an intrinsic rhythm faster than the set rate inhibits every pulse in demand mode", () => {
    const rhythm = sinusAt(100);
    const harness = pacingNow({ rhythm }, { setup: pacingProfile({ currentMa: 50 }) });
    harness.clock.advanceBy(20_000);
    expect(pulseTimes(harness)).toEqual([]);
    expect(pacerOf(harness).epochMs).toBeGreaterThan(START_MS);
  });

  it("L15-PAC-014 PC17 the escape interval restarts at the sensed beat: the epoch is its onset", () => {
    const rhythm = sinusAt(100);
    const harness = pacingNow({ rhythm }, { setup: pacingProfile({ currentMa: 50 }) });
    harness.clock.advanceBy(1000);
    const beats = onsetsOf(rhythm, START_MS, 12_000);
    expect(pacerOf(harness).epochMs).toBe(beats.at(-1));
    expect(pacerOf(harness).slotIndex).toBe(1);
  });

  it("L15-PAC-014 PC16 an intrinsic rhythm slower than the escape interval gets pulses between its beats", () => {
    const rhythm = sinusAt(30, 500);
    const harness = pacingNow({ rhythm }, { setup: pacingProfile({ ratePpm: 60, currentMa: 50 }) });
    harness.clock.advanceBy(20_000);
    // A beat every 2000 ms restarts the 1000 ms interval, so about one pulse follows each beat.
    expect(pulseTimes(harness).length).toBeGreaterThanOrEqual(8);
    expect(pulseTimes(harness).length).toBeLessThanOrEqual(12);
  });

  it("L15-PAC-014 non-demand paces at the set rate regardless of the rhythm", () => {
    const harness = pacingNow(
      { rhythm: sinusAt(100) },
      { setup: pacingProfile({ currentMa: 50, mode: "nonDemand" }) },
    );
    harness.clock.advanceBy(5000);
    expect(pulseTimes(harness)).toEqual([12_000, 13_000, 14_000, 15_000, 16_000]);
    expect(pacerOf(harness).epochMs).toBe(START_MS);
  });

  it("OQ-072 PC17 a beat inside the refractory period after a pulse is ignored: it does not move the epoch", () => {
    // Beats at 12 100, 14 100, ... : 100 ms after the pulses at 12 000 and 14 000 (refractory 256 ms at 60 PPM).
    const rhythm = sinusAt(30, 11_940);
    const harness = pacingNow({ rhythm }, { setup: pacingProfile({ currentMa: 50 }) });
    expect(onsetsOf(rhythm, START_MS, 17_000).slice(0, 3)).toEqual([12_100, 14_100, 16_100]);
    harness.clock.advanceBy(5000);
    expect(pulseTimes(harness)).toEqual([12_000, 13_000, 14_000, 15_000, 16_000]);
  });

  it("OQ-072 PC17 a beat just outside the refractory period moves the epoch (255 ms ignored, 256 ms accepted)", () => {
    const ignored = pacingNow(
      { rhythm: sinusAt(30, 12_095) },
      { setup: pacingProfile({ currentMa: 50 }) },
    );
    ignored.clock.advanceBy(2500);
    expect(pulseTimes(ignored)).toEqual([12_000, 13_000]);
    const accepted = pacingNow(
      { rhythm: sinusAt(30, 12_096) },
      { setup: pacingProfile({ currentMa: 50 }) },
    );
    expect(onsetsOf(sinusAt(30, 12_096), START_MS, 14_000)[0]).toBe(12_256);
    accepted.clock.advanceBy(2500);
    expect(pulseTimes(accepted)).toEqual([12_000, 13_256]);
    expect(pacerOf(accepted).epochMs).toBe(12_256);
  });

  it("PC17 captured complexes of the pacer's own pulses are ignored by the demand logic", () => {
    const harness = pacingNow(
      { rhythm: ASYSTOLE_RHYTHM, flags: { pacingCaptured: true } },
      { setup: pacingProfile({ currentMa: 50 }) },
    );
    harness.clock.advanceBy(5000);
    expect(pulseTimes(harness)).toEqual([12_000, 13_000, 14_000, 15_000, 16_000]);
  });

  it("PC17 L15-PAC-014 beats that capture suppresses in the drawn ECG are not sensed: a captured pulse is not inhibited by the beat it suppresses", () => {
    // Pulse at 12 000 captures; the intrinsic beat at 12 100 is suppressed, so it neither moves the epoch nor counts.
    const harness = pacingNow(
      { rhythm: sinusAt(30, 11_940), flags: { pacingCaptured: true } },
      { setup: pacingProfile({ currentMa: 50 }) },
    );
    harness.clock.advanceBy(4000);
    expect(pulseTimes(harness)).toEqual([12_000, 13_000, 14_000, 15_000]);
    expect(pacerOf(harness).epochMs).toBe(START_MS);
  });

  it("OQ-330 PC17 no amplitude threshold: a beat of a small rhythm inhibits like any other", () => {
    const small = { ...sinusAt(100), amplitudeMv: 0.05 };
    const harness = pacingNow({ rhythm: small }, { setup: pacingProfile({ currentMa: 50 }) });
    harness.clock.advanceBy(10_000);
    expect(pulseTimes(harness)).toEqual([]);
  });
});

describe("L15-PAC-016 capture recorded per pulse", () => {
  it("L15-PAC-016 each pulse records flags.pacingCaptured at its delivery", () => {
    const harness = gridPacer(60);
    showPatient(harness, { rhythm: ASYSTOLE_RHYTHM, flags: { pacingCaptured: true } });
    harness.clock.advanceBy(2000);
    showPatient(harness, { rhythm: ASYSTOLE_RHYTHM, flags: { pacingCaptured: false } });
    harness.clock.advanceBy(2000);
    expect(pacerOf(harness).pulses).toEqual([
      { atMs: 12_000, captured: true },
      { atMs: 13_000, captured: true },
      { atMs: 14_000, captured: false },
      { atMs: 15_000, captured: false },
    ]);
  });

  it("L15-PAC-016 the overlay lists the captured pulses, so a redraw never changes a past pulse", () => {
    const harness = gridPacer(60);
    showPatient(harness, { rhythm: ASYSTOLE_RHYTHM, flags: { pacingCaptured: true } });
    harness.clock.advanceBy(2000);
    showPatient(harness, { rhythm: ASYSTOLE_RHYTHM, flags: { pacingCaptured: false } });
    harness.clock.advanceBy(2000);
    const overlay = pacingOverlayOf(snapshotOf(harness).context);
    expect(overlay).toMatchObject({
      pulseTimesMs: [12_000, 13_000, 14_000, 15_000],
      capturedPulseTimesMs: [12_000, 13_000],
      currentMa: 50,
      captureThresholdMa: 70,
      refractoryMs: 256,
    });
  });

  it("L15-PAC-016 the overlay has no pulses before the first one and keeps those of the last 20 s", () => {
    const harness = gridPacer(60);
    expect(pacingOverlayOf(snapshotOf(harness).context)).toBeUndefined();
    harness.clock.advanceBy(40_000);
    const overlay = pacingOverlayOf(snapshotOf(harness).context);
    expect(overlay?.pulseTimesMs.every((time) => time >= 51_000 - PACER_PULSE_HISTORY_MS)).toBe(
      true,
    );
    expect(overlay?.pulseTimesMs.at(-1)).toBe(51_000);
  });

  it("L15-PAC-016 the history of the pulses stays within 20 s", () => {
    const harness = gridPacer(170);
    harness.clock.advanceBy(120_000);
    const pulses = pulseTimes(harness);
    expect(pulses.length).toBeLessThan(70);
    expect((pulses.at(-1) ?? 0) - (pulses.at(0) ?? 0)).toBeLessThanOrEqual(PACER_PULSE_HISTORY_MS);
  });
});

describe("L15-CTL-085 L15-PAC-013 the PACER LED at each delivered pulse", () => {
  it("L15-CTL-085 is steady while the pacer is on and dark for 80 ms from each delivered pulse", () => {
    const harness = gridPacer(60);
    harness.clock.advanceBy(999);
    expect(ledLit(harness)).toBe(true);
    harness.clock.advanceBy(1);
    expect(ledLit(harness)).toBe(false);
    harness.clock.advanceBy(PACER_LED_DARK_MS - 1);
    expect(ledLit(harness)).toBe(false);
    harness.clock.advanceBy(1);
    expect(ledLit(harness)).toBe(true);
    expect(PACER_LED_DARK_MS).toBe(80);
  });

  it("L15-CTL-085 stays lit when a pulse is inhibited", () => {
    const harness = pacingNow(
      { rhythm: sinusAt(100) },
      { setup: pacingProfile({ currentMa: 50 }) },
    );
    for (let step = 0; step < 300; step += 1) {
      harness.clock.advanceBy(10);
      expect(ledLit(harness)).toBe(true);
    }
  });

  it("L15-CTL-085 stays lit at 0 mA, where no pulse is delivered", () => {
    const harness = gridPacer(60, 0);
    harness.clock.advanceBy(1000);
    expect(ledLit(harness)).toBe(true);
  });

  it("L15-CTL-085 is dark when the pacer is off", () => {
    const harness = pacerMachine();
    expect(ledLit(harness)).toBe(false);
  });
});
