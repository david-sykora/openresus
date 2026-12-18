import { describe, expect, it } from "vitest";

import { viewOf } from "../monitoring/fixtures.test-support.js";
import { freshAed } from "../therapy/aed-model.js";
import { aedMenuViewOf } from "../therapy/aed-view.js";
import { aedInstruction, aedSoftkeys } from "./aed-hooks.js";
import { DEVICE_AREA_HOOKS } from "./device-hooks.js";

import type { AedPhase } from "../therapy/aed-model.js";

const PHASES: readonly AedPhase[] = [
  "connect",
  "pressAnalyse",
  "autoWarning",
  "analysing",
  "charging",
  "preShock",
  "deliverShock",
  "shockPerformed",
  "noShock",
  "shockAborted",
  "cpr",
];

describe("the hooks of AED mode", () => {
  it("C3-AED-068 C3-AED-024 gives Metronome, Connect and Cancel and an empty position 5, and the same list for the same kind of state", () => {
    const view = aedMenuViewOf(freshAed("analysing", false), true, true);
    const labels = aedSoftkeys(view);
    expect(labels.map((label) => label.kind)).toEqual([
      "text",
      "blank",
      "blank",
      "blank",
      "blank",
      "text",
      "text",
    ]);
    expect(aedSoftkeys(aedMenuViewOf(freshAed("cpr", false), true, true))).toBe(labels);
    expect(aedSoftkeys(undefined)).toBe(labels);
  });

  it("C3-AED-068 C3-AED-065 gives Energy, 100 and 200 at the positions 2 to 4 only with unlocked energy in aed.connect with the cable and in the idle states", () => {
    const withEnergy = (phase: AedPhase, cable: boolean, locked: boolean): boolean =>
      aedSoftkeys(aedMenuViewOf(freshAed(phase, true), cable, locked)).at(1)?.kind === "text";
    const idle: readonly AedPhase[] = [
      "pressAnalyse",
      "cpr",
      "shockPerformed",
      "noShock",
      "shockAborted",
    ];
    for (const phase of PHASES) {
      expect(withEnergy(phase, true, false), phase).toBe(
        idle.includes(phase) || phase === "connect",
      );
      expect(withEnergy(phase, true, true), phase).toBe(false);
    }
    expect(withEnergy("connect", false, false)).toBe(false);
    expect(withEnergy("pressAnalyse", false, false)).toBe(true);
  });

  it("C3-AED-021 C3-MSG-019 gives one of the eleven texts of the panel in every state and none outside AED mode", () => {
    const keys = new Set(
      PHASES.map(
        (phase) => aedInstruction(aedMenuViewOf(freshAed(phase, false), true, true))?.textKey,
      ),
    );
    expect(keys.size).toBe(10);
    expect([...keys].every((key) => key?.startsWith("device.monitorC3.msg.") === true)).toBe(true);
    expect(aedInstruction(undefined)).toBeUndefined();
  });

  it("C3-AED-032 the texts of the paddles and spoons are not among the instructions", () => {
    const keys = PHASES.map(
      (phase) => aedInstruction(aedMenuViewOf(freshAed(phase, false), true, true))?.textKey,
    );
    expect(keys.filter((key) => /paddle|spoon/iu.test(key ?? ""))).toEqual([]);
  });

  it("C3-AED-068 C3-AED-069 no softkey of AED mode changes the softkey labels: they follow the state, not the press", () => {
    const view = viewOf("aed");
    for (const slot of [1, 2, 3, 4, 5, 6, 7] as const) {
      expect(DEVICE_AREA_HOOKS.changesLabels(view, slot), String(slot)).toBe(false);
    }
  });
});
