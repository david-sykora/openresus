/** Structured detail of a log entry: names and numbers, never user text or tokens (SE-08). */
export type LogFields = Readonly<Record<string, string | number | boolean>>;

/** Where the session code reports what it dropped or refused. The web app has no console output (TS-37). */
export interface SessionLogger {
  /** Records something that was dropped or refused. */
  warn(message: string, fields?: LogFields): void;
}

/**
 * The logger of the browser app: it discards every warning on purpose. The app writes nothing to the
 * console (TS-37) and has no log sink; the user sees the effect of a refusal on the page.
 */
export const silentLogger: SessionLogger = {
  warn(): void {
    // Warnings are discarded on purpose: the browser app has no console output (TS-37) and no log sink.
  },
};
