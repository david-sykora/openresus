import type { Translator } from "@openresus/i18n";
import type { ScenarioImportProblem } from "@openresus/protocol";

/** Translates one key. */
type Translate = Translator["t"];

/** One problem of an invalid file as the setup shows it (SI-65): a sentence and, under it, the path. */
export interface ProblemLine {
  /** "<place>: <what is wrong>", for example "Phase 2, transition 1: the transition leads to the phase “x”, which is not in the file". */
  readonly sentence: string;
  /** The dotted path of the place in the file, shown in monospace and muted; `undefined` for a YAML problem. */
  readonly path: string | undefined;
}

/** A path key that is a position: its number from 1 (`"0"` is 1), `undefined` for any other key. */
function ordinalOf(key: string | undefined): number | undefined {
  return key !== undefined && /^\d+$/u.test(key) ? Number(key) + 1 : undefined;
}

/** The positions of a path counted from 1: the phase and, inside it, the transition (SI-64). */
export interface PathPositions {
  /** The number of the phase of `phases.<i>`; `undefined` when the path is not in a phase. */
  readonly phase: number | undefined;
  /** The number of the transition of `phases.<i>.transitions.<j>`; `undefined` when the path is not in one. */
  readonly transition: number | undefined;
}

/**
 * The number of the phase and, when the path goes into one, of the transition (SI-64): the
 * positions of `phases.<i>.transitions.<j>` counted from 1. Used for the sentences of the warnings.
 *
 * @param path - The dotted path of a warning.
 */
export function positionsOf(path: string): PathPositions {
  const [head, phase, inner, transition] = path.split(".");
  return {
    phase: head === "phases" ? ordinalOf(phase) : undefined,
    transition: head === "phases" && inner === "transitions" ? ordinalOf(transition) : undefined,
  };
}

/** The place inside a phase: "Phase 2", "Phase 2, transition 1" or "Phase 2, task 3". */
function phasePlace(
  t: Translate,
  n: number,
  inside: string | undefined,
  index: number | undefined,
): string {
  const phase = t("controlPanel.preparation.scenario.import.errors.place.phase", { n });
  if (index === undefined) {
    return phase;
  }
  if (inside === "transitions") {
    return t("controlPanel.preparation.scenario.import.errors.place.transition", {
      phase,
      n: index,
    });
  }
  return inside === "tasks"
    ? t("controlPanel.preparation.scenario.import.errors.place.task", { phase, n: index })
    : phase;
}

/** The place inside a group of extra tasks: "Extra tasks 1" or "Extra tasks 1, task 2". */
function groupPlace(
  t: Translate,
  n: number,
  inside: string | undefined,
  index: number | undefined,
): string {
  const group = t("controlPanel.preparation.scenario.import.errors.place.group", { n });
  return inside === "tasks" && index !== undefined
    ? t("controlPanel.preparation.scenario.import.errors.place.groupTask", { group, n: index })
    : group;
}

/** The place of a path in words, by numbers and never by titles (SI-65): "Phase 2, transition 1". */
function placeOf(t: Translate, path: string): string {
  const [head, first, second, third] = path.split(".");
  const n = ordinalOf(first);
  if (n === undefined) {
    return t("controlPanel.preparation.scenario.import.errors.place.file");
  }
  if (head === "phases") {
    return phasePlace(t, n, second, ordinalOf(third));
  }
  if (head === "extraTasks") {
    return groupPlace(t, n, second, ordinalOf(third));
  }
  return head === "keyTasks"
    ? t("controlPanel.preparation.scenario.import.errors.place.keyTask", { n })
    : t("controlPanel.preparation.scenario.import.errors.place.file");
}

/** A parameter of a problem as text; a missing one is empty. */
function textParam(problem: ScenarioImportProblem, name: string): string {
  const { [name]: value } = problem.params;
  return value === undefined ? "" : String(value);
}

/** A parameter of a problem as a number; a missing or non-numeric one is 0. */
function numberParam(problem: ScenarioImportProblem, name: string): number {
  const { [name]: value } = problem.params;
  return typeof value === "number" ? value : 0;
}

/** What is wrong with a value the schema refused, by the code of the Zod issue (SI-65). */
function schemaText(t: Translate, zodCode: string): string {
  switch (zodCode) {
    case "invalid_type":
      return t("controlPanel.preparation.scenario.import.errors.code.schemaType");
    case "unrecognized_keys":
      return t("controlPanel.preparation.scenario.import.errors.code.schemaUnknownField");
    case "too_big":
      return t("controlPanel.preparation.scenario.import.errors.code.schemaTooBig");
    case "too_small":
      return t("controlPanel.preparation.scenario.import.errors.code.schemaTooSmall");
    default:
      return t("controlPanel.preparation.scenario.import.errors.code.schemaInvalid");
  }
}

/** Words one problem by its parameters. */
type TextBuilder = (t: Translate, problem: ScenarioImportProblem) => string;

/** A table entry; the arrow gets its parameter types from here. */
function entry(code: string, build: TextBuilder): readonly [string, TextBuilder] {
  return [code, build];
}

/** What is wrong, by the code of the validator; the parameters of a code are those the validator gives. */
const CODE_TEXTS: ReadonlyMap<string, TextBuilder> = new Map<string, TextBuilder>([
  entry("schema", (t, problem) => schemaText(t, textParam(problem, "zodCode"))),
  entry("unknownRhythm", (t, problem) =>
    t("controlPanel.preparation.scenario.import.errors.code.unknownRhythm", {
      rhythmId: textParam(problem, "rhythmId"),
    }),
  ),
  entry("unknownVital", (t, problem) =>
    t("controlPanel.preparation.scenario.import.errors.code.unknownVital", {
      vital: textParam(problem, "vital"),
    }),
  ),
  entry("duplicatePhaseId", (t, problem) =>
    t("controlPanel.preparation.scenario.import.errors.code.duplicatePhaseId", {
      id: textParam(problem, "id"),
    }),
  ),
  entry("duplicateTaskId", (t, problem) =>
    t("controlPanel.preparation.scenario.import.errors.code.duplicateTaskId", {
      id: textParam(problem, "id"),
    }),
  ),
  entry("duplicateGroupId", (t, problem) =>
    t("controlPanel.preparation.scenario.import.errors.code.duplicateGroupId", {
      id: textParam(problem, "id"),
    }),
  ),
  entry("unknownPhase", (t, problem) =>
    t("controlPanel.preparation.scenario.import.errors.code.unknownPhase", {
      to: textParam(problem, "to"),
    }),
  ),
  entry("backwardTransition", (t, problem) =>
    t("controlPanel.preparation.scenario.import.errors.code.backwardTransition", {
      from: textParam(problem, "from"),
      to: textParam(problem, "to"),
    }),
  ),
  entry("unknownTask", (t, problem) =>
    t("controlPanel.preparation.scenario.import.errors.code.unknownTask", {
      id: textParam(problem, "id"),
    }),
  ),
  entry("unknownKeyTask", (t, problem) =>
    t("controlPanel.preparation.scenario.import.errors.code.unknownKeyTask", {
      id: textParam(problem, "id"),
    }),
  ),
  entry("perKgWithoutWeight", (t) =>
    t("controlPanel.preparation.scenario.import.errors.code.perKgWithoutWeight"),
  ),
  entry("emptyShockMatcher", (t) =>
    t("controlPanel.preparation.scenario.import.errors.code.emptyShockMatcher"),
  ),
  entry("tooManyTasks", (t, problem) =>
    t("controlPanel.preparation.scenario.import.errors.code.tooManyTasks", {
      count: numberParam(problem, "count"),
      max: numberParam(problem, "max"),
    }),
  ),
]);

/** What is wrong, by the code of the validator and its parameters (SI-65). */
function codeText(t: Translate, problem: ScenarioImportProblem): string {
  const build = CODE_TEXTS.get(problem.code);
  return build === undefined
    ? t("controlPanel.preparation.scenario.import.errors.code.unexpected", { code: problem.code })
    : build(t, problem);
}

/** The sentence of a YAML problem: an alias and a file over the limits have their own (SI-65). */
function yamlSentence(t: Translate, problem: ScenarioImportProblem): string {
  const position = { line: problem.line ?? 0, column: problem.column ?? 0 };
  switch (textParam(problem, "yamlCode")) {
    case "ALIAS_NOT_ALLOWED":
      return t("controlPanel.preparation.scenario.import.errors.yamlAlias", position);
    case "TOO_MANY_TOKENS":
    case "TOO_DEEP":
      return t("controlPanel.preparation.scenario.import.errors.yamlTooLarge", position);
    default:
      return t("controlPanel.preparation.scenario.import.errors.yaml", position);
  }
}

/**
 * One problem of an invalid file in words (SI-65): a YAML problem is "Line <l>, column <c>: the
 * file is not valid YAML." or the sentence of an alias or of a file over the limits; any other is
 * the place by numbers, a colon and one sentence for its code, with the path in monospace under it.
 * File names and ids are inserted as text, never as HTML (SE-05).
 *
 * @param t - The page translator.
 * @param problem - A problem of the answer `invalid`.
 */
export function problemLine(t: Translate, problem: ScenarioImportProblem): ProblemLine {
  if (problem.code === "yaml") {
    return { sentence: yamlSentence(t, problem), path: undefined };
  }
  return {
    sentence: t("controlPanel.preparation.scenario.import.errors.line", {
      place: placeOf(t, problem.path),
      text: codeText(t, problem),
    }),
    path: problem.path === "" ? undefined : problem.path,
  };
}
