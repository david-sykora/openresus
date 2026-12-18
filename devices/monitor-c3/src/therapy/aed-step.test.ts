import { describe, expect, it } from "vitest";

import { monitorC3FactoryProfile } from "@openresus/protocol";

import { freshAed } from "./aed-model.js";
import { aedInstructionOf, aedMenuViewOf } from "./aed-view.js";
import { freshTherapy } from "./therapy-model.js";
import { stepTherapy } from "./therapy-step.js";

import type { AedPhase, AedState } from "./aed-model.js";
import type { TherapyInput } from "./therapy-effects.js";
import type { TherapyEvent } from "./therapy-event-types.js";
import type { TherapyState } from "./therapy-model.js";

const INPUT: TherapyInput = {
  nowMs: 100_000,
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

const UNLOCKED: TherapyInput = {
  ...INPUT,
  setup: {
    ...monitorC3FactoryProfile,
    defib: { ...monitorC3FactoryProfile.defib, aedEnergyLocked: false },
  },
};

function stateIn(phase: AedPhase, patch: Partial<AedState> = {}): TherapyState {
  return {
    ...freshTherapy(),
    aed: { ...freshAed(phase, false), ...patch },
    aedEnergyJ: 200,
    padsContact: true,
  };
}

function step(
  state: TherapyState,
  event: TherapyEvent,
  input: TherapyInput = INPUT,
): ReturnType<typeof stepTherapy> {
  return stepTherapy(state, event, input);
}

describe("the preShock CPR in the step of AED mode", () => {
  it("C3-AED-047 AE22 AE20 Deliver shock waits for the end of the charge when the 0.3 s are over before it", () => {
    const charging = stateIn("preShock", {
      preShock: "prompt",
      charge: "charging",
      chargeRun: { startedAtMs: 0, durationMs: 5300 },
    });
    const waiting = step(charging, { kind: "timer", name: "deliverPrompt" });
    expect(waiting.state.aed).toMatchObject({ phase: "preShock", preShock: "waiting" });
    const done = step(waiting.state, { kind: "timer", name: "charge" });
    expect(done.state.aed).toMatchObject({ phase: "deliverShock", charge: "charged", ready: true });
    expect(done.effects).toContainEqual({ kind: "tone", id: "tone-ready", on: true });
  });

  it("C3-AED-047 AE22 Deliver shock follows the 0.3 s at once when the charge is complete", () => {
    const charged = stateIn("preShock", { preShock: "prompt", charge: "charged", ready: true });
    const result = step(charged, { kind: "timer", name: "deliverPrompt" });
    expect(result.state.aed?.phase).toBe("deliverShock");
    expect(result.effects).toContainEqual({
      kind: "voice",
      id: "voice-deliver-shock",
      delayMs: 500,
    });
  });

  it("C3-AED-062 AE55 the timers of the preShock CPR change nothing outside its CPR stage or without the compressions of the setup", () => {
    const idle = stateIn("pressAnalyse");
    for (const name of ["preShock", "preShockTock", "deliverPrompt"] as const) {
      const result = step(idle, { kind: "timer", name });
      expect(result.state.aed).toBe(idle.aed);
      expect(result.effects).toEqual([]);
    }
    const none = stateIn("preShock");
    expect(step(none, { kind: "timer", name: "preShockTock" }).effects).toEqual([]);
  });

  it("C3-AED-062 AE55 the compression tones stop after N tones", () => {
    const setup = {
      ...monitorC3FactoryProfile,
      defib: { ...monitorC3FactoryProfile.defib, preShockCprCompressions: 8 as const },
    };
    const input = { ...INPUT, setup };
    const done = stateIn("preShock", { preShockTones: 8 });
    expect(step(done, { kind: "timer", name: "preShockTock" }, input).effects).toEqual([]);
    const last = stateIn("preShock", { preShockTones: 7 });
    const result = step(last, { kind: "timer", name: "preShockTock" }, input);
    expect(result.effects).toEqual([{ kind: "tone", id: "tone-metronome", on: true }]);
    expect(result.state.aed?.preShockTones).toBe(8);
  });
});

describe("the charge and the timers outside their state", () => {
  it("C3-AED-043 AE54 a charge that is not scheduled does not start, and neither does one in an idle state", () => {
    const none = stateIn("analysing");
    expect(step(none, { kind: "timer", name: "chargeDelay" }).state).toBe(none);
    const idle = stateIn("cpr", { charge: "pending" });
    expect(step(idle, { kind: "timer", name: "chargeDelay" }).state).toBe(idle);
  });

  it("C3-AED-043 a charge timer without a running charge changes nothing", () => {
    const idle = stateIn("pressAnalyse");
    expect(step(idle, { kind: "timer", name: "charge" }).state).toBe(idle);
  });

  it("C3-AED-049 AE25 the held Shock key delivers nothing when the electrodes are not usable any more or outside aed.deliverShock", () => {
    const held = stateIn("deliverShock", { holding: true, ready: true, charge: "charged" });
    const lost = step(held, { kind: "timer", name: "shockHold" }, { ...INPUT, padsOn: false });
    expect(lost.state).toBe(held);
    const idle = stateIn("cpr");
    expect(step(idle, { kind: "timer", name: "shockHold" }).state).toBe(idle);
    expect(step(idle, { kind: "shockRelease" }).state).toBe(idle);
  });

  it("C3-AED-052 AE27 the internal discharge changes nothing outside aed.deliverShock", () => {
    const idle = stateIn("cpr");
    expect(step(idle, { kind: "timer", name: "internalDischarge" }).state).toBe(idle);
  });

  it("C3-AED-050 AE26 C3-AED-056 AE31 the note timer and the CPR interval change nothing outside the notes and aed.cpr", () => {
    const idle = stateIn("pressAnalyse");
    expect(step(idle, { kind: "timer", name: "note" }).state).toBe(idle);
    expect(step(idle, { kind: "interval", k: 1 }).state).toBe(idle);
  });

  it("C3-AED-059 AE12 the warning timer changes nothing outside aed.autoWarning", () => {
    const idle = stateIn("cpr");
    expect(step(idle, { kind: "timer", name: "autoWarning" }).state).toBe(idle);
    expect(step(idle, { kind: "timer", name: "block" }).state).toBe(idle);
  });

  it("C3-AED-061 AE33 the 10 s after readiness raise the resume only when readiness has begun", () => {
    const waiting = stateIn("analysing");
    expect(step(waiting, { kind: "timer", name: "metResume" }).effects).toEqual([]);
    const ready = stateIn("deliverShock", { ready: true });
    expect(step(ready, { kind: "timer", name: "metResume" }).effects).toEqual([
      { kind: "raise", event: "metronome.resume" },
    ]);
  });

  it("C3-AED-008 SY22 the sync mode and a QRS change nothing in AED mode", () => {
    const idle = stateIn("pressAnalyse");
    expect(step(idle, { kind: "syncMode", mode: "sync" }).state).toBe(idle);
    expect(step(idle, { kind: "patient", change: "qrs" }).state).toBe(idle);
  });
});

describe("the energy in the step of AED mode", () => {
  it("C3-AED-065 AE35 AE36 the energy softkeys do nothing in a state that cannot select, with locked energy or without the cable", () => {
    const charging = stateIn("analysing");
    expect(step(charging, { kind: "key", key: "soft2" }, UNLOCKED).state).toBe(charging);
    expect(step(charging, { kind: "key", key: "soft3" }, UNLOCKED).state).toBe(charging);
    const idle = stateIn("pressAnalyse");
    expect(step(idle, { kind: "key", key: "soft2" }).state).toBe(idle);
    expect(step(idle, { kind: "key", key: "soft3" }).state).toBe(idle);
    const connect = stateIn("connect");
    expect(
      step(connect, { kind: "key", key: "soft2" }, { ...UNLOCKED, cableConnected: false }).state,
    ).toBe(connect);
  });

  it("C3-AED-065 AE37 AE38 the jog dial does nothing to the energy while a menu holds it or when the selection is not active", () => {
    const selecting = stateIn("pressAnalyse", { energySelecting: true });
    expect(
      step(selecting, { kind: "jogRotate", delta: 1 }, { ...UNLOCKED, menuOpen: true }).state,
    ).toBe(selecting);
    expect(step(selecting, { kind: "jogPress" }, { ...UNLOCKED, menuOpen: true }).state).toBe(
      selecting,
    );
    const confirmed = stateIn("pressAnalyse");
    expect(step(confirmed, { kind: "jogRotate", delta: 1 }, UNLOCKED).state).toBe(confirmed);
    expect(step(selecting, { kind: "jogPress" }, UNLOCKED).state.aed?.energySelecting).toBe(false);
  });

  it("C3-AED-064 the keys without a function in AED mode change nothing", () => {
    const idle = stateIn("pressAnalyse");
    for (const key of ["aed", "manual", "charge", "monitor", "pacer", "back", "home"] as const) {
      expect(step(idle, { kind: "key", key }).state).toBe(idle);
    }
  });
});

describe("the instruction of AED mode", () => {
  it.each([
    ["connect", "key", "connect"],
    ["pressAnalyse", "key", "pressAnalyse"],
    ["autoWarning", "autostart", "warning"],
    ["analysing", "key", "doNotTouch"],
    ["analysing", "autostart", "analysing"],
    ["charging", "key", "doNotTouch"],
    ["charging", "autostart", "analysing"],
    ["preShock", "key", "preShock"],
    ["deliverShock", "key", "deliver"],
    ["shockPerformed", "key", "shockPerformed"],
    ["noShock", "key", "noShock"],
    ["shockAborted", "key", "shockAborted"],
    ["cpr", "key", "cpr"],
  ] as const)(
    "C3-AED-021 C3-AED-034 aed.%s started by the %s gives the instruction %s",
    (phase, startedBy, instruction) => {
      const aed = { ...freshAed(phase, false), startedBy };
      expect(aedInstructionOf(aed)).toBe(instruction);
      expect(aedMenuViewOf(aed, true, true).instruction).toBe(instruction);
    },
  );

  it("C3-AED-065 C3-AED-068 the view gives the jog symbol and the energy softkeys by the state, the cable and the lock", () => {
    const selecting = { ...freshAed("pressAnalyse", true) };
    expect(aedMenuViewOf(selecting, true, false)).toMatchObject({
      jogSymbol: true,
      energySoftkeys: true,
      energyOwnsJog: true,
    });
    expect(aedMenuViewOf(selecting, true, true)).toMatchObject({
      jogSymbol: false,
      energySoftkeys: false,
    });
    expect(aedMenuViewOf(freshAed("connect", true), false, false)).toMatchObject({
      jogSymbol: false,
      energySoftkeys: false,
    });
    expect(aedMenuViewOf(freshAed("analysing", true), true, false)).toMatchObject({
      jogSymbol: false,
      energySoftkeys: false,
    });
  });
});

describe("leaving AED mode in the step", () => {
  it("C3-AED-073 the manual panel switching in keeps the AED panel on the screen and takes no AED event until it is drawn", () => {
    const left = step(stateIn("cpr"), { kind: "mode", mode: "manual" });
    expect(left.state.phase).toBe("entering");
    expect(left.state.aed?.phase).toBe("cpr");
    const ignored = step(left.state, { kind: "patient", change: "cableOff" });
    expect(ignored.state.aed?.phase).toBe("cpr");
    const drawn = step(left.state, { kind: "timer", name: "manualEntry" });
    expect(drawn.state.aed).toBeUndefined();
    expect(drawn.state.phase).toBe("idle");
  });

  it("C3-AED-074 AE46 leaving for monitoring mode drops the state and stops the mode clock", () => {
    const left = step(stateIn("cpr"), { kind: "mode", mode: "monitoring" });
    expect(left.state.aed).toBeUndefined();
    expect(left.effects).toContainEqual({ kind: "log", text: "Defibrillator deactivated" });
  });
});
