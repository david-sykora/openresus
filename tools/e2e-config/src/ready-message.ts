import { z } from "zod";

/** A bound port: the operating system never reports 0 for a listening socket. */
const BoundPortSchema = z.int().min(1).max(65_535);

/** The one line the session server writes when both listeners are bound. */
export const ServerReadySchema = z.strictObject({
  event: z.literal("e2e-server-ready"),
  apiPort: BoundPortSchema,
  controlPort: BoundPortSchema,
});

/** The one line the preview server writes when it is bound. */
export const PreviewReadySchema = z.strictObject({
  event: z.literal("e2e-preview-ready"),
  port: BoundPortSchema,
});

/** The ports the session server reports. */
export type ServerReady = z.infer<typeof ServerReadySchema>;

/** The port the preview server reports. */
export type PreviewReady = z.infer<typeof PreviewReadySchema>;

/** Text of a ready message: one JSON line, so it can be told from the log lines around it. */
export function formatReadyLine(message: ServerReady | PreviewReady): string {
  return `${JSON.stringify(message)}\n`;
}

/**
 * Finds the ready message in the output of a server process. Lines that are not JSON, or are
 * not this message (for example log lines), are skipped.
 *
 * @returns The first matching message, `undefined` while there is none.
 */
export function findReadyMessage<TMessage>(
  output: string,
  schema: z.ZodType<TMessage>,
): TMessage | undefined {
  for (const line of output.split("\n")) {
    const message = parseLine(line, schema);
    if (message !== undefined) {
      return message;
    }
  }
  return undefined;
}

function parseLine<TMessage>(line: string, schema: z.ZodType<TMessage>): TMessage | undefined {
  try {
    const result = schema.safeParse(JSON.parse(line));
    return result.success ? result.data : undefined;
  } catch {
    // Not JSON: an ordinary log line of the server.
    return undefined;
  }
}
