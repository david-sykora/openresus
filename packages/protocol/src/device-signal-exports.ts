/**
 * Exports of the schemas M7 added for Sync, pacing, the shock advisory analysis and NIBP: the
 * device actions `syncChanged`, `analysisStarted` and `nibpFailed`, the NIBP failure kinds and
 * commands, the server entry `pacingCaptureChanged` and the new parts of the MonitorL15 status.
 * The package entry re-exports this file.
 *
 * @packageDocumentation
 */
export {
  AnalysisStartedPayloadSchema,
  NibpFailedPayloadSchema,
  SyncChangedPayloadSchema,
} from "./device-action.js";
export {
  MonitorL15NibpStatusSchema,
  MonitorL15PacerStatusSchema,
  NibpIntervalMinSchema,
} from "./device-status.js";
export type { MonitorL15NibpStatus, MonitorL15PacerStatus } from "./device-status.js";
export { PacingCaptureChangedPayloadSchema } from "./event-log.js";
export {
  FailNibpNowPayloadSchema,
  NIBP_FAILURE_KINDS,
  NibpFailureKindSchema,
  SetNextNibpFailurePayloadSchema,
} from "./nibp-failure.js";
export type { NibpFailureKind } from "./nibp-failure.js";
