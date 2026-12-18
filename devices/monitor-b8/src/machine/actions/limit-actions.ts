import { alarmFactsOf } from "../../alarm/alarm-facts.js";
import { applyAutoLimits } from "../../alarm/auto-limits.js";
import { displayedValuesOf } from "../../alarm/displayed-values.js";
import { applyDefaultLimits, applyUndoLimits, limitSnapshotOf } from "../../alarm/limit-restore.js";
import { averageRate } from "../../alarm/rate-history.js";
import { base } from "../base-setup.js";
import { applySettings } from "../monitoring-schedule.js";

/**
 * The actions of the three limit buttons of `Alarm Limits` (B8-ALM-190 to B8-ALM-195): each changes
 * the settings in force like any menu value and the machine evaluates every alarm with the new
 * limits in the same step (B8-ALM-195, B8-ALM-006).
 */
export const limitActions = {
  /** B8-ALM-190 to B8-ALM-192, B8-ALM-194: `Auto Limits` forms limits from the displayed values and keeps the old ones for `Undo Settings`. */
  autoLimits: base.enqueueActions(({ context, enqueue }) => {
    const nowMs = context.clock.now();
    const displayed = displayedValuesOf(alarmFactsOf(context, nowMs));
    const values = {
      ...displayed,
      hr: averageRate(context.alarms.rates, "hr", nowMs),
      pr: averageRate(context.alarms.rates, "pr", nowMs),
    };
    enqueue.assign({ limitUndo: limitSnapshotOf(context.settings) });
    applySettings(enqueue, context, applyAutoLimits(context.settings, values));
  }),

  /** B8-ALM-193, B8-ALM-194: `Default Limits` takes the limits and the on/off states from the profile in force; `Apnea (CO2)` is on (OQ-1477). */
  defaultLimits: base.enqueueActions(({ context, enqueue }) => {
    enqueue.assign({ limitUndo: limitSnapshotOf(context.settings), apneaAlarmOn: true });
    applySettings(enqueue, context, applyDefaultLimits(context.settings, context.profile));
  }),

  /** B8-ALM-194: `Undo Settings` brings the limits back, not the on/off states, and is used up. */
  undoLimits: base.enqueueActions(({ context, enqueue }) => {
    if (context.limitUndo === undefined) {
      return;
    }
    enqueue.assign({ limitUndo: undefined });
    applySettings(enqueue, context, applyUndoLimits(context.settings, context.limitUndo));
  }),
};
