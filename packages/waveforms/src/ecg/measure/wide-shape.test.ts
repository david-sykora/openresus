import { describe, expect, it } from "vitest";

import {
  breaksDiscordantT,
  dominantLobeFwhmMs,
  isNarrowLead,
  medianOf,
  narrowLeadReading,
  timeAboveMs,
} from "./wide-shape.test-support.js";

import type { TPeaks } from "./beat-measures.test-support.js";
import type { LeadSignal } from "./lead-signal.test-support.js";

/**
 * VW-01 and VW-02: the readings of the width of a wide complex and of its discordant T,
 * each with a synthetic complex that passes and one that fails.
 */

const BEAT = { onsetMs: 200, qrsMs: 160 };

/** A lead at 1000 Hz from 0 ms: a Gaussian lobe of the given centre, height and standard deviation. */
function lobeSignal(centreMs: number, heightMv: number, sigmaMs: number): LeadSignal {
  const samples = Array.from(
    { length: 600 },
    (_, ms) => heightMv * Math.exp(-(((ms - centreMs) / sigmaMs) ** 2) / 2),
  );
  return { samples, startMs: 0, sampleRateHz: 1000 };
}

/** A broad lobe over the whole QRS: 160 ms wide at its base, 64 ms at half height. */
const BROAD = lobeSignal(280, 1, 27);

/** A narrow lobe of 40 ms at half height (a spike on a flat baseline). */
const NARROW = lobeSignal(280, 1, 17);

describe("VW-01 time above 0.05 mV", () => {
  it("VW-01 counts the milliseconds with a deflection larger than 0.05 mV from 20 ms before the onset to J", () => {
    // 0.05 mV is reached at sigma x sqrt(2 ln 20) = 2.45 sigma = 66 ms either side of the centre.
    expect(timeAboveMs(BROAD, BEAT)).toBeGreaterThanOrEqual(130);
    expect(timeAboveMs(BROAD, BEAT)).toBeLessThanOrEqual(134);
  });

  it("VW-01 reads a narrow lobe as a short time and a flat lead as zero", () => {
    expect(timeAboveMs(NARROW, BEAT)).toBeLessThan(90);
    expect(timeAboveMs(lobeSignal(280, 0.04, 27), BEAT)).toBe(0);
  });

  it("VW-01 counts negative deflections by their magnitude and ignores what lies after J", () => {
    expect(timeAboveMs(lobeSignal(280, -1, 27), BEAT)).toBe(timeAboveMs(BROAD, BEAT));
    expect(timeAboveMs(lobeSignal(400, 1, 10), BEAT)).toBeLessThan(25);
  });

  it("VW-01 counts samples with their grid spacing: 500 Hz gives the same time as 1000 Hz", () => {
    const half: LeadSignal = {
      samples: Array.from({ length: 300 }, (_, index) => BROAD.samples.at(2 * index) ?? 0),
      startMs: 0,
      sampleRateHz: 500,
    };

    expect(Math.abs(timeAboveMs(half, BEAT) - timeAboveMs(BROAD, BEAT))).toBeLessThanOrEqual(4);
  });
});

describe("VW-01 width of the dominant lobe at half height", () => {
  it("VW-01 reads the width of a Gaussian lobe as 2.355 sigma", () => {
    expect(dominantLobeFwhmMs(BROAD, BEAT)).toBeGreaterThanOrEqual(62);
    expect(dominantLobeFwhmMs(BROAD, BEAT)).toBeLessThanOrEqual(65);
    expect(dominantLobeFwhmMs(NARROW, BEAT)).toBeLessThanOrEqual(41);
    expect(dominantLobeFwhmMs(NARROW, BEAT)).toBeGreaterThanOrEqual(39);
  });

  it("VW-01 takes the lobe with the largest extreme, whatever its sign", () => {
    const samples = Array.from(
      { length: 600 },
      (_, ms) =>
        0.4 * Math.exp(-(((ms - 250) / 10) ** 2) / 2) - 1 * Math.exp(-(((ms - 310) / 27) ** 2) / 2),
    );

    expect(dominantLobeFwhmMs({ samples, startMs: 0, sampleRateHz: 1000 }, BEAT)).toBeGreaterThan(
      60,
    );
  });

  it("VW-01 gives 0 for a QRS without a lobe of 0.05 mV", () => {
    expect(dominantLobeFwhmMs(lobeSignal(280, 0.04, 27), BEAT)).toBe(0);
  });
});

describe("VW-01 a narrow lead", () => {
  it("VW-01 passes a lead with a broad lobe and fails one with a 40 ms lobe, both of 1 mV", () => {
    const broad = narrowLeadReading(BROAD, [BEAT]);
    const narrow = narrowLeadReading(NARROW, [BEAT]);

    expect(broad.peakToPeakMv).toBeCloseTo(1, 1);
    expect(isNarrowLead(broad, BEAT.qrsMs)).toBe(false);
    expect(isNarrowLead(narrow, BEAT.qrsMs)).toBe(true);
  });

  it("VW-01 fails a lead whose lobe is wide at half height but whose time above 0.05 mV is short", () => {
    expect(isNarrowLead({ peakToPeakMv: 0.5, timeAboveMs: 119, fwhmMs: 60 }, 160)).toBe(true);
    expect(isNarrowLead({ peakToPeakMv: 0.5, timeAboveMs: 120, fwhmMs: 48 }, 160)).toBe(false);
    expect(isNarrowLead({ peakToPeakMv: 0.5, timeAboveMs: 140, fwhmMs: 47 }, 160)).toBe(true);
  });

  it("VW-01 does not judge a lead below 0.25 mV peak to peak", () => {
    expect(isNarrowLead({ peakToPeakMv: 0.249, timeAboveMs: 10, fwhmMs: 10 }, 160)).toBe(false);
    expect(isNarrowLead({ peakToPeakMv: 0.25, timeAboveMs: 10, fwhmMs: 10 }, 160)).toBe(true);
  });

  it("VW-01 takes the median over the beats, so one odd beat does not decide", () => {
    const wide = lobeSignal(280, 1, 27);
    const second = { onsetMs: 200, qrsMs: 160 };
    const reading = narrowLeadReading(wide, [BEAT, second, second]);

    expect(reading.fwhmMs).toBe(dominantLobeFwhmMs(wide, BEAT));
    expect(medianOf([5, 1, 3])).toBe(3);
    expect(medianOf([4, 1, 3, 2])).toBe(2.5);
    expect(medianOf([])).toBeNaN();
  });
});

describe("VW-02 discordant T", () => {
  it("VW-02 breaks the rule for a T of -0.03 mV after an R of 0.9 mV", () => {
    expect(
      breaksDiscordantT({
        rMv: 0.9,
        sMv: -0.1,
        t: { positiveMv: 0, negativeMv: -0.03, peakMv: -0.03 },
      }),
    ).toBe(true);
  });

  it("VW-02 passes a T of -0.12 mV after an R of 0.9 mV and a T of +0.12 mV after an S of -0.9 mV", () => {
    expect(
      breaksDiscordantT({
        rMv: 0.9,
        sMv: -0.1,
        t: { positiveMv: 0, negativeMv: -0.12, peakMv: -0.12 },
      }),
    ).toBe(false);
    expect(
      breaksDiscordantT({
        rMv: 0.1,
        sMv: -0.9,
        t: { positiveMv: 0.12, negativeMv: 0, peakMv: 0.12 },
      }),
    ).toBe(false);
  });

  it("VW-02 breaks the rule for a T with the same sign as the larger deflection, and at the boundaries", () => {
    const t = (peakMv: number): TPeaks => ({
      positiveMv: Math.max(0, peakMv),
      negativeMv: Math.min(0, peakMv),
      peakMv,
    });

    expect(breaksDiscordantT({ rMv: 0.9, sMv: 0, t: t(0.3) })).toBe(true);
    expect(breaksDiscordantT({ rMv: 0, sMv: -0.9, t: t(-0.3) })).toBe(true);
    expect(breaksDiscordantT({ rMv: 0.5, sMv: 0, t: t(-0.1) })).toBe(false);
    expect(breaksDiscordantT({ rMv: 0.5, sMv: 0, t: t(-0.0999) })).toBe(true);
  });

  it("VW-02 leaves a lead whose R and S are both below 0.5 mV alone", () => {
    expect(
      breaksDiscordantT({
        rMv: 0.49,
        sMv: -0.3,
        t: { positiveMv: 0.3, negativeMv: 0, peakMv: 0.3 },
      }),
    ).toBe(false);
  });
});
