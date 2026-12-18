/**
 * The pure model of the CPR metronome of MonitorL15 (07-manual-therapy, "CPR
 * metronome"): the settings, their ratios and the schedule of a cycle.
 *
 * @packageDocumentation
 */
export {
  CPR_SETTINGS,
  DEFAULT_CPR_SETTING,
  isNoAirway,
  ratioOfSetting,
  ratiosAllEqual,
} from "./cpr-settings.js";
export type { CprSelection, CprSetting, MetronomeSetup } from "./cpr-settings.js";
export { VOICE_TOCKS, parseRatio, ventilationPauseMs, voiceTockOf } from "./schedule.js";
export type { CompressionRatio } from "./schedule.js";
