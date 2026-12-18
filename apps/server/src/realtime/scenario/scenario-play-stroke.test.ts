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

describe("the real runtime plays stroke", () => {
  it("stroke: FAST, onset time and glucose, the 12-lead ECG and the destination, the pre-alert and the handover", async () => {
    const room = await beginScenario(OPEN, "stroke");
    expect(await rhythmNow(room)).toBe("atrial-fibrillation");
    expect((await lastSnapshot(room)).vitals.systolic).toBe(178);

    await markMet(room, "abcde-oxygen", "fast-recognition", "onset-time", "glucose");
    advance(room, HOLD_MS);
    expect(await lastProgress(room)).toMatchObject({
      current: { id: "assessment-destination" },
    });
    expect(
      await action(room, "twelveLeadAcquired", {
        reportId: "623e4567-e89b-42d3-a456-426614174005",
        windowStartMs: 0,
        ageYears: 71,
        ageDefaulted: false,
        sex: "male",
        sexDefaulted: false,
      }),
    ).toEqual({ ok: true });
    await markMet(room, "lvo-screen", "blood-pressure", "nil-by-mouth", "protect-position");
    advance(room, HOLD_MS);
    expect(await lastProgress(room)).toMatchObject({ current: { id: "transport-prealert" } });
    expect(await rhythmNow(room)).toBe("atrial-fibrillation");
    expect((await lastSnapshot(room)).vitals.hr).toBe(92);
    await markMet(
      room,
      "scene-time",
      "stroke-alert",
      "medication-anticoagulant",
      "monitoring-transport",
    );
    advance(room, HOLD_MS);

    expect(pathOf(room)).toEqual([
      "recognition",
      "assessment-destination",
      "transport-prealert",
      "handover",
    ]);
    expect(await lastProgress(room)).toMatchObject({
      status: "ended",
      current: { id: "handover" },
    });
    expect(await send(room, { type: "endRun" })).toEqual({ ok: true });
    expect(loggedAt(room.harness, ERROR_LEVEL)).toEqual([]);
  });

  it("stroke: the cleared and protected airway brings the patient back to the transport", async () => {
    const room = await beginScenario(OPEN, "stroke");

    advance(room, 480_000 + HOLD_MS);
    expect(pathOf(room)).toEqual(["recognition", "vomiting-airway"]);
    expect(await rhythmNow(room)).toBe("atrial-fibrillation");
    expect((await lastSnapshot(room)).vitals.spo2).toBe(88);
    await markMet(room, "recovery-position-suction", "oxygen-airway");
    advance(room, HOLD_MS);
    expect(await rhythmNow(room)).toBe("atrial-fibrillation");
    await markMet(
      room,
      "scene-time",
      "stroke-alert",
      "medication-anticoagulant",
      "monitoring-transport",
    );
    advance(room, HOLD_MS);

    expect(pathOf(room)).toEqual([
      "recognition",
      "vomiting-airway",
      "transport-prealert",
      "handover",
    ]);
    expect(await lastProgress(room)).toMatchObject({ status: "ended" });
    expect(loggedAt(room.harness, ERROR_LEVEL)).toEqual([]);
  });

  it("stroke: eight minutes without recognition, five without an airway and five without ROSC end in asystole", async () => {
    const room = await beginScenario(OPEN, "stroke");

    advance(room, 480_000 + HOLD_MS);
    expect(await rhythmNow(room)).toBe("atrial-fibrillation");
    advance(room, 300_000 + HOLD_MS);
    expect(await rhythmNow(room)).toBe("pea");
    advance(room, 300_000 + HOLD_MS);

    expect(pathOf(room)).toEqual(["recognition", "vomiting-airway", "pea-arrest", "asystole"]);
    expect(await rhythmNow(room)).toBe("asystole");
    expect(await lastProgress(room)).toMatchObject({ status: "ended" });
  });

  it("stroke: CPR, ventilation and adrenaline bring ROSC after the hypoxic arrest, post-ROSC care and the handover to intensive care", async () => {
    const room = await beginScenario(OPEN, "stroke");

    advance(room, 480_000 + HOLD_MS);
    advance(room, 300_000 + HOLD_MS);
    expect(await rhythmNow(room)).toBe("pea");
    await markMet(room, "start-cpr", "ventilate-oxygen", "adrenaline");
    advance(room, HOLD_MS);
    expect(await lastProgress(room)).toMatchObject({ current: { id: "rosc-after-arrest" } });
    expect(await rhythmNow(room)).toBe("atrial-fibrillation");
    await markMet(
      room,
      "post-rosc-airway",
      "post-rosc-pressure",
      "post-rosc-ecg-glucose",
      "destination-icu",
    );
    advance(room, HOLD_MS);

    expect(pathOf(room)).toEqual([
      "recognition",
      "vomiting-airway",
      "pea-arrest",
      "rosc-after-arrest",
      "handover-icu",
    ]);
    expect(await lastProgress(room)).toMatchObject({
      status: "ended",
      current: { id: "handover-icu" },
    });
    expect((await lastSnapshot(room)).vitals).toMatchObject({ rr: 12, spo2: 96, etco2: 40 });
    expect(loggedAt(room.harness, ERROR_LEVEL)).toEqual([]);
  });
});
