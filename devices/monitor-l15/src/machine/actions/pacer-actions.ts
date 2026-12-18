import { base } from "../base-setup.js";
import { initialPacer } from "../pacer-context.js";
import { senseQrsForBar, updateHrDashes } from "../pacer-monitoring.js";
import {
  electrodesBack,
  electrodesOff,
  needsCable,
  pacingSettled,
  refuseKey,
  reportChange,
  repeatElectrodesTone,
  serveSlot,
  startPacing,
  stopPacing,
  stoppedByPacer,
  stoppedByTherapy,
} from "../pacer-steps.js";
import {
  holdPause,
  openDialogOn,
  pressCurrent,
  pressRate,
  pressRateWithoutDialog,
  turnDial,
} from "../pacer-values.js";

import type { MachineContext } from "../context.js";
import type { MachineEvent } from "../events.js";
import type { PacerResult } from "../pacer-result.js";

/** A step of the pacer: a pure function of the context and the event that caused it. */
type PacerStep = (context: MachineContext, event: MachineEvent) => PacerResult;

/**
 * Makes the action of a pacer step: it assigns the new pacer context and does the effects of the
 * step in order (13-statechart, `pacer`).
 *
 * @param step - The pure step.
 * @returns The action.
 */
function pacerAction(step: PacerStep): ReturnType<typeof base.enqueueActions> {
  return base.enqueueActions(({ context, event, enqueue }) => {
    const result = step(context, event);
    enqueue.assign({ pacer: result.pacer });
    for (const effect of result.effects) {
      switch (effect.kind) {
        case "emit":
          enqueue.emit(effect.effect);
          break;
        case "raise":
          enqueue.raise(effect.event);
          break;
        case "schedule":
          enqueue.raise(effect.event, { id: effect.id, delay: effect.delayMs });
          break;
        case "cancel":
          enqueue.cancel(effect.id);
          break;
      }
    }
  });
}

/** Actions of the pacer region (09-pacing, P01 to P28; 13-statechart, PC01 to PC33). */
export const pacerActions = {
  /** PC01: PACER turns the pacer on with the pads on the patient. */
  beginPacing: pacerAction(startPacing(undefined)),
  /** PC03: PACER with the pads off the patient: on at 0 mA with `Connect electrodes`. */
  beginPacingWithoutPads: pacerAction(startPacing("pads")),
  /** Exit of `pacer.on`: PACER, CHARGE, ANALYZE, power off. */
  endPacing: pacerAction(stopPacing),
  /** PC18 */
  pacerStoppedByKey: pacerAction(stoppedByPacer),
  /** PC19, PC25 */
  pacerStoppedByTherapy: pacerAction(stoppedByTherapy),
  /** PC05 */
  changeRate: pacerAction(pressRate),
  /** The control matrix: RATE with the `noElectrodes` panel steps the rate. */
  changeRateBehindPanel: pacerAction(pressRateWithoutDialog),
  /** PC06, PC07 */
  changeCurrent: pacerAction(pressCurrent),
  /** PC08 */
  turnPacingDial: pacerAction(turnDial),
  /** PC11: the dialog opens on `Rate`. */
  openDialogOnRate: pacerAction(openDialogOn("rate")),
  /** PC11: the dialog opens on `Current`. */
  openDialogOnCurrent: pacerAction(openDialogOn("current")),
  /** PC12 */
  pausePacing: pacerAction(holdPause(true)),
  /** PC13 */
  resumePacing: pacerAction(holdPause(false)),
  /** PC16, PC17: the next slot of the pulse grid. */
  deliverSlot: pacerAction(serveSlot),
  /** PC14, PC15 */
  reportPacingChange: pacerAction(reportChange),
  /** PC21 */
  padsOffWhilePacing: pacerAction(electrodesOff("pads")),
  /** PC26 */
  cableOffWhilePacing: pacerAction(electrodesOff("cable")),
  /** PC22, PC27 */
  electrodesBackWhilePacing: pacerAction(electrodesBack),
  /** PC28 */
  repeatPriorityTone: pacerAction(repeatElectrodesTone),
  /** PC29 */
  logPacingSet: pacerAction(pacingSettled),
  /** PC17, L15-PAC-029: the sense bar at a sensed R peak. */
  senseBar: pacerAction(senseQrsForBar),
  /** L15-PAC-017: the HR area dashes from the HR update after the current rose. */
  dashHrWhilePacing: pacerAction(updateHrDashes),
  /** PC24: CPR is refused while pacing. */
  refusePacerKey: pacerAction(refuseKey),
  /** PC02 */
  refuseWithoutCable: pacerAction(needsCable),
  /** TOP11, TOP12: the pacer starts again from the setup values at the next power on. */
  clearPacer: base.assign(({ context }) => ({ pacer: initialPacer(context.setup) })),
};
