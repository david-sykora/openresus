/**
 * ANALYZE as it enters the AED protocol or starts the analysis from another therapy state (06-aed,
 * A40; 13-statechart, TH012 to TH014, TH050): no cable shows `Connect cable`, no pads show `Connect
 * electrodes`, otherwise the analysis starts at once. The targets are absolute because the
 * transitions sit in the `advisory` and `manual` states and in the AED states themselves.
 */

/** The ID of the `aed` state. */
const AED = "#monitorL15.on.therapy.aed";

/** TH012 to TH014 from advisory monitoring (A40). */
export const analyzeFromAdvisory = [
  {
    guard: "cableFault",
    target: `${AED}.connectCable`,
    actions: ["enteredFromAdvisory", "switchToPaddles"],
  },
  {
    guard: "cableOkPadsOff",
    target: `${AED}.connectElectrodes`,
    actions: ["enteredFromAdvisory", "switchToPaddles"],
  },
  {
    target: `${AED}.analyzing`,
    actions: ["enteredFromAdvisory", "switchToPaddles", "startAnalysis"],
  },
] as const;

/** TH012 to TH014, TH114 from the Manual mode (M27, X06, S16): the charge is disarmed without display and Sync goes off. */
export const analyzeFromManual = [
  {
    guard: "cableFault",
    target: `${AED}.connectCable`,
    actions: ["enteredFromManual", "turnSyncOff", "switchToPaddles"],
  },
  {
    guard: "cableOkPadsOff",
    target: `${AED}.connectElectrodes`,
    actions: ["enteredFromManual", "turnSyncOff", "switchToPaddles"],
  },
  {
    target: `${AED}.analyzing`,
    actions: ["enteredFromManual", "turnSyncOff", "switchToPaddles", "startAnalysis"],
  },
] as const;

/** TH050 from a CPR interval (OQ-046): the interval ends, the metronome stops and the analysis starts. */
export const analyzeFromCpr = [
  {
    guard: "cableOkPadsOff",
    target: "connectElectrodes",
    actions: "stopIntervalMetronome",
  },
  {
    target: "analyzing",
    actions: ["stopIntervalMetronome", "switchToPaddles", "startAnalysis"],
  },
] as const;
