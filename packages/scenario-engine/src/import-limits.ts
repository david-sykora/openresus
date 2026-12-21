/**
 * Most lexical tokens the text of a scenario file may have: words, indentations, line ends,
 * indicators. Every node of the document needs at least one, so this also bounds the nodes, and
 * with them the time of every later step. The largest built-in scenario has about 6 500; a file
 * with 20 phases of 8 tasks and 6 transitions and every text in three languages has about 26 000,
 * without findings.
 */
export const MAX_YAML_TOKENS = 30_000;

/** Most open collections and values at one place of a scenario file; a scenario file needs about 10. */
export const MAX_YAML_DEPTH = 32;

/**
 * Most items one list of a scenario file may have before the validator sees it. The longest list of
 * `ScenarioFileSchema`, the phases, has at most 20; a list between the two limits still gets the
 * full list of problems from the validator.
 */
export const MAX_LIST_ITEMS = 50;
