import type { ZodError } from "zod";

/**
 * Turns the issues of a failed schema check into one readable line each:
 * `path: message`, or only the message for an issue of the whole entry.
 *
 * @param error - The error of a failed `safeParse`.
 * @returns One text per issue.
 */
export function describeIssues(error: ZodError): readonly string[] {
  return error.issues.map((issue) =>
    issue.path.length === 0
      ? issue.message
      : `${issue.path.map(String).join(".")}: ${issue.message}`,
  );
}
