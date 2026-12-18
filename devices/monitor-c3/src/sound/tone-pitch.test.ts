import { describe, expect, it } from "vitest";

import { atPitch } from "./tone-pitch.js";
import { TONES } from "./tone-table.js";

describe("the pitch of a tone", () => {
  it("C3-ECG-022 OQ-588 returns the tone of the table unchanged without a pitch", () => {
    expect(atPitch(TONES["tone-qrs"], undefined)).toBe(TONES["tone-qrs"]);
  });

  it("C3-ECG-022 OQ-588 puts every burst of the tone at the pitch and keeps its length", () => {
    const tone = atPitch(TONES["tone-qrs"], 700);
    expect(tone.segments).toEqual([{ type: "tone", startHz: 700, endHz: 700, durationMs: 160 }]);
    expect(tone.id).toBe("tone-qrs");
  });

  it("C3-ECG-022 leaves the silences of a tone as they are", () => {
    const tone = atPitch(TONES["tone-ventilation"], 500);
    expect(tone.segments.map((segment) => segment.type)).toEqual(["tone", "silence", "tone"]);
    expect(tone.segments.at(1)).toEqual({ type: "silence", durationMs: 60 });
  });
});
