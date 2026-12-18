import { createMemo } from "solid-js";

import { useServices } from "../../services/services-context.js";
import { connectedMonitorModels } from "../layout/session-monitor.js";
import { createScenarioCommands } from "../scenario/use-scenario-commands.js";
import { runStarted } from "./run-phase.js";
import { createScenarioImport } from "./use-scenario-import.js";

import type { InstructorSessionClient } from "../client/instructor-session-client.js";
import type { ScenarioSectionContext } from "./scenario-context.js";
import type { Participants } from "./use-participants.js";
import type { ScenarioListState } from "./use-scenario-list.js";

/**
 * Builds what the parts of the section "Scenario" share (SX-61..SX-68): three senders with a
 * refusal each, the models of the connected monitors, the chosen scenario and the flags that grey
 * the controls. A command of any sender greys every control while it is in flight.
 *
 * @param client - The instructor client.
 * @param list - The list of the built-in scenarios.
 * @param participants - The state of the device section.
 * @param token - The instructor token, for the upload of a scenario file. Never logged.
 */
export function createScenarioContext(
  client: InstructorSessionClient,
  list: ScenarioListState,
  participants: Participants,
  token: string,
): ScenarioSectionContext {
  const services = useServices();
  const pick = createScenarioCommands(client);
  const manual = createScenarioCommands(client);
  const transitions = createScenarioCommands(client);
  const models = createMemo(() =>
    connectedMonitorModels(client.sessionState()?.devices ?? [], services.devices),
  );
  const importer = createScenarioImport({
    client,
    sessionId: () => client.session()?.sessionId ?? "",
    token,
    models,
  });
  return {
    client,
    list,
    participants,
    pick,
    manual,
    transitions,
    importer,
    models,
    chosenId: () => client.sessionState()?.scenario?.scenarioId,
    readOnly: () => runStarted(client),
    offline: () => client.state() !== "joined",
    busy: () => pick.busy() || manual.busy() || transitions.busy() || importer.busy(),
  };
}
