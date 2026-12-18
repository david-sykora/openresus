/** Schemes the analytics addresses may have (the same two as `ClientConfigSchema`). */
const HTTP_PROTOCOLS: readonly string[] = ["http:", "https:"];

/** A website id: a UUID in its written form. */
const UUID = /^[0-9A-Fa-f]{8}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{12}$/u;

/** The members `ClientConfigSchema` allows in `analytics`. */
const ANALYTICS_KEYS: readonly string[] = ["provider", "scriptUrl", "websiteId", "recorderUrl"];

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isHttpUrl(value: unknown): boolean {
  if (typeof value !== "string") {
    return false;
  }
  try {
    return HTTP_PROTOCOLS.includes(new URL(value).protocol);
  } catch {
    // Text that is not an address at all is not an address of a script.
    return false;
  }
}

/** Whether `analytics` has the members and the types of `AnalyticsClientConfigSchema`. */
function looksLikeAnalytics(analytics: Readonly<Record<string, unknown>>): boolean {
  const websiteId = analytics["websiteId"];
  const recorder = analytics["recorderUrl"];
  return (
    Object.keys(analytics).every((key) => ANALYTICS_KEYS.includes(key)) &&
    analytics["provider"] === "umami" &&
    isHttpUrl(analytics["scriptUrl"]) &&
    typeof websiteId === "string" &&
    UUID.test(websiteId) &&
    (recorder === undefined || isHttpUrl(recorder))
  );
}

/**
 * A cheap check of the client config that the landing entry can afford (AN-04, LB-06): whether the
 * body has the shape of one that switches analytics on. It reads only the shape; the protocol
 * schema, which lives in the analytics chunk, makes the real decision. It exists so that an answer of
 * another shape never makes the page download the analytics chunk.
 *
 * @param body - The parsed answer of `GET /api/client-config`.
 * @returns The `analytics` member when the body looks like a configuration that is on, otherwise
 *   `undefined` (analytics off, or a body of another shape).
 */
export function analyticsCandidate(body: unknown): unknown {
  if (!isRecord(body) || Object.keys(body).length !== 1) {
    return undefined;
  }
  const analytics = body["analytics"];
  return isRecord(analytics) && looksLikeAnalytics(analytics) ? analytics : undefined;
}
