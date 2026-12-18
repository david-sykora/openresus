/**
 * Zod schemas and inferred types for every message and REST payload.
 *
 * @packageDocumentation
 */
export {
  GeneratorIdSchema,
  MAX_CATALOGUE_KEY_LENGTH,
  PresetIdSchema,
  RhythmIdSchema,
  ScenarioIdSchema,
  SetupProfileIdSchema,
} from "./catalogue-ids.js";
export type {
  GeneratorId,
  PresetId,
  RhythmId,
  ScenarioId,
  SetupProfileId,
} from "./catalogue-ids.js";
export {
  GeneratorParamValueSchema,
  MAX_ADVISORY_QRS_MS,
  MAX_ADVISORY_RATE_BPM,
  MAX_ECG_AMPLITUDE_MV,
  MAX_RATE_BPM,
  PatientRhythmSchema,
  RhythmCategorySchema,
  ShockAdvisoryDescriptorSchema,
  WaveformGeneratorSchema,
} from "./patient-rhythm.js";
export type {
  GeneratorParamValue,
  PatientRhythm,
  RhythmCategory,
  ShockAdvisoryDescriptor,
  WaveformGenerator,
} from "./patient-rhythm.js";
export {
  MAX_TEMPERATURE_C,
  MIN_TEMPERATURE_C,
  NUMERIC_VITAL_SHAPE,
  PartialNumericVitalsSchema,
  VitalsSchema,
} from "./vitals.js";
export type { PartialNumericVitals, Vitals } from "./vitals.js";
export {
  AttachmentsSchema,
  EcgLeadSetSchema,
  EcgLeadsSchema,
  ElectrodeIdSchema,
  FlagsSchema,
} from "./attachments.js";
export type { Attachments, EcgLeadSet, EcgLeads, ElectrodeId, Flags } from "./attachments.js";
export { PatientSnapshotSchema } from "./patient-snapshot.js";
export type { PatientSnapshot } from "./patient-snapshot.js";
export { RespirationSchema } from "./respiration.js";
export type { Respiration } from "./respiration.js";
export {
  MAX_SITE_NAME_LENGTH,
  ReportIdSchema,
  ReportKindSchema,
  ReportSiteSchema,
} from "./report.js";
export type { ReportId, ReportKind } from "./report.js";
export {
  ALLOWED_DEVICE_ACTIONS,
  AnalysisDecidedPayloadSchema,
  CompressionRatioSchema,
  CprMetronomePayloadSchema,
  DEVICE_ACTION_TYPES,
  DefibrillatePayloadSchema,
  DeviceActionSchema,
  EventKeySchema,
  EventMarkedPayloadSchema,
  MAX_EVENT_KEY_LENGTH,
  MAX_PACING_RATE_PPM,
  MAX_SHOCK_ENERGY_J,
  MAX_SHOCK_NUMBER,
  MIN_PACING_RATE_PPM,
  MIN_SHOCK_ENERGY_J,
  NibpMeasuredPayloadSchema,
  PacingChangedPayloadSchema,
  PowerChangedPayloadSchema,
  ReportTransmittedPayloadSchema,
  TwelveLeadAcquiredPayloadSchema,
} from "./device-action.js";
export type { DeviceAction, DeviceActionType } from "./device-action.js";
export {
  AnyDeviceCommandSchema,
  DEVICE_COMMAND_SCHEMAS,
  deviceCommandSchemaOf,
} from "./device-command.js";
export type { DeviceCommand, DeviceCommandOf, DeviceCommandType } from "./device-command.js";
export {
  AnalysisOverrideSchema,
  ApplyPresetPayloadSchema,
  BatteryLevelPercentSchema,
  BatteryWellSchema,
  EmptyPayloadSchema,
  InstructorCommandSchema,
  MAX_TRANSITION_MS,
  RemoveDevicePayloadSchema,
  SetAttachmentPayloadSchema,
  SetAuxPowerPayloadSchema,
  SetBatteryPayloadSchema,
  SetDefaultSetupProfilePayloadSchema,
  SetDeviceLabelPayloadSchema,
  SetDeviceSetupProfilePayloadSchema,
  SetEcgLeadsPayloadSchema,
  SetFlagsPayloadSchema,
  SetNextAnalysisOverridePayloadSchema,
  SetRhythmPayloadSchema,
  SetSwitchAttachmentPayloadSchema,
  SetTherapyCablePayloadSchema,
  SetVitalsPayloadSchema,
  SettableFlagsSchema,
  SwitchAttachmentSchema,
  TransitionMsSchema,
} from "./instructor-command.js";
export type {
  InstructorCommand,
  InstructorCommandType,
  SwitchAttachment,
} from "./instructor-command.js";
export * from "./device-model-exports.js";
export * from "./device-signal-exports.js";
export * from "./ecg-pathology-exports.js";
export * from "./instructor-state-exports.js";
export * from "./monitor-model-exports.js";
export * from "./pacing-response-exports.js";
export * from "./run-control-exports.js";
export * from "./run-record-exports.js";
export * from "./scenario-exports.js";
export * from "./setup-profile-exports.js";
export {
  DEVICE_STATUS_SCHEMAS,
  DeviceStatusEnvelopeSchema,
  MonitorL15BatteriesSchema,
  MonitorL15BatterySchema,
  MonitorL15ModeSchema,
  MonitorL15StatusSchema,
  deviceStatusEnvelope,
} from "./device-status.js";
export type {
  DeviceStatusEnvelope,
  DeviceStatusEnvelopeFields,
  DeviceStatusEnvelopeOf,
  DeviceStatusEnvelopeShape,
  MonitorL15Batteries,
  MonitorL15Battery,
  MonitorL15Mode,
  MonitorL15Status,
} from "./device-status.js";
export {
  EventLogEntrySchema,
  EventSourceSchema,
  SessionLifecyclePayloadSchema,
  eventEntry,
} from "./event-log.js";
export type {
  EventEntryBaseShape,
  EventEntryFields,
  EventEntryOf,
  EventEntryShape,
  EventLogEntry,
  EventLogEntryType,
  EventSource,
} from "./event-log.js";
export { AckFailureSchema, ApiErrorSchema, ErrorCodeSchema, ackResultSchema } from "./errors.js";
export type {
  AckFailure,
  AckPayloadWithoutOk,
  AckResultSchema,
  AckSuccessMarker,
  AckSuccessShape,
  ApiError,
  ErrorCode,
} from "./errors.js";
export {
  ClientIdSchema,
  DeviceIdSchema,
  DeviceInstanceIdSchema,
  INSTRUCTOR_TOKEN_LENGTH,
  InstructorTokenSchema,
  PROTOCOL_VERSION,
  ProtocolVersionSchema,
  SESSION_CODE_ALPHABET,
  SESSION_CODE_LENGTH,
  SessionCodeSchema,
  SessionIdSchema,
  SessionTimeMsSchema,
} from "./identifiers.js";
export type {
  ClientId,
  DeviceId,
  DeviceInstanceId,
  InstructorToken,
  ProtocolVersion,
  SessionCode,
  SessionId,
  SessionTimeMs,
} from "./identifiers.js";
export {
  AllowedDevicesSchema,
  LockedDeviceSchema,
  SCENARIO_DEVICE_ACTIONS,
  ScenarioDeviceActionSchema,
  SessionDeviceSchema,
  SessionInfoSchema,
  SessionPublicInfoSchema,
  SessionScenarioSchema,
  SessionStateSchema,
  SessionStatusSchema,
} from "./session.js";
export type {
  AllowedDevices,
  LockedDevice,
  ScenarioDeviceAction,
  SessionDevice,
  SessionInfo,
  SessionPublicInfo,
  SessionScenario,
  SessionState,
  SessionStatus,
} from "./session.js";
export {
  AnalyticsClientConfigSchema,
  ClientConfigSchema,
  CreateSessionRequestSchema,
  CreateSessionResponseSchema,
  DEFAULT_EVENT_HISTORY_LIMIT,
  EventHistoryQuerySchema,
  EventHistoryResponseSchema,
  HealthResponseSchema,
  MAX_EVENT_HISTORY_LIMIT,
  PresetListResponseSchema,
  PresetSummarySchema,
  RhythmListResponseSchema,
  RhythmRateRangeSchema,
  RhythmSummarySchema,
} from "./rest.js";
export type {
  AnalyticsClientConfig,
  ClientConfig,
  CreateSessionRequest,
  CreateSessionResponse,
  EventHistoryQuery,
  EventHistoryResponse,
  HealthResponse,
  PresetListResponse,
  PresetSummary,
  RhythmListResponse,
  RhythmSummary,
} from "./rest.js";
export { TimeSyncAckSchema, TimeSyncRequestSchema, estimateClockOffset } from "./time-sync.js";
export type { ClockSyncSample, TimeSyncAck, TimeSyncRequest } from "./time-sync.js";
export {
  DeviceJoinAckSchema,
  DeviceJoinSchema,
  InstructorJoinAckSchema,
  InstructorJoinSchema,
  SessionJoinAckResultSchema,
  SessionJoinAckSchema,
  SessionJoinSchema,
} from "./session-join.js";
export type {
  DeviceJoin,
  DeviceJoinAck,
  InstructorJoin,
  InstructorJoinAck,
  SessionJoin,
  SessionJoinAck,
  SessionJoinAckResult,
} from "./session-join.js";
export { SOCKET_EVENTS } from "./socket-events.js";
export type {
  AcknowledgedDefinition,
  ClientToServerEventName,
  ClientToServerEvents,
  ServerToClientEventName,
  ServerToClientEvents,
  SocketEventDefinition,
  SocketEventGroup,
  SocketEventHandler,
  SocketEventHandlers,
} from "./socket-events.js";
