import { SOCKET_EVENTS } from "@openresus/protocol";
import type { TextLocale } from "@openresus/protocol";

import { requestWithAck } from "../../session/ack-request.js";

import type { AnalyticsSink } from "../../services/analytics/analytics-sink.js";
import type { RequestBase } from "../../session/message-transport.js";

/**
 * Tells the server the language the instructor sees the scenario in (`instructor:locale`, SL-06).
 * The server answers with the whole view in that language as `scenario:progress`. A refusal is
 * logged and changes nothing else: the next join sends the language again.
 *
 * @param base - The socket, the clock, the logger and the acknowledgement timeout.
 * @param locale - The new language.
 * @param analytics - Told that the language was announced (`instructor:locale`, AE-02); nothing
 *   when omitted.
 */
export async function announceLocale(
  base: RequestBase,
  locale: TextLocale,
  analytics?: AnalyticsSink,
): Promise<void> {
  analytics?.forward("instructor", { type: "locale", locale });
  const ack = await requestWithAck({
    ...base,
    event: "instructor:locale",
    payload: { locale },
    ackSchema: SOCKET_EVENTS.clientToServer["instructor:locale"].ack,
  });
  if (!ack.ok) {
    base.logger.warn("The server did not take the instructor language", { error: ack.error });
  }
}

/**
 * What the server knows of the language of this instructor (SL-06): the language the panel wants
 * and the one it has sent, with the join or with `instructor:locale`. A language chosen while a
 * join is on its way is still unsent when the join is acknowledged, so it can be announced then.
 */
export class LanguageSync {
  private wanted: TextLocale;
  private sent: TextLocale | undefined;

  /**
   * @param initial - The language of the panel when the client is made.
   */
  public constructor(initial: TextLocale) {
    this.wanted = initial;
  }

  /**
   * Takes a new language.
   *
   * @param locale - The language the panel shows now.
   */
  public choose(locale: TextLocale): void {
    this.wanted = locale;
  }

  /** @returns The language to put in a join; it counts as sent. */
  public forJoin(): TextLocale {
    this.sent = this.wanted;
    return this.wanted;
  }

  /**
   * Tells the server the language it has not been told yet, if there is one; it then counts as sent.
   *
   * @param base - The socket, the clock, the logger and the acknowledgement timeout.
   * @param analytics - Told about an announcement; nothing when omitted.
   */
  public async announceUnsent(base: RequestBase, analytics?: AnalyticsSink): Promise<void> {
    if (this.sent !== this.wanted) {
      this.sent = this.wanted;
      await announceLocale(base, this.wanted, analytics);
    }
  }
}
