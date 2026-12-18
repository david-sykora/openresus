import { afterEach, describe, expect, it } from "vitest";

import { ERROR_LEVEL, loggedAt } from "../fixtures.test-support.js";
import { send } from "../run-record-fixtures.test-support.js";
import {
  action,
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

describe("the real runtime plays post-rosc-child", () => {
  it("post-rosc-child: oxygen, ventilation and pressure on target, the stabilised child and the handover", async () => {
    const room = await beginScenario(OPEN, "post-rosc-child");
    expect(await rhythmNow(room)).toBe("sinus-tachycardia");
    expect((await lastSnapshot(room)).vitals.hr).toBe(150);
    expect((await lastSnapshot(room)).vitals.systolic).toBe(74);

    expect(
      await action(room, "twelveLeadAcquired", {
        reportId: "623e4567-e89b-42d3-a456-426614174006",
        windowStartMs: 0,
        ageYears: 6,
        ageDefaulted: false,
        sex: "female",
        sexDefaulted: false,
      }),
    ).toEqual({ ok: true });
    await markMet(
      room,
      "oxygen-target",
      "normocapnia",
      "pressure-target",
      "glucose",
      "temperature",
    );
    advance(room, HOLD_MS);
    expect(await lastProgress(room)).toMatchObject({ current: { id: "stabilised" } });
    expect(await rhythmNow(room)).toBe("sinus-tachycardia");
    expect((await lastSnapshot(room)).vitals.hr).toBe(120);
    expect((await lastSnapshot(room)).vitals.systolic).toBe(95);
    expect((await lastSnapshot(room)).vitals.spo2).toBe(97);
    await markMet(room, "analgesia-sedation", "cause-search", "picu-alert", "reassess-abcde");
    advance(room, HOLD_MS);

    expect(pathOf(room)).toEqual(["goals", "stabilised", "handover"]);
    expect(await lastProgress(room)).toMatchObject({
      status: "ended",
      current: { id: "handover" },
    });
    expect((await lastSnapshot(room)).vitals.hr).toBe(115);
    expect(await send(room, { type: "endRun" })).toEqual({ ok: true });
    expect(loggedAt(room.harness, ERROR_LEVEL)).toEqual([]);
  });

  it("post-rosc-child: a systolic pressure below 80 mmHg for 4 minutes ends in PEA, CPR and adrenaline bring ROSC again and the child is handed over", async () => {
    const room = await beginScenario(OPEN, "post-rosc-child");
    advance(room, 200_000);
    expect(pathOf(room)).toEqual(["goals"]);

    advance(room, 40_000 + HOLD_MS);
    expect(pathOf(room)).toEqual(["goals", "re-arrest"]);
    expect(await rhythmNow(room)).toBe("pea");
    expect(logOfTypes(room, "scenarioTransitionProposed")).toMatchObject([
      {
        payload: {
          source: "patient",
          toTitle: { en: "Re-arrest, PEA", cs: "Opakovaná zástava, PEA" },
        },
      },
    ]);

    await markMet(room, "restart-cpr", "adrenaline");
    advance(room, HOLD_MS);
    expect(await rhythmNow(room)).toBe("sinus-tachycardia");
    expect((await lastSnapshot(room)).vitals.systolic).toBe(78);
    await markMet(room, "post-rosc-care-again", "recheck-causes");
    advance(room, HOLD_MS);

    expect(pathOf(room)).toEqual(["goals", "re-arrest", "rosc-again", "handover"]);
    expect(await lastProgress(room)).toMatchObject({ status: "ended" });
    expect(loggedAt(room.harness, ERROR_LEVEL)).toEqual([]);
  });

  it("post-rosc-child: untreated PEA ends in asystole after five minutes", async () => {
    const room = await beginScenario(OPEN, "post-rosc-child");

    advance(room, 240_000 + HOLD_MS);
    expect(pathOf(room)).toEqual(["goals", "re-arrest"]);
    advance(room, 300_000 + HOLD_MS);

    expect(pathOf(room)).toEqual(["goals", "re-arrest", "asystole"]);
    expect(await rhythmNow(room)).toBe("asystole");
    expect(await lastProgress(room)).toMatchObject({ status: "ended" });
  });
});
