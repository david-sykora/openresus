import { assertEvent } from "xstate";

import { entryOf } from "../../lookup.js";
import { LINE_ITEMS, TECHNICAL_KEYS } from "../../messages/message-keys.js";
import {
  addLine,
  addTechnical,
  removeLine,
  removeTechnical,
} from "../../messages/message-model.js";
import { base } from "../base-setup.js";

import type { LineKey, TechnicalKey } from "../../messages/message-keys.js";

/** Whether a message key is a technical text of the status/alarm line (the others are message-line items). */
export function isTechnicalKey(key: TechnicalKey | LineKey): key is TechnicalKey {
  return TECHNICAL_KEYS.some((candidate) => candidate === key);
}

/** The id of the timer of a timed message-line item (`timer.msg.<key>`, MS04). */
export function messageTimerId(key: LineKey): string {
  return `msg.${key}`;
}

/** The message-line item of the Not Implemented notice (11, C3-OPT-001). */
const NOTICE_KEY = "notImplemented";

/** The actions of the region `messages` (MS01 to MS05) and of its part `notice` (NI01 to NI19, NI33). */
export const messageActions = {
  /** MS01, MS02, MS04: adds a text, or replaces the active one with the same key. */
  addMessage: base.enqueueActions(({ context, event, enqueue }) => {
    assertEvent(event, "msg.add");
    const params = event.params ?? {};
    if (isTechnicalKey(event.key)) {
      enqueue.assign({
        messages: addTechnical(context.messages, event.key, event.instance ?? 0, params),
      });
      return;
    }
    const key = event.key;
    const { class: lineClass, durationMs: catalogueMs } = entryOf(LINE_ITEMS, key);
    const durationMs = event.durationMs ?? catalogueMs;
    const added = addLine(context.messages, key, params, context.clock.now(), event.durationMs);
    // NI17, MS04: a prompt, the code entry or the countdown takes the line and ends the notice, which is not shown again.
    const endsNotice = lineClass !== "info";
    enqueue.assign({ messages: endsNotice ? removeLine(added, NOTICE_KEY) : added });
    if (endsNotice) {
      enqueue.cancel(messageTimerId(NOTICE_KEY));
    }
    enqueue.cancel(messageTimerId(key));
    if (durationMs !== undefined) {
      enqueue.raise({ type: "timer.msg", key }, { id: messageTimerId(key), delay: durationMs });
    }
  }),

  /** MS03, MS05: removes a text in the frame its condition ends. */
  removeMessage: base.enqueueActions(({ context, event, enqueue }) => {
    assertEvent(event, "msg.remove");
    if (isTechnicalKey(event.key)) {
      enqueue.assign({ messages: removeTechnical(context.messages, event.key, event.instance) });
      return;
    }
    enqueue.cancel(messageTimerId(event.key));
    enqueue.assign({ messages: removeLine(context.messages, event.key) });
  }),

  /** MS05: a timed item ran out. */
  expireMessage: base.assign(({ context, event }) => {
    assertEvent(event, "timer.msg");
    return { messages: removeLine(context.messages, event.key) };
  }),

  /**
   * NI01 to NI13, NI33: the Not Implemented notice is shown, or its 3 s start again (C3-OPT-018).
   * Under a prompt, the code entry or the countdown it is added like every `info` item: hidden by
   * the higher class, with its own timer, and ended by the next add of such an item (C3-OPT-016,
   * C3-MSG-017, MS04, MS05, NI17).
   */
  showNotice: base.enqueueActions(({ enqueue }) => {
    enqueue.raise({ type: "msg.add", key: NOTICE_KEY });
  }),

  /** NI17 for the pacer: a pacer prompt or the placement picture ends a notice that is shown (OQ-823). */
  endNotice: base.enqueueActions(({ enqueue }) => {
    enqueue.raise({ type: "msg.remove", key: NOTICE_KEY });
  }),
};
