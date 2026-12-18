import { describe, expect, it } from "vitest";

import { POST_SHOCK_ISOELECTRIC_PAUSE_MS } from "@openresus/physiology";
import { PresetIdSchema, RhythmIdSchema, SessionTimeMsSchema } from "@openresus/protocol";
import type { DeviceAction, PatientSnapshot, ShockOutcome } from "@openresus/protocol";

import {
  command,
  createRuntimeFixture,
  deviceAction,
  FIXTURE_SENDER,
  lastOf,
  tickFor,
} from "./fixtures.test-support.js";
import { TICK_INTERVAL_MS } from "./patient-session-runtime.js";
import { PostShockPause, shockOutcomeCommand } from "./post-shock-pause.js";

import type { RuntimeFixture } from "./fixtures.test-support.js";

const PAUSE_MS = POST_SHOCK_ISOELECTRIC_PAUSE_MS;
const VF: ShockOutcome = { kind: "rhythm", rhythmId: RhythmIdSchema.parse("vf") };
const ROSC: ShockOutcome = { kind: "preset", presetId: PresetIdSchema.parse("rosc") };

function at(ms: number): ReturnType<typeof SessionTimeMsSchema.parse> {
  return SessionTimeMsSchema.parse(ms);
}

/** Shocks the fixture's patient with an outcome at its session time, as the gateway does for a shock. */
function shockWith(fixture: RuntimeFixture, outcome: ShockOutcome): void {
  const now = at(fixture.clock.now());
  fixture.runtime.handleDeviceAction(FIXTURE_SENDER, shockAction());
  expect(fixture.runtime.handleShockOutcome(outcome, now)).toMatchObject({ ok: true });
}

function shockAction(): DeviceAction {
  return deviceAction({
    type: "defibrillate",
    energyJ: 200,
    synchronized: false,
    shockNumber: 1,
    at: 0,
  });
}

function rhythmNow(fixture: RuntimeFixture): string {
  return lastOf(fixture.published).rhythm.id;
}

describe("PostShockPause", () => {
  it("hands out a scheduled outcome from its due time on, once", () => {
    const pause = new PostShockPause(undefined, 0);
    pause.schedule({ outcome: VF, dueAtMs: 2000 });

    expect(pause.takeDue(1999)).toBeUndefined();
    expect(pause.takeDue(2000)).toEqual(VF);
    expect(pause.takeDue(2000)).toBeUndefined();
  });

  it("hands out the outcome at a time later than the due time as well", () => {
    const pause = new PostShockPause(undefined, 0);
    pause.schedule({ outcome: VF, dueAtMs: 2000 });

    expect(pause.takeDue(2250)).toEqual(VF);
  });

  it("hands out nothing when nothing was scheduled", () => {
    expect(new PostShockPause(undefined, 0).takeDue(10_000)).toBeUndefined();
  });

  it("lets a newer outcome replace the waiting one", () => {
    const pause = new PostShockPause(undefined, 0);
    pause.schedule({ outcome: VF, dueAtMs: 2000 });
    pause.schedule({ outcome: ROSC, dueAtMs: 3000 });

    expect(pause.takeDue(2000)).toBeUndefined();
    expect(pause.takeDue(3000)).toEqual(ROSC);
  });

  it("drops the waiting outcome on cancel, and cancel without one is harmless", () => {
    const pause = new PostShockPause(undefined, 0);
    pause.cancel();
    pause.schedule({ outcome: VF, dueAtMs: 2000 });
    pause.cancel();

    expect(pause.takeDue(5000)).toBeUndefined();
  });

  it("keeps a restored outcome whose due time is after the start time", () => {
    const pause = new PostShockPause({ outcome: VF, dueAtMs: 7000 }, 6999);

    expect(pause.takeDue(7000)).toEqual(VF);
  });

  it.each([7000, 7001])(
    "drops a restored outcome whose due time is not after the start time %s",
    (startMs) => {
      const pause = new PostShockPause({ outcome: VF, dueAtMs: 7000 }, startMs);

      expect(pause.takeDue(60_000)).toBeUndefined();
    },
  );
});

describe("shockOutcomeCommand", () => {
  it("turns unchanged into no command, a preset into applyPreset at once, a rhythm into setRhythm with the vitals kept", () => {
    expect(shockOutcomeCommand({ kind: "unchanged" })).toBeUndefined();
    expect(shockOutcomeCommand(ROSC)).toEqual({
      type: "applyPreset",
      presetId: "rosc",
      transitionMs: 0,
    });
    expect(shockOutcomeCommand(VF)).toEqual({
      type: "setRhythm",
      rhythmId: "vf",
      keepVitals: true,
    });
    expect(
      shockOutcomeCommand({ kind: "rhythm", rhythmId: RhythmIdSchema.parse("sinus"), rateBpm: 70 }),
    ).toEqual({ type: "setRhythm", rhythmId: "sinus", rateBpm: 70, keepVitals: true });
  });
});

describe("the runtime during the isoelectric pause", () => {
  it("shows asystole at the next tick and applies the outcome with the time of the first tick at or after the due time", () => {
    const fixture = createRuntimeFixture();
    fixture.clock.advanceTo(350);

    shockWith(fixture, VF);
    fixture.clock.advanceTo(500);
    expect(rhythmNow(fixture)).toBe("asystole");
    fixture.clock.advanceTo(PAUSE_MS + 350 - 1);
    expect(rhythmNow(fixture)).toBe("asystole");
    fixture.clock.advanceTo(PAUSE_MS + 350);
    expect(rhythmNow(fixture)).toBe("asystole");
    fixture.clock.advanceTo(PAUSE_MS + 500);

    const applied = lastOf(fixture.published);
    expect(applied.rhythm.id).toBe("vf");
    expect(applied.rhythm.startedAtMs).toBe(PAUSE_MS + 500);
    expect(applied.sessionTimeMs).toBe(PAUSE_MS + 500);
  });

  it("applies the outcome in the tick that falls exactly on the due time", () => {
    const fixture = createRuntimeFixture();
    fixture.clock.advanceTo(250);

    shockWith(fixture, VF);
    fixture.clock.advanceTo(250 + PAUSE_MS - TICK_INTERVAL_MS);
    expect(rhythmNow(fixture)).toBe("asystole");
    fixture.clock.advanceTo(250 + PAUSE_MS);

    expect(lastOf(fixture.published).rhythm).toMatchObject({
      id: "vf",
      startedAtMs: 250 + PAUSE_MS,
    });
  });

  it("the pause counts from the time given for the shock", () => {
    const fixture = createRuntimeFixture();
    fixture.clock.advanceTo(2000);

    expect(fixture.runtime.handleShockOutcome(VF, at(1000))).toEqual({
      ok: true,
      isoelectricPauseMs: PAUSE_MS,
    });
    fixture.clock.advanceTo(1000 + PAUSE_MS - TICK_INTERVAL_MS);
    expect(rhythmNow(fixture)).toBe("asystole");
    fixture.clock.advanceTo(1000 + PAUSE_MS);

    expect(rhythmNow(fixture)).toBe("vf");
  });

  it("applies an outcome with the same rhythm id at once and leaves nothing waiting", () => {
    const fixture = createRuntimeFixture();

    expect(
      fixture.runtime.handleShockOutcome(
        { kind: "rhythm", rhythmId: RhythmIdSchema.parse("sinus"), rateBpm: 90 },
        at(0),
      ),
    ).toEqual({ ok: true, isoelectricPauseMs: 0 });
    tickFor(fixture, 3 * PAUSE_MS);

    expect(lastOf(fixture.published).rhythm).toMatchObject({ id: "sinus", rateBpm: 90 });
  });

  it("unchanged changes nothing and answers a pause of 0", () => {
    const fixture = createRuntimeFixture();

    expect(fixture.runtime.handleShockOutcome({ kind: "unchanged" }, at(0))).toEqual({
      ok: true,
      isoelectricPauseMs: 0,
    });
    tickFor(fixture, PAUSE_MS);

    expect(fixture.runtime.snapshot().rhythm.id).toBe("sinus");
  });

  it("a refused outcome leaves the patient and the pause as they were", () => {
    const fixture = createRuntimeFixture();
    shockWith(fixture, VF);

    expect(
      fixture.runtime.handleShockOutcome(
        { kind: "rhythm", rhythmId: RhythmIdSchema.parse("no-such-rhythm") },
        at(0),
      ),
    ).toMatchObject({ ok: false, error: "notFound" });
    tickFor(fixture, PAUSE_MS);

    expect(rhythmNow(fixture)).toBe("vf");
  });

  it("a new outcome while one waits replaces it", () => {
    const fixture = createRuntimeFixture();
    shockWith(fixture, VF);
    tickFor(fixture, TICK_INTERVAL_MS);

    expect(fixture.runtime.handleShockOutcome(ROSC, at(250))).toMatchObject({ ok: true });
    tickFor(fixture, PAUSE_MS - TICK_INTERVAL_MS);
    expect(rhythmNow(fixture)).toBe("asystole");
    tickFor(fixture, TICK_INTERVAL_MS);

    expect(lastOf(fixture.published)).toMatchObject({
      rhythm: { id: "sinus" },
      vitals: { spo2: 92 },
    });
  });

  it("RP-05 setHemodynamics drops the waiting outcome like the preset it applies", () => {
    const fixture = createRuntimeFixture();
    shockWith(fixture, VF);

    expect(
      fixture.runtime.handleInstructorCommand(
        command({ type: "setHemodynamics", value: "unstable", transitionMs: 0 }),
      ),
    ).toEqual({ ok: true });
    tickFor(fixture, PAUSE_MS);

    expect(rhythmNow(fixture)).toBe("asystole");
    expect(lastOf(fixture.published).hemodynamics).toBe("unstable");
  });

  it("ending the session drops the pending outcome", () => {
    const fixture = createRuntimeFixture();
    shockWith(fixture, VF);
    tickFor(fixture, TICK_INTERVAL_MS);
    const publishedBefore = fixture.published.length;

    fixture.runtime.dispose();
    fixture.clock.advanceBy(3 * PAUSE_MS);

    expect(fixture.published).toHaveLength(publishedBefore);
    expect(rhythmNow(fixture)).toBe("asystole");
    expect(fixture.runtime.handleShockOutcome(VF, at(0))).toMatchObject({
      ok: false,
      error: "sessionEnded",
    });
  });

  it("a refused instructor command does not drop the outcome", () => {
    const fixture = createRuntimeFixture();
    shockWith(fixture, VF);

    expect(
      fixture.runtime.handleInstructorCommand(
        command({ type: "setRhythm", rhythmId: "no-such-rhythm" }),
      ),
    ).toMatchObject({ ok: false });
    tickFor(fixture, PAUSE_MS);

    expect(rhythmNow(fixture)).toBe("vf");
  });

  it("a device action other than defibrillate does not drop the outcome", () => {
    const fixture = createRuntimeFixture();
    shockWith(fixture, VF);

    fixture.runtime.handleDeviceAction(
      FIXTURE_SENDER,
      deviceAction({ type: "powerChanged", on: true, at: 5 }),
    );
    tickFor(fixture, PAUSE_MS);

    expect(rhythmNow(fixture)).toBe("vf");
  });
});

describe("the pacing capture entries during the pause", () => {
  /** The capture changes a client can read off the published snapshots. */
  function changesOf(
    snapshots: readonly PatientSnapshot[],
  ): readonly (readonly [number, boolean, boolean])[] {
    const changes: (readonly [number, boolean, boolean])[] = [];
    let captured = false;
    let mechanical = false;
    for (const snapshot of snapshots) {
      const nowCaptured = snapshot.flags.pacingCaptured;
      const nowMechanical = nowCaptured && snapshot.flags.pulsePresent;
      if (nowCaptured !== captured || nowMechanical !== mechanical) {
        changes.push([snapshot.sessionTimeMs, nowCaptured, nowMechanical]);
        captured = nowCaptured;
        mechanical = nowMechanical;
      }
    }
    return changes;
  }

  /** A patient on the rhythm with pads on, paced at 90/min and 80 mA (it captures: the paced rate is the heart rate). */
  function pacedFixture(rhythmId: string): RuntimeFixture {
    const fixture = createRuntimeFixture();
    for (const body of [
      { type: "setRhythm", rhythmId },
      { type: "setAttachment", attachment: "pads", value: true },
    ]) {
      expect(fixture.runtime.handleInstructorCommand(command(body))).toEqual({ ok: true });
    }
    fixture.runtime.handleDeviceAction(
      FIXTURE_SENDER,
      deviceAction({
        type: "pacingChanged",
        on: true,
        rateBpm: 90,
        currentMa: 80,
        mode: "demand",
        paused: false,
        at: 0,
      }),
    );
    tickFor(fixture, TICK_INTERVAL_MS);
    return fixture;
  }

  function capturesOf(fixture: RuntimeFixture): readonly (readonly [number, boolean, boolean])[] {
    return fixture.captureEvents.map((change) => [
      change.sessionTimeMs,
      change.captured,
      change.mechanical,
    ]);
  }

  it("PM-03 writes the loss of mechanical capture with the asystole of the pause", () => {
    const fixture = pacedFixture("sinus");
    expect(capturesOf(fixture)).toEqual([[250, true, true]]);

    shockWith(fixture, VF);
    tickFor(fixture, PAUSE_MS + TICK_INTERVAL_MS);

    expect(lastOf(fixture.published).rhythm.id).toBe("vf");
    expect(capturesOf(fixture)).toEqual([
      [250, true, true],
      [500, true, false],
    ]);
  });

  it("writes the loss of capture at the tick that applies the outcome, not at the start of the pause", () => {
    const fixture = pacedFixture("vf");
    expect(capturesOf(fixture)).toEqual([[250, true, false]]);

    shockWith(fixture, ROSC);
    tickFor(fixture, PAUSE_MS - TICK_INTERVAL_MS);
    expect(rhythmNow(fixture)).toBe("asystole");
    expect(capturesOf(fixture)).toEqual([[250, true, false]]);
    tickFor(fixture, TICK_INTERVAL_MS);

    expect(capturesOf(fixture)).toEqual([
      [250, true, false],
      [250 + PAUSE_MS, false, false],
    ]);
  });

  it("every change of the pause is the change the published snapshots show, with the device of the pacing", () => {
    const fixture = pacedFixture("vf");

    shockWith(fixture, ROSC);
    tickFor(fixture, PAUSE_MS + TICK_INTERVAL_MS);

    expect(capturesOf(fixture)).toEqual(changesOf(fixture.published));
    expect(
      fixture.captureEvents.every(
        (change) => change.deviceInstanceId === FIXTURE_SENDER.deviceInstanceId,
      ),
    ).toBe(true);
  });
});
