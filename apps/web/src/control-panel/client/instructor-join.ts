import { PROTOCOL_VERSION } from "@openresus/protocol";
import type { InstructorJoin, InstructorToken, SessionId, TextLocale } from "@openresus/protocol";

import { INSTRUCTOR_JOINED_EVENT } from "../../services/analytics/event-names.js";

import type { AnalyticsSink } from "../../services/analytics/analytics-sink.js";

/**
 * The message that joins a session as the instructor.
 *
 * @param sessionId - The session.
 * @param token - The instructor token; never logged.
 * @param locale - The language the instructor sees the scenario in.
 */
export function instructorJoinPayload(
  sessionId: SessionId,
  token: InstructorToken,
  locale: TextLocale,
): InstructorJoin {
  return {
    protocolVersion: PROTOCOL_VERSION,
    role: "instructor",
    sessionId,
    instructorToken: token,
    locale,
  };
}

/**
 * Tells analytics that the panel joined its training for the first time (AE-04): the events that
 * follow carry the training reference, and `instructor-joined` marks the moment.
 *
 * @param analytics - Where the events go; nothing is reported without it.
 * @param sessionId - The id of the session the join acknowledged.
 */
export function reportInstructorJoined(
  analytics: AnalyticsSink | undefined,
  sessionId: string,
): void {
  analytics?.joinTraining("instructor", sessionId);
  analytics?.track(INSTRUCTOR_JOINED_EVENT);
}

/** What `createInstructorSessionClient` takes besides the options of the client. */
export interface InstructorAnalyticsSettings {
  /** Receives the analytics events of this client; nothing is reported when absent. */
  readonly analytics?: AnalyticsSink;
}
