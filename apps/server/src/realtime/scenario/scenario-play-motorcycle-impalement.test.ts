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

/** The time the systolic pressure must stay below 60 mmHg before the shock worsens. */
const SHOCK_MS = 120_000;

/** The time the worsening shock may stay untreated before the patient arrests. */
const UNTREATED_MS = 600_000;

/** Marks the tasks and waits for the hold of the task transition they complete. */
async function markAndHold(room: ScenarioRoom, ...tasks: readonly string[]): Promise<void> {
  await markMet(room, ...tasks);
  advance(room, HOLD_MS);
}

async function hrNow(room: ScenarioRoom): Promise<number | null> {
  advance(room, 500);
  return (await lastSnapshot(room)).vitals.hr;
}

/** The team reaches the circulation: scene, airway and breathing done. */
async function toCirculation(room: ScenarioRoom): Promise<void> {
  await markAndHold(room, "mils-first-contact", "general-impression");
  await markAndHold(room, "jaw-thrust", "spinal-motion-restriction", "oxygen");
  await markAndHold(room, "chest-auscultation", "tension-excluded");
}

/** The instructor lowers the pressure by hand, as the shock deepens. */
async function deepenShock(room: ScenarioRoom): Promise<void> {
  expect(
    await send(room, {
      type: "setVitals",
      vitals: { systolic: 55, diastolic: 35 },
      transitionMs: 0,
    }),
  ).toEqual({ ok: true });
  advance(room, SHOCK_MS + HOLD_MS);
}

describe("the real runtime plays motorcycle-impalement", () => {
  it("motorcycle-impalement: XABCDE with the impaled stick cut, shock care, packaging and the handover", async () => {
    const room = await beginScenario(OPEN, "motorcycle-impalement");
    expect(await hrNow(room)).toBe(124);
    expect((await lastSnapshot(room)).vitals.spo2).toBe(88);

    await toCirculation(room);
    expect(await lastProgress(room)).toMatchObject({ current: { id: "circulation" } });
    expect(await hrNow(room)).toBe(132);
    await markAndHold(room, "back-check", "vascular-access");
    expect(await lastProgress(room)).toMatchObject({ current: { id: "shock-care" } });
    await markAndHold(
      room,
      "object-stabilised",
      "fire-brigade-cut",
      "permissive-fluids",
      "analgesia",
    );
    await markAndHold(room, "gcs", "pupils", "motor-sensory");
    expect(await lastProgress(room)).toMatchObject({ current: { id: "packaging" } });
    expect(await hrNow(room)).toBe(118);
    await markAndHold(
      room,
      "scoop-transfer",
      "vacuum-mattress",
      "reassess-after-move",
      "transport-plan",
    );

    expect(pathOf(room)).toEqual([
      "scene-arrival",
      "airway",
      "breathing",
      "circulation",
      "shock-care",
      "disability-exposure",
      "packaging",
      "departure",
    ]);
    expect(await lastProgress(room)).toMatchObject({
      status: "ended",
      current: { id: "departure" },
    });
    expect(await send(room, { type: "endRun" })).toEqual({ ok: true });
    expect(loggedAt(room.harness, ERROR_LEVEL)).toEqual([]);
  });

  it("motorcycle-impalement: a systolic pressure below 60 mmHg for 2 minutes worsens the shock; volume and noradrenaline lead to the departure", async () => {
    const room = await beginScenario(OPEN, "motorcycle-impalement");
    await toCirculation(room);

    await deepenShock(room);

    expect(pathOf(room)).toEqual([
      "scene-arrival",
      "airway",
      "breathing",
      "circulation",
      "shock-worsening",
    ]);
    expect(await hrNow(room)).toBe(142);
    expect(logOfTypes(room, "scenarioTransitionProposed").at(-1)).toMatchObject({
      payload: { source: "patient" },
    });
    await markAndHold(room, "worsening-reassess", "worsening-bolus", "noradrenaline");

    expect(pathOf(room).at(-1)).toBe("departure");
    expect(await lastProgress(room)).toMatchObject({ status: "ended" });
    expect(loggedAt(room.harness, ERROR_LEVEL)).toEqual([]);
  });

  it("motorcycle-impalement: the worsening shock untreated for 10 minutes ends in a traumatic arrest", async () => {
    const room = await beginScenario(OPEN, "motorcycle-impalement");
    await toCirculation(room);

    await deepenShock(room);
    advance(room, UNTREATED_MS + HOLD_MS);

    expect(pathOf(room).slice(-2)).toEqual(["shock-worsening", "traumatic-arrest"]);
    advance(room, 500);
    expect((await lastSnapshot(room)).rhythm.id).toBe("pea");
    expect(await lastProgress(room)).toMatchObject({ status: "ended" });
  });
});
