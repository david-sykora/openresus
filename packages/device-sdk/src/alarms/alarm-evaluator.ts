import { AlarmError } from "./alarm-error.js";
import { isMoreUrgent } from "./alarm-priority.js";
import { instanceOf } from "./alarm-state.js";

import type { AlarmPriority } from "./alarm-priority.js";
import type { AlarmInstance, AlarmSetState } from "./alarm-state.js";

/** How one alarm behaves: its id, the time its condition must hold, and whether it latches. */
export interface AlarmDefinition {
  readonly id: string;
  /** The time in milliseconds the condition must hold before the alarm is active; 0 for none. */
  readonly onsetDelayMs: number;
  /** An active alarm whose condition ends becomes `latched` instead of ending. */
  readonly latches: boolean;
}

/** What the device says about one alarm at one evaluation. */
export interface AlarmInput {
  readonly id: string;
  /** The condition of the alarm holds now. */
  readonly condition: boolean;
  /** The alarm is switched on and armed; `false` removes it in any state, also `latched`. */
  readonly enabled: boolean;
  /** The priority the alarm has now; a device may raise or lower it at every evaluation. */
  readonly priority: AlarmPriority;
}

/** The result of one evaluation. */
export interface AlarmEvaluation {
  readonly state: AlarmSetState;
  /** The ids of the alarms whose priority rose in this evaluation, for a breakthrough rule. */
  readonly escalated: readonly string[];
}

/** An alarm whose condition holds, starting a new instance: active at once or pending. */
function started(
  definition: AlarmDefinition,
  input: AlarmInput,
  nowMs: number,
): AlarmInstance | undefined {
  if (!input.condition) {
    return undefined;
  }
  const active = definition.onsetDelayMs === 0;
  return {
    id: definition.id,
    status: active ? "active" : "pending",
    priority: input.priority,
    conditionSinceMs: nowMs,
    activeSinceMs: active ? nowMs : undefined,
  };
}

/** The instance of an alarm that waits for its onset delay. */
function advancedPending(
  definition: AlarmDefinition,
  input: AlarmInput,
  before: AlarmInstance,
  nowMs: number,
): AlarmInstance | undefined {
  if (!input.condition) {
    return undefined;
  }
  const held = nowMs - before.conditionSinceMs >= definition.onsetDelayMs;
  return {
    ...before,
    status: held ? "active" : "pending",
    priority: input.priority,
    activeSinceMs: held ? nowMs : undefined,
  };
}

/** The instance of an alarm that is active or acknowledged: it goes on, or ends or latches with its condition. */
function advancedRunning(
  definition: AlarmDefinition,
  input: AlarmInput,
  before: AlarmInstance,
): AlarmInstance | undefined {
  if (input.condition) {
    return { ...before, priority: input.priority };
  }
  return definition.latches && before.status === "active"
    ? { ...before, status: "latched", priority: input.priority }
    : undefined;
}

/** The instance after one more evaluation, `undefined` when the alarm is inactive afterwards. */
function advanced(
  definition: AlarmDefinition,
  input: AlarmInput,
  before: AlarmInstance,
  nowMs: number,
): AlarmInstance | undefined {
  switch (before.status) {
    case "pending":
      return advancedPending(definition, input, before, nowMs);
    case "active":
    case "acknowledged":
      return advancedRunning(definition, input, before);
    case "latched":
      return {
        ...before,
        status: input.condition ? "active" : "latched",
        priority: input.priority,
      };
    case "deactivated":
      return input.condition ? { ...before, priority: input.priority } : undefined;
  }
}

function stepOf(
  definition: AlarmDefinition,
  input: AlarmInput | undefined,
  before: AlarmInstance | undefined,
  nowMs: number,
): AlarmInstance | undefined {
  if (input?.enabled !== true) {
    return undefined;
  }
  return before === undefined
    ? started(definition, input, nowMs)
    : advanced(definition, input, before, nowMs);
}

function rose(before: AlarmInstance | undefined, after: AlarmInstance | undefined): boolean {
  return (
    before !== undefined &&
    after !== undefined &&
    before.status !== "pending" &&
    isMoreUrgent(after.priority, before.priority)
  );
}

function assertDefinition(definition: AlarmDefinition): void {
  if (!(definition.onsetDelayMs >= 0)) {
    throw new AlarmError(
      "INVALID_ONSET_DELAY",
      `the onset delay of alarm ${definition.id} is ${String(definition.onsetDelayMs)} ms, it must be 0 or more`,
    );
  }
}

/**
 * Evaluates the alarms at a time. A function of its arguments only: it reads no
 * clock and holds no timer.
 *
 * - A condition that becomes true makes the alarm `pending`, and `active` once it has held for its
 *   onset delay (in the same evaluation with a delay of 0 ms); a condition that ends while it is
 *   `pending` makes the alarm inactive again.
 * - An input with `enabled: false` (or none) removes the alarm in any state, also `latched`.
 * - An active alarm whose condition ends becomes `latched` when its definition latches, otherwise
 *   inactive; an acknowledged alarm whose condition ends is inactive and never latches; a latched
 *   alarm whose condition holds again is `active` again (one instance).
 * - The priority of an instance is the priority of its input; the ids whose priority rose are
 *   listed in `escalated`.
 *
 * @param definitions - The alarms of the device.
 * @param inputs - What the device says about them now; an alarm without an input is removed.
 * @param previous - The state of the last evaluation.
 * @param nowMs - The time of the injected clock in milliseconds.
 * @returns The new state and the escalated ids.
 * @throws {AlarmError} `INVALID_ONSET_DELAY` when a definition has an onset delay below 0 ms.
 */
export function evaluateAlarms(
  definitions: readonly AlarmDefinition[],
  inputs: readonly AlarmInput[],
  previous: AlarmSetState,
  nowMs: number,
): AlarmEvaluation {
  const instances: AlarmInstance[] = [];
  const escalated: string[] = [];
  for (const definition of definitions) {
    assertDefinition(definition);
    const before = instanceOf(previous, definition.id);
    const input = inputs.find((candidate) => candidate.id === definition.id);
    const after = stepOf(definition, input, before, nowMs);
    if (after !== undefined) {
      instances.push(after);
    }
    if (rose(before, after)) {
      escalated.push(definition.id);
    }
  }
  return { state: { instances }, escalated };
}
