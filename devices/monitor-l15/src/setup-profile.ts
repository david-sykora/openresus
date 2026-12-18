/**
 * The setup profile of MonitorL15 lives in `@openresus/protocol` (ADR 0012), so
 * that the server validates it; the device keeps its imports through this file.
 */
export {
  MonitorL15SetupProfileSchema as SetupProfileSchema,
  monitorL15FactoryProfile as factoryProfile,
} from "@openresus/protocol";
export type { MonitorL15SetupProfile as SetupProfile } from "@openresus/protocol";
