/**
 * The device template: a minimal working device that is not registered. Copy
 * it to start a new device (see `docs/architecture/device-sdk.md`).
 *
 * @packageDocumentation
 */
export { templateDevice } from "./definition.js";
export { deviceFrontUrl } from "./device-front.js";
export { deviceLayout } from "./layout.generated.js";
export type { LayoutElementId } from "./layout.generated.js";
export { SetupProfileSchema, factoryProfile, templateSetupProfiles } from "./setup-profile.js";
export type { SetupProfile } from "./setup-profile.js";
export { TemplateStatusSchema } from "./status.js";
export type { TemplateStatus } from "./status.js";
