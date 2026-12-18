import { Show, untrack } from "solid-js";

import type { PresetSummary, RhythmSummary } from "@openresus/protocol";

import { useTranslator } from "../../i18n/translator-context.js";
import { useServices } from "../../services/services-context.js";
import { ToastHost } from "../../ui/Toast.js";
import { useControlledDevice } from "../device/controlled-device.js";
import { useDeviceState } from "../device/shared-device-tab-state.js";
import { Dock } from "../dock/Dock.js";
import { useDeskDrafts } from "../patient/desk-drafts.js";
import { PacingDialog } from "../patient/pacing/PacingDialog.js";
import { PatientTab } from "../patient/PatientTab.js";
import { createTasksPanelState } from "../scenario/tasks-panel-state.js";
import { createAreaFrame } from "./area-frame-state.js";
import { FrameHost } from "./FrameHost.js";
import { useNavigationGuard } from "./navigation-guard.js";
import { RhythmStateProviders } from "./RhythmStateProviders.js";
import styles from "./run-screen.module.css";
import { RunBars } from "./RunBars.js";
import { RunTop } from "./RunTop.js";
import { useToasts } from "./toast-store.js";
import { createRunFrameState } from "./use-run-frame.js";

import type { InstructorSessionClient } from "../client/instructor-session-client.js";
import type { TasksPanelState } from "../scenario/tasks-panel-state.js";
import type { Component } from "solid-js";

/** Props of {@link RunFrame}. */
export interface RunFrameProps {
  readonly client: InstructorSessionClient;
  readonly rhythms: readonly RhythmSummary[];
  readonly presets: readonly PresetSummary[];
}

/** The toast of the run screen, one at a time above the dock (MX-60). */
const RunToast: Component = () => {
  const { t } = useTranslator();
  const toasts = useToasts();
  const { clock } = useServices();
  return (
    <ToastHost
      toast={toasts.current()}
      clock={clock}
      closeLabel={t("controlPanel.shell.toastClose")}
    />
  );
};

/** Props of {@link Screen}. */
interface ScreenProps extends RunFrameProps {
  /** The panel is joined to the session. */
  readonly enabled: boolean;
  /** The bar of the shell stands, so the scenario's bar does not. */
  readonly barShown: boolean;
  /** The state of the panel "Tasks", shared with the debriefing (MX-95). */
  readonly tasks: TasksPanelState;
  readonly onOpenDebriefing: () => void;
}

/** What the frame covers: the strip and the bars (MX-10, MX-15, MX-83, MX-85) and the content, the rhythm column and the mixing desk (MX-92). */
const Screen: Component<ScreenProps> = (props) => {
  const drafts = useDeskDrafts();
  return (
    <>
      <RunBars
        client={props.client}
        enabled={props.enabled}
        hasDrafts={drafts.any}
        barShown={props.barShown}
        tasks={props.tasks}
        onOpenDebriefing={props.onOpenDebriefing}
      />
      <main
        class={styles["content"]}
        data-modal-inert=""
        data-region="content"
        data-enabled={props.enabled}
        tabIndex={-1}
      >
        <div class={styles["inner"]}>
          <PatientTab
            client={props.client}
            rhythms={props.rhythms}
            presets={props.presets}
            enabled={props.enabled}
          />
        </div>
      </main>
    </>
  );
};

/**
 * The grid of the run screen (MX-91): the header (MX-71), the phase strip and the bar under it
 * while the session has a scenario (MX-10), the content and the dock, and over the area between the
 * header and the dock the frame while the debriefing or the settings editor is open (MX-94). There
 * is no navigation: the content is the rhythm column and the mixing desk (MX-92), and the monitors
 * and the tasks open in panels. The screen is exactly the window high; below 700 px only the
 * content scrolls. The screen stays in the page, hidden, while the frame shows, so what the
 * instructor set up on it is still there after "Back to the run". The Pacing dialog is drawn here
 * once, so the header chip opens it over the screen and the frame (MX-33, MX-34). The toast host
 * stands above the dock (MX-60). The bar of the shell (the lost connection or the ended run, MX-83,
 * MX-85) stands in the row of the scenario's bars and comes first; while the connection is lost the
 * content is dimmed and every disabled control names that bar as its description. Every refused
 * command shows a toast (MX-84).
 */
export const RunFrame: Component<RunFrameProps> = (props) => {
  const state = createRunFrameState(untrack(() => props.client));
  const { enabled } = state;
  const frame = createAreaFrame(
    useDeviceState(
      untrack(() => props.client),
      useControlledDevice(),
    ),
    useNavigationGuard(),
  );
  const tasks = createTasksPanelState();
  return (
    <RhythmStateProviders pacing={state.pacing}>
      <div class={styles["page"]} data-frame={frame.kind()}>
        <RunTop
          client={props.client}
          enabled={enabled()}
          frame={frame}
          pill={state.pill()}
          pacing={state.pacing}
        />
        <div class={styles["screen"]} hidden={frame.kind() !== undefined}>
          <Screen
            client={props.client}
            rhythms={props.rhythms}
            presets={props.presets}
            enabled={enabled()}
            barShown={state.bar() !== undefined}
            tasks={tasks}
            onOpenDebriefing={frame.showDebriefing}
          />
        </div>
        <FrameHost
          client={props.client}
          rhythms={props.rhythms}
          presets={props.presets}
          enabled={enabled()}
          frame={frame}
          onShowTasks={tasks.show}
        />
        <Show when={props.client.sessionState()?.run.phase !== "ended"}>
          <Dock client={props.client} enabled={enabled()} />
        </Show>
        <PacingDialog client={props.client} enabled={enabled()} state={state.pacing} />
        <RunToast />
      </div>
    </RhythmStateProviders>
  );
};
