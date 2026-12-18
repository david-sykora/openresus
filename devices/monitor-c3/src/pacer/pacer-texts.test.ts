import { describe, expect, it } from "vitest";

import { freshPacer } from "./pacer-model.js";
import { PACER_LINE_KEYS, PACER_TECHNICAL_KEYS, wantedTexts } from "./pacer-texts.js";

import type { PacerState } from "./pacer-model.js";

function pacer(patch: Partial<PacerState>): PacerState {
  return { ...freshPacer(), intensityMa: 10, ...patch };
}

describe("wantedTexts", () => {
  it("C3-PAC-061 C3-PAC-089 the status line texts follow the ECG-loss states and the circuit, in every mode", () => {
    for (const panel of ["hidden", "basic"] as const) {
      expect(wantedTexts(pacer({ therapy: "ecgPrompt", panel })).technical).toEqual([
        "noEcgCablePacerAlarm",
      ]);
      expect(wantedTexts(pacer({ therapy: "ecgPaused", panel })).technical).toEqual([
        "noEcgCablePacerAlarm",
      ]);
      expect(wantedTexts(pacer({ therapy: "circuitOpen", panel })).technical).toEqual([
        "pacerCircuitOpenAlarm",
      ]);
      expect(wantedTexts(pacer({ therapy: "running", panel })).technical).toEqual([]);
      expect(wantedTexts(pacer({ therapy: "paused", panel })).technical).toEqual([]);
    }
  });

  it("C3-PAC-090 OQ-750 in monitoring mode the prompts and notes of the pacer go to the message line", () => {
    const line = (patch: Partial<PacerState>): readonly string[] =>
      wantedTexts(pacer({ panel: "hidden", ...patch })).line;
    expect(line({ therapy: "ecgPrompt" })).toEqual(["switchPacerFix"]);
    expect(line({ therapy: "running", prompt: { kind: "defib", target: "aed" } })).toEqual([
      "switchOffPacer",
    ]);
    expect(line({ therapy: "circuitOpen" })).toEqual(["circuitOpen"]);
    expect(line({ therapy: "ecgPaused" })).toEqual(["noEcgCableDemand"]);
    expect(line({ therapy: "inactive", note: true })).toEqual(["pacerOff"]);
    expect(line({ therapy: "running" })).toEqual([]);
    expect(line({ therapy: "paused" })).toEqual([]);
  });

  it("C3-PAC-090 in pacer mode the message line stays empty: the texts are in the instruction line", () => {
    for (const therapy of ["ecgPrompt", "circuitOpen", "ecgPaused"] as const) {
      expect(wantedTexts(pacer({ therapy, panel: "basic", note: true })).line).toEqual([]);
    }
  });

  it("C3-PAC-076 the keys of the texts are those the machine adds and removes", () => {
    expect(PACER_TECHNICAL_KEYS).toEqual(["noEcgCablePacerAlarm", "pacerCircuitOpenAlarm"]);
    expect(PACER_LINE_KEYS).toEqual([
      "switchOffPacer",
      "switchPacerFix",
      "noEcgCableDemand",
      "circuitOpen",
      "pacerOff",
    ]);
  });
});
