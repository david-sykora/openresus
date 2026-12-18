import { RunStrip } from "../scenario/RunStrip.js";
import { RunBar } from "./RunBar.js";

import type { InstructorSessionClient } from "../client/instructor-session-client.js";
import type { TasksPanelState } from "../scenario/tasks-panel-state.js";
import type { Accessor, Component } from "solid-js";

/** Props of {@link RunBars}. */
export interface RunBarsProps {
  readonly client: InstructorSessionClient;
  /** The panel is joined to the session. */
  readonly enabled: boolean;
  /** The screen has unsent changes (the jump dialog of the strip says that a jump discards them). */
  readonly hasDrafts: Accessor<boolean>;
  /** The bar of the shell (the lost connection, the unread record or the ended run) stands, so the scenario's bar does not. */
  readonly barShown: boolean;
  /** "Open debriefing" of the ended run was pressed. */
  readonly onOpenDebriefing: () => void;
  /** The state of the panel "Tasks", shared with the debriefing (MX-95). */
  readonly tasks: TasksPanelState;
}

/**
 * The phase strip and the bars under it (MX-10, MX-15, MX-83, MX-85, MX-130): the strip and the bar of the
 * scenario, and the bar of the shell, which comes first and keeps the scenario's bar away, as at
 * most one bar stands under the strip.
 */
export const RunBars: Component<RunBarsProps> = (props) => (
  <>
    <RunStrip
      client={props.client}
      enabled={props.enabled}
      hasDrafts={props.hasDrafts}
      barHidden={props.barShown}
      tasks={props.tasks}
    />
    <RunBar client={props.client} onOpenDebriefing={props.onOpenDebriefing} />
  </>
);
