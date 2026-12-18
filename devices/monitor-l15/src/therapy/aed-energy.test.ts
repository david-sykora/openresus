import { describe, expect, it } from "vitest";

import { levelAfterDecision, levelEnergyJ, nextShockEnergyJ } from "./aed-energy.js";

const PROTOCOL = [200, 300, 360] as const;

/** One step of the algorithm of L15-AED-031 on the state `(level, afterShock)`. */
type Step = "shock" | "analysisShock" | "analysisNoShock";

/**
 * Runs a sequence of events and gives the energy of every shock advised.
 *
 * @param steps - `analysisShock` is a SHOCK ADVISED decision, `analysisNoShock` a decision without shock, `shock` a delivered shock.
 * @returns The energies charged by the decisions.
 */
function energiesOf(steps: readonly Step[]): readonly number[] {
  let level = 0;
  let afterShock = false;
  const charged: number[] = [];
  for (const step of steps) {
    if (step === "shock") {
      afterShock = true;
      continue;
    }
    const advised = step === "analysisShock";
    level = levelAfterDecision(level, afterShock, advised, PROTOCOL.length);
    afterShock = false;
    if (advised) {
      charged.push(levelEnergyJ(PROTOCOL, level));
    }
  }
  return charged;
}

describe("AED energy protocol", () => {
  it("L15-AED-030 the energies come from the protocol of the setup profile", () => {
    expect(levelEnergyJ(PROTOCOL, 0)).toBe(200);
    expect(levelEnergyJ(PROTOCOL, 1)).toBe(300);
    expect(levelEnergyJ(PROTOCOL, 2)).toBe(360);
  });

  it("L15-AED-031 L15-AED-032 shock, SA, shock, SA, shock gives 200, 300, 360", () => {
    expect(
      energiesOf(["analysisShock", "shock", "analysisShock", "shock", "analysisShock"]),
    ).toEqual([200, 300, 360]);
  });

  it("L15-AED-031 L15-AED-032 shock, NSA, SA gives 200, 200", () => {
    expect(energiesOf(["analysisShock", "shock", "analysisNoShock", "analysisShock"])).toEqual([
      200, 200,
    ]);
  });

  it("L15-AED-031 the level does not go past the last one", () => {
    expect(
      energiesOf([
        "analysisShock",
        "shock",
        "analysisShock",
        "shock",
        "analysisShock",
        "shock",
        "analysisShock",
      ]),
    ).toEqual([200, 300, 360, 360]);
  });

  it("L15-AED-031 a decision without a shock in between keeps the level (SA without a delivered shock)", () => {
    expect(energiesOf(["analysisShock", "analysisShock"])).toEqual([200, 200]);
  });

  it("L15-AED-031 a protocol with one level stays on it", () => {
    expect(levelAfterDecision(0, true, true, 1)).toBe(0);
    expect(levelAfterDecision(0, true, true, 0)).toBe(0);
  });

  it("L15-AED-003 the next shock energy of the energy tile steps up after a delivered shock", () => {
    expect(nextShockEnergyJ(PROTOCOL, 0, false)).toBe(200);
    expect(nextShockEnergyJ(PROTOCOL, 0, true)).toBe(300);
    expect(nextShockEnergyJ(PROTOCOL, 2, true)).toBe(360);
  });
});
