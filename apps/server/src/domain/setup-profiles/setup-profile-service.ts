import {
  UpdateSetupProfileRequestSchema,
  builtinSetupProfilesOf,
  customSetupProfileId,
} from "@openresus/protocol";
import type {
  CreateSetupProfileRequest,
  DeviceId,
  SessionId,
  SetupProfileDetailResponse,
  SetupProfileId,
  SetupProfileListResponse,
  SetupProfileSummary,
  UpdateSetupProfileRequest,
} from "@openresus/protocol";

import { StorageConflictError, StorageValidationError } from "../../storage/index.js";
import { authenticateInstructor } from "../sessions/session-service.js";
import { resolveSetupProfile, resolveSetupProfileById } from "./resolve-setup-profile.js";
import { SetupProfileError } from "./setup-profile-error.js";
import { customSummary, toDetail, toSummary } from "./setup-profile-summaries.js";

import type {
  SessionRecord,
  SessionRepository,
  SetupProfileRepository,
} from "../../storage/index.js";
import type { SecureRandom } from "../sessions/secure-random.js";

/** What {@link createSetupProfileService} needs. */
export interface SetupProfileServiceDeps {
  readonly sessions: Pick<SessionRepository, "findById">;
  readonly profiles: SetupProfileRepository;
  readonly random: SecureRandom;
}

/** Setup profile REST rules. All methods are synchronous. */
export interface SetupProfileService {
  list(
    sessionId: SessionId,
    token: string | undefined,
    deviceId: DeviceId,
  ): SetupProfileListResponse;
  get(
    sessionId: SessionId,
    token: string | undefined,
    deviceId: DeviceId,
    profileId: SetupProfileId,
  ): SetupProfileDetailResponse;
  create(
    sessionId: SessionId,
    token: string | undefined,
    request: CreateSetupProfileRequest,
  ): SetupProfileSummary;
  update(
    sessionId: SessionId,
    token: string | undefined,
    profileId: SetupProfileId,
    request: unknown,
  ): SetupProfileSummary;
  remove(sessionId: SessionId, token: string | undefined, profileId: SetupProfileId): void;
}

function instructorOf(
  sessions: Pick<SessionRepository, "findById">,
  sessionId: SessionId,
  token: string | undefined,
): SessionRecord {
  return authenticateInstructor(sessions, sessionId, token);
}

function requireActive(record: SessionRecord): void {
  if (record.status === "ended") {
    throw new SetupProfileError("SESSION_ENDED", "The session has ended");
  }
}

function notFound(): never {
  throw new SetupProfileError("NOT_FOUND", "Setup profile not found");
}

function builtinConflict(): never {
  throw new SetupProfileError("CONFLICT", "Built-in setup profiles cannot be changed");
}

/**
 * Applies {@link UpdateSetupProfileRequestSchema}, the single rule that a PUT
 * needs a name, values, or both.
 */
function parsedUpdate(request: unknown): UpdateSetupProfileRequest {
  const parsed = UpdateSetupProfileRequestSchema.safeParse(request);
  if (!parsed.success) {
    throw new SetupProfileError("INVALID_PAYLOAD", "Invalid setup profile update");
  }
  return parsed.data;
}

function asWriteError(error: unknown): never {
  // Duplicate names and invalid values become API errors; anything else is rethrown.
  if (error instanceof StorageConflictError) {
    throw new SetupProfileError("CONFLICT", "A setup profile with this name already exists");
  }
  if (error instanceof StorageValidationError) {
    throw new SetupProfileError("INVALID_PAYLOAD", error.problems.join("; "), error.problems);
  }
  throw error;
}

function createWithId(
  profiles: SetupProfileRepository,
  sessionId: SessionId,
  request: CreateSetupProfileRequest,
  id: SetupProfileId,
): SetupProfileSummary {
  if (
    resolveSetupProfile(profiles, sessionId, request.deviceId, request.baseProfileId) === undefined
  ) {
    notFound();
  }
  try {
    return customSummary(
      profiles.create({
        id,
        sessionId,
        deviceId: request.deviceId,
        name: request.name,
        baseProfileId: request.baseProfileId,
        profile: request.profile,
      }),
    );
  } catch (error: unknown) {
    asWriteError(error);
  }
}

/**
 * Builds the setup profile REST rules on top of storage. A custom profile belongs to the session in
 * which it was made; for every other session it does not exist.
 *
 * @param deps - Sessions, custom profiles and a secure source of ids.
 * @returns The service.
 */
export function createSetupProfileService(deps: SetupProfileServiceDeps): SetupProfileService {
  const { sessions, profiles, random } = deps;
  return {
    list: (sessionId, token, deviceId): SetupProfileListResponse => {
      instructorOf(sessions, sessionId, token);
      const builtin = builtinSetupProfilesOf(deviceId).map((entry) =>
        toSummary({ kind: "builtin", deviceId, entry }),
      );
      const custom = profiles.listByDevice(sessionId, deviceId).map(customSummary);
      return { profiles: [...builtin, ...custom] };
    },
    get: (sessionId, token, deviceId, profileId): SetupProfileDetailResponse => {
      instructorOf(sessions, sessionId, token);
      const resolved = resolveSetupProfile(profiles, sessionId, deviceId, profileId);
      return resolved === undefined ? notFound() : toDetail(resolved);
    },
    create: (sessionId, token, request): SetupProfileSummary => {
      requireActive(instructorOf(sessions, sessionId, token));
      return createWithId(profiles, sessionId, request, customSetupProfileId(random.uuid()));
    },
    update: (sessionId, token, profileId, request): SetupProfileSummary => {
      requireActive(instructorOf(sessions, sessionId, token));
      const changes = parsedUpdate(request);
      const resolved = resolveSetupProfileById(profiles, sessionId, profileId);
      if (resolved === undefined) {
        notFound();
      }
      if (resolved.kind === "builtin") {
        builtinConflict();
      }
      try {
        const updated = profiles.update(sessionId, profileId, changes);
        return updated === undefined ? notFound() : customSummary(updated);
      } catch (error: unknown) {
        asWriteError(error);
      }
    },
    remove: (sessionId, token, profileId): void => {
      requireActive(instructorOf(sessions, sessionId, token));
      const resolved = resolveSetupProfileById(profiles, sessionId, profileId);
      if (resolved === undefined) {
        notFound();
      }
      if (resolved.kind === "builtin") {
        builtinConflict();
      }
      if (!profiles.delete(sessionId, profileId)) {
        notFound();
      }
    },
  };
}
