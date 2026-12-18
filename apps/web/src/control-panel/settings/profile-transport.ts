import { createContext, useContext } from "solid-js";

import type { HttpResponse } from "../../services/app-services.js";

/** HTTP method of a setup profile request. */
export type ProfileMethod = "GET" | "POST" | "PUT" | "DELETE";

/** One request of the setup profile service. The token travels only in `headers`. */
export interface ProfileRequest {
  /** HTTP method. */
  readonly method: ProfileMethod;
  /** Path on the server the page came from. */
  readonly path: string;
  /** Request headers. Never logged. */
  readonly headers: Readonly<Record<string, string>>;
  /** JSON body of a POST or PUT. */
  readonly body?: unknown;
}

/** Sends one request of the setup profile service and returns the response. */
export type ProfileTransport = (request: ProfileRequest) => Promise<HttpResponse>;

/** Sends the request with `fetch` (the services of the app only offer GET and POST). */
export const browserProfileTransport: ProfileTransport = (request) =>
  fetch(request.path, {
    method: request.method,
    headers:
      request.body === undefined
        ? request.headers
        : { "content-type": "application/json", ...request.headers },
    ...(request.body === undefined ? {} : { body: JSON.stringify(request.body) }),
  });

/** The transport the settings editor uses; tests provide a fake (TE-06). */
export const ProfileTransportContext = createContext<ProfileTransport>(browserProfileTransport);

/** Returns the transport of the nearest provider, `fetch` by default. */
export function useProfileTransport(): ProfileTransport {
  return useContext(ProfileTransportContext);
}
