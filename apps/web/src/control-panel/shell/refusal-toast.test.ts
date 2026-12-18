import { describe, expect, it } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";
import { InstructorCommandSchema } from "@openresus/protocol";
import type { InstructorCommand } from "@openresus/protocol";

import { refusalToastText } from "./refusal-toast.js";

const en = createTranslator({ locale: "en", catalogues });
const cs = createTranslator({ locale: "cs", catalogues });
const uk = createTranslator({ locale: "uk", catalogues });

/** One command of every kind the run screen sends, besides the commands of the scenario (MX-84). */
const OTHER_COMMANDS: readonly InstructorCommand[] = [
  { type: "setVitals", vitals: { hr: 80 }, transitionMs: 0 },
  { type: "setRhythm", rhythmId: "sinus" },
  { type: "setHemodynamics", value: "unstable", transitionMs: 0 },
  { type: "setNextShockOutcome", outcome: { kind: "unchanged" } },
  { type: "setFlags", flags: { cprInProgress: true } },
  { type: "recordAnalysis" },
  { type: "startRun" },
  { type: "pauseRun" },
  { type: "resumeRun" },
  { type: "endRun" },
  { type: "endSession" },
  { type: "applyPreset", presetId: "hypovolaemia", transitionMs: 0 },
  { type: "setAttachment", attachment: "spo2Probe", value: false },
  { type: "setAttachment", attachment: "pads", value: true },
  {
    type: "setTherapyCable",
    deviceInstanceId: "323e4567-e89b-82d3-a456-426614174002",
    connected: false,
  },
  { type: "setFlags", flags: { motion: true } },
  { type: "setFlags", flags: { ecgNoise: true } },
  { type: "setEcgPathology", preset: "none", stMm: null, stage: null },
  { type: "setPacingResponse", captureThresholdMa: 60 },
  {
    type: "failNibpNow",
    deviceInstanceId: "323e4567-e89b-82d3-a456-426614174002",
    kind: "motion",
  },
].map((command) => InstructorCommandSchema.parse(command));

const SCENARIO_COMMANDS: readonly InstructorCommand[] = [
  { type: "selectScenario", scenarioId: "als-adult" },
  { type: "confirmTransition" },
  { type: "rejectTransition" },
  { type: "fireTransition", transitionIndex: 0 },
  { type: "goToPhase", phaseId: "rosc" },
  { type: "setTransitionMode", mode: "ask" },
  { type: "endScenario" },
  { type: "setPatientFromPhase" },
].map((command) => InstructorCommandSchema.parse(command));

describe("MX-84 the words of the refusal toast", () => {
  it.each(OTHER_COMMANDS.map((command) => [command.type, command] as const))(
    "MX-84 says 'The training refused the change.' for a refused %s",
    (_type, command) => {
      expect(refusalToastText(en.t, command, { ok: false, error: "conflict" })).toBe(
        "The training refused the change.",
      );
    },
  );

  it("MX-84 says that the training refused the change in Czech, and the words of cs and uk for the same case", () => {
    const command = InstructorCommandSchema.parse({ type: "recordAnalysis" });
    expect(refusalToastText(cs.t, command, { ok: false, error: "conflict" })).toBe(
      "Trénink změnu odmítl.",
    );
    expect(refusalToastText(uk.t, command, { ok: false, error: "conflict" })).toBe(
      "Тренування відхилило зміну.",
    );
  });

  it.each(SCENARIO_COMMANDS.map((command) => [command.type, command] as const))(
    "MX-84 gives a refused %s the reason of the scenario, or the general words when the server gave none",
    (_type, command) => {
      expect(
        refusalToastText(en.t, command, { ok: false, error: "conflict", message: "scenarioEnded" }),
      ).toBe("The scenario has already ended.");
      expect(refusalToastText(en.t, command, { ok: false, error: "conflict" })).toBe(
        "The training refused the change.",
      );
    },
  );

  it("MX-84 says that a scenario can only be chosen before the run starts for a refused selection", () => {
    expect(
      refusalToastText(
        en.t,
        InstructorCommandSchema.parse({ type: "selectScenario", scenarioId: "als-adult" }),
        { ok: false, error: "conflict", message: "wrongPhase" },
      ),
    ).toBe("A scenario can be chosen only before the run starts.");
  });

  it("MX-88 says the panel is not connected for a command that was not sent, whatever its kind", () => {
    for (const command of [...OTHER_COMMANDS, ...SCENARIO_COMMANDS]) {
      expect(refusalToastText(en.t, command, { ok: false, error: "unavailable" })).toBe(
        "The panel is not connected to the server.",
      );
    }
  });
});
