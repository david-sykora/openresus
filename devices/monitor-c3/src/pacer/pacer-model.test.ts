import { describe, expect, it } from "vitest";

import { PACER_START_VALUES } from "../fixed-settings.js";
import {
  PACER_MODES,
  blocksNotice,
  freshPacer,
  holdsJog,
  isPacerActive,
  isPromptOpen,
  isStopped,
} from "./pacer-model.js";

import type { PacerPanel, PacerTherapy } from "./pacer-model.js";

const THERAPIES: readonly PacerTherapy[] = [
  "inactive",
  "running",
  "circuitOpen",
  "paused",
  "ecgPrompt",
  "ecgPaused",
];

describe("the pacer state", () => {
  it("C3-PAC-002 C3-PAC-079 C3-PWR-008 starts fresh with the start values, the pacer inactive, the panel hidden and the picture not shown", () => {
    expect(freshPacer()).toMatchObject({
      mode: PACER_START_VALUES.mode,
      intensityMa: PACER_START_VALUES.currentMa,
      frequency: PACER_START_VALUES.rateBpm,
      therapy: "inactive",
      panel: "hidden",
      placementShown: false,
      prompt: undefined,
      pulses: [],
      reported: undefined,
      frozen: undefined,
    });
    expect(PACER_MODES).toEqual(["fix", "demand", "overdrive"]);
  });

  it("C3-PAC-097 OQ-733 the pacer is active in every therapy state but inactive", () => {
    expect(THERAPIES.map((therapy) => isPacerActive({ ...freshPacer(), therapy }))).toEqual([
      false,
      true,
      true,
      true,
      true,
      true,
    ]);
  });

  it("C3-PAC-099 the pacer is stopped in the circuit-open, paused and ECG-loss states, not while running or inactive", () => {
    expect(THERAPIES.map(isStopped)).toEqual([false, false, true, true, true, true]);
  });

  it("C3-PAC-095 a prompt is open with a panel prompt or the FIX prompt", () => {
    expect(isPromptOpen(freshPacer())).toBe(false);
    expect(isPromptOpen({ ...freshPacer(), prompt: { kind: "pause" } })).toBe(true);
    expect(isPromptOpen({ ...freshPacer(), therapy: "ecgPrompt" })).toBe(true);
    expect(isPromptOpen({ ...freshPacer(), therapy: "ecgPaused" })).toBe(false);
  });

  it("C3-PAC-093 the pacer holds the jog dial in a selection, in the mode selection and in the placement picture", () => {
    const panels: readonly PacerPanel[] = [
      "hidden",
      "placement",
      "basic",
      "editIntensity",
      "editFrequency",
      "modeSelect",
    ];
    expect(panels.map((panel) => holdsJog({ ...freshPacer(), panel }))).toEqual([
      false,
      true,
      false,
      true,
      true,
      true,
    ]);
  });

  it("C3-PAC-094 C3-OPT-016 the Not Implemented notice is blocked by a pacer prompt and by the placement picture only", () => {
    expect(blocksNotice(freshPacer())).toBe(false);
    expect(blocksNotice({ ...freshPacer(), panel: "basic" })).toBe(false);
    expect(blocksNotice({ ...freshPacer(), panel: "placement" })).toBe(true);
    expect(blocksNotice({ ...freshPacer(), panel: "basic", prompt: { kind: "off" } })).toBe(true);
    expect(blocksNotice({ ...freshPacer(), panel: "hidden", therapy: "ecgPrompt" })).toBe(true);
  });
});
