import { EventHistoryResponseSchema, MAX_EVENT_HISTORY_LIMIT } from "@openresus/protocol";
import type { EventLogEntry, InstructorToken, SessionId } from "@openresus/protocol";

import { parseOrDrop } from "../../session/payload-validation.js";

import type { HttpGet } from "../../services/app-services.js";
import type { SessionLogger } from "../../session/session-logger.js";

/** What {@link readEventHistory} needs. The token is sent and never logged (SE-02, SE-08). */
export interface EventHistoryRequest {
  readonly httpGet: HttpGet;
  readonly logger: SessionLogger;
  readonly sessionId: SessionId;
  readonly token: InstructorToken;
  /** Return entries with a `seq` greater than this. */
  readonly afterSeq: number;
}

interface HistoryPage {
  readonly entries: readonly EventLogEntry[];
  readonly nextAfterSeq: number | null;
}

function historyPath(sessionId: SessionId, afterSeq: number): string {
  const query = new URLSearchParams({
    afterSeq: String(afterSeq),
    limit: String(MAX_EVENT_HISTORY_LIMIT),
  });
  return `/api/sessions/${sessionId}/events?${query.toString()}`;
}

async function readPage(
  request: EventHistoryRequest,
  afterSeq: number,
): Promise<HistoryPage | undefined> {
  const { httpGet, logger, sessionId, token } = request;
  let response: Awaited<ReturnType<HttpGet>>;
  try {
    response = await httpGet(historyPath(sessionId, afterSeq), {
      headers: { Authorization: `Bearer ${token}` },
    });
  } catch {
    // The network failed. The backfill stops; the live stream still applies.
    logger.warn("The event history request failed", { status: 0 });
    return undefined;
  }
  if (response.status !== 200) {
    logger.warn("The event history request was refused", { status: response.status });
    return undefined;
  }
  let body: unknown;
  try {
    body = await response.json();
  } catch {
    // The body is not JSON. It is dropped like any other invalid payload.
    logger.warn("Dropped an event history page", { status: response.status });
    return undefined;
  }
  return parseOrDrop(EventHistoryResponseSchema, body, logger, "event history");
}

/**
 * Pages `GET /api/sessions/:id/events` from `afterSeq` until the log is exhausted.
 *
 * @returns The entries, or `undefined` when a page could not be read.
 */
export async function readEventHistory(
  request: EventHistoryRequest,
): Promise<readonly EventLogEntry[] | undefined> {
  const collected: EventLogEntry[] = [];
  let afterSeq = request.afterSeq;
  for (;;) {
    const page = await readPage(request, afterSeq);
    if (page === undefined) {
      return undefined;
    }
    collected.push(...page.entries);
    if (page.nextAfterSeq === null || page.nextAfterSeq <= afterSeq) {
      return collected;
    }
    afterSeq = page.nextAfterSeq;
  }
}
