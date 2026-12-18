import { createSeededRng } from "@openresus/device-sdk";
import { recordIdFrom } from "@openresus/device-sdk/twelve-lead";
import type { EcgLeads, ElectrodeId } from "@openresus/protocol";

import { INITIAL_TWELVE_LEAD } from "./twelve-lead-state.js";
import { stepTwelveLead } from "./twelve-lead-step.js";

import type { StepEnv, ViewEffect, ViewEvent, ViewStep } from "./twelve-lead-events.js";
import type { TwelveLeadModel, TwelveLeadViewState } from "./twelve-lead-state.js";

/** The 12-lead cable with every electrode on. */
export const COMPLETE_LEADS: EcgLeads = { set: "twelveLead", off: [] };

/** The 12-lead cable with some electrodes off. */
export function cableWith(off: readonly ElectrodeId[]): EcgLeads {
  return { set: "twelveLead", off: [...off] };
}

/** A step environment at a time with the complete cable and the setting off; the ids come from a seeded random source. */
export function envAt(nowMs: number, changes: Partial<StepEnv> = {}): StepEnv {
  const rng = createSeededRng(7);
  return {
    nowMs,
    localMs: nowMs,
    leads: COMPLETE_LEADS,
    patientDataRequired: false,
    newReportId: () => recordIdFrom(rng),
    ...changes,
  };
}

/** The open view of a model; fails the test when none is open. */
export function viewOf(model: TwelveLeadModel): TwelveLeadViewState {
  if (model.view === undefined) {
    throw new Error("The view is not open");
  }
  return model.view;
}

/** The result of one or more steps: the last model and every effect, in order. */
export interface Run {
  readonly model: TwelveLeadModel;
  readonly effects: readonly ViewEffect[];
  readonly last: ViewStep;
}

/** Runs events one after the other from a model, each at the time and with the cable the caller gives. */
export function run(
  from: TwelveLeadModel,
  events: readonly ViewEvent[],
  env: StepEnv = envAt(0),
): Run {
  let model = from;
  let last: ViewStep = { model, effects: [], focus: undefined };
  const effects: ViewEffect[] = [];
  for (const event of events) {
    last = stepTwelveLead(model, event, env);
    model = last.model;
    effects.push(...last.effects);
  }
  return { model, effects, last };
}

/** A view opened at time 0 from `Procedures` with the complete cable, 10 s later when the count is over. */
export function opened(collected = true): TwelveLeadModel {
  const model = run(INITIAL_TWELVE_LEAD, [{ kind: "open", from: "procedures" }]).model;
  return collected ? run(model, [{ kind: "ready" }]).model : model;
}

/** A model in the report state: an analysis ended 10.8 s after the opening. */
export function inReport(): Run {
  const model = opened();
  const pressed = run(model, [{ kind: "key", key: "now" }], envAt(10_000));
  return run(pressed.model, [{ kind: "analysisEnd" }], envAt(10_800));
}
