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
import type { ScenarioRoom } from "./scenario-room.test-support.js";

const OPEN: GatewayHarness[] = [];

afterEach(async () => {
  for (const harness of OPEN.splice(0)) {
    await harness.close();
  }
});

/** The time a pending transition needs to fire: the hold of 5 s and up to one second of the tick. */
const HOLD_MS = 7000;

/** The time the systolic pressure must stay below 70 mmHg before the patient arrests. */
const SHOCK_MS = 180_000;

/** The time the causes of the traumatic arrest may stay untreated before asystole. */
const UNTREATED_MS = 600_000;

/** The instructor lowers the pressure by hand, as the scenario asks when the bleeding is not controlled. */
async function bleedOut(room: ScenarioRoom): Promise<void> {
  expect(
    await send(room, {
      type: "setVitals",
      vitals: { systolic: 60, diastolic: 40 },
      transitionMs: 0,
    }),
  ).toEqual({ ok: true });
  advance(room, SHOCK_MS + HOLD_MS);
}

describe("the real runtime plays trauma-haemorrhage", () => {
  it("trauma-haemorrhage: bleeding controlled, tranexamic acid and warmth, packaged, pre-alert and handover", async () => {
    const room = await beginScenario(OPEN, "trauma-haemorrhage");
    expect(await rhythmNow(room)).toBe("sinus-tachycardia");
    expect((await lastSnapshot(room)).vitals.hr).toBe(130);

    await markMet(
      room,
      "tourniquet",
      "haemostatic-dressing",
      "pelvic-binder",
      "airway-oxygen",
      "chest-check",
      "vascular-access",
    );
    advance(room, HOLD_MS);
    expect(await lastProgress(room)).toMatchObject({ current: { id: "bleeding-controlled" } });
    expect(await rhythmNow(room)).toBe("sinus-tachycardia");
    expect((await lastSnapshot(room)).vitals.hr).toBe(118);
    await markMet(
      room,
      "tranexamic-acid",
      "analgesia",
      "splinting",
      "permissive-hypotension",
      "warmed-fluids",
      "prevent-hypothermia",
    );
    advance(room, HOLD_MS);
    expect(await lastProgress(room)).toMatchObject({ current: { id: "packaged" } });
    expect((await lastSnapshot(room)).vitals.hr).toBe(105);
    await markMet(room, "reassess", "scene-time", "trauma-centre-alert");
    advance(room, HOLD_MS);

    expect(pathOf(room)).toEqual(["primary-survey", "bleeding-controlled", "packaged", "handover"]);
    expect(await lastProgress(room)).toMatchObject({
      status: "ended",
      current: { id: "handover" },
    });
    expect(await send(room, { type: "endRun" })).toEqual({ ok: true });
    expect(loggedAt(room.harness, ERROR_LEVEL)).toEqual([]);
  });

  it("trauma-haemorrhage: a systolic pressure below 70 mmHg for 3 minutes arrests the patient in PEA; the instructor announces ROSC and the team hands over", async () => {
    const room = await beginScenario(OPEN, "trauma-haemorrhage");
    await markMet(room, "airway-oxygen");

    await bleedOut(room);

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

    await markMet(room, "arrest-bleeding", "arrest-airway", "arrest-decompression");
    expect(await send(room, { type: "fireTransition", transitionIndex: 2 })).toEqual({ ok: true });
    expect(await rhythmNow(room)).toBe("sinus-tachycardia");
    expect((await lastSnapshot(room)).vitals.hr).toBe(125);
    await markMet(room, "confirm-rosc", "continue-volume", "rapid-transport");
    advance(room, HOLD_MS);

    expect(pathOf(room)).toEqual([
      "primary-survey",
      "traumatic-arrest",
      "rosc-after-arrest",
      "handover",
    ]);
    expect(await lastProgress(room)).toMatchObject({
      status: "ended",
      current: { id: "handover" },
    });
    expect(loggedAt(room.harness, ERROR_LEVEL)).toEqual([]);
  });

  it("trauma-haemorrhage: causes untreated for 10 minutes after the arrest end in asystole", async () => {
    const room = await beginScenario(OPEN, "trauma-haemorrhage");

    await bleedOut(room);
    advance(room, UNTREATED_MS + HOLD_MS);

    expect(pathOf(room)).toEqual(["primary-survey", "traumatic-arrest", "asystole"]);
    expect(await rhythmNow(room)).toBe("asystole");
    expect(await lastProgress(room)).toMatchObject({ status: "ended" });
  });
});
