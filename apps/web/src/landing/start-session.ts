import type { AnalyticsSink } from "../services/analytics/analytics-sink.js";
import type { LandingServices } from "../services/app-services.js";
import type { CreateSessionResult } from "./create-session.js";
import type { JoinSessionResult } from "./join-session.js";

/** The code that creates a session, which the landing page loads when the action starts (LB-04). */
export interface CreateSessionCode {
  readonly createSessionForAllDevices: (
    httpPost: LandingServices["httpPost"],
    logger: LandingServices["logger"],
    analytics?: AnalyticsSink,
  ) => Promise<CreateSessionResult>;
}

/** What {@link startSession} needs: the services that send the request, and optionally analytics (AE-04). */
export interface StartSessionServices extends Pick<LandingServices, "httpPost" | "logger"> {
  /** Told that a training was created; nothing is reported when absent. */
  readonly analytics?: AnalyticsSink;
}

/** The code that checks a typed session code, which the landing page loads when the action starts (LB-04). */
export interface JoinSessionCode {
  readonly lookupSessionCode: (
    httpGet: LandingServices["httpGet"],
    raw: string,
    logger: LandingServices["logger"],
    onCode?: (code: string) => void,
  ) => Promise<JoinSessionResult>;
}

/** Loads the code of creating a session; a dynamic `import()` so the code stays out of the entry. */
export type LoadCreateSessionCode = () => Promise<CreateSessionCode>;

/** Loads the code of joining with a code; a dynamic `import()` so the code stays out of the entry. */
export type LoadJoinSessionCode = () => Promise<JoinSessionCode>;

const loadCreateSessionCode: LoadCreateSessionCode = () => import("./create-session.js");
const loadJoinSessionCode: LoadJoinSessionCode = () => import("./join-session.js");

/**
 * Creates a session: loads the code (the protocol schemas it validates the answer with), then sends
 * the request (LB-04). A code that cannot be loaded is reported like a failed request. The
 * promise never rejects.
 *
 * @param services - Sends the request, receives what is dropped and, optionally, hears of the new training.
 * @param load - Loads the code; the dynamic import by default.
 */
export async function startSession(
  services: StartSessionServices,
  load: LoadCreateSessionCode = loadCreateSessionCode,
): Promise<CreateSessionResult> {
  try {
    const code = await load();
    return await code.createSessionForAllDevices(
      services.httpPost,
      services.logger,
      services.analytics,
    );
  } catch {
    // The chunk could not be fetched (offline, a new build replaced it): the visitor sees the
    // message of a failed request and may try again.
    services.logger.warn("The code that creates a session could not be loaded");
    return { ok: false, error: "network" };
  }
}

/**
 * Checks a typed or scanned session code: loads the code (the protocol schemas it validates with),
 * then looks the session up (LN-30, LB-04). A code that cannot be loaded is reported like a
 * failed request. The promise never rejects.
 *
 * @param services - Sends the request and receives what is dropped.
 * @param raw - The field value (a code or a device link), before normalisation.
 * @param onCode - Receives the code of a device link before the lookup, so the field can show it.
 * @param load - Loads the code; the dynamic import by default.
 */
export async function findSession(
  services: Pick<LandingServices, "httpGet" | "logger">,
  raw: string,
  onCode?: (code: string) => void,
  load: LoadJoinSessionCode = loadJoinSessionCode,
): Promise<JoinSessionResult> {
  try {
    const code = await load();
    return await code.lookupSessionCode(services.httpGet, raw, services.logger, onCode);
  } catch {
    // The chunk could not be fetched (offline, a new build replaced it): the visitor sees the
    // message of a failed request and may try again.
    services.logger.warn("The code that checks a session code could not be loaded");
    return { ok: false, error: "network" };
  }
}
