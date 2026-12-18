import {
  SetupProfileIdSchema,
  builtinSetupProfilesOf,
  setupProfileSchemaOf,
} from "@openresus/protocol";
import type {
  CreateSetupProfileRequest,
  DeviceId,
  SetupProfileDetailResponse,
  SetupProfileSummary,
  UpdateSetupProfileRequest,
  CustomSetupProfileSummarySchema,
} from "@openresus/protocol";

import { FIXTURE_DEVICE_ID } from "../fixture-device-id.test-support.js";

import type { JsonValue } from "./json-value.js";
import type { ApiFailed, ApiResult, ProfileApi } from "./profile-api.js";
import type { z } from "zod";

/** The model the fake service holds by default. */
export const DEVICE_ID = FIXTURE_DEVICE_ID;

/** One request the fake service received. */
export interface ServiceCall {
  readonly method: "GET" | "POST" | "PUT" | "DELETE";
  readonly profileId: string | undefined;
  readonly body: unknown;
}

/** A custom profile that exists when a test starts. */
export interface SeedProfile {
  readonly id: string;
  readonly name: string;
  readonly profile: JsonValue;
}

/** A failure the next write gets instead of its normal answer. */
export interface ForcedFailure {
  readonly code: "network" | "invalidPayload";
  readonly message: string | undefined;
}

type CustomSummary = z.infer<typeof CustomSetupProfileSummarySchema>;

interface CustomRecord {
  readonly summary: CustomSummary;
  readonly profile: JsonValue;
}

function failure(
  code: "notFound" | "conflict" | "invalidPayload" | "network",
  message?: string,
): ApiFailed {
  return { ok: false, failure: { code, message } };
}

/** An in-memory setup profile service with the built-in profiles of MonitorL15. */
export class FakeProfileService {
  public readonly calls: ServiceCall[] = [];
  /** The model of every `GET`, in order (FD-03). */
  public readonly requestedModels: DeviceId[] = [];
  /** Makes the next write fail. */
  public failNextWrite: ForcedFailure | undefined;
  private readonly custom = new Map<string, CustomRecord>();
  private readonly schema: ReturnType<typeof setupProfileSchemaOf>;
  private counter = 0;

  public constructor(
    seed: readonly SeedProfile[] = [],
    private readonly deviceId: DeviceId = DEVICE_ID,
  ) {
    this.schema = setupProfileSchemaOf(deviceId);
    for (const entry of seed) {
      this.custom.set(entry.id, {
        summary: this.summaryOf(entry.id, entry.name, "factory"),
        profile: entry.profile,
      });
    }
  }

  /** The profile list as `GET /setup-profiles` would answer it. */
  public list(): readonly SetupProfileSummary[] {
    return [
      ...builtinSetupProfilesOf(this.deviceId).map((entry): SetupProfileSummary => ({
        id: entry.id,
        deviceId: this.deviceId,
        builtin: true,
        nameKey: entry.nameKey,
      })),
      ...[...this.custom.values()].map((record) => record.summary),
    ];
  }

  public readonly api: ProfileApi = {
    get: (profileId, deviceId) => Promise.resolve(this.read(profileId, deviceId)),
    create: (request) => Promise.resolve(this.create(request)),
    update: (profileId, request) => Promise.resolve(this.update(profileId, request)),
    remove: (profileId) => Promise.resolve(this.remove(profileId)),
  };

  private summaryOf(id: string, name: string, baseProfileId: string): CustomSummary {
    return {
      id: SetupProfileIdSchema.parse(id),
      deviceId: this.deviceId,
      builtin: false,
      name,
      baseProfileId: SetupProfileIdSchema.parse(baseProfileId),
      updatedAt: this.counter,
    };
  }

  private read(profileId: string, deviceId: DeviceId): ApiResult<SetupProfileDetailResponse> {
    this.calls.push({ method: "GET", profileId, body: undefined });
    this.requestedModels.push(deviceId);
    if (deviceId !== this.deviceId) {
      return failure("notFound");
    }
    const builtin = builtinSetupProfilesOf(this.deviceId).find((entry) => entry.id === profileId);
    if (builtin !== undefined) {
      return {
        ok: true,
        data: {
          id: builtin.id,
          deviceId: this.deviceId,
          builtin: true,
          nameKey: builtin.nameKey,
          profile: structuredClone(builtin.profile),
        },
      };
    }
    const record = this.custom.get(profileId);
    return record === undefined
      ? failure("notFound")
      : { ok: true, data: { ...record.summary, profile: record.profile } };
  }

  private create(request: CreateSetupProfileRequest): ApiResult<SetupProfileSummary> {
    this.calls.push({ method: "POST", profileId: undefined, body: request });
    const rejected = this.rejection(request.profile);
    if (rejected !== undefined) {
      return rejected;
    }
    const wanted = request.name.toLowerCase();
    if ([...this.custom.values()].some((record) => record.summary.name.toLowerCase() === wanted)) {
      return failure("conflict", "A setup profile with this name already exists");
    }
    this.counter += 1;
    const id = `custom-${String(this.counter)}`;
    const summary = this.summaryOf(id, request.name, request.baseProfileId);
    this.custom.set(id, { summary, profile: request.profile });
    return { ok: true, data: summary };
  }

  private update(
    profileId: string,
    request: UpdateSetupProfileRequest,
  ): ApiResult<SetupProfileSummary> {
    this.calls.push({ method: "PUT", profileId, body: request });
    const record = this.custom.get(profileId);
    if (record === undefined) {
      return failure("notFound");
    }
    const rejected = this.rejection(request.profile);
    if (rejected !== undefined) {
      return rejected;
    }
    const wanted = request.name?.toLowerCase();
    const taken = [...this.custom.entries()].some(
      ([id, other]) => id !== profileId && other.summary.name.toLowerCase() === wanted,
    );
    if (taken) {
      return failure("conflict", "A setup profile with this name already exists");
    }
    this.counter += 1;
    const summary = this.summaryOf(profileId, request.name ?? record.summary.name, "factory");
    this.custom.set(profileId, { summary, profile: request.profile ?? record.profile });
    return { ok: true, data: summary };
  }

  private remove(profileId: string): ApiResult<null> {
    this.calls.push({ method: "DELETE", profileId, body: undefined });
    return this.custom.delete(profileId) ? { ok: true, data: null } : failure("notFound");
  }

  private rejection(profile: JsonValue | undefined): ApiFailed | undefined {
    const forced = this.failNextWrite;
    if (forced !== undefined) {
      this.failNextWrite = undefined;
      return failure(forced.code, forced.message);
    }
    const parsed = profile === undefined ? undefined : this.schema?.safeParse(profile);
    if (parsed === undefined || parsed.success) {
      return undefined;
    }
    const message = parsed.error.issues
      .map((issue) => `${issue.path.map(String).join(".")}: ${issue.message}`)
      .join("; ");
    return failure("invalidPayload", message);
  }
}

/**
 * Creates the fake service.
 *
 * @param seed - Custom profiles that exist at the start.
 * @param deviceId - The model whose profiles the service holds; MonitorL15 by default.
 */
export function createFakeProfileService(
  seed: readonly SeedProfile[] = [],
  deviceId: DeviceId = DEVICE_ID,
): FakeProfileService {
  return new FakeProfileService(seed, deviceId);
}
