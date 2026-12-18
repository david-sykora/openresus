import { describe, expect, it } from "vitest";

import { MAXIMUM_GAIN, gainOfVolume } from "./gain.js";
import { atPitch, pulsePitchHz } from "./tone-pitch.js";
import { TONES } from "./tone-table.js";

describe("MonitorB8 gain and pitch", () => {
  it("B8-SND-019 maps a volume n of 0 to 10 to the linear amplitude n / 10 and 0 to silence", () => {
    expect(gainOfVolume(0)).toBe(0);
    expect(gainOfVolume(1)).toBe(0.1);
    expect(gainOfVolume(5)).toBe(0.5);
    expect(gainOfVolume(10)).toBe(1);
  });

  it("B8-SND-019 holds a volume outside 0 to 10 at the nearest end", () => {
    expect(gainOfVolume(-1)).toBe(0);
    expect(gainOfVolume(11)).toBe(1);
    expect(MAXIMUM_GAIN).toBe(1);
  });

  it("B8-SND-011 the pulse pitch is 400 + 12 x (SpO2 - 50) Hz from 50 to 100 %, tested at 49, 50 and 100", () => {
    expect(pulsePitchHz(49)).toBe(400);
    expect(pulsePitchHz(50)).toBe(400);
    expect(pulsePitchHz(51)).toBe(412);
    expect(pulsePitchHz(80)).toBe(760);
    expect(pulsePitchHz(90)).toBe(880);
    expect(pulsePitchHz(100)).toBe(1000);
  });

  it("B8-SND-011 holds the pitch at 400 Hz below 50 % and at 1000 Hz above 100 %", () => {
    expect(pulsePitchHz(0)).toBe(400);
    expect(pulsePitchHz(101)).toBe(1000);
  });

  it("B8-SND-011 B8-SND-012 puts every burst of a tone at the pitch and leaves the silences and the rest of the tone", () => {
    const base = TONES["tone-power-fail"];
    const moved = atPitch(base, 700);
    expect(moved.segments).toEqual([
      { type: "tone", startHz: 700, endHz: 700, durationMs: 200 },
      { type: "silence", durationMs: 200 },
    ]);
    expect(moved.repeat).toBe(base.repeat);
    expect(atPitch(base, undefined)).toBe(base);
  });
});
