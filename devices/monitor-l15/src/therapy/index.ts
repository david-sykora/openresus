/**
 * The pure model of the AED mode of MonitorL15: the shock advisory decision and the energy
 * protocol (06-aed).
 *
 * @packageDocumentation
 */
export { levelAfterDecision, levelEnergyJ, nextShockEnergyJ } from "./aed-energy.js";
export {
  COARSE_VF_MIN_MV,
  DEFAULT_DECISION_SETTINGS,
  FINE_VF_MIN_MV,
  SHOCKABLE_VT_MIN_QRS_MS,
  SHOCKABLE_VT_MIN_RATE_BPM,
  classifyRhythm,
  decideShock,
  isShockable,
} from "@openresus/device-sdk/shock-advisory";
export type {
  DecisionBasis,
  DecisionOverride,
  DecisionSettings,
  RhythmClass,
  ShockDecision,
} from "@openresus/device-sdk/shock-advisory";
