import { assertEvent } from "xstate";

import { addMessage, removeMessage } from "../../messages/message-model.js";
import { NOTICE_MS } from "../../power/boot-timeline.js";
import { base } from "../base-setup.js";
import { messageTimerId } from "../timers.js";

/** The actions of the messages and the Not Implemented notice (B8-OPT-001 to B8-OPT-007). */
export const messageActions = {
  /**
   * B8-OPT-003, B8-OPT-004: the notice is one message; a new trigger replaces it and restarts its
   * 3.0 s. It plays no tone and does not change the focus.
   */
  showNotice: base.enqueueActions(({ context, enqueue }) => {
    const id = messageTimerId("notImplemented");
    enqueue.assign({
      messages: addMessage(context.messages, "notImplemented", context.clock.now(), NOTICE_MS),
    });
    enqueue.cancel(id);
    enqueue.raise({ type: "timer.msg", key: "notImplemented" }, { id, delay: NOTICE_MS });
  }),

  /** B8-OPT-003: a timed message ends. */
  expireMessage: base.assign(({ context, event }) => {
    assertEvent(event, "timer.msg");
    return { messages: removeMessage(context.messages, event.key) };
  }),
};
