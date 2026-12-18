import { afterEach, describe, expect, it } from "vitest";

import { ERROR_LEVEL, loggedAt } from "../fixtures.test-support.js";
import { send } from "../run-record-fixtures.test-support.js";
import {
  action,
  advance,
  beginScenario,
  lastProgress,
  lastSnapshot,
  markMet,
  pathOf,
  rhythmNow,
} from "./scenario-room.test-support.js";

import type { GatewayHarness } from "../fixtures.test-support.js";

const OPEN: GatewayHarness[] = [];

afterEach(async () => {
  for (const harness of OPEN.splice(0)) {
    await harness.close();
  }
});

/** The time a pending transition needs to fire: the hold of 5 s and up to one second of the tick. */
const HOLD_MS = 7000;

/** The time the mean pressure must stay below 60 mmHg before the patient arrests. */
const HYPOTENSION_MS = 300_000;

describe("the real runtime plays sepsis", () => {
  it("sepsis: screening, oxygen, access, fluids, antibiotics, the pressure target, the 12-lead and the handover", async () => {
    const room = await beginScenario(OPEN, "sepsis");
    expect(await rhythmNow(room)).toBe("sinus-tachycardia");
    expect((await lastSnapshot(room)).vitals).toMatchObject({ hr: 118, systolic: 82, mean: 59 });

    await markMet(room, "recognise-sepsis", "oxygen", "iv-access", "fluid-bolus");
    advance(room, HOLD_MS);
    expect(await lastProgress(room)).toMatchObject({ current: { id: "after-fluids" } });
    expect(await rhythmNow(room)).toBe("sinus-tachycardia");
    expect((await lastSnapshot(room)).vitals).toMatchObject({ hr: 108, mean: 65 });
    await markMet(room, "reassess-fluids", "antibiotics-alert", "map-target");
    advance(room, HOLD_MS);
    expect(await lastProgress(room)).toMatchObject({ current: { id: "stabilised" } });
    expect(await rhythmNow(room)).toBe("sinus");
    expect((await lastSnapshot(room)).vitals.hr).toBe(96);
    await markMet(room, "monitor-en-route", "reassess-abcde", "pre-alert");
    expect(
      await action(room, "twelveLeadAcquired", {
        reportId: "623e4567-e89b-42d3-a456-426614174005",
        windowStartMs: 0,
        ageYears: 76,
        ageDefaulted: false,
        sex: "female",
        sexDefaulted: false,
      }),
    ).toEqual({ ok: true });
    advance(room, HOLD_MS);

    expect(pathOf(room)).toEqual(["septic-shock", "after-fluids", "stabilised", "handover"]);
    expect(await lastProgress(room)).toMatchObject({
      status: "ended",
      current: { id: "handover" },
    });
    expect(await send(room, { type: "endRun" })).toEqual({ ok: true });
    expect(loggedAt(room.harness, ERROR_LEVEL)).toEqual([]);
  });

  it("sepsis: a mean pressure below 60 mmHg for 5 minutes ends in PEA, then asystole", async () => {
    const room = await beginScenario(OPEN, "sepsis");

    advance(room, HYPOTENSION_MS + HOLD_MS);
    expect(pathOf(room)).toEqual(["septic-shock", "pea-arrest"]);
    expect(await rhythmNow(room)).toBe("pea");

    advance(room, 300_000 + HOLD_MS);

    expect(pathOf(room)).toEqual(["septic-shock", "pea-arrest", "asystole"]);
    expect(await rhythmNow(room)).toBe("asystole");
    expect(await lastProgress(room)).toMatchObject({ status: "ended" });
  });

  it("sepsis: CPR, adrenaline and the treated causes bring ROSC after the PEA, then the handover", async () => {
    const room = await beginScenario(OPEN, "sepsis");

    advance(room, HYPOTENSION_MS + HOLD_MS);
    expect(await rhythmNow(room)).toBe("pea");
    await markMet(room, "start-cpr", "adrenaline", "treat-causes");
    advance(room, HOLD_MS);
    expect(await rhythmNow(room)).toBe("sinus-tachycardia");
    expect((await lastSnapshot(room)).vitals.hr).toBe(112);
    await markMet(room, "post-rosc-care", "antibiotics-after-rosc");
    advance(room, HOLD_MS);

    expect(pathOf(room)).toEqual(["septic-shock", "pea-arrest", "rosc-after-arrest", "handover"]);
    expect(await rhythmNow(room)).toBe("sinus");
    expect(await lastProgress(room)).toMatchObject({ status: "ended" });
    expect(loggedAt(room.harness, ERROR_LEVEL)).toEqual([]);
  });
});
