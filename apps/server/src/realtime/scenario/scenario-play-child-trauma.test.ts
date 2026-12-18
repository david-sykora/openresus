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

describe("the real runtime plays child-trauma", () => {
  it("child-trauma: XABCDE with bleeding control, access, tranexamic acid and bolus, packaging, pre-alert and handover", async () => {
    const room = await beginScenario(OPEN, "child-trauma");
    expect(await rhythmNow(room)).toBe("sinus-tachycardia");
    expect((await lastSnapshot(room)).vitals.hr).toBe(150);
    expect((await lastSnapshot(room)).vitals.systolic).toBe(85);

    await markMet(room, "catastrophic-bleeding", "cervical-spine", "airway-oxygen", "chest-check");
    await markMet(room, "shock-recognition", "access", "tranexamic-acid", "fluid-bolus");
    advance(room, HOLD_MS);
    expect(await lastProgress(room)).toMatchObject({ current: { id: "bleeding-controlled" } });
    expect(await rhythmNow(room)).toBe("sinus-tachycardia");
    expect((await lastSnapshot(room)).vitals.hr).toBe(135);
    expect((await lastSnapshot(room)).vitals.systolic).toBe(90);
    await markMet(
      room,
      "pelvic-binder",
      "femur-splint",
      "analgesia",
      "disability",
      "exposure-warmth",
    );
    advance(room, HOLD_MS);
    expect(await lastProgress(room)).toMatchObject({ current: { id: "packaged" } });
    expect((await lastSnapshot(room)).vitals.hr).toBe(125);
    await markMet(
      room,
      "spinal-motion-restriction",
      "scene-time",
      "trauma-centre-alert",
      "reassess-en-route",
    );
    advance(room, HOLD_MS);

    expect(pathOf(room)).toEqual(["primary-survey", "bleeding-controlled", "packaged", "handover"]);
    expect(await lastProgress(room)).toMatchObject({
      status: "ended",
      current: { id: "handover" },
    });
    expect(await send(room, { type: "endRun" })).toEqual({ ok: true });
    expect(loggedAt(room.harness, ERROR_LEVEL)).toEqual([]);
  });

  it("child-trauma: a systolic pressure below 70 mmHg for 3 minutes leads to the traumatic arrest, the four causes treated bring ROSC", async () => {
    const room = await beginScenario(OPEN, "child-trauma");

    expect(
      await send(room, { type: "setVitals", vitals: { systolic: 65 }, transitionMs: 0 }),
    ).toEqual({ ok: true });
    advance(room, 150_000);
    expect(pathOf(room)).toEqual(["primary-survey"]);

    advance(room, 30_000 + HOLD_MS);
    expect(pathOf(room)).toEqual(["primary-survey", "traumatic-arrest"]);
    expect(await rhythmNow(room)).toBe("pea");
    expect(logOfTypes(room, "scenarioTransitionProposed")).toMatchObject([
      {
        payload: {
          source: "patient",
          toTitle: { en: "Traumatic arrest", cs: "Traumatická zástava" },
        },
      },
    ]);

    await markMet(room, "arrest-bleeding", "arrest-airway", "arrest-decompress", "arrest-volume");
    advance(room, HOLD_MS);
    expect(pathOf(room)).toEqual(["primary-survey", "traumatic-arrest", "rosc"]);
    expect(await rhythmNow(room)).toBe("sinus-tachycardia");
    expect((await lastSnapshot(room)).vitals.hr).toBe(140);
    expect(await lastProgress(room)).toMatchObject({ status: "ended", current: { id: "rosc" } });
    expect(loggedAt(room.harness, ERROR_LEVEL)).toEqual([]);
  });

  it("child-trauma: the causes untreated for 10 minutes end the traumatic arrest in asystole", async () => {
    const room = await beginScenario(OPEN, "child-trauma");

    expect(await send(room, { type: "goToPhase", phaseId: "traumatic-arrest" })).toEqual({
      ok: true,
    });
    expect(await rhythmNow(room)).toBe("pea");
    advance(room, 600_000 + HOLD_MS);

    expect(pathOf(room)).toEqual(["primary-survey", "traumatic-arrest", "asystole"]);
    expect(await rhythmNow(room)).toBe("asystole");
    expect(await lastProgress(room)).toMatchObject({ status: "ended" });
    expect(loggedAt(room.harness, ERROR_LEVEL)).toEqual([]);
  });
});
