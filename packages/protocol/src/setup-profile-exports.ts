/**
 * Exports of the schemas of the setup profile service: the REST requests and responses, and the
 * command that sets the session default. The package entry re-exports this file.
 *
 * @packageDocumentation
 */
export {
  BuiltinSetupProfileSummarySchema,
  CUSTOM_SETUP_PROFILE_ID_PREFIX,
  CreateSetupProfileRequestSchema,
  CustomSetupProfileSummarySchema,
  MAX_SETUP_PROFILE_NAME_LENGTH,
  SetupProfileDetailResponseSchema,
  SetupProfileListQuerySchema,
  SetupProfileListResponseSchema,
  SetupProfileNameSchema,
  SetupProfileSnapshotSchema,
  SetupProfileSummarySchema,
  UpdateSetupProfileRequestSchema,
  customSetupProfileId,
} from "./setup-profile-rest.js";
export type {
  CreateSetupProfileRequest,
  SetupProfileDetailResponse,
  SetupProfileListQuery,
  SetupProfileListResponse,
  SetupProfileName,
  SetupProfileSnapshot,
  SetupProfileSummary,
  UpdateSetupProfileRequest,
} from "./setup-profile-rest.js";
