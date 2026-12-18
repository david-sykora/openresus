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

/** The time deterioration of the first phase: no calcium within 6 minutes. */
const NO_CALCIUM_MS = 360_000;

/** The time deterioration of the PEA phase: no ROSC for 10 minutes. */
const NO_ROSC_MS = 600_000;

describe("the real runtime plays hyperkalaemia", () => {
  it("hyperkalaemia: the 12-lead, calcium, insulin-glucose and salbutamol, the dialysis pre-alert and the handover", async () => {
    const room = await beginScenario(OPEN, "hyperkalaemia");
    expect(await rhythmNow(room)).toBe("sinus-bradycardia");
    expect((await lastSnapshot(room)).vitals.hr).toBe(38);

    await markMet(room, "recognise-hyperkalaemia", "oxygen-access");
    expect(
      await action(room, "twelveLeadAcquired", {
        reportId: "623e4567-e89b-42d3-a456-426614174006",
        windowStartMs: 0,
        ageYears: 61,
        ageDefaulted: false,
        sex: "male",
        sexDefaulted: false,
      }),
    ).toEqual({ ok: true });
    await markMet(room, "calcium-before-bradycardia-drugs", "calcium");
    advance(room, HOLD_MS);
    expect(await lastProgress(room)).toMatchObject({ current: { id: "calcium-given" } });
    expect(await rhythmNow(room)).toBe("sinus-bradycardia");
    expect((await lastSnapshot(room)).vitals).toMatchObject({ hr: 52, systolic: 100 });
    await markMet(
      room,
      "glucose-check",
      "bicarbonate-restraint",
      "bradycardia-after-calcium",
      "insulin-glucose",
      "salbutamol",
    );
    advance(room, HOLD_MS);
    expect(await lastProgress(room)).toMatchObject({ current: { id: "stabilised" } });
    expect(await rhythmNow(room)).toBe("sinus");
    expect((await lastSnapshot(room)).vitals.systolic).toBe(112);
    await markMet(room, "dialysis-alert", "continuous-monitoring", "repeat-glucose");
    advance(room, HOLD_MS);

    expect(pathOf(room)).toEqual([
      "bradycardia-ecg-changes",
      "calcium-given",
      "stabilised",
      "handover",
    ]);
    expect(await lastProgress(room)).toMatchObject({
      status: "ended",
      current: { id: "handover" },
    });
    expect(await send(room, { type: "endRun" })).toEqual({ ok: true });
    expect(loggedAt(room.harness, ERROR_LEVEL)).toEqual([]);
  });

  it("hyperkalaemia: six minutes without calcium end in PEA; the instructor's ROSC leads to the handover", async () => {
    const room = await beginScenario(OPEN, "hyperkalaemia");

    advance(room, NO_CALCIUM_MS + HOLD_MS);
    expect(pathOf(room)).toEqual(["bradycardia-ecg-changes", "pea-arrest"]);
    expect(await rhythmNow(room)).toBe("pea");
    await markMet(room, "start-cpr-pea", "calcium-in-arrest", "insulin-glucose-in-arrest");
    expect(await send(room, { type: "fireTransition", transitionIndex: 1 })).toEqual({ ok: true });
    expect(await rhythmNow(room)).toBe("sinus-bradycardia");
    expect((await lastSnapshot(room)).vitals.hr).toBe(55);
    await markMet(room, "confirm-rosc", "continue-potassium-treatment", "icu-dialysis-alert");
    advance(room, HOLD_MS);

    expect(pathOf(room)).toEqual([
      "bradycardia-ecg-changes",
      "pea-arrest",
      "rosc-after-arrest",
      "handover",
    ]);
    expect(await lastProgress(room)).toMatchObject({
      status: "ended",
      current: { id: "handover" },
    });
    expect(loggedAt(room.harness, ERROR_LEVEL)).toEqual([]);
  });

  it("hyperkalaemia: PEA without ROSC for ten minutes ends in asystole", async () => {
    const room = await beginScenario(OPEN, "hyperkalaemia");

    advance(room, NO_CALCIUM_MS + HOLD_MS);
    advance(room, NO_ROSC_MS + HOLD_MS);

    expect(pathOf(room)).toEqual(["bradycardia-ecg-changes", "pea-arrest", "asystole"]);
    expect(await rhythmNow(room)).toBe("asystole");
    expect(await lastProgress(room)).toMatchObject({ status: "ended" });
  });
});
