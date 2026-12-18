/**
 * The shared shock advisory decision of the AED modes: the pure classification of a rhythm
 * descriptor of the patient snapshot (`classifyRhythm`, `decideShock`, `isShockable`) with its
 * settings, override and result types. It is a subpath entry
 * (`@openresus/device-sdk/shock-advisory`) like the other SDK modules with their own topic.
 *
 * @packageDocumentation
 */
export {
  COARSE_VF_MIN_MV,
  DEFAULT_DECISION_SETTINGS,
  FINE_VF_MIN_MV,
  SHOCKABLE_VT_MIN_QRS_MS,
  SHOCKABLE_VT_MIN_RATE_BPM,
  classifyRhythm,
  decideShock,
  isShockable,
} from "./shock-decision.js";
export type {
  DecisionBasis,
  DecisionOverride,
  DecisionSettings,
  RhythmClass,
  ShockDecision,
} from "./shock-decision.js";
