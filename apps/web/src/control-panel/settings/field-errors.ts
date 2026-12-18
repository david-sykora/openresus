/** What is wrong with a field, as the form words it (ST-05). */
export type FieldErrorKind = "outOfRange" | "notAllowed" | "badFormat" | "inconsistent" | "invalid";

/** The part of a Zod issue the form reads. */
export interface IssueLike {
  /** Zod issue code (`too_small`, `invalid_value`, ...). */
  readonly code: string;
  /** Path of the failing value inside the profile. */
  readonly path: readonly PropertyKey[];
}

/** Errors of a draft, placed on fields. */
export interface FieldErrors {
  /** Error kind per field path. The first issue of a field wins. */
  readonly byPath: ReadonlyMap<string, FieldErrorKind>;
  /** True when at least one issue belongs to no field of the form. */
  readonly unplaced: boolean;
}

/** No errors. */
export const NO_FIELD_ERRORS: FieldErrors = { byPath: new Map(), unplaced: false };

/**
 * The kind of error a Zod issue code stands for.
 *
 * @param code - A Zod issue code.
 * @returns The kind of error the form words.
 */
export function errorKindOf(code: string): FieldErrorKind {
  switch (code) {
    case "too_small":
    case "too_big":
      return "outOfRange";
    case "invalid_value":
    case "invalid_union":
    case "invalid_type":
      return "notAllowed";
    case "invalid_format":
      return "badFormat";
    case "custom":
      return "inconsistent";
    default:
      return "invalid";
  }
}

/**
 * The field a dot path belongs to: the field with that path, or the longest field
 * whose path is a prefix of it (an item of a list belongs to the list field).
 *
 * @param path - Dot path of a failing value.
 * @param fieldPaths - Dot paths of the fields of the form.
 * @returns The field path, or `undefined` when no field owns the path.
 */
export function fieldOwning(path: string, fieldPaths: readonly string[]): string | undefined {
  let owner: string | undefined;
  for (const candidate of fieldPaths) {
    const owns = path === candidate || path.startsWith(`${candidate}.`);
    if (owns && candidate.length > (owner?.length ?? -1)) {
      owner = candidate;
    }
  }
  return owner;
}

function addError(byPath: Map<string, FieldErrorKind>, field: string, kind: FieldErrorKind): void {
  if (!byPath.has(field)) {
    byPath.set(field, kind);
  }
}

/**
 * Places the issues of a profile schema on the fields of the form.
 *
 * @param issues - Zod issues of the draft.
 * @param fieldPaths - Dot paths of the fields of the form.
 * @returns The error of each field, and whether an issue belongs to no field.
 */
export function fieldErrorsFromIssues(
  issues: readonly IssueLike[],
  fieldPaths: readonly string[],
): FieldErrors {
  const byPath = new Map<string, FieldErrorKind>();
  let unplaced = false;
  for (const issue of issues) {
    const owner = fieldOwning(issue.path.map(String).join("."), fieldPaths);
    if (owner === undefined) {
      unplaced = true;
    } else {
      addError(byPath, owner, errorKindOf(issue.code));
    }
  }
  return { byPath, unplaced };
}

/** Separator the server puts between the failing paths of an `invalidPayload` message. */
const PROBLEM_SEPARATOR = "; ";
/** Separator between a path and its text in one problem. */
const PATH_SEPARATOR = ": ";

/**
 * Reads the failing paths out of the message of an `invalidPayload` answer to a save:
 * `alarms.alarmVolume: Too big; transmission.defaultSite: ...`.
 *
 * @param message - The error message of the server.
 * @param fieldPaths - Dot paths of the fields of the form.
 * @returns The errors placed on fields. A problem of the name, or with a path no field owns, is unplaced.
 */
export function fieldErrorsFromServerMessage(
  message: string | undefined,
  fieldPaths: readonly string[],
): FieldErrors {
  const byPath = new Map<string, FieldErrorKind>();
  let unplaced = false;
  for (const problem of (message ?? "").split(PROBLEM_SEPARATOR)) {
    const separator = problem.indexOf(PATH_SEPARATOR);
    const owner = separator < 0 ? undefined : fieldOwning(problem.slice(0, separator), fieldPaths);
    if (owner === undefined) {
      unplaced = true;
    } else {
      addError(byPath, owner, "invalid");
    }
  }
  return { byPath, unplaced };
}
