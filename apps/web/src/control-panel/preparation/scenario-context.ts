import type { DeviceId, ScenarioId } from "@openresus/protocol";

import type { InstructorSessionClient } from "../client/instructor-session-client.js";
import type { ScenarioCommands } from "../scenario/use-scenario-commands.js";
import type { Participants } from "./use-participants.js";
import type { ScenarioImport } from "./use-scenario-import.js";
import type { ScenarioListState } from "./use-scenario-list.js";
import type { Accessor } from "solid-js";

/**
 * What the parts of the section "Scenario" share (SX-61..SX-68): the client, the list, the senders
 * of the commands and what follows from the state of the training. Each sender has a refusal of its
 * own, said under the control that sent the command; {@link ScenarioSectionContext.busy} greys
 * every control while any command is in flight, so a double tap sends once and two commands never
 * overlap.
 */
export interface ScenarioSectionContext {
  readonly client: InstructorSessionClient;
  readonly list: ScenarioListState;
  /** The state of the device section: how many devices are connected (the start-rhythm lines). */
  readonly participants: Participants;
  /** Sends `selectScenario` with an id (a tap on a row); its refusal stands under the search field. */
  readonly pick: ScenarioCommands;
  /** Sends `selectScenario null` ("Manual mode"); its refusal stands under the mode choice. */
  readonly manual: ScenarioCommands;
  /** Sends `setTransitionMode`; its refusal stands under the transitions. */
  readonly transitions: ScenarioCommands;
  /** Uploads a scenario file; its request greys the section like a command (SI-62). */
  readonly importer: ScenarioImport;
  /** The models of the connected monitors. */
  readonly models: Accessor<readonly DeviceId[]>;
  /** `session:state.scenario.scenarioId`; `undefined` in the manual mode. */
  readonly chosenId: Accessor<ScenarioId | undefined>;
  /** The run has started: the section shows its choices without controls (SX-72). */
  readonly readOnly: Accessor<boolean>;
  /** The panel is not joined: the controls that send a command are greyed (SX-73). */
  readonly offline: Accessor<boolean>;
  /** A command of any sender is in flight. */
  readonly busy: Accessor<boolean>;
}
