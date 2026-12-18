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

describe("the real runtime plays anaphylaxis", () => {
  it("anaphylaxis: adrenaline IM, the repeat dose and fluids, the improving patient and the handover", async () => {
    const room = await beginScenario(OPEN, "anaphylaxis");
    expect(await rhythmNow(room)).toBe("sinus-tachycardia");
    expect((await lastSnapshot(room)).vitals.hr).toBe(128);

    await markMet(room, "remove-trigger", "call-for-help", "position", "oxygen", "adrenaline-im");
    advance(room, HOLD_MS);
    expect(await lastProgress(room)).toMatchObject({ current: { id: "persistent" } });
    expect(await rhythmNow(room)).toBe("sinus-tachycardia");
    expect((await lastSnapshot(room)).vitals.hr).toBe(118);
    await markMet(room, "reassess", "fluids", "salbutamol", "adrenaline-repeat");
    advance(room, HOLD_MS);
    expect(await lastProgress(room)).toMatchObject({ current: { id: "improving" } });
    expect(await rhythmNow(room)).toBe("sinus");
    expect((await lastSnapshot(room)).vitals.hr).toBe(100);
    expect((await lastSnapshot(room)).vitals.spo2).toBe(96);
    await markMet(room, "keep-lying", "antihistamine", "observation-plan", "document");
    advance(room, HOLD_MS);

    expect(pathOf(room)).toEqual(["anaphylaxis", "persistent", "improving", "handover"]);
    expect(await rhythmNow(room)).toBe("sinus");
    expect(await lastProgress(room)).toMatchObject({
      status: "ended",
      current: { id: "handover" },
    });
    expect(await send(room, { type: "endRun" })).toEqual({ ok: true });
    expect(loggedAt(room.harness, ERROR_LEVEL)).toEqual([]);
  });

  it("anaphylaxis: no improvement after two IM doses, the instructor opens the refractory phase, the infusion works", async () => {
    const room = await beginScenario(OPEN, "anaphylaxis");

    await markMet(room, "adrenaline-im");
    advance(room, HOLD_MS);
    expect(await lastProgress(room)).toMatchObject({ current: { id: "persistent" } });
    await markMet(room, "adrenaline-repeat");
    expect(await send(room, { type: "fireTransition", transitionIndex: 3 })).toEqual({ ok: true });
    expect(await rhythmNow(room)).toBe("sinus-tachycardia");
    expect((await lastSnapshot(room)).vitals.hr).toBe(124);
    await markMet(room, "adrenaline-infusion", "expert-help", "more-fluids");
    advance(room, HOLD_MS);

    expect(pathOf(room)).toEqual(["anaphylaxis", "persistent", "refractory", "improving"]);
    expect(await rhythmNow(room)).toBe("sinus");
    expect(loggedAt(room.harness, ERROR_LEVEL)).toEqual([]);
  });

  it("anaphylaxis: six minutes without adrenaline end in an arrest with PEA, then ROSC by the instructor", async () => {
    const room = await beginScenario(OPEN, "anaphylaxis");

    advance(room, 360_000 + HOLD_MS);
    expect(pathOf(room)).toEqual(["anaphylaxis", "pea-arrest"]);
    expect(await rhythmNow(room)).toBe("pea");
    expect(await send(room, { type: "fireTransition", transitionIndex: 1 })).toEqual({ ok: true });

    expect(pathOf(room)).toEqual(["anaphylaxis", "pea-arrest", "rosc"]);
    expect(await rhythmNow(room)).toBe("sinus-tachycardia");
    expect((await lastSnapshot(room)).vitals.hr).toBe(112);
    expect(await lastProgress(room)).toMatchObject({ status: "ended", current: { id: "rosc" } });
    expect(loggedAt(room.harness, ERROR_LEVEL)).toEqual([]);
  });

  it("anaphylaxis: a systolic pressure below 60 mmHg for three minutes ends in an arrest with PEA, then asystole", async () => {
    const room = await beginScenario(OPEN, "anaphylaxis");

    expect(
      await send(room, { type: "setVitals", vitals: { systolic: 52 }, transitionMs: 0 }),
    ).toEqual({ ok: true });
    advance(room, 180_000 + HOLD_MS);
    expect(pathOf(room)).toEqual(["anaphylaxis", "pea-arrest"]);
    expect(await rhythmNow(room)).toBe("pea");
    advance(room, 480_000 + HOLD_MS);

    expect(pathOf(room)).toEqual(["anaphylaxis", "pea-arrest", "asystole"]);
    expect(await rhythmNow(room)).toBe("asystole");
    expect(await lastProgress(room)).toMatchObject({ status: "ended" });
  });
});
