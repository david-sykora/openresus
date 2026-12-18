/**
 * ECG morphology: beat templates, lead projection, continuous generators,
 * overlays and `sampleEcg`.
 *
 * @packageDocumentation
 */
export type { BeatTemplate, BeatTemplateId, TemplatePulse } from "./beat-template.js";
export { BEAT_TEMPLATES, templateById } from "./beat-templates.js";
export { MAX_BOUNDARY_WAIT_MS, MAX_FADE_MS, fadeWeight, planCrossFade } from "./cross-fade.js";
export type { CrossFade } from "./cross-fade.js";
export { EcgSampleInputSchema, MAX_ECG_SAMPLES } from "./ecg-input.js";
export type { EcgSampleInput } from "./ecg-input.js";
export { EcgLeadsSampleInputSchema } from "./ecg-leads-input.js";
export type { EcgLeadsSampleInput } from "./ecg-leads-input.js";
export { CHEST_LEADS, ECG_LEADS, EcgLeadSchema, LIMB_LEADS } from "./ecg-lead.js";
export type { ChestLead, EcgLead, LimbLead } from "./ecg-lead.js";
export {
  CprOverlaySchema,
  EcgOverlaysSchema,
  MainsOverlaySchema,
  MotionOverlaySchema,
  PacingOverlaySchema,
  ShockOverlaySchema,
} from "./ecg-overlays.js";
export type {
  CprOverlay,
  EcgOverlays,
  MainsOverlay,
  MotionOverlay,
  PacingOverlay,
  ShockOverlay,
} from "./ecg-overlays.js";
export { classifyFibrillation } from "./fibrillation.js";
export type { FibrillationClass } from "./fibrillation.js";
export { LEAD_VECTORS, projectOnLead } from "./heart-vector.js";
export type { HeartVector } from "./heart-vector.js";
export {
  REFRACTORY_AT_FASTEST_MS,
  REFRACTORY_AT_SLOWEST_MS,
  REFRACTORY_FASTEST_PPM,
  REFRACTORY_SLOWEST_PPM,
  refractoryMsForRate,
} from "./refractory.js";
export { sampleEcg } from "./sample-ecg.js";
export { sampleEcgLeads } from "./sample-ecg-leads.js";
export type { EcgLeadSamples } from "./sample-ecg-leads.js";
export { sensedFromPlan, sensedQrsBetween } from "./sensing.js";
export type { IntrinsicBeatsBetween, IntrinsicQrs, SensedQrs, SensingRequest } from "./sensing.js";
export { ECG_SAMPLE_RATE_HZ } from "./sample-grid.js";
