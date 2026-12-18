import { describe, expect, it } from "vitest";

import { RENDER_SEED, STRIP_DURATION_MS, catalogueRhythms, rhythmById } from "./rhythms.js";

describe("rhythms of the strips", () => {
  it("takes every rhythm of the catalogue in catalogue order", () => {
    const rhythms = catalogueRhythms();

    expect(rhythms).toHaveLength(23);
    expect(rhythms.map((rhythm) => rhythm.id).slice(0, 3)).toEqual([
      "sinus",
      "sinus-bradycardia",
      "sinus-tachycardia",
    ]);
    expect(new Set(rhythms.map((rhythm) => rhythm.id)).size).toBe(23);
  });

  it("uses the fixed seed and starts every rhythm at 0", () => {
    for (const rhythm of catalogueRhythms()) {
      expect(rhythm.seed).toBe(RENDER_SEED);
      expect(rhythm.startedAtMs).toBe(0);
    }
  });

  it("takes rate and amplitude from the catalogue defaults", () => {
    const sinus = rhythmById("sinus", 0);
    const asystole = rhythmById("asystole", 0);

    expect(sinus.rateBpm).toBe(80);
    expect(sinus.amplitudeMv).toBe(1);
    expect(asystole.rateBpm).toBeNull();
  });

  it("starts a rhythm at the requested time", () => {
    expect(rhythmById("vf", 4000).startedAtMs).toBe(4000);
  });

  it("fails for a rhythm the catalogue does not have", () => {
    expect(() => rhythmById("no-such-rhythm", 0)).toThrow("no rhythm no-such-rhythm");
  });

  it("shows ten seconds", () => {
    expect(STRIP_DURATION_MS).toBe(10_000);
  });
});
