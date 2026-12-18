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

/** The time the team has to start ventilating before the hypoxic arrest. */
const NO_VENTILATION_MS = 180_000;

describe("the real runtime plays poisoning", () => {
  it("poisoning: ventilation first, naloxone, glucose, the 12-lead, observation and the handover", async () => {
    const room = await beginScenario(OPEN, "poisoning");
    expect(await rhythmNow(room)).toBe("sinus-bradycardia");
    expect((await lastSnapshot(room)).vitals).toMatchObject({ hr: 52, spo2: 78 });

    await markMet(room, "scene-safety", "recognise-opioid", "ventilate-first");
    advance(room, HOLD_MS);
    expect(await lastProgress(room)).toMatchObject({ current: { id: "ventilated" } });
    expect(await rhythmNow(room)).toBe("sinus-bradycardia");
    expect((await lastSnapshot(room)).vitals).toMatchObject({ hr: 58, spo2: 93 });
    await markMet(room, "iv-access", "naloxone");
    advance(room, HOLD_MS);
    expect(await lastProgress(room)).toMatchObject({ current: { id: "breathing-drowsy" } });
    expect(await rhythmNow(room)).toBe("sinus");
    expect((await lastSnapshot(room)).vitals.hr).toBe(78);
    await markMet(room, "glucose", "temperature", "observe-resedation");
    expect(
      await action(room, "twelveLeadAcquired", {
        reportId: "723e4567-e89b-42d3-a456-426614174006",
        windowStartMs: 0,
        ageYears: 24,
        ageDefaulted: false,
        sex: "female",
        sexDefaulted: false,
      }),
    ).toEqual({ ok: true });
    advance(room, HOLD_MS);
    expect(await lastProgress(room)).toMatchObject({ current: { id: "awake-observed" } });
    expect((await lastSnapshot(room)).vitals.hr).toBe(84);
    await markMet(room, "poison-centre", "transport-awake", "monitor-en-route", "pre-alert");
    advance(room, HOLD_MS);

    expect(pathOf(room)).toEqual([
      "unresponsive",
      "ventilated",
      "breathing-drowsy",
      "awake-observed",
      "handover",
    ]);
    expect(await lastProgress(room)).toMatchObject({
      status: "ended",
      current: { id: "handover" },
    });
    expect(await send(room, { type: "endRun" })).toEqual({ ok: true });
    expect(loggedAt(room.harness, ERROR_LEVEL)).toEqual([]);
  });

  it("poisoning: three minutes without ventilation end in a hypoxic PEA, then asystole", async () => {
    const room = await beginScenario(OPEN, "poisoning");

    advance(room, NO_VENTILATION_MS + HOLD_MS);
    expect(pathOf(room)).toEqual(["unresponsive", "hypoxic-arrest"]);
    expect(await rhythmNow(room)).toBe("pea");

    advance(room, 300_000 + HOLD_MS);

    expect(pathOf(room)).toEqual(["unresponsive", "hypoxic-arrest", "asystole"]);
    expect(await rhythmNow(room)).toBe("asystole");
    expect(await lastProgress(room)).toMatchObject({ status: "ended" });
  });

  it("poisoning: CPR with ventilation and adrenaline bring ROSC after the hypoxic arrest, then the handover", async () => {
    const room = await beginScenario(OPEN, "poisoning");

    advance(room, NO_VENTILATION_MS + HOLD_MS);
    expect(await rhythmNow(room)).toBe("pea");
    await markMet(room, "cpr-ventilation", "adrenaline", "cpr-not-delayed");
    advance(room, HOLD_MS);
    expect(await rhythmNow(room)).toBe("sinus-tachycardia");
    expect((await lastSnapshot(room)).vitals.hr).toBe(110);
    await markMet(room, "post-rosc-care", "destination-icu");
    advance(room, HOLD_MS);

    expect(pathOf(room)).toEqual([
      "unresponsive",
      "hypoxic-arrest",
      "rosc-after-arrest",
      "handover",
    ]);
    expect(await rhythmNow(room)).toBe("sinus");
    expect(await lastProgress(room)).toMatchObject({ status: "ended" });
    expect(loggedAt(room.harness, ERROR_LEVEL)).toEqual([]);
  });
});
