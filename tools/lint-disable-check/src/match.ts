import type { AllowlistEntry } from "./allowlist.js";
import type { Problem } from "./problem.js";
import type { Suppression } from "./scan.js";

function nameOf(suppression: Suppression): string {
  return suppression.tool === "eslint" || suppression.tool === "stylelint"
    ? `${suppression.tool}-disable-next-line ${suppression.rule}`
    : `${suppression.rule} comment`;
}

function pairKey(file: string, rule: string): string {
  return JSON.stringify([file, rule]);
}

function groupByPair(suppressions: readonly Suppression[]): ReadonlyMap<string, Suppression[]> {
  const groups = new Map<string, Suppression[]>();
  for (const suppression of suppressions) {
    const key = pairKey(suppression.file, suppression.rule);
    const group = groups.get(key) ?? [];
    group.push(suppression);
    groups.set(key, group);
  }
  return groups;
}

function checkGroup(
  group: readonly Suppression[],
  entry: AllowlistEntry | undefined,
  allowlistPath: string,
): readonly Problem[] {
  const ordered = [...group].sort((left, right) => left.line - right.line);
  return ordered.flatMap((suppression, index): readonly Problem[] => {
    const name = nameOf(suppression);
    if (entry === undefined) {
      return [
        {
          path: suppression.file,
          line: suppression.line,
          message: `${name} is not in the allowlist (${allowlistPath})`,
        },
      ];
    }
    if (index >= entry.count) {
      return [
        {
          path: suppression.file,
          line: suppression.line,
          message: `occurrence ${String(index + 1)} of ${name} exceeds the allowlist count of ${String(entry.count)} (${allowlistPath})`,
        },
      ];
    }
    return [];
  });
}

/**
 * Compares the suppressions found in the repository with the allowlist:
 * every (file, rule) pair needs an entry, the number of occurrences
 * must not exceed the entry's count, and entries without any matching
 * comment, or whose count is higher than the number of comments, are stale.
 */
export function matchAllowlist(
  suppressions: readonly Suppression[],
  entries: readonly AllowlistEntry[],
  allowlistPath: string,
): readonly Problem[] {
  const groups = groupByPair(suppressions);
  const entriesByPair = new Map(entries.map((entry) => [pairKey(entry.file, entry.rule), entry]));
  const used = [...groups.entries()].flatMap(([key, group]) =>
    checkGroup(group, entriesByPair.get(key), allowlistPath),
  );
  const stale = entries.flatMap((entry): readonly Problem[] => {
    const occurrences = groups.get(pairKey(entry.file, entry.rule))?.length ?? 0;
    if (occurrences >= entry.count && occurrences > 0) {
      return [];
    }
    const found =
      occurrences === 0
        ? "no matching suppression comment found"
        : `count is ${String(entry.count)} but only ${String(occurrences)} matching suppression comment(s) found`;
    return [
      {
        path: allowlistPath,
        line: undefined,
        message: `stale entry for ${entry.file} and ${entry.rule}: ${found}`,
      },
    ];
  });
  return [...used, ...stale];
}
