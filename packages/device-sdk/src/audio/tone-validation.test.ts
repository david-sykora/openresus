import { describe, expect, it } from "vitest";

import { AudioError } from "./audio-error.js";
import {
  assertValidSampleOptions,
  assertValidTone,
  assertValidVolume,
  tonePassDurationMs,
  toneTotalDurationMs,
} from "./tone-validation.js";

import type { ToneDefinition } from "./audio-types.js";

const BEEP: ToneDefinition = {
  id: "beep",
  segments: [{ type: "tone", startHz: 1000, endHz: 1000, durationMs: 100 }],
  repeat: 1,
};

function codeOf(action: () => void): string | undefined {
  try {
    action();
  } catch (error: unknown) {
    // The test inspects the code of the typed error; any other error is a test failure.
    if (error instanceof AudioError) {
      return error.code;
    }
    throw error;
  }
  return undefined;
}

describe("assertValidTone", () => {
  it("accepts a valid tone and a tone with every optional field", () => {
    expect(
      codeOf(() => {
        assertValidTone(BEEP);
      }),
    ).toBeUndefined();
    expect(
      codeOf(() => {
        assertValidTone({
          ...BEEP,
          waveform: "square",
          gain: 0,
          partials: [{ frequencyHz: 2000, gain: 0 }],
          repeat: "continuous",
        });
      }),
    ).toBeUndefined();
  });

  it.each([
    ["an empty id", { ...BEEP, id: "" }],
    ["no segments", { ...BEEP, segments: [] }],
    ["only silence", { ...BEEP, segments: [{ type: "silence", durationMs: 10 }] }],
    [
      "a zero duration",
      { ...BEEP, segments: [{ type: "tone", startHz: 1, endHz: 1, durationMs: 0 }] },
    ],
    [
      "a negative duration",
      { ...BEEP, segments: [{ type: "tone", startHz: 1, endHz: 1, durationMs: -1 }] },
    ],
    [
      "a silence of zero length",
      {
        ...BEEP,
        segments: [...BEEP.segments, { type: "silence", durationMs: 0 }],
      },
    ],
    [
      "a zero start frequency",
      { ...BEEP, segments: [{ type: "tone", startHz: 0, endHz: 1, durationMs: 1 }] },
    ],
    [
      "a negative end frequency",
      { ...BEEP, segments: [{ type: "tone", startHz: 1, endHz: -5, durationMs: 1 }] },
    ],
    [
      "an infinite duration",
      {
        ...BEEP,
        segments: [{ type: "tone", startHz: 1, endHz: 1, durationMs: Number.POSITIVE_INFINITY }],
      },
    ],
    ["a partial at 0 Hz", { ...BEEP, partials: [{ frequencyHz: 0, gain: 1 }] }],
    ["a negative partial gain", { ...BEEP, partials: [{ frequencyHz: 100, gain: -0.1 }] }],
    ["a NaN partial gain", { ...BEEP, partials: [{ frequencyHz: 100, gain: Number.NaN }] }],
    ["a gain above 1", { ...BEEP, gain: 1.01 }],
    ["a gain below 0", { ...BEEP, gain: -0.01 }],
    ["a repeat of 0", { ...BEEP, repeat: 0 }],
    ["a negative repeat", { ...BEEP, repeat: -1 }],
    ["a fractional repeat", { ...BEEP, repeat: 1.5 }],
  ] satisfies readonly (readonly [string, ToneDefinition])[])(
    "rejects %s with INVALID_TONE",
    (_name, definition) => {
      expect(
        codeOf(() => {
          assertValidTone(definition);
        }),
      ).toBe("INVALID_TONE");
    },
  );

  it("accepts the boundary values: gain 0 and 1, repeat 1", () => {
    for (const gain of [0, 1]) {
      expect(
        codeOf(() => {
          assertValidTone({ ...BEEP, gain });
        }),
      ).toBeUndefined();
    }
  });
});

describe("assertValidVolume", () => {
  it.each([0, 0.5, 1])("accepts the volume %s", (volume) => {
    expect(
      codeOf(() => {
        assertValidVolume(volume);
      }),
    ).toBeUndefined();
  });

  it.each([-0.001, 1.001, Number.NaN])("rejects the volume %s", (volume) => {
    expect(
      codeOf(() => {
        assertValidVolume(volume);
      }),
    ).toBe("INVALID_VOLUME");
  });
});

describe("assertValidSampleOptions", () => {
  it("accepts options with and without a volume", () => {
    expect(
      codeOf(() => {
        assertValidSampleOptions({ id: "a" });
        assertValidSampleOptions({ id: "a", volume: 0, loop: true });
        assertValidSampleOptions({ id: "a", volume: 1 });
      }),
    ).toBeUndefined();
  });

  it.each([
    ["an empty id", { id: "" }],
    ["a volume below 0", { id: "a", volume: -0.1 }],
    ["a volume above 1", { id: "a", volume: 1.1 }],
  ])("rejects %s with INVALID_SAMPLE_OPTIONS", (_name, options) => {
    expect(
      codeOf(() => {
        assertValidSampleOptions(options);
      }),
    ).toBe("INVALID_SAMPLE_OPTIONS");
  });
});

describe("tone durations", () => {
  const PATTERN: ToneDefinition = {
    id: "pattern",
    segments: [
      { type: "tone", startHz: 440, endHz: 440, durationMs: 280 },
      { type: "silence", durationMs: 240 },
    ],
    repeat: 3,
  };

  it("sums all segments (bursts and silences) into the pass duration", () => {
    expect(tonePassDurationMs(PATTERN)).toBe(520);
  });

  it("multiplies the pass duration by the repeat count for the total", () => {
    expect(toneTotalDurationMs(PATTERN)).toBe(1560);
  });

  it("has no total duration for a continuous tone", () => {
    expect(toneTotalDurationMs({ ...PATTERN, repeat: "continuous" })).toBeUndefined();
  });
});
