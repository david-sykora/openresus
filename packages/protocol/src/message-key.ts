import { z } from "zod";

/** Longest accepted message key, in characters. */
export const MAX_MESSAGE_KEY_LENGTH = 128;

// Literal patterns (no RegExp constructor, no nested quantifier): the whole key is checked
// character by character first, and the dot-separated segments are checked one by one.
const MESSAGE_KEY_CHARACTERS_PATTERN = /^[A-Za-z0-9.]+$/u;
const MESSAGE_KEY_SEGMENT_PATTERN = /^[a-z][A-Za-z0-9]*$/u;

/** Fewest segments of a key: a namespace and at least one level. */
const MIN_SEGMENTS = 2;

function hasValidSegments(key: string): boolean {
  const segments = key.split(".");
  return (
    segments.length >= MIN_SEGMENTS &&
    segments.every((segment) => MESSAGE_KEY_SEGMENT_PATTERN.test(segment))
  );
}

/**
 * Key of a message in the i18n catalogues (`controlPanel.events.item.adrenaline`):
 * two or more camelCase segments joined by dots, at most {@link MAX_MESSAGE_KEY_LENGTH}
 * characters. Whether a message exists for the key is checked by tests and tools, not here.
 */
export const MessageKeySchema = z
  .string()
  .max(MAX_MESSAGE_KEY_LENGTH)
  .regex(MESSAGE_KEY_CHARACTERS_PATTERN)
  .refine(hasValidSegments, { message: "segments must be camelCase words" });

/** A message key. */
export type MessageKey = z.infer<typeof MessageKeySchema>;
