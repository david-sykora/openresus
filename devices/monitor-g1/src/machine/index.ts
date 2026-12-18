/**
 * The MonitorG1 machine and what is derived from its state.
 *
 * @packageDocumentation
 */
export {
  capnogramAvailable,
  ecgSourceAvailable,
  leadIiSourceAvailable,
  padsSourceAvailable,
  plethAvailable,
} from "./availability.js";
export { initialContext } from "./context.js";
export type { EcgSource } from "./ecg-source.js";
export type { MachineContext, MachineInput } from "./context.js";
export {
  CHARGE_FULL_PERCENT,
  CHARGE_STEP_MS,
  CHARGE_STEP_PERCENT,
  SYNC_SCAN_MS,
  SYNC_WINDOW_MS,
} from "./defibrillation-state.js";
export type { DefibrillationPhase, DefibrillationState } from "./defibrillation-state.js";
export type {
  ChargePressEvent,
  CurrentStepEvent,
  EnergyStepEvent,
  LeadSelectEvent,
  MonitorG1Event,
  NibpArmEvent,
  NibpFailNowEvent,
  NibpPressEvent,
  PacingPressEvent,
  PatientUpdatedEvent,
  RateStepEvent,
  SetupAppliedEvent,
  ShockPressEvent,
  SyncToggleEvent,
} from "./events.js";
export { monitorG1Machine } from "./monitor-g1-machine.js";
export { pacingOverlayOf, pacingWakeDelayMs, settledPacing } from "./pacing-pulses.js";
export type { PacingInput } from "./pacing-pulses.js";
export {
  PACING_CURRENT_STEP_MA,
  PACING_MODE,
  PACING_PULSES_KEPT_MS,
  PACING_RATE_STEP_BPM,
  escapeIntervalMs,
  initialPacing,
  pacingDueMs,
  pacingStarted,
} from "./pacing-state.js";
export type { PacingState } from "./pacing-state.js";
export type { MachineSnapshot } from "./monitor-g1-machine.js";
export {
  cuffAttachedIn,
  defibrillationViewOf,
  nibpViewOf,
  pacingViewOf,
  padsAttachedIn,
  readingsOf,
  sourcesOf,
  statusOf,
  vitalsOf,
} from "./selectors.js";
export type {
  DefibrillationView,
  NibpMeanLine,
  NibpReading,
  NibpView,
  PacingView,
  ReadingsView,
  SourcesView,
  VitalsView,
} from "./selectors.js";
export {
  IDLE_NIBP,
  NIBP_BAR_SCALE_MMHG,
  NIBP_CUFF_LOST_FAILURE,
  NIBP_DEFLATE_END_MMHG,
  NIBP_DEFLATE_STEP_MMHG,
  NIBP_INFLATE_STEP_MMHG,
  NIBP_INFLATE_TOP_MMHG,
  NIBP_NO_PULSE_FAILURE,
  NIBP_STEP_MS,
  isMeasuring,
  outcomeOf,
  resultOf,
  steppedNibp,
} from "./nibp-state.js";
export type { NibpOutcome, NibpPhase, NibpResult, NibpState } from "./nibp-state.js";
export {
  QRS_PEAK_LOOKBEHIND_MS,
  beatsOf,
  createBeatsReader,
  intrinsicComplexesBetween,
  qrsPeaksBetween,
  rPeakMs,
} from "./qrs-sense.js";
export { START_STATE } from "./start-state.js";
export type {
  ChargeButtonKind,
  ChargingDefibrillationStatus,
  DefibrillationStatus,
  NibpButtonKind,
  NibpLabelKind,
  NibpStatusKind,
  PacingStatusKind,
  PlainDefibrillationStatus,
  ShockDefibrillationStatus,
} from "./status-kinds.js";
