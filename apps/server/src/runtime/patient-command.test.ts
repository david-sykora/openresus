import { describe, expect, it } from "vitest";

import { command } from "./fixtures.test-support.js";
import { isPatientCommand } from "./patient-command.js";

describe("isPatientCommand", () => {
  it.each([
    [{ type: "setRhythm", rhythmId: "sinus" }, true],
    [{ type: "setVitals", vitals: { hr: 60 }, transitionMs: 0 }, true],
    [{ type: "applyPreset", presetId: "normal", transitionMs: 0 }, true],
    [{ type: "setAttachment", attachment: "pads", value: true }, true],
    [{ type: "setFlags", flags: { motion: true } }, true],
    [{ type: "setPacingResponse", mechanicalCapture: false }, true],
    [{ type: "setEcgPathology", preset: "none", stMm: null, stage: null }, true],
    [{ type: "selectScenario", scenarioId: "als-adult" }, false],
    [{ type: "endScenario" }, false],
    [{ type: "endSession" }, false],
  ])("%j is a patient command: %s", (input, expected) => {
    expect(isPatientCommand(command(input))).toBe(expected);
  });
});
