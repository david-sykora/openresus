import type { MonitorC3Mode } from "@openresus/protocol";

import { change, emit } from "./pacer-draft.js";
import { MODE_ACTIVATED_TEXT, MODE_DEACTIVATED_TEXT } from "./pacer-log.js";
import { endSelection } from "./pacer-selection.js";
import { liveViewOf } from "./pacer-view.js";

import type { Draft } from "./pacer-draft.js";
import type { PacerInput } from "./pacer-effects.js";

/**
 * Pacer mode is entered (PA01, PA02, PA46, PA47, C3-PAC-001, C3-PAC-003, C3-PAC-006): the picture
 * of the electrode placement shows at the first entry of the power cycle, later entries show the
 * panel of the state. The metronome stops by its own region (C3-PAC-005).
 */
function enter(draft: Draft): Draft {
  if (draft.state.panel !== "hidden") {
    return draft;
  }
  const picture = !draft.state.placementShown;
  return emit(change(draft, { panel: picture ? "placement" : "basic", placementShown: true }), {
    kind: "log",
    text: MODE_ACTIVATED_TEXT,
  });
}

/**
 * Pacer mode is left (PA28, PA29, PA39, PA49, C3-PAC-006, C3-PAC-067): an open selection ends, the
 * panel goes and `Pacer mode deactivated` is written; an active pacer keeps running behind the
 * other mode. The region `mode` raises this before the entry event of the next mode, so the line
 * comes before those of the next mode. The panel is kept as the frozen view until the next mode
 * has been entered: only the switch to manual mode keeps it on the screen (OQ-807).
 *
 * @param draft - The draft.
 * @param input - What the step looks at.
 * @returns The draft.
 */
export function onModeLeft(draft: Draft, input: PacerInput): Draft {
  if (draft.state.panel === "hidden") {
    return draft;
  }
  const ended = endSelection(draft);
  return emit(change(ended, { panel: "hidden", frozen: liveViewOf(ended.state, input) }), {
    kind: "log",
    text: MODE_DEACTIVATED_TEXT,
  });
}

/**
 * The region `mode` entered a mode (`mode.enter<mode>`): pacer mode shows the panel. After the
 * switch to monitoring or AED mode the frozen panel goes, and the note `Pacer off` stays only in
 * monitoring mode, where it shows in the message line; the defibrillation modes have their own
 * texts. The panel of the switch to manual mode stays until `manual.entered` (OQ-807).
 *
 * @param draft - The draft.
 * @param mode - The mode that was entered.
 * @returns The draft.
 */
export function onModeEntered(draft: Draft, mode: MonitorC3Mode): Draft {
  if (mode === "pacer") {
    return enter(draft);
  }
  return change(draft, {
    frozen: mode === "manual" ? draft.state.frozen : undefined,
    note: mode === "monitoring" && draft.state.note,
  });
}
