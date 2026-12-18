import { base } from "../base-setup.js";
import { withTherapy } from "../therapy-assign.js";
import { LEAVING_AED } from "../therapy-context.js";

/** The therapy fields of a charge that is gone. */
const NO_CHARGE = { chargeStartedAtMs: undefined, chargedAtMs: undefined } as const;

/** Actions of the advisory monitoring and of the entry into the AED protocol (06-aed, A38 to A41). */
export const advisoryActions = {
  /** Entry of `advisory`: the mode, and `Advisory Mode-Monitoring` stays in the message area (L15-AED-070). */
  enterAdvisory: base.enqueueActions(({ enqueue }) => {
    enqueue.assign({ mode: "advisory" });
    enqueue.raise({ type: "msg.add", key: "advisoryMonitoring" });
  }),

  /** Exit of `advisory`. */
  leaveAdvisory: base.raise({ type: "msg.remove", key: "advisoryMonitoring" }),

  /** Entry of `advisory.checkPatient` (A38, TH010): the prompt and the alert tone (L15-AED-072). */
  showCheckPatient: base.enqueueActions(({ context, enqueue }) => {
    enqueue.raise({ type: "msg.add", key: "checkPatientIfNoPulse" });
    enqueue.emit({ type: "playTone", id: "tone-alert" });
    enqueue.emit({ type: "logEvent", text: "Check patient", atMs: context.clock.now() });
  }),

  /** Exit of `advisory.checkPatient` (A39): the prompt is removed. */
  hideCheckPatient: base.raise({ type: "msg.remove", key: "checkPatientIfNoPulse" }),

  /** Entry of `aed`: the mode (the placeholder `protocolOnly` read it, L15-AED-002). */
  enterAed: base.assign({ mode: "aed" }),

  /** TH012 to TH014 from advisory monitoring. */
  enteredFromAdvisory: base.assign(({ context }) =>
    withTherapy(context, { enteredFrom: "advisory" }),
  ),

  /**
   * TH012 to TH014 from Manual mode: any charge is disarmed without `Disarming...`, the Manual
   * messages go and the metronome of Manual stops (L15-AED-001, OQ-044, OQ-198). The Manual
   * states stop their tones when they are left.
   */
  enteredFromManual: base.enqueueActions(({ context, enqueue }) => {
    enqueue.assign(withTherapy(context, { enteredFrom: "manual", ...NO_CHARGE }));
    enqueue.raise({ type: "msg.remove", key: "disarming" });
    enqueue.raise({ type: "metronome.stop" });
  }),

  /**
   * TH063 (A41): the AED panel is removed, the charge is disarmed without display and the metronome
   * stops (OQ-139, OQ-180). Every field of the protocol goes, as on the way to the Manual mode: a
   * silent charge of the pre-shock CPR must not come back after a later analysis of no shock.
   */
  returnToAdvisory: base.enqueueActions(({ context, enqueue }) => {
    enqueue.assign(withTherapy(context, LEAVING_AED));
    enqueue.raise({ type: "metronome.stop" });
  }),
};
