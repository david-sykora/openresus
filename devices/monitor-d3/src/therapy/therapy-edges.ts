import { COUNTDOWN_STEP_MS, NSA_TEXT_MS } from "../aed/aed-model.js";
import { SHOCK_LIGHT_HALF_PERIOD_MS } from "../machine/shock-light.js";
import { NO_RWAVE_MS } from "../sync/sync-step.js";

import type { AedState } from "../aed/aed-model.js";
import type { ChargeState } from "./charge-model.js";
import type { SyncState, TherapyState } from "./therapy-model.js";

/** The `SYNC` box is lit this long from the start of each period, in ms (D3-SYN-005). */
export const SYNC_LIT_MS = 400;

/** The period of the `SYNC` box in ms (D3-SYN-005). */
export const SYNC_PERIOD_MS = 1000;

/** The charge bar is redrawn this often while charging, in ms. */
export const CHARGE_BAR_STEP_MS = 50;

/**
 * Whether the `SYNC` box is lit at a time: lit for 0.4 s, unlit for 0.6 s, starting lit when sync was
 * switched on; the text is always visible (D3-SYN-005).
 *
 * @param sync - The sync state.
 * @param nowMs - The clock time.
 * @returns `true` in a lit phase; `false` with sync off.
 */
export function syncBoxLitAt(sync: SyncState, nowMs: number): boolean {
  return sync.on && Math.max(0, nowMs - sync.onAtMs) % SYNC_PERIOD_MS < SYNC_LIT_MS;
}

/** The next edge of the `SYNC` box after a time. */
function nextSyncEdge(sync: SyncState, nowMs: number): number {
  const since = Math.max(0, nowMs - sync.onAtMs);
  const base = nowMs - (since % SYNC_PERIOD_MS);
  return since % SYNC_PERIOD_MS < SYNC_LIT_MS ? base + SYNC_LIT_MS : base + SYNC_PERIOD_MS;
}

/** The next redraw of the charge bar, on the grid of the press. */
function nextBarEdge(startedAtMs: number, nowMs: number): number {
  return (
    startedAtMs + (Math.floor((nowMs - startedAtMs) / CHARGE_BAR_STEP_MS) + 1) * CHARGE_BAR_STEP_MS
  );
}

/** The next edge of the Shock light while charged, or of the charge bar while charging (D3-MAN-028, D3-MAN-035). */
function nextChargeEdge(charge: ChargeState, nowMs: number): number {
  if (charge.phase === "charged") {
    const since = nowMs - charge.doneAtMs;
    return (
      charge.doneAtMs +
      (Math.floor(since / SHOCK_LIGHT_HALF_PERIOD_MS) + 1) * SHOCK_LIGHT_HALF_PERIOD_MS
    );
  }
  return Math.min(charge.doneAtMs, nextBarEdge(charge.startedAtMs, nowMs));
}

/** The next edge of the `SYNC` box or the moment `R-Wave Not Detected` appears (D3-SYN-005, D3-SYN-011). */
function nextSyncEdges(sync: SyncState, nowMs: number): number {
  const edge = nextSyncEdge(sync, nowMs);
  const missingAt = (sync.lastRwaveAtMs ?? sync.onAtMs) + NO_RWAVE_MS;
  return missingAt > nowMs ? Math.min(edge, missingAt) : edge;
}

/** The next edge of what the AED window shows by the clock alone: the swap of the `nsaMonitor` text and the step of the CPR countdown (D3-AED-068, D3-AED-078). */
function nextAedEdge(aed: AedState, nowMs: number): number | undefined {
  const since = Math.max(0, nowMs - aed.sinceMs);
  if (aed.phase === "nsaMonitor") {
    return aed.sinceMs + (Math.floor(since / NSA_TEXT_MS) + 1) * NSA_TEXT_MS;
  }
  if (aed.phase !== "cpr" || aed.endsAtMs === undefined) {
    return undefined;
  }
  const step = aed.sinceMs + (Math.floor(since / COUNTDOWN_STEP_MS) + 1) * COUNTDOWN_STEP_MS;
  return step < aed.endsAtMs ? step : undefined;
}

/**
 * The next time at which the screen or the front face changes by the clock alone while the
 * therapy is in a state: the next lit or dark phase of the Shock light (D3-MAN-035), the next step
 * of the charge bar (D3-MAN-028), the next edge of the `SYNC` box (D3-SYN-005), the moment
 * `R-Wave Not Detected` appears (D3-SYN-011), the swap of the `nsaMonitor` text and the step of the
 * CPR countdown (D3-AED-068, D3-AED-078).
 *
 * @param state - The therapy.
 * @param nowMs - The clock time.
 * @returns The clock time of the next edge, after `nowMs`; `undefined` when nothing changes by itself.
 */
export function nextTherapyEdge(state: TherapyState, nowMs: number): number | undefined {
  const { charge, manual, aed } = state;
  const edges: readonly (number | undefined)[] = [
    aed === undefined ? undefined : nextAedEdge(aed, nowMs),
    charge === undefined ? undefined : nextChargeEdge(charge, nowMs),
    manual?.sync.on === true ? nextSyncEdges(manual.sync, nowMs) : undefined,
  ];
  const due = edges.filter((edge): edge is number => edge !== undefined);
  return due.length === 0 ? undefined : Math.min(...due);
}
