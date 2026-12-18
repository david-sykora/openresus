import { Match, Show, Switch, createResource } from "solid-js";

import type { PresetSummary, RhythmSummary } from "@openresus/protocol";

import { useTranslator } from "../../i18n/translator-context.js";
import { useServices } from "../../services/services-context.js";
import { BREAKPOINTS_PX } from "../../ui/breakpoints.js";
import { useControlledDevice } from "../device/controlled-device.js";
import { modelNamer } from "../preparation/default-monitor-model.js";
import { AreaFrame } from "./AreaFrame.js";
import { deviceTitle } from "./device-title.js";
import { useMinWidth } from "./use-min-width.js";

import type { InstructorSessionClient } from "../client/instructor-session-client.js";
import type { AreaFrameState } from "./area-frame-state.js";
import type { ViewDensity } from "./view-density.js";
import type { Component } from "solid-js";

/** Props of {@link FrameHost}. */
export interface FrameHostProps {
  readonly client: InstructorSessionClient;
  readonly rhythms: readonly RhythmSummary[];
  readonly presets: readonly PresetSummary[];
  /** The panel is joined to the session. */
  readonly enabled: boolean;
  readonly frame: AreaFrameState;
  /** "Edit in the scenario" of the debriefing: opens the panel "Tasks" (MX-95). */
  readonly onShowTasks: () => void;
}

/** Props of a lazily loaded content of the frame. */
interface ContentHostProps {
  readonly client: InstructorSessionClient;
  readonly density: ViewDensity;
  readonly enabled: boolean;
}

/** Props of the debriefing host. */
interface DebriefingHostProps extends ContentHostProps {
  readonly rhythms: readonly RhythmSummary[];
  readonly presets: readonly PresetSummary[];
  readonly onShowTasks: () => void;
}

/** Loads the debriefing only when the frame shows it. */
const DebriefingHost: Component<DebriefingHostProps> = (props) => {
  const [mod] = createResource(async () => import("../debriefing/DebriefingTab.js"));
  return (
    <Show when={mod()}>
      {(loaded) => {
        const Tab = loaded().DebriefingTab;
        return (
          <Tab
            client={props.client}
            rhythms={props.rhythms}
            presets={props.presets}
            density={props.density}
            enabled={props.enabled}
            onShowScenario={props.onShowTasks}
          />
        );
      }}
    </Show>
  );
};

/** Loads the settings editor only when the frame shows it. */
const SettingsHost: Component<ContentHostProps> = (props) => {
  const [mod] = createResource(async () => import("../settings/SettingsFrame.js"));
  return (
    <Show when={mod()}>
      {(loaded) => {
        const Content = loaded().SettingsFrame;
        return <Content client={props.client} density={props.density} enabled={props.enabled} />;
      }}
    </Show>
  );
};

/**
 * The frame of the run screen with its content (MX-94): the debriefing or the settings editor of
 * the controlled monitor, with the title the head of the frame shows. The content is compact below
 * `--wide` and full from it; it is loaded when it is first shown.
 */
export const FrameHost: Component<FrameHostProps> = (props) => {
  const translator = useTranslator();
  const { t } = translator;
  const services = useServices();
  const controlled = useControlledDevice();
  const wide = useMinWidth(BREAKPOINTS_PX.wide);
  const density = (): ViewDensity => (wide() ? "full" : "compact");
  const title = (): string => {
    const device = controlled.controlled();
    return props.frame.kind() === "settings" && device !== undefined
      ? t("controlPanel.frame.settingsTitle", {
          device: deviceTitle(device, modelNamer(translator, services.devices)),
        })
      : t("controlPanel.run.menu.debriefing");
  };
  return (
    <Show when={props.frame.kind() !== undefined}>
      <AreaFrame
        title={title()}
        enabled={props.enabled}
        runEnded={props.client.sessionState()?.run.phase === "ended"}
        onBack={props.frame.back}
        opener={props.frame.opener}
      >
        <Switch>
          <Match when={props.frame.kind() === "debriefing"}>
            <DebriefingHost
              client={props.client}
              rhythms={props.rhythms}
              presets={props.presets}
              density={density()}
              enabled={props.enabled}
              onShowTasks={props.onShowTasks}
            />
          </Match>
          <Match when={props.frame.kind() === "settings"}>
            <SettingsHost client={props.client} density={density()} enabled={props.enabled} />
          </Match>
        </Switch>
      </AreaFrame>
    </Show>
  );
};
