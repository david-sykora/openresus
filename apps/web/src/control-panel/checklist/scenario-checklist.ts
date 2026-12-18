import { createSignal } from "solid-js";

import type { Checklist } from "@openresus/protocol";
import { checklistIdOf, compileChecklist, findBuiltinScenario } from "@openresus/scenario-engine";
import type { ScenarioDefinition } from "@openresus/scenario-engine/authoring";

const SCENARIO_CHECKLIST_ID = /^scenario:([a-z0-9-]+):v\d+$/u;

const [importedDefinitions, setImported] = createSignal<readonly ScenarioDefinition[]>([]);

/**
 * Tells the lookups below which scenarios the training has imported from a file (SI-68). The
 * instructor client calls it each time it has read the list of the imports and with an empty list
 * when it leaves; the lookups are reactive, so a view that asked before the list arrived updates.
 *
 * @param definitions - The imported definitions of the session; they replace the previous ones.
 */
export function setImportedDefinitions(definitions: readonly ScenarioDefinition[]): void {
  setImported(definitions);
}

/**
 * The definition of a scenario by its id: a built-in scenario, else one the training has imported
 * from a file (SI-68). Reactive: it reads the imports of the session.
 *
 * @param scenarioId - The id of the scenario, for example `als-adult` or `import-0a1b2c3d`.
 * @returns The definition; `undefined` for an id that is neither.
 */
export function findScenarioDefinition(scenarioId: string): ScenarioDefinition | undefined {
  return (
    findBuiltinScenario(scenarioId) ??
    importedDefinitions().find((definition) => definition.id === scenarioId)
  );
}

/**
 * Whether a checklist id is the id of a checklist compiled from a scenario.
 *
 * @param checklistId - The checklist id of the session.
 */
export function isScenarioChecklistId(checklistId: string): boolean {
  return SCENARIO_CHECKLIST_ID.test(checklistId);
}

/**
 * The scenario a checklist id (`scenario:<id>:v<version>`) names, built-in in the version of this
 * build or imported into the training (SI-68). `undefined` for an id that is no scenario's, a
 * scenario this build and the training do not have and a version they do not have.
 *
 * @param checklistId - The checklist id of the session.
 */
export function scenarioDefinition(checklistId: string): ScenarioDefinition | undefined {
  const scenarioId = SCENARIO_CHECKLIST_ID.exec(checklistId)?.[1];
  const definition = scenarioId === undefined ? undefined : findScenarioDefinition(scenarioId);
  return definition !== undefined && checklistIdOf(definition) === checklistId
    ? definition
    : undefined;
}

/**
 * The checklist a scenario compiles to (`scenario:<id>:v<version>`); the panel compiles it from the
 * same definition as the server, so the panel "Tasks" of a scenario needs no extra message.
 * `undefined` for an id that is no scenario or one of a version this build does not have.
 *
 * @param checklistId - The checklist id of the session.
 */
export function scenarioChecklist(checklistId: string): Checklist | undefined {
  const definition = scenarioDefinition(checklistId);
  return definition === undefined ? undefined : compileChecklist(definition);
}

/**
 * The ids of the phases of the scenario a checklist was compiled from, in order. The categories of
 * the compiled checklist are these phases and then the groups of extra tasks.
 *
 * @param checklistId - The checklist id of the session.
 * @returns The phase ids; empty for a checklist that is no scenario's or of a scenario this build lacks.
 */
export function scenarioPhaseIds(checklistId: string): readonly string[] {
  return scenarioDefinition(checklistId)?.phases.map((phase) => phase.id) ?? [];
}
