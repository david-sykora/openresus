import { describe, expect, it } from "vitest";

import { InstructorCommandSchema } from "@openresus/protocol";

import { plannedCommand } from "./planned-command.js";
import { RUN_PLAN } from "./run-plan.js";

describe("plannedCommand", () => {
  it("every step of the plan but a shock is a command that the protocol accepts", () => {
    for (const step of RUN_PLAN) {
      const command = plannedCommand(step.action);
      if (step.action.kind === "shock") {
        expect(command).toBeUndefined();
      } else {
        expect(InstructorCommandSchema.safeParse(command).success, JSON.stringify(step)).toBe(true);
      }
    }
  });

  it("gives the commands the run needs: ask mode, CPR on and off, drugs by the intravenous route", () => {
    expect(plannedCommand({ kind: "askMode" })).toEqual({ type: "setTransitionMode", mode: "ask" });
    expect(plannedCommand({ kind: "cprOn" })).toEqual({
      type: "setFlags",
      flags: { cprInProgress: true },
    });
    expect(plannedCommand({ kind: "cprOff" })).toEqual({
      type: "setFlags",
      flags: { cprInProgress: false },
    });
    expect(plannedCommand({ kind: "drug", drug: "amiodarone", doseText: "300 mg" })).toEqual({
      type: "recordEvent",
      catalogueItemId: "amiodarone",
      doseText: "300 mg",
      route: "iv",
    });
  });

  it("a task is marked met with its id, ROSC and the access are events of the catalogue, the pressure is set at once", () => {
    expect(plannedCommand({ kind: "task", taskId: "adrenaline" })).toEqual({
      type: "markCriterion",
      criterionId: "adrenaline",
      mark: "met",
    });
    expect(plannedCommand({ kind: "rosc" })).toEqual({
      type: "recordEvent",
      catalogueItemId: "rosc",
    });
    expect(plannedCommand({ kind: "ivAccess" })).toEqual({
      type: "recordEvent",
      catalogueItemId: "iv-access",
    });
    expect(plannedCommand({ kind: "vitals", systolic: 105, diastolic: 65 })).toEqual({
      type: "setVitals",
      vitals: { systolic: 105, diastolic: 65 },
      transitionMs: 0,
    });
  });

  it("a shock has no command: it is made on the monitor", () => {
    expect(plannedCommand({ kind: "shock", energyJ: 150 })).toBeUndefined();
  });
});
