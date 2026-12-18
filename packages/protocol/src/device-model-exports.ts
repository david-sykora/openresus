/**
 * Exports of the schemas of the device models that the server validates (ADR 0012): the setup
 * profile of each model, the built-in profiles and the registries that tie the models together.
 * The package entry re-exports this file.
 *
 * @packageDocumentation
 */
export * from "./devices/index.js";
export {
  BUILTIN_SETUP_PROFILES,
  BUILTIN_SETUP_PROFILE_NAME_KEY_PREFIX,
  FACTORY_SETUP_PROFILE_ID,
  SETUP_PROFILE_SCHEMAS,
  builtinSetupProfilesOf,
  findBuiltinSetupProfile,
  setupProfileSchemaOf,
} from "./setup-profile-registry.js";
export type {
  AnySetupProfile,
  BuiltinSetupProfile,
  SetupProfileOf,
} from "./setup-profile-registry.js";
export {
  CONDITIONS_VIEWS,
  batterySlotOfWell,
  conditionsEnvelopeFromView,
  conditionsViewOf,
  emptyConditionsView,
  wellOfBatterySlot,
} from "./conditions-view.js";
export type {
  ConditionBatteryLevel,
  ConditionBatterySlot,
  ConditionsViewEntry,
  ConditionsViewRegistry,
  MonitorConditionsView,
} from "./conditions-view.js";
export {
  BatteryLevelViewSchema,
  MONITOR_STATUS_VIEWS,
  monitorStatusViewOf,
} from "./monitor-status-view.js";
export type {
  BatteryLevelView,
  MonitorBatterySlotView,
  MonitorModeView,
  MonitorNibpView,
  MonitorPacerView,
  MonitorStatusView,
  MonitorStatusViewMapper,
  MonitorStatusViewRegistry,
  MonitorSyncView,
  TherapyMode,
} from "./monitor-status-view.js";
