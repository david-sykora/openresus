import { afterEach, describe, expect, it } from "vitest";

import { ERROR_LEVEL, loggedAt } from "../fixtures.test-support.js";
import { send } from "../run-record-fixtures.test-support.js";
import {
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

describe("the real runtime plays seizure-hypoglycaemia", () => {
  it("seizure-hypoglycaemia: glucose measured and given, the post-ictal phase, waking up and the handover", async () => {
    const room = await beginScenario(OPEN, "seizure-hypoglycaemia");
    expect(await rhythmNow(room)).toBe("sinus-tachycardia");
    expect((await lastSnapshot(room)).vitals.spo2).toBe(89);

    await markMet(room, "scene-safety-head", "seizure-timing", "airway-oxygen", "glucose-measure");
    await markMet(room, "iv-access", "benzodiazepine", "iv-glucose");
    advance(room, HOLD_MS);
    expect(await lastProgress(room)).toMatchObject({ current: { id: "post-ictal" } });
    expect(await rhythmNow(room)).toBe("sinus");
    expect((await lastSnapshot(room)).vitals.hr).toBe(98);
    await markMet(room, "recovery-position", "post-ictal-assessment", "glucose-recheck");
    await markMet(room, "history-causes");
    advance(room, HOLD_MS);
    expect(await lastProgress(room)).toMatchObject({ current: { id: "awake" } });
    expect((await lastSnapshot(room)).vitals.hr).toBe(84);
    await markMet(room, "oral-carbohydrate", "neuro-recheck", "transport-decision");
    advance(room, HOLD_MS);

    expect(pathOf(room)).toEqual(["active-seizure", "post-ictal", "awake", "handover"]);
    expect(await lastProgress(room)).toMatchObject({
      status: "ended",
      current: { id: "handover" },
    });
    expect(await send(room, { type: "endRun" })).toEqual({ ok: true });
    expect(loggedAt(room.harness, ERROR_LEVEL)).toEqual([]);
  });

  it("seizure-hypoglycaemia: glucose and the benzodiazepine end the continuing seizures", async () => {
    const room = await beginScenario(OPEN, "seizure-hypoglycaemia");

    advance(room, 480_000 + HOLD_MS);
    expect(pathOf(room)).toEqual(["active-seizure", "status-epilepticus"]);
    expect(await rhythmNow(room)).toBe("sinus-tachycardia");
    expect((await lastSnapshot(room)).vitals.spo2).toBe(80);
    await markMet(room, "benzodiazepine-now", "glucose-now", "airway-ventilation");
    advance(room, HOLD_MS);
    expect(await rhythmNow(room)).toBe("sinus");
    expect(await lastProgress(room)).toMatchObject({ current: { id: "post-ictal" } });
    expect(loggedAt(room.harness, ERROR_LEVEL)).toEqual([]);
  });

  it("seizure-hypoglycaemia: eight minutes without glucose, five without treatment and five without ROSC end in asystole", async () => {
    const room = await beginScenario(OPEN, "seizure-hypoglycaemia");

    advance(room, 480_000 + HOLD_MS);
    expect(await rhythmNow(room)).toBe("sinus-tachycardia");
    advance(room, 300_000 + HOLD_MS);
    expect(await rhythmNow(room)).toBe("pea");
    advance(room, 300_000 + HOLD_MS);

    expect(pathOf(room)).toEqual([
      "active-seizure",
      "status-epilepticus",
      "pea-arrest",
      "asystole",
    ]);
    expect(await rhythmNow(room)).toBe("asystole");
    expect(await lastProgress(room)).toMatchObject({ status: "ended" });
  });

  it("seizure-hypoglycaemia: CPR, ventilation and adrenaline bring ROSC after the hypoxic arrest, post-ROSC care and the handover to intensive care", async () => {
    const room = await beginScenario(OPEN, "seizure-hypoglycaemia");

    advance(room, 480_000 + HOLD_MS);
    advance(room, 300_000 + HOLD_MS);
    expect(await rhythmNow(room)).toBe("pea");
    await markMet(room, "start-cpr", "ventilate-oxygen", "adrenaline");
    advance(room, HOLD_MS);
    expect(await lastProgress(room)).toMatchObject({ current: { id: "rosc-after-arrest" } });
    expect(await rhythmNow(room)).toBe("sinus-tachycardia");
    await markMet(
      room,
      "post-rosc-airway",
      "post-rosc-pressure",
      "post-rosc-ecg-glucose",
      "destination-icu",
    );
    advance(room, HOLD_MS);

    expect(pathOf(room)).toEqual([
      "active-seizure",
      "status-epilepticus",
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
