import { describe, expect, it } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";
import { EventLogEntrySchema } from "@openresus/protocol";
import type { EventLogEntry } from "@openresus/protocol";

import { boxOf } from "./box-model.js";
import { SCENARIO_MS, progressOf } from "./scenario.test-support.js";
import { overriddenCommands, stripBarOf } from "./strip-bar-model.js";

const { t } = createTranslator({ locale: "cs", catalogues });

function entry(
  seq: number,
  type: string,
  payload: Readonly<Record<string, unknown>>,
): EventLogEntry {
  return EventLogEntrySchema.parse({
    seq,
    type,
    payload: { scenarioMs: seq * 1000, ...payload },
    sessionTimeMs: seq * 1000,
    source: type.startsWith("scenario") ? "server" : "instructor",
  });
}

const PENDING = {
  pending: {
    transitionIndex: 0,
    toTitle: "VF – 3. cyklus",
    reason: "Výboj 200 J",
    remainingMs: 5_000,
  },
};

describe("MX-16 what was changed by hand", () => {
  it("MX-16 forgets the changes of an earlier phase and of a reapplied phase", () => {
    expect(
      overriddenCommands([
        entry(1, "scenarioPatientOverridden", { command: "applyPreset" }),
        entry(2, "scenarioPhaseEntered", { fromPhaseId: "a", toPhaseId: "b", cause: "auto" }),
        entry(3, "scenarioPatientOverridden", { command: "setHemodynamics" }),
        entry(4, "scenarioPatientReapplied", {}),
        entry(5, "scenarioPatientOverridden", { command: "setVitals" }),
        entry(6, "scenarioPatientOverridden", { command: "setRhythm" }),
        entry(7, "scenarioPatientOverridden", { command: "setVitals" }),
      ]),
    ).toEqual(["setVitals", "setRhythm"]);
  });
});

describe("MX-15 MX-16 the bar under the phase strip", () => {
  it("MX-15 shows the pending transition or the proposal first, even after a change by hand", () => {
    const view = progressOf({ ...PENDING, overridden: true });
    const box = boxOf(t, view, SCENARIO_MS);
    expect(stripBarOf(t, view, box, [])).toEqual({ kind: "transition", box });
    expect(box?.kind).toBe("pending");
    const asking = progressOf({
      mode: "ask",
      proposal: { transitionIndex: 2, toTitle: "ROSC", reason: "Obnovení oběhu" },
    });
    expect(stripBarOf(t, asking, boxOf(t, asking, SCENARIO_MS), [])?.kind).toBe("transition");
  });

  it("MX-16 writes the Czech line of a manual change and names what was changed", () => {
    const view = progressOf({ overridden: true });
    expect(
      stripBarOf(t, view, undefined, [
        entry(1, "scenarioPatientOverridden", { command: "applyPreset" }),
      ]),
    ).toEqual({ kind: "override", text: "Ručně upraveno: předvolba. Scénář běží dál." });
    expect(
      stripBarOf(t, view, undefined, [
        entry(1, "scenarioPatientOverridden", { command: "setRhythm" }),
        entry(2, "scenarioPatientOverridden", { command: "setVitals" }),
        entry(3, "scenarioPatientOverridden", { command: "setHemodynamics" }),
      ]),
    ).toEqual({
      kind: "override",
      text: "Ručně upraveno: rytmus, vitální funkce, hemodynamika. Scénář běží dál.",
    });
  });

  it("MX-16 says 'patient' when the log does not name the change", () => {
    expect(stripBarOf(t, progressOf({ overridden: true }), undefined, [])).toEqual({
      kind: "override",
      text: "Ručně upraveno: pacient. Scénář běží dál.",
    });
  });

  it("MX-16 shows nothing while the scenario drives the patient and nothing after its end", () => {
    expect(stripBarOf(t, progressOf(), undefined, [])).toBeUndefined();
    expect(
      stripBarOf(t, progressOf({ status: "ended", overridden: true }), undefined, []),
    ).toBeUndefined();
  });
});
