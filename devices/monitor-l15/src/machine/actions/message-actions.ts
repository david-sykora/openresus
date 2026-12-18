import { assertEvent } from "xstate";

import { base } from "../base-setup.js";
import { addMessage, messageTimerId, removeMessage } from "../message-state.js";

/** Actions of the messages region (MS01 to MS04). */
export const messageActions = {
  /** MS01, MS02: adds a message or renews it, and starts or restarts the timer of a timed one. */
  addMessage: base.enqueueActions(({ context, event, enqueue }) => {
    assertEvent(event, "msg.add");
    const timerId = messageTimerId(event.key);
    const addition = { key: event.key, params: event.params, durationMs: event.durationMs };
    enqueue.cancel(timerId);
    enqueue.assign({ messages: addMessage(context.messages, addition, context.clock.now()) });
    if (event.durationMs !== undefined) {
      enqueue.raise(
        { type: "timer.msg", key: event.key },
        { id: timerId, delay: event.durationMs },
      );
    }
  }),

  /** MS03: removes a message and stops its timer. */
  removeMessage: base.enqueueActions(({ context, event, enqueue }) => {
    assertEvent(event, "msg.remove");
    enqueue.cancel(messageTimerId(event.key));
    enqueue.assign({ messages: removeMessage(context.messages, event.key) });
  }),

  /** MS04: the lifetime of a timed message ran out. */
  expireMessage: base.assign(({ context, event }) => {
    assertEvent(event, "timer.msg");
    return { messages: removeMessage(context.messages, event.key) };
  }),
};
