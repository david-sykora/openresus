import { describe, expect, it } from "vitest";

import { freshPacer } from "./pacer-model.js";
import { stepPacer } from "./pacer-step.js";

import type { PacerInput } from "./pacer-effects.js";
import type { PacerState } from "./pacer-model.js";

const INPUT: PacerInput = {
  nowMs: 10_000,
  cableConnected: true,
  padsOn: true,
  leadIiValid: true,
  hr: undefined,
  captured: false,
};

function inPacerMode(patch: Partial<PacerState> = {}): PacerState {
  return { ...freshPacer(), panel: "basic", placementShown: true, ...patch };
}

describe("stepPacer", () => {
  it("C3-PAC-006 enters pacer mode once: a second entry event changes nothing and writes no second line", () => {
    const entered = stepPacer(freshPacer(), { kind: "mode", mode: "pacer" }, INPUT);
    expect(entered.state.panel).toBe("placement");
    expect(entered.effects).toEqual([{ kind: "log", text: "Pacer mode activated" }]);
    const again = stepPacer(entered.state, { kind: "mode", mode: "pacer" }, INPUT);
    expect(again.state).toBe(entered.state);
    expect(again.effects).toEqual([]);
  });

  it("C3-PAC-006 leaving pacer mode without a panel writes nothing", () => {
    const step = stepPacer(freshPacer(), { kind: "modeLeft" }, INPUT);
    expect(step.state.panel).toBe("hidden");
    expect(step.state.frozen).toBeUndefined();
    expect(step.effects).toEqual([]);
  });

  it("C3-PAC-006 leaving pacer mode hides the panel, ends a selection and keeps the panel as the frozen view", () => {
    const selecting = inPacerMode({ panel: "editFrequency", selectionStart: 70, frequency: 75 });
    const left = stepPacer(selecting, { kind: "modeLeft" }, INPUT);
    expect(left.state).toMatchObject({ panel: "hidden", selectionStart: undefined });
    expect(left.state.frozen).toMatchObject({ panel: "basic", frequency: 75 });
    expect(
      left.effects.filter((effect) => effect.kind === "log").map((effect) => effect.text),
    ).toEqual(["Pacer frequency 75/min selected", "Pacer mode deactivated"]);
  });

  it("C3-PAC-095 PA52 the key down of Home and Monitor leaves a prompt open; the short release closes it as No", () => {
    const withPrompt = inPacerMode({
      prompt: { kind: "pause" },
      therapy: "running",
      intensityMa: 10,
    });
    for (const key of ["home", "monitor"] as const) {
      expect(stepPacer(withPrompt, { kind: "key", key }, INPUT).state.prompt).toEqual({
        kind: "pause",
      });
    }
    for (const kind of ["homeRelease", "monitorRelease"] as const) {
      const closed = stepPacer(withPrompt, { kind }, INPUT);
      expect(closed.state.prompt).toBeUndefined();
      expect(closed.effects.some((effect) => effect.kind === "reraise")).toBe(false);
    }
  });

  it("C3-PAC-057 lead II reported valid again while the pacer is not waiting for it changes nothing", () => {
    const running = inPacerMode({
      therapy: "running",
      intensityMa: 10,
      startedAtMs: 0,
      firstPending: true,
    });
    const step = stepPacer(running, { kind: "patient", change: "leadOn" }, INPUT);
    expect(step.state.therapy).toBe("running");
    const waiting = inPacerMode({ therapy: "ecgPrompt", intensityMa: 10 });
    const invalid = stepPacer(
      waiting,
      { kind: "patient", change: "leadOn" },
      { ...INPUT, leadIiValid: false },
    );
    expect(invalid.state.therapy).toBe("ecgPrompt");
  });

  it("C3-PAC-036 a timer of the pulse that fires early schedules the pulse again for the moment it is due", () => {
    const running = inPacerMode({
      therapy: "running",
      intensityMa: 10,
      frequency: 60,
      mode: "fix",
      startedAtMs: 9500,
      firstPending: true,
    });
    const step = stepPacer(running, { kind: "timer", name: "pacerPulse" }, INPUT);
    expect(step.state.pulses).toEqual([]);
    expect(step.effects).toContainEqual({ kind: "timer", name: "pacerPulse", delayMs: 500 });
  });
});
