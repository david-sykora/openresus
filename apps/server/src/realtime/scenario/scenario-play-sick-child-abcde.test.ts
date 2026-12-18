import { afterEach, describe, expect, it } from "vitest";

import { ERROR_LEVEL, loggedAt } from "../fixtures.test-support.js";
import { send } from "../run-record-fixtures.test-support.js";
import {
  advance,
  beginScenario,
  lastProgress,
  lastSnapshot,
  logOfTypes,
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

describe("the real runtime plays sick-child-abcde", () => {
  it("sick-child-abcde: weight, ABCDE, access and bolus, reassessment and second bolus, stabilised, handover", async () => {
    const room = await beginScenario(OPEN, "sick-child-abcde");
    expect(await rhythmNow(room)).toBe("sinus-tachycardia");
    expect((await lastSnapshot(room)).vitals.hr).toBe(170);
    expect((await lastSnapshot(room)).vitals.systolic).toBe(72);

    await markMet(room, "weight-estimate", "abcde-assessment", "oxygen", "glucose", "temperature");
    await markMet(room, "access", "fluid-bolus");
    advance(room, HOLD_MS);
    expect(await lastProgress(room)).toMatchObject({ current: { id: "after-first-bolus" } });
    expect(await rhythmNow(room)).toBe("sinus-tachycardia");
    expect((await lastSnapshot(room)).vitals.hr).toBe(150);
    await markMet(room, "reassess", "antibiotics", "second-bolus");
    advance(room, HOLD_MS);
    expect(await lastProgress(room)).toMatchObject({ current: { id: "stabilised" } });
    expect((await lastSnapshot(room)).vitals.hr).toBe(130);
    await markMet(room, "fluid-plan", "paediatric-unit-alert", "temperature-care", "monitoring");
    advance(room, HOLD_MS);

    expect(pathOf(room)).toEqual([
      "first-assessment",
      "after-first-bolus",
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

  it("sick-child-abcde: a systolic pressure below 65 mmHg for 4 minutes leads to bradycardia, PEA after 3 minutes and asystole after 5", async () => {
    const room = await beginScenario(OPEN, "sick-child-abcde");

    expect(
      await send(room, { type: "setVitals", vitals: { systolic: 60 }, transitionMs: 0 }),
    ).toEqual({ ok: true });
    advance(room, 200_000);
    expect(pathOf(room)).toEqual(["first-assessment"]);

    advance(room, 40_000 + HOLD_MS);
    expect(pathOf(room)).toEqual(["first-assessment", "bradycardia"]);
    expect(await rhythmNow(room)).toBe("sinus-bradycardia");
    expect((await lastSnapshot(room)).vitals.hr).toBe(45);
    expect(logOfTypes(room, "scenarioTransitionProposed")).toMatchObject([
      {
        payload: {
          source: "patient",
          toTitle: { en: "Bradycardia, pre-arrest", cs: "Bradykardie, hrozící zástava" },
        },
      },
    ]);

    advance(room, 180_000 + HOLD_MS);
    expect(pathOf(room)).toEqual(["first-assessment", "bradycardia", "pea"]);
    expect(await rhythmNow(room)).toBe("pea");

    advance(room, 300_000 + HOLD_MS);
    expect(pathOf(room)).toEqual(["first-assessment", "bradycardia", "pea", "asystole"]);
    expect(await rhythmNow(room)).toBe("asystole");
    expect(await lastProgress(room)).toMatchObject({ status: "ended" });
    expect(loggedAt(room.harness, ERROR_LEVEL)).toEqual([]);
  });

  it("sick-child-abcde: the instructor ends the PEA with a ROSC into the recovered phase", async () => {
    const room = await beginScenario(OPEN, "sick-child-abcde");

    expect(await send(room, { type: "goToPhase", phaseId: "pea" })).toEqual({ ok: true });
    expect(await rhythmNow(room)).toBe("pea");
    await markMet(room, "cpr-15-2", "adrenaline");
    expect(await send(room, { type: "fireTransition", transitionIndex: 1 })).toEqual({ ok: true });

    expect(pathOf(room)).toEqual(["first-assessment", "pea", "recovered"]);
    expect(await rhythmNow(room)).toBe("sinus-tachycardia");
    expect((await lastSnapshot(room)).vitals.hr).toBe(160);
    expect(await lastProgress(room)).toMatchObject({
      status: "ended",
      current: { id: "recovered" },
    });
    expect(loggedAt(room.harness, ERROR_LEVEL)).toEqual([]);
  });
});
