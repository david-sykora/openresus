import { describe, expect, it } from "vitest";

import { monitorC3FactoryProfile } from "@openresus/protocol";

import { freshTherapy } from "./therapy-model.js";
import { stepTherapy } from "./therapy-step.js";

import type { TherapyInput } from "./therapy-effects.js";
import type { TherapyState } from "./therapy-model.js";
import type { TherapyEvent } from "./therapy-step.js";

const INPUT: TherapyInput = {
  nowMs: 10_000,
  setup: monitorC3FactoryProfile,
  cableConnected: true,
  padsOn: true,
  batteryLow: false,
  menuOpen: false,
  syncMode: "async",
  ecgValid: true,
  patient: undefined,
  decisionOverride: "auto",
};

function idleState(patch: Partial<TherapyState> = {}): TherapyState {
  return {
    ...freshTherapy(),
    phase: "idle",
    energyJ: 200,
    jogOnEnergy: true,
    padsContact: true,
    ...patch,
  };
}

function step(
  state: TherapyState,
  event: TherapyEvent,
  input: Partial<TherapyInput> = {},
): ReturnType<typeof stepTherapy> {
  return stepTherapy(state, event, { ...INPUT, ...input });
}

describe("the step of the region therapy", () => {
  it("C3-MAN-021 C3-CTL-038 a detent belongs to an open menu, not to the energy (Jog-dial routing, order 2)", () => {
    const result = step(idleState(), { kind: "jogRotate", delta: -1 }, { menuOpen: true });
    expect(result.state.energyJ).toBe(200);
    expect(result.effects).toEqual([]);
  });

  it("C3-MAN-022 a jog press belongs to an open menu and does not confirm the energy", () => {
    const result = step(idleState(), { kind: "jogPress" }, { menuOpen: true });
    expect(result.state.jogOnEnergy).toBe(true);
  });

  it("C3-MAN-004 OQ-681 MA38 the panel is not drawn yet: keys, the jog dial and Shock release change nothing", () => {
    const entering = idleState({ phase: "entering" });
    for (const event of [
      { kind: "key", key: "charge" },
      { kind: "key", key: "soft3" },
      { kind: "jogRotate", delta: 1 },
      { kind: "jogPress" },
      { kind: "shockRelease" },
    ] as const) {
      const result = step(entering, event);
      expect(result.state, event.kind).toBe(entering);
      expect(result.effects, event.kind).toEqual([]);
    }
  });

  it("C3-MAN-004 the inputs do nothing outside manual mode", () => {
    const outside = freshTherapy();
    const result = step(outside, { kind: "key", key: "charge" });
    expect(result.state).toBe(outside);
  });

  it.each([
    "charge",
    "readyTimeout",
    "shockHold",
    "shockAbort",
    "metResume",
    "manualEntry",
  ] as const)(
    "C3-MAN-031 C3-MAN-037 the timer %s of a stage that is not current changes nothing",
    (name) => {
      const idle = idleState();
      const result = step(idle, { kind: "timer", name });
      expect(result.state).toBe(idle);
      expect(result.effects).toEqual([]);
    },
  );

  it("C3-MAN-046 the second timers do nothing while the CPR timer and the mode clock are stopped", () => {
    const idle = idleState();
    expect(step(idle, { kind: "timer", name: "cprSecond" }).state).toBe(idle);
    expect(step(idle, { kind: "timer", name: "modeSecond" }).state).toBe(idle);
  });

  it("C3-MAN-048 MA25 the reminder needs the idle state, no temporary text, the pads plugged in and the setup field", () => {
    const interval: TherapyEvent = { kind: "interval", k: 1 };
    expect(step(idleState(), interval).state.reminder).toBe(true);
    expect(step(idleState({ phase: "charging" }), interval).state.reminder).toBe(false);
    expect(step(idleState({ note: "shockAborted" }), interval).state.reminder).toBe(false);
    expect(step(idleState(), interval, { cableConnected: false }).state.reminder).toBe(false);
  });

  it("C3-MAN-010 OQ-768 the pads count as having had contact once they are on the patient with the cable plugged in", () => {
    expect(
      step(idleState({ padsContact: false }), { kind: "patient", change: "padsOn" }).state
        .padsContact,
    ).toBe(true);
    expect(
      step(
        idleState({ padsContact: false }),
        { kind: "patient", change: "padsOn" },
        { cableConnected: false },
      ).state.padsContact,
    ).toBe(false);
    expect(step(freshTherapy(), { kind: "patient", change: "padsOn" }).state.padsContact).toBe(
      false,
    );
    const had = idleState({ padsContact: true });
    expect(
      step(had, { kind: "patient", change: "padsOff" }, { padsOn: false }).state.padsContact,
    ).toBe(true);
  });

  it("C3-MAN-039 MA33 the cable coming off or on in the idle state changes no stage", () => {
    const idle = idleState();
    expect(
      step(idle, { kind: "patient", change: "cableOff" }, { cableConnected: false }).state,
    ).toBe(idle);
    expect(step(idle, { kind: "patient", change: "cableOn" }).state).toBe(idle);
  });
});
