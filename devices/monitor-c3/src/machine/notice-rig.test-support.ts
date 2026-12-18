import { snapshotOf } from "./harness.test-support.js";

import type { Harness } from "./harness.test-support.js";

/** The key of the Not Implemented notice among the message-line items (C3-OPT-001). */
export const NOTICE = "notImplemented";

/** The keys of the active message-line items, newest last. */
export function lineItems(harness: Harness): readonly string[] {
  return snapshotOf(harness).context.messages.line.map((item) => item.key);
}

/** Whether the notice is active. */
export function noticeActive(harness: Harness): boolean {
  return lineItems(harness).includes(NOTICE);
}

/**
 * What a notice must leave alone: the state value and the whole context but the clocks, the hooks,
 * the message lists (the notice is one of them) and the keys that are down (a hold in progress).
 * Two harnesses that did the same without the notice give the same projection (C3-OPT-001,
 * C3-OPT-017).
 */
export interface Projection {
  readonly value: unknown;
  readonly context: unknown;
  readonly technical: unknown;
  readonly line: readonly string[];
  readonly actions: readonly unknown[];
  /** The tones and voice prompts started or stopped. */
  readonly sounds: readonly string[];
  readonly logs: readonly string[];
}

/** The entries of an object without some keys. */
function without(source: object, keys: readonly string[]): Readonly<Record<string, unknown>> {
  return Object.fromEntries(Object.entries(source).filter(([key]) => !keys.includes(key)));
}

/**
 * The projection of a running machine.
 *
 * @param harness - The running machine.
 * @param withMenus - Whether the menus and the highlight belong to it; a softkey that closes a menu before it shows the notice changes them.
 * @returns What the notice must leave alone.
 */
export function projectionOf(harness: Harness, withMenus = true): Projection {
  const snapshot = snapshotOf(harness);
  const { messages, ui } = snapshot.context;
  return {
    value: withMenus ? snapshot.value : snapshot.context.mode,
    context: {
      ...without(snapshot.context, ["clock", "wallClock", "ecg12Ids", "hooks", "messages", "ui"]),
      ui: withMenus ? without(ui, ["holdPending"]) : undefined,
    },
    technical: messages.technical,
    line: messages.line.map((item) => item.key).filter((key) => key !== NOTICE),
    actions: harness.actions,
    sounds: harness.effects.flatMap((effect) =>
      "id" in effect ? [`${effect.type}:${effect.id}`] : [],
    ),
    logs: harness.logs.map((entry) => entry.text),
  };
}
