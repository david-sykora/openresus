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

/** The time transitions of the red branch fire after 5 minutes in the phase. */
const FIVE_MINUTES_MS = 300_000;

/** Marks the transport tasks of `packaged`, so the scenario ends in `handover`. */
async function completeTransport(room: ScenarioRoom): Promise<void> {
  await markMet(
    room,
    "destination-neurosurgery",
    "neurosurgical-alert",
    "hypothermia-prevention",
    "en-route-checks",
  );
  advance(room, HOLD_MS);
}

describe("the real runtime plays head-injury", () => {
  it("head-injury: airway and GCS within 5 minutes, targets kept at GCS 7, packaged, pre-alert and the handover", async () => {
    const room = await beginScenario(OPEN, "head-injury");
    expect(await rhythmNow(room)).toBe("sinus-bradycardia");
    expect((await lastSnapshot(room)).vitals).toMatchObject({ hr: 52, spo2: 90, etco2: 50 });

    await markMet(room, "cervical-spine", "gcs-pupils", "glucose", "scalp-wound");
    advance(room, 60_000);
    expect(pathOf(room)).toEqual(["primary-survey"]);
    await markMet(room, "airway-ventilation");
    advance(room, HOLD_MS);
    expect(await lastProgress(room)).toMatchObject({ current: { id: "airway-secured" } });
    expect(await rhythmNow(room)).toBe("sinus-bradycardia");
    expect((await lastSnapshot(room)).vitals).toMatchObject({ hr: 56, spo2: 97, etco2: 38 });

    await markMet(room, "head-elevation", "drug-assisted-airway", "analgesia-antiemetic");
    await markMet(room, "normocapnia", "avoid-hypotension", "repeat-gcs-pupils");
    advance(room, HOLD_MS);
    expect(await lastProgress(room)).toMatchObject({ current: { id: "packaged" } });
    expect(await rhythmNow(room)).toBe("sinus");
    expect((await lastSnapshot(room)).vitals).toMatchObject({ hr: 64, systolic: 130 });

    await completeTransport(room);

    expect(pathOf(room)).toEqual(["primary-survey", "airway-secured", "packaged", "handover"]);
    expect(await rhythmNow(room)).toBe("sinus");
    expect((await lastSnapshot(room)).vitals.hr).toBe(68);
    expect(await lastProgress(room)).toMatchObject({
      status: "ended",
      current: { id: "handover" },
    });
    expect(await send(room, { type: "endRun" })).toEqual({ ok: true });
    expect(loggedAt(room.harness, ERROR_LEVEL)).toEqual([]);
  });

  it("head-injury: ventilation not controlled for 5 minutes herniates, then PEA and asystole by time", async () => {
    const room = await beginScenario(OPEN, "head-injury");
    await markMet(room, "cervical-spine", "glucose");

    advance(room, FIVE_MINUTES_MS + HOLD_MS);
    expect(pathOf(room)).toEqual(["primary-survey", "herniation"]);
    expect(await rhythmNow(room)).toBe("sinus-bradycardia");
    expect((await lastSnapshot(room)).vitals).toMatchObject({ hr: 36, systolic: 190 });
    expect(logOfTypes(room, "scenarioTransitionProposed")).toMatchObject([
      {
        payload: { source: "time", toTitle: { en: "Signs of herniation", cs: "Známky herniace" } },
      },
    ]);

    advance(room, FIVE_MINUTES_MS + HOLD_MS);
    expect(pathOf(room)).toEqual(["primary-survey", "herniation", "pea-arrest"]);
    expect(await rhythmNow(room)).toBe("pea");

    advance(room, FIVE_MINUTES_MS + HOLD_MS);
    expect(pathOf(room)).toEqual(["primary-survey", "herniation", "pea-arrest", "asystole"]);
    expect(await rhythmNow(room)).toBe("asystole");
    expect(await lastProgress(room)).toMatchObject({
      status: "ended",
      current: { id: "asystole" },
    });
    expect(loggedAt(room.harness, ERROR_LEVEL)).toEqual([]);
  });

  it("head-injury: SpO2 below 85 % for 3 minutes herniates before the 5 minutes are up", async () => {
    const room = await beginScenario(OPEN, "head-injury");
    expect(await send(room, { type: "setVitals", vitals: { spo2: 80 }, transitionMs: 0 })).toEqual({
      ok: true,
    });

    advance(room, 150_000);
    expect(pathOf(room)).toEqual(["primary-survey"]);
    advance(room, 30_000 + HOLD_MS);

    expect(pathOf(room)).toEqual(["primary-survey", "herniation"]);
    expect(await rhythmNow(room)).toBe("sinus-bradycardia");
    expect(logOfTypes(room, "scenarioTransitionProposed")).toMatchObject([
      { payload: { source: "patient", toTitle: { en: "Signs of herniation" } } },
    ]);
  });

  it("head-injury: the treated herniation brings the patient back to the moving phase and the team hands over", async () => {
    const room = await beginScenario(OPEN, "head-injury");
    advance(room, FIVE_MINUTES_MS + HOLD_MS);
    expect(pathOf(room)).toEqual(["primary-survey", "herniation"]);
    await markMet(room, "brief-hyperventilation", "hypertonic-agent", "immediate-transport");

    advance(room, HOLD_MS);
    expect(await rhythmNow(room)).toBe("sinus");
    expect((await lastSnapshot(room)).vitals).toMatchObject({ hr: 64, spo2: 97 });

    await completeTransport(room);

    expect(pathOf(room)).toEqual(["primary-survey", "herniation", "packaged", "handover"]);
    expect(await lastProgress(room)).toMatchObject({
      status: "ended",
      current: { id: "handover" },
    });
    expect(loggedAt(room.harness, ERROR_LEVEL)).toEqual([]);
  });

  it("head-injury: ROSC fired by the instructor in PEA ends the branch in a non-red phase", async () => {
    const room = await beginScenario(OPEN, "head-injury");
    advance(room, 2 * (FIVE_MINUTES_MS + HOLD_MS));
    expect(pathOf(room)).toEqual(["primary-survey", "herniation", "pea-arrest"]);

    expect(await send(room, { type: "fireTransition", transitionIndex: 1 })).toEqual({ ok: true });

    expect(pathOf(room)).toEqual([
      "primary-survey",
      "herniation",
      "pea-arrest",
      "rosc-after-arrest",
    ]);
    expect(await rhythmNow(room)).toBe("sinus-tachycardia");
    expect((await lastSnapshot(room)).vitals).toMatchObject({ hr: 112, systolic: 96 });
    expect(await lastProgress(room)).toMatchObject({
      status: "ended",
      current: { id: "rosc-after-arrest" },
    });
  });
});
