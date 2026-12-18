import { entryOf } from "../lookup.js";
import { change } from "./nibp-draft.js";
import { beginRunning, leaveAuto, selectAuto, stepInterval } from "./nibp-interval.js";
import { startMeasurement, stopMeasurement } from "./nibp-measure.js";
import {
  INITIAL_PRESSURE_RANGES,
  INITIAL_PRESSURE_STEP_MMHG,
  NIBP_PATIENT_MODES,
  isSettable,
  isStoppable,
  setupPressureOf,
} from "./nibp-model.js";

import type { SoftkeySlot } from "../menus/softkey-menu.js";
import type { Draft } from "./nibp-draft.js";
import type { NibpInput } from "./nibp-effects.js";

/** Ends an initial-pressure edit with the value kept (NB18). */
function endEdit(draft: Draft): Draft {
  return draft.state.meas === "initialEdit" ? change(draft, { meas: "idle" }) : draft;
}

/**
 * `NIBP` opens the user interface in monitoring mode (NB01). At the first opening of the mission
 * `Auto` is selected when `nibp.autoEnabled` is on (C3-NBP-015).
 *
 * @param draft - The draft, with the interface closed.
 * @param input - What the step looks at.
 * @returns The draft with the large view.
 */
export function openInterface(draft: Draft, input: NibpInput): Draft {
  if (input.mode !== "monitoring") {
    return draft;
  }
  const opened = change(draft, { ui: "large", opened: true });
  return !draft.state.opened && input.setup.nibp.autoEnabled ? selectAuto(opened) : opened;
}

/**
 * `Close`, Back, Home, Monitor and a key that selects a therapy or pacer mode close the interface
 * (NB03): a running measurement and the interval continue; an initial edit ends with the value
 * kept.
 *
 * @param draft - The draft.
 * @returns The draft with the interface closed.
 */
export function closeInterface(draft: Draft): Draft {
  return draft.state.ui === "closed" ? draft : change(endEdit(draft), { ui: "closed" });
}

/** `Mode` (NB15): the next patient mode with the initial pressure the setup gives it (C3-NBP-005). */
function pressMode(draft: Draft, input: NibpInput): Draft {
  if (!isSettable(draft.state)) {
    return draft;
  }
  const modes = NIBP_PATIENT_MODES;
  const index = modes.indexOf(draft.state.patientMode);
  const patientMode = modes.at((index + 1) % modes.length) ?? draft.state.patientMode;
  return change(endEdit(draft), {
    patientMode,
    initialPressureMmHg: setupPressureOf(input.setup, patientMode),
  });
}

/** `Initial` starts the edit of the initial pressure, or ends it with the value kept (NB16, NB18). */
function pressInitial(draft: Draft): Draft {
  const { meas } = draft.state;
  if (meas === "idle") {
    return change(draft, { meas: "initialEdit" });
  }
  return meas === "initialEdit" ? change(draft, { meas: "idle" }) : draft;
}

/** `Interv.` is active in the interval mode outside the lockout (C3-NBP-004, C3-NBP-011). */
function pressInterval(draft: Draft, input: NibpInput): Draft {
  if (draft.state.interval === "off" || draft.state.meas === "lockout") {
    return draft;
  }
  return stepInterval(endEdit(draft), input.nowMs);
}

/** `Auto` toggles the interval mode outside the lockout (NB19, NB25). */
function pressAuto(draft: Draft): Draft {
  if (draft.state.meas === "lockout") {
    return draft;
  }
  const ended = endEdit(draft);
  return ended.state.interval === "off" ? selectAuto(ended) : leaveAuto(ended);
}

/** `View` toggles between the large and the trend view; an edit stays (NB02). */
function pressView(draft: Draft): Draft {
  return change(draft, { ui: draft.state.ui === "large" ? "trend" : "large" });
}

/**
 * `Start` starts the measurement; with the interval mode selected it is the first automatic
 * measurement (NB04, NB05, NB20). `Stop` ends a running measurement (NB12).
 */
function pressStartStop(draft: Draft, input: NibpInput): Draft {
  if (isStoppable(draft.state)) {
    return stopMeasurement(draft);
  }
  if (!isSettable(draft.state)) {
    return draft;
  }
  const idle = endEdit(draft);
  if (idle.state.interval === "armed") {
    return startMeasurement(beginRunning(idle, input.nowMs), input, "auto");
  }
  return startMeasurement(idle, input, "manual");
}

/**
 * A softkey press while the user interface is open (13-statechart, 04 "NIBP user interface"
 * matrix).
 *
 * @param draft - The draft.
 * @param slot - The softkey.
 * @param input - What the step looks at.
 * @returns The draft.
 */
export function onSoftkey(draft: Draft, slot: SoftkeySlot, input: NibpInput): Draft {
  if (draft.state.ui === "closed") {
    return slot === 6 ? openInterface(draft, input) : draft;
  }
  switch (slot) {
    case 1:
      return pressMode(draft, input);
    case 2:
      return pressInitial(draft);
    case 3:
      return pressInterval(draft, input);
    case 4:
      return pressAuto(draft);
    case 5:
      return pressView(draft);
    case 6:
      return pressStartStop(draft, input);
    case 7:
      return closeInterface(draft);
  }
}

/**
 * A jog detent while the initial pressure is in edit: 10 mmHg up or down, stopping at the ends
 * of the range of the mode (NB17, C3-NBP-006). The jog dial does nothing otherwise (OQ-628).
 *
 * @param draft - The draft.
 * @param delta - The detent, `1` clockwise.
 * @returns The draft.
 */
export function onJogRotate(draft: Draft, delta: 1 | -1): Draft {
  if (draft.state.ui === "closed" || draft.state.meas !== "initialEdit") {
    return draft;
  }
  const range = entryOf(INITIAL_PRESSURE_RANGES, draft.state.patientMode);
  const stepped = draft.state.initialPressureMmHg + delta * INITIAL_PRESSURE_STEP_MMHG;
  return change(draft, { initialPressureMmHg: Math.min(Math.max(stepped, range.min), range.max) });
}

/**
 * A jog press while the initial pressure is in edit ends the edit with the value kept (NB18).
 *
 * @param draft - The draft.
 * @returns The draft.
 */
export function onJogPress(draft: Draft): Draft {
  return draft.state.ui === "closed" ? draft : endEdit(draft);
}
