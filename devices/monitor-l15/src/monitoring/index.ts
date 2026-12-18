/**
 * Monitoring of MonitorL15: sources, leads and sizes, the signal state of
 * channel 1, heart rate, SpO2 and CO2 rules, the detector services and the
 * state of the monitoring regions (04-monitoring).
 *
 * @packageDocumentation
 */
export { createBreathDetector } from "./breath-detector.js";
export type { BreathDetector, BreathDetectorOptions, DetectedBreath } from "./breath-detector.js";
export {
  APNEA_AFTER_MS,
  BREATH_THRESHOLD_MMHG,
  ETCO2_WINDOW_MS,
  RR_BREATHS,
  addBreath,
  endTidal,
  respiratoryRate,
} from "./co2-measures.js";
export type { Breath } from "./co2-measures.js";
export { ecgSignal } from "./ecg-signal.js";
export type { SignalKind, SignalStatus } from "./ecg-signal.js";
export {
  HR_FIRST_DELAY_MS,
  HR_UPDATE_MS,
  HR_WINDOW_MS,
  beatsInWindow,
  pacingDashesHr,
  weightedRate,
} from "./heart-rate.js";
export {
  DEFAULT_SIZE_INDEX,
  LEAD_SIZES,
  cableElectrodes,
  clampSizeIndex,
  electrodeLabel,
  leadElectrodes,
  leadList,
  missingElectrodes,
  sizeFactor,
  sizeText,
  toggledSource,
  waveformLead,
} from "./leads.js";
export type { Ch1Source, LeadComboEntry, LeadEntry, LeadSourceEntry } from "./leads.js";
export { TIMELINE_KEEP_MS, TRACE_START_MS, appendSegment, segmentAt } from "./timeline.js";
export { createQrsDetector } from "./qrs-detector.js";
export type { DetectedQrs, QrsDetector, QrsDetectorOptions } from "./qrs-detector.js";
export {
  ADVISORY_BLINK_MS,
  PULSE_DELAY_MS,
  SPO2_INACTIVE_MS,
  SPO2_VIEW_MS,
  SPO2_WARMUP_MS,
  advisoryOf,
  hasPulse,
  isLowPerfusion,
} from "./spo2-status.js";
export type { AdvisoryKind } from "./spo2-status.js";
export { SPO2_TONE_START_VOLUME, initialMonitoring } from "./state.js";
export type {
  Co2Context,
  Co2Scale,
  EcgContext,
  MonitoringContext,
  Spo2Averaging,
  Spo2Context,
  Spo2Parameter,
  Spo2Sensitivity,
  TraceSegment,
} from "./state.js";
