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

/** The time the chest may stay undecompressed before the patient arrests. */
const UNDECOMPRESSED_MS = 240_000;

/** The time the SpO2 must stay below 85 % after the decompression before the re-tension arrests the patient. */
const RETENSION_MS = 120_000;

/** The time the causes of the traumatic arrest may stay untreated before asystole. */
const UNTREATED_MS = 600_000;

describe("the real runtime plays chest-trauma", () => {
  it("chest-trauma: recognised and decompressed, reassessed with access, packaged, pre-alert and handover", async () => {
    const room = await beginScenario(OPEN, "chest-trauma");
    expect(await rhythmNow(room)).toBe("sinus-tachycardia");
    expect((await lastSnapshot(room)).vitals.hr).toBe(128);

    await markMet(room, "recognise-tension", "oxygen", "decompress-chest");
    advance(room, HOLD_MS);
    expect(await lastProgress(room)).toMatchObject({ current: { id: "decompressed" } });
    expect(await rhythmNow(room)).toBe("sinus-tachycardia");
    expect((await lastSnapshot(room)).vitals.hr).toBe(108);
    await markMet(
      room,
      "analgesia",
      "chest-wound-check",
      "ventilation-caution",
      "reassess-decompression",
      "retension-watch",
      "vascular-access",
    );
    advance(room, HOLD_MS);
    expect(await lastProgress(room)).toMatchObject({ current: { id: "packaged" } });
    expect((await lastSnapshot(room)).vitals.hr).toBe(102);
    await markMet(room, "spine-care", "reassess-en-route", "trauma-centre-alert");
    advance(room, HOLD_MS);

    expect(pathOf(room)).toEqual(["tension-pneumothorax", "decompressed", "packaged", "handover"]);
    expect(await lastProgress(room)).toMatchObject({
      status: "ended",
      current: { id: "handover" },
    });
    expect(await send(room, { type: "endRun" })).toEqual({ ok: true });
    expect(loggedAt(room.harness, ERROR_LEVEL)).toEqual([]);
  });

  it("chest-trauma: 4 minutes without decompression arrest the patient in PEA; the instructor announces ROSC and the team hands over", async () => {
    const room = await beginScenario(OPEN, "chest-trauma");
    await markMet(room, "oxygen");

    advance(room, UNDECOMPRESSED_MS + HOLD_MS);

    expect(pathOf(room)).toEqual(["tension-pneumothorax", "traumatic-arrest"]);
    expect(await rhythmNow(room)).toBe("pea");
    expect(logOfTypes(room, "scenarioTransitionProposed")).toMatchObject([
      {
        payload: {
          source: "time",
          toTitle: { en: "Traumatic arrest", cs: "Traumatická zástava" },
        },
      },
    ]);

    await markMet(room, "bilateral-decompression", "arrest-airway");
    expect(await send(room, { type: "fireTransition", transitionIndex: 2 })).toEqual({ ok: true });
    expect(await rhythmNow(room)).toBe("sinus-tachycardia");
    expect((await lastSnapshot(room)).vitals.hr).toBe(120);
    await markMet(room, "confirm-rosc", "rapid-transport");
    advance(room, HOLD_MS);

    expect(pathOf(room)).toEqual(["tension-pneumothorax", "traumatic-arrest", "rosc", "handover"]);
    expect(await lastProgress(room)).toMatchObject({
      status: "ended",
      current: { id: "handover" },
    });
    expect(loggedAt(room.harness, ERROR_LEVEL)).toEqual([]);
  });

  it("chest-trauma: after the decompression an SpO2 below 85 for 2 minutes (re-tension, set by the instructor) arrests the patient", async () => {
    const room = await beginScenario(OPEN, "chest-trauma");
    await markMet(room, "decompress-chest");
    advance(room, HOLD_MS);
    expect(await lastProgress(room)).toMatchObject({ current: { id: "decompressed" } });

    expect(await send(room, { type: "setVitals", vitals: { spo2: 70 }, transitionMs: 0 })).toEqual({
      ok: true,
    });
    advance(room, RETENSION_MS + HOLD_MS);

    expect(pathOf(room)).toEqual(["tension-pneumothorax", "decompressed", "traumatic-arrest"]);
    expect(await rhythmNow(room)).toBe("pea");
    expect(logOfTypes(room, "scenarioTransitionProposed").at(-1)).toMatchObject({
      payload: { source: "patient" },
    });
  });

  it("chest-trauma: causes untreated for 10 minutes after the arrest end in asystole", async () => {
    const room = await beginScenario(OPEN, "chest-trauma");

    advance(room, UNDECOMPRESSED_MS + HOLD_MS);
    advance(room, UNTREATED_MS + HOLD_MS);

    expect(pathOf(room)).toEqual(["tension-pneumothorax", "traumatic-arrest", "asystole"]);
    expect(await rhythmNow(room)).toBe("asystole");
    expect(await lastProgress(room)).toMatchObject({ status: "ended" });
  });
});
