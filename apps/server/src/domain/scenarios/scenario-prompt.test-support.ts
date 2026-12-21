import { createHash } from "node:crypto";

import { z } from "zod";

/** The markers around the prompt on the format page. */
export const PROMPT_BEGIN = "<!-- scenario-prompt:begin -->";
export const PROMPT_END = "<!-- scenario-prompt:end -->";

/** The message of a test that finds the prompt changed since the answers were recorded. */
export const PROMPT_CHANGED_MESSAGE = "the prompt changed: record the outputs again";

/** The file `recording.json`: the hash of the prompt and what each saved answer was asked for. */
export const RecordingSchema = z.strictObject({
  promptSha256: z.string().regex(/^[0-9a-f]{64}$/u),
  outputs: z.array(z.strictObject({ file: z.string().min(1), request: z.string().min(1) })).min(1),
});

/** The parsed `recording.json`. */
export type Recording = z.infer<typeof RecordingSchema>;

/**
 * The text of the prompt on the page: the content of the fenced `text` block between the markers.
 * Line ends are `\n` and the white space at the end of the block is removed.
 *
 * @param page - The text of the format page.
 * @returns The prompt, or undefined when the markers or the block are missing or repeated.
 */
export function promptTextOf(page: string): string | undefined {
  const parts = page.split(PROMPT_BEGIN);
  const between = parts.length === 2 ? (parts[1] ?? "").split(PROMPT_END) : [];
  const block =
    between.length === 2 ? /^\s*```text\n([\s\S]*?)\n```\s*$/u.exec(between[0] ?? "") : null;
  return block?.[1]?.replace(/\r\n?/gu, "\n").trimEnd();
}

/**
 * The SHA-256 of a prompt: UTF-8, line ends `\n`, no white space at the end.
 *
 * @param prompt - The text of the prompt.
 * @returns 64 lower-case hex characters.
 */
export function promptHashOf(prompt: string): string {
  return createHash("sha256")
    .update(prompt.replace(/\r\n?/gu, "\n").trimEnd(), "utf8")
    .digest("hex");
}

/**
 * What a test says when the prompt on the page is not the one the answers were recorded with.
 *
 * @param page - The text of the format page.
 * @param recording - The recording.
 * @returns The message, or undefined when the hash is the recorded one.
 */
export function promptDrift(page: string, recording: Recording): string | undefined {
  const prompt = promptTextOf(page);
  if (prompt === undefined) {
    return "the page has no prompt between its markers";
  }
  return promptHashOf(prompt) === recording.promptSha256 ? undefined : PROMPT_CHANGED_MESSAGE;
}
