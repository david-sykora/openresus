import type { SessionLogger } from "../session/session-logger.js";

/** Texts and sinks of one clipboard write. */
export interface CopyReport {
  /** Announced when the write succeeds. */
  readonly copied: string;
  /** Announced when the browser refuses the write. */
  readonly failed: string;
  /** Receives the announced text. */
  readonly setMessage: (message: string) => void;
  readonly logger: SessionLogger;
}

/** Announces the outcome of a clipboard write. */
export function reportCopy(copy: Promise<void>, report: CopyReport): void {
  void copy.then(
    () => {
      report.setMessage(report.copied);
    },
    (reason: unknown) => {
      // The clipboard rejects when the browser does not allow the page to write it.
      report.logger.warn("The clipboard write failed", {
        reason: reason instanceof Error ? reason.name : "unknown",
      });
      report.setMessage(report.failed);
    },
  );
}
