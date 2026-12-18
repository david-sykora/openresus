import {
  beginAbort,
  deliverShock,
  isImpedanceOk,
  pressShock,
  releaseShock,
} from "./manual-flow.js";
import { change, emit } from "./therapy-draft.js";
import { startTherapyTimer, stopTherapyTimer } from "./therapy-effects.js";
import { SHOCK_HOLD_MS, SYNC_DELAY_MS, SYNC_WINDOW_MS } from "./therapy-times.js";

import type { SyncMode } from "../sync/sync-model.js";
import type { Draft } from "./therapy-draft.js";
import type { TherapyInput } from "./therapy-effects.js";

/** Whether the Shock key is held and the device waits for a QRS: the hold has not started its 15 ms yet. */
function isWaitingForQrs(draft: Draft): boolean {
  return draft.state.phase === "syncHold" && !draft.state.syncReleasing;
}

/**
 * The Shock key in ready (MA18, SY10, MA21, C3-SYN-009, C3-SYN-011, C3-SYN-021): in Async mode it is
 * held 0.2 s as before; in Sync and Auto Sync mode with the impedance `OK` the device waits for a
 * QRS and nothing shows (Auto Sync starts its window of 1 s). A press at a bad impedance aborts at
 * once in every mode.
 *
 * @param draft - The draft.
 * @param input - What the step looks at.
 * @returns The draft; unchanged unless ready.
 */
export function pressShockKey(draft: Draft, input: TherapyInput): Draft {
  if (draft.state.phase !== "ready" || input.syncMode === "async" || !isImpedanceOk(input)) {
    return pressShock(draft, input);
  }
  const held = change(draft, { phase: "syncHold", syncReleasing: false });
  return input.syncMode === "autoSync"
    ? emit(held, startTherapyTimer("syncWindow", SYNC_WINDOW_MS))
    : held;
}

/**
 * The Shock key goes up (MA19, SY13): in the Async hold before 0.2 s, and in the sync hold before
 * a QRS, nothing is delivered and the device stays ready. Once the QRS has come the shock is on its
 * way and the release changes nothing (OQ-801).
 *
 * @param draft - The draft.
 * @returns The draft.
 */
export function releaseShockKey(draft: Draft): Draft {
  return isWaitingForQrs(draft)
    ? emit(change(draft, { phase: "ready" }), stopTherapyTimer("syncWindow"))
    : releaseShock(draft);
}

/**
 * A QRS on channel 1 while the Shock key is held (SY11, SY12, C3-SYN-008): with the impedance `OK`
 * the shock follows 15 ms after the R wave, otherwise the attempt is aborted. Without a valid ECG on
 * channel 1 there is no QRS for the synchronisation.
 *
 * @param draft - The draft.
 * @param input - What the step looks at.
 * @returns The draft.
 */
export function onSyncQrs(draft: Draft, input: TherapyInput): Draft {
  if (!isWaitingForQrs(draft) || !input.ecgValid) {
    return draft;
  }
  if (!isImpedanceOk(input)) {
    return beginAbort(draft);
  }
  return emit(
    change(draft, { syncReleasing: true }),
    stopTherapyTimer("syncWindow"),
    startTherapyTimer("syncDelay", SYNC_DELAY_MS),
  );
}

/**
 * The 15 ms after the R wave are over (SY11): the shock is delivered synchronised.
 *
 * @param draft - The draft, in the sync hold with the QRS received.
 * @param input - What the step looks at.
 * @returns The draft.
 */
export function finishSyncDelay(draft: Draft, input: TherapyInput): Draft {
  return draft.state.phase === "syncHold" && draft.state.syncReleasing
    ? deliverShock(draft, input, true)
    : draft;
}

/**
 * The window of 1 s in Auto Sync mode ends without a QRS (SY14, SY12, C3-SYN-011): the shock is
 * released asynchronously, or aborted when the impedance is not `OK`.
 *
 * @param draft - The draft.
 * @param input - What the step looks at.
 * @returns The draft.
 */
export function finishSyncWindow(draft: Draft, input: TherapyInput): Draft {
  if (!isWaitingForQrs(draft) || input.syncMode !== "autoSync") {
    return draft;
  }
  return isImpedanceOk(input) ? deliverShock(draft, input, false) : beginAbort(draft);
}

/**
 * The sync menu applied another mode while the Shock key is held (SY09, OQ-801): Async holds the key
 * 0.2 s from the change, Sync to Auto Sync starts the window of 1 s from the change, Auto Sync to Sync
 * stops it. A shock whose QRS has come is not changed.
 *
 * @param draft - The draft.
 * @param mode - The new mode.
 * @returns The draft.
 */
export function followSyncMode(draft: Draft, mode: SyncMode): Draft {
  if (!isWaitingForQrs(draft)) {
    return draft;
  }
  switch (mode) {
    case "async":
      return emit(
        change(draft, { phase: "shockHold" }),
        stopTherapyTimer("syncWindow"),
        startTherapyTimer("shockHold", SHOCK_HOLD_MS),
      );
    case "autoSync":
      return emit(draft, startTherapyTimer("syncWindow", SYNC_WINDOW_MS));
    case "sync":
      return emit(draft, stopTherapyTimer("syncWindow"));
  }
}
