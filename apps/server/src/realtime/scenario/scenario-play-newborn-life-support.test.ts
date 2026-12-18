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

describe("the real runtime plays newborn-life-support", () => {
  it("newborn-life-support: inflation breaths, ventilation, compressions 3:1 with adrenaline, a rising heart rate, recovery and the handover", async () => {
    const room = await beginScenario(OPEN, "newborn-life-support");
    expect(await rhythmNow(room)).toBe("sinus-bradycardia");
    expect((await lastSnapshot(room)).vitals.hr).toBe(50);

    await markMet(
      room,
      "dry-and-stimulate",
      "keep-warm",
      "cord-clamp",
      "assess",
      "inflation-breaths",
    );
    advance(room, HOLD_MS);
    expect(await lastProgress(room)).toMatchObject({ current: { id: "ventilation-hr-low" } });
    expect((await lastSnapshot(room)).vitals.spo2).toBe(62);
    await markMet(room, "reassess-heart-rate", "ventilation-breaths", "two-person-airway");
    advance(room, HOLD_MS);
    expect(await lastProgress(room)).toMatchObject({ current: { id: "compressions" } });
    expect(await rhythmNow(room)).toBe("sinus-bradycardia");
    await markMet(
      room,
      "compressions-3-1",
      "oxygen-100",
      "adrenaline",
      "reassess-during-compressions",
    );
    advance(room, HOLD_MS);
    expect(await rhythmNow(room)).toBe("sinus");
    expect((await lastSnapshot(room)).vitals.hr).toBe(90);
    await markMet(room, "stop-compressions", "titrate-oxygen", "glucose", "pre-alert");
    advance(room, HOLD_MS);
    expect(await rhythmNow(room)).toBe("sinus-tachycardia");
    expect((await lastSnapshot(room)).vitals.hr).toBe(150);
    expect((await lastSnapshot(room)).vitals.spo2).toBe(90);
    await markMet(room, "wean-oxygen", "skin-to-skin", "record-times");
    advance(room, HOLD_MS);

    expect(pathOf(room)).toEqual([
      "born-not-breathing",
      "ventilation-hr-low",
      "compressions",
      "heart-rate-rising",
      "recovered",
      "handover",
    ]);
    expect(await lastProgress(room)).toMatchObject({
      status: "ended",
      current: { id: "handover" },
    });
    expect((await lastSnapshot(room)).vitals.hr).toBe(140);
    expect(await send(room, { type: "endRun" })).toEqual({ ok: true });
    expect(loggedAt(room.harness, ERROR_LEVEL)).toEqual([]);
  });

  it("newborn-life-support: the instructor announces a heart rate above 60 during the compressions", async () => {
    const room = await beginScenario(OPEN, "newborn-life-support");

    await markMet(room, "assess", "inflation-breaths");
    advance(room, HOLD_MS);
    expect(await send(room, { type: "fireTransition", transitionIndex: 2 })).toEqual({ ok: true });
    expect(await lastProgress(room)).toMatchObject({ current: { id: "compressions" } });
    await markMet(room, "compressions-3-1");
    expect(await send(room, { type: "fireTransition", transitionIndex: 2 })).toEqual({ ok: true });

    expect(pathOf(room)).toEqual([
      "born-not-breathing",
      "ventilation-hr-low",
      "compressions",
      "heart-rate-rising",
    ]);
    expect(await rhythmNow(room)).toBe("sinus");
    expect(await lastProgress(room)).toMatchObject({ status: "running" });
    expect(loggedAt(room.harness, ERROR_LEVEL)).toEqual([]);
  });

  it("newborn-life-support: five minutes without effective ventilation end in asystole", async () => {
    const room = await beginScenario(OPEN, "newborn-life-support");

    await markMet(room, "dry-and-stimulate", "keep-warm");
    advance(room, 300_000 + HOLD_MS);

    expect(pathOf(room)).toEqual(["born-not-breathing", "asystole"]);
    expect(await rhythmNow(room)).toBe("asystole");
    expect(await lastProgress(room)).toMatchObject({ status: "ended" });
  });
});
