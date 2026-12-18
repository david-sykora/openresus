import {
  ApiErrorSchema,
  SetupProfileDetailResponseSchema,
  SetupProfileSummarySchema,
} from "@openresus/protocol";
import type {
  CreateSetupProfileRequest,
  DeviceId,
  ErrorCode,
  SetupProfileDetailResponse,
  SetupProfileSummary,
  UpdateSetupProfileRequest,
} from "@openresus/protocol";

import type { HttpResponse } from "../../services/app-services.js";
import type { ProfileMethod, ProfileTransport } from "./profile-transport.js";
import type { z } from "zod";

/** Why a request of the setup profile service failed. */
export interface ApiFailure {
  /** The server's error code, `network` when no answer arrived, `unexpected` for any other answer. */
  readonly code: ErrorCode | "network" | "unexpected";
  /** The server's message (developer-facing), when it sent one. */
  readonly message: string | undefined;
}

/** A request that succeeded. */
export interface ApiSuccess<TData> {
  readonly ok: true;
  readonly data: TData;
}

/** A request that failed. */
export interface ApiFailed {
  readonly ok: false;
  readonly failure: ApiFailure;
}

/** The outcome of one request. */
export type ApiResult<TData> = ApiSuccess<TData> | ApiFailed;

/** The setup profile service of one session. */
export interface ProfileApi {
  /**
   * `GET .../setup-profiles/:profileId?deviceId=`: the summary and the values of the profile of that
   * model (FD-03). A profile of another model is `notFound`.
   */
  readonly get: (
    profileId: string,
    deviceId: DeviceId,
  ) => Promise<ApiResult<SetupProfileDetailResponse>>;
  /** `POST .../setup-profiles`: creates a custom profile. */
  readonly create: (request: CreateSetupProfileRequest) => Promise<ApiResult<SetupProfileSummary>>;
  /** `PUT .../setup-profiles/:profileId`: renames and/or replaces the values of a custom profile. */
  readonly update: (
    profileId: string,
    request: UpdateSetupProfileRequest,
  ) => Promise<ApiResult<SetupProfileSummary>>;
  /** `DELETE .../setup-profiles/:profileId`: deletes a custom profile. */
  readonly remove: (profileId: string) => Promise<ApiResult<null>>;
}

/** What a request needs of the session. */
export interface ProfileApiInput {
  readonly transport: ProfileTransport;
  readonly sessionId: string;
  /** The instructor token. Sent in the `Authorization` header only, never logged. */
  readonly token: string;
}

const STATUS_OK = 200;
const STATUS_CREATED = 201;
const STATUS_NO_CONTENT = 204;

/** Reads the body of a success answer. */
type ReadAnswer<TData> = (response: HttpResponse) => Promise<ApiResult<TData>>;

/** What one call of {@link ProfileApiInput.transport} sends and expects back. */
interface Call<TData> {
  readonly method: ProfileMethod;
  readonly path: string;
  readonly body?: unknown;
  /** Status of the success answer. */
  readonly status: number;
  /** Reads the success answer. */
  readonly read: ReadAnswer<TData>;
}

function failed(code: ApiFailure["code"], message?: string): ApiFailed {
  return { ok: false, failure: { code, message } };
}

async function failureOf(response: HttpResponse): Promise<ApiFailed> {
  try {
    const parsed = ApiErrorSchema.safeParse(await response.json());
    return parsed.success ? failed(parsed.data.error, parsed.data.message) : failed("unexpected");
  } catch {
    // The error answer was not JSON: report it as an unexpected answer.
    return failed("unexpected");
  }
}

function readJson<TData>(schema: z.ZodType<TData>): ReadAnswer<TData> {
  return async (response) => {
    try {
      const parsed = schema.safeParse(await response.json());
      return parsed.success ? { ok: true, data: parsed.data } : failed("unexpected");
    } catch {
      // The success answer was not JSON: report it as an unexpected answer.
      return failed("unexpected");
    }
  };
}

/** Reads an answer that has no body (`204`). */
const readNothing: ReadAnswer<null> = () => Promise.resolve({ ok: true, data: null });

/**
 * Creates the client of the setup profile REST service. Every answer is checked
 * with the protocol schemas; a body that does not match is an `unexpected` failure.
 *
 * @param input - Transport, session id and instructor token.
 * @returns The client.
 */
export function createProfileApi(input: ProfileApiInput): ProfileApi {
  const base = `/api/sessions/${encodeURIComponent(input.sessionId)}/setup-profiles`;
  const headers = { Authorization: `Bearer ${input.token}` };
  const send = async <TData>(call: Call<TData>): Promise<ApiResult<TData>> => {
    try {
      const response = await input.transport({
        method: call.method,
        path: call.path,
        headers,
        ...(call.body === undefined ? {} : { body: call.body }),
      });
      return response.status === call.status
        ? await call.read(response)
        : await failureOf(response);
    } catch {
      // The network failed before an answer arrived.
      return failed("network");
    }
  };
  const profilePath = (profileId: string): string => `${base}/${encodeURIComponent(profileId)}`;
  return {
    get: (profileId, deviceId) =>
      send({
        method: "GET",
        path: `${profilePath(profileId)}?deviceId=${encodeURIComponent(deviceId)}`,
        status: STATUS_OK,
        read: readJson(SetupProfileDetailResponseSchema),
      }),
    create: (request) =>
      send({
        method: "POST",
        path: base,
        body: request,
        status: STATUS_CREATED,
        read: readJson(SetupProfileSummarySchema),
      }),
    update: (profileId, request) =>
      send({
        method: "PUT",
        path: profilePath(profileId),
        body: request,
        status: STATUS_OK,
        read: readJson(SetupProfileSummarySchema),
      }),
    remove: (profileId) =>
      send({
        method: "DELETE",
        path: profilePath(profileId),
        status: STATUS_NO_CONTENT,
        read: readNothing,
      }),
  };
}
