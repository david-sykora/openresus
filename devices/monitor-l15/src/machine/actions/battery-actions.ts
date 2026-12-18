import { assertEvent } from "xstate";

import { base } from "../base-setup.js";
import {
  batteryFromLevel,
  bothBelowReplace,
  chargeStatus,
  drainWells,
  failureKey,
  fallbackWell,
  selectInUse,
  withBattery,
} from "../battery.js";

/** Actions of the power region: the battery supply, the level messages and the charge (PW01 to PW12). */
export const batteryActions = {
  /** PW01, TOP16: sets the content of a well. */
  applyBattery: base.assign(({ context, event }) => {
    assertEvent(event, "server.setBattery");
    const wells = withBattery(context.wells, event.well, batteryFromLevel(event.level));
    return { wells, inUse: selectInUse(wells) };
  }),

  /** TOP16: connects or removes auxiliary power. */
  applyAux: base.assign(({ event }) => {
    assertEvent(event, "server.setAux");
    return { auxConnected: event.on };
  }),

  /** Asks the supply to check the batteries again (PW12). */
  raisePowerEvaluate: base.raise({ type: "power.evaluate" }),

  /** Restarts the measuring of the drain time when the battery supply begins. */
  resetDrainClock: base.assign(({ context }) => ({ lastDrainAtMs: context.clock.now() })),

  /** PW06: lowers the charge of the battery in use by the drain of the elapsed clock time. */
  drainBattery: base.assign(({ context }) => {
    const now = context.clock.now();
    const elapsedMs = now - context.lastDrainAtMs;
    const wells = drainWells(
      context.wells,
      context.inUse,
      context.drainPercentPerMinute,
      elapsedMs,
    );
    return { wells, lastDrainAtMs: now };
  }),

  /** PW02: the battery in use is low: message, priority 3 tone once (L15-PWR-021). */
  announceLow: base.enqueueActions(({ context, enqueue }) => {
    const well = context.inUse;
    if (well === undefined) {
      return;
    }
    enqueue.assign({ announcedWell: well });
    enqueue.raise({ type: "msg.add", key: "batteryLow", params: { battery: well } });
    enqueue.emit({ type: "playTone", id: "tone-priority3" });
  }),

  /** PW05: the low-battery message goes. */
  retractLow: base.enqueueActions(({ enqueue }) => {
    enqueue.assign({ announcedWell: undefined });
    enqueue.raise({ type: "msg.remove", key: "batteryLow" });
  }),

  /** PW03: the battery in use must be replaced: message, tone, log line, voice if both are below 5 %. */
  announceVeryLow: base.enqueueActions(({ context, enqueue }) => {
    const well = context.inUse;
    if (well === undefined) {
      return;
    }
    enqueue.assign({ announcedWell: well });
    enqueue.raise({ type: "msg.add", key: "replaceBattery", params: { battery: well } });
    enqueue.emit({ type: "playTone", id: "tone-priority3" });
    enqueue.emit({ type: "logEvent", text: "Replace battery", atMs: context.clock.now() });
    if (bothBelowReplace(context.wells)) {
      enqueue.emit({ type: "playVoice", id: "voice-replace-battery" });
    }
  }),

  /** PW04: the battery in use must be replaced and the other one takes over. */
  switchInUse: base.assign(({ context }) => ({
    inUse: fallbackWell(context.wells, context.inUse) ?? context.inUse,
  })),

  /** PW04, PW05: the replace-battery message goes. */
  retractVeryLow: base.enqueueActions(({ enqueue }) => {
    enqueue.assign({ announcedWell: undefined });
    enqueue.raise({ type: "msg.remove", key: "replaceBattery" });
  }),

  /** PW11: batteries begin to charge; the charging LED flashes from now. */
  markChargingStart: base.assign(({ context }) => ({ chargingSinceMs: context.clock.now() })),

  /** PW11: batteries stop charging. */
  clearChargingStart: base.assign({ chargingSinceMs: undefined }),

  /** PW10: charging failed: `Cannot Charge Battery X` or `Cannot Charge Batteries` while it lasts. */
  announceChargeFailure: base.enqueueActions(({ context, enqueue }) => {
    const { failedWells } = chargeStatus(context.wells, context.auxConnected);
    const key = failureKey(failedWells);
    enqueue.assign({ announcedFailure: key });
    if (key === "both") {
      enqueue.raise({ type: "msg.add", key: "cannotChargeBatteries" });
    } else {
      enqueue.raise({
        type: "msg.add",
        key: "cannotChargeBattery",
        params: { battery: Number(key) },
      });
    }
  }),

  /** PW10: the charging failure is over. */
  retractChargeFailure: base.enqueueActions(({ enqueue }) => {
    enqueue.assign({ announcedFailure: undefined });
    enqueue.raise({ type: "msg.remove", key: "cannotChargeBattery" });
    enqueue.raise({ type: "msg.remove", key: "cannotChargeBatteries" });
  }),
};
