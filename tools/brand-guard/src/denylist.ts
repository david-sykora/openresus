/** Name of the environment variable that holds the denylist in CI. */
export const DENYLIST_ENV_VAR = "BRANDGUARD_DENYLIST";

/** Name of the untracked local denylist file in the repository root. */
export const DENYLIST_FILE_NAME = ".brandguard";

/** Sources from which the denylist can be loaded. */
export interface DenylistSources {
  readonly envValue: string | undefined;
  readonly readLocalFile: () => string | undefined;
}

/**
 * Parses denylist text: one term per line (commas also separate terms),
 * blank lines and lines starting with `#` are ignored, terms are lower-cased.
 */
export function parseDenylist(text: string): readonly string[] {
  const terms = text
    .split(/[\n,]/)
    .map((line) => line.trim().toLowerCase())
    .filter((line) => line.length > 0 && !line.startsWith("#"));
  return [...new Set(terms)];
}

/**
 * Loads the denylist from the environment variable or, if that is not set, from the local
 * file. An empty or blank variable counts as not set (a CI service gives a secret that it
 * cannot reach as an empty string). Returns an empty list when neither provides a term;
 * the caller decides whether that is an error (in CI) or a warning (on a contributor's machine).
 */
export function loadDenylist(sources: DenylistSources): readonly string[] {
  const fromEnvironment = sources.envValue?.trim() === "" ? undefined : sources.envValue;
  const raw = fromEnvironment ?? sources.readLocalFile();
  return raw === undefined ? [] : parseDenylist(raw);
}
