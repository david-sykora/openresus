import type { z } from "zod";

/**
 * Describes what is wrong in a failed parse, one text per problem.
 *
 * @param issues - Issues reported by Zod.
 * @returns The problems joined by semicolons.
 */
export function describeIssues(issues: readonly z.core.$ZodIssue[]): string {
  return issues
    .map((issue) => {
      const path = issue.path.map(String).join(".");
      return path === "" ? issue.message : `${path}: ${issue.message}`;
    })
    .join("; ");
}
