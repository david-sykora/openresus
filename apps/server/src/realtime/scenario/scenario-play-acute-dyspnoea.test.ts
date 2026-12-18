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
import type { ScenarioRoom } from "./scenario-room.test-support.js";

const OPEN: GatewayHarness[] = [];

afterEach(async () => {
  for (const harness of OPEN.splice(0)) {
    await harness.close();
  }
});

/** The time a pending transition needs to fire: the hold of 5 s and up to one second of the tick. */
const HOLD_MS = 7000;

/** The instructor lowers the SpO2 by hand, as when the team gives neither oxygen nor CPAP. */
async function lowerSpo2(room: ScenarioRoom): Promise<void> {
  expect(await send(room, { type: "setVitals", vitals: { spo2: 72 }, transitionMs: 0 })).toEqual({
    ok: true,
  });
}

describe("the real runtime plays acute-dyspnoea", () => {
  it("acute-dyspnoea: sitting up with oxygen, the 12-lead, CPAP and the nitrate, the diuretic, the improving patient and the handover", async () => {
    const room = await beginScenario(OPEN, "acute-dyspnoea");
    expect(await rhythmNow(room)).toBe("sinus-tachycardia");
    expect((await lastSnapshot(room)).vitals.hr).toBe(118);
    expect((await lastSnapshot(room)).vitals.spo2).toBe(84);

    await markMet(room, "assess", "sit-up-oxygen", "iv-access");
    expect(
      await action(room, "twelveLeadAcquired", {
        reportId: "623e4567-e89b-42d3-a456-426614174006",
        windowStartMs: 0,
        ageYears: 68,
        ageDefaulted: false,
        sex: "male",
        sexDefaulted: false,
      }),
    ).toEqual({ ok: true });
    await markMet(room, "cpap", "nitrate");
    advance(room, HOLD_MS);
    expect(await lastProgress(room)).toMatchObject({ current: { id: "on-cpap" } });
    expect(await rhythmNow(room)).toBe("sinus-tachycardia");
    expect((await lastSnapshot(room)).vitals.hr).toBe(108);
    await markMet(room, "diuretic", "avoid-opioids", "trigger-search", "titrate-nitrate");
    await markMet(room, "watch-exhaustion");
    advance(room, HOLD_MS);
    expect(await lastProgress(room)).toMatchObject({ current: { id: "improving" } });
    expect(await rhythmNow(room)).toBe("sinus");
    expect((await lastSnapshot(room)).vitals.hr).toBe(98);
    expect((await lastSnapshot(room)).vitals.spo2).toBe(95);
    await markMet(room, "pre-alert", "continue-cpap", "reassess-improving");
    advance(room, HOLD_MS);

    expect(pathOf(room)).toEqual(["respiratory-distress", "on-cpap", "improving", "handover"]);
    expect(await rhythmNow(room)).toBe("sinus");
    expect(await lastProgress(room)).toMatchObject({
      status: "ended",
      current: { id: "handover" },
    });
    expect(await send(room, { type: "endRun" })).toEqual({ ok: true });
    expect(loggedAt(room.harness, ERROR_LEVEL)).toEqual([]);
  });

  it("acute-dyspnoea: SpO2 below 80 % for four minutes exhausts the patient; rescue ventilation brings him back to the improving phase", async () => {
    const room = await beginScenario(OPEN, "acute-dyspnoea");

    await lowerSpo2(room);
    advance(room, 240_000 + HOLD_MS);
    expect(pathOf(room)).toEqual(["respiratory-distress", "exhaustion"]);
    expect(await rhythmNow(room)).toBe("sinus-bradycardia");
    expect((await lastSnapshot(room)).vitals.hr).toBe(40);
    expect((await lastSnapshot(room)).vitals.spo2).toBe(70);
    await markMet(room, "bag-mask", "treat-hypoxia-first");
    advance(room, HOLD_MS);

    expect(pathOf(room)).toEqual(["respiratory-distress", "exhaustion", "improving"]);
    expect(await rhythmNow(room)).toBe("sinus");
    expect((await lastSnapshot(room)).vitals.hr).toBe(98);
    expect(loggedAt(room.harness, ERROR_LEVEL)).toEqual([]);
  });

  it("acute-dyspnoea: untreated exhaustion ends in an arrest with PEA and then asystole", async () => {
    const room = await beginScenario(OPEN, "acute-dyspnoea");

    await lowerSpo2(room);
    advance(room, 240_000 + HOLD_MS);
    expect(pathOf(room)).toEqual(["respiratory-distress", "exhaustion"]);
    advance(room, 180_000 + HOLD_MS);
    expect(pathOf(room)).toEqual(["respiratory-distress", "exhaustion", "pea-arrest"]);
    expect(await rhythmNow(room)).toBe("pea");
    advance(room, 480_000 + HOLD_MS);

    expect(pathOf(room)).toEqual(["respiratory-distress", "exhaustion", "pea-arrest", "asystole"]);
    expect(await rhythmNow(room)).toBe("asystole");
    expect(await lastProgress(room)).toMatchObject({ status: "ended" });
  });

  it("acute-dyspnoea: the instructor can enter the ROSC phase, the patient takes its rhythm and rate", async () => {
    const room = await beginScenario(OPEN, "acute-dyspnoea");

    expect(await send(room, { type: "goToPhase", phaseId: "rosc" })).toEqual({ ok: true });

    expect(await rhythmNow(room)).toBe("sinus-tachycardia");
    expect((await lastSnapshot(room)).vitals.hr).toBe(110);
    expect(await lastProgress(room)).toMatchObject({ status: "ended", current: { id: "rosc" } });
    expect(loggedAt(room.harness, ERROR_LEVEL)).toEqual([]);
  });
});
