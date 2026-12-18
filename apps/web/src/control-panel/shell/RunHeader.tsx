import { Show, createMemo } from "solid-js";

import { useTranslator } from "../../i18n/translator-context.js";
import { useServices } from "../../services/services-context.js";
import { AppHeader } from "../../ui/AppHeader.js";
import { Button } from "../../ui/Button.js";
import { findScenarioDefinition } from "../checklist/scenario-checklist.js";
import { useControlledDevice } from "../device/controlled-device.js";
import { statusOfInstance } from "../device/status-strip-model.js";
import { modelNamer } from "../preparation/default-monitor-model.js";
import { deviceBaseName, deviceListNames } from "./device-title.js";
import { runTitleOf } from "./header-model.js";
import { monitorChipOf } from "./monitor-chip-model.js";
import { PANEL_WIDTHS_PX } from "./panel-widths.js";
import styles from "./run-header.module.css";
import { useMinWidth } from "./use-min-width.js";

import type { InstructorSessionClient } from "../client/instructor-session-client.js";
import type { PacingIndicatorView } from "./pacing-indicator-model.js";
import type { Component, JSX } from "solid-js";

/** Props of {@link RunHeader}. */
export interface RunHeaderProps {
  readonly client: InstructorSessionClient;
  /** The pacing chip's texts while a device paces; `undefined` hides the chip (MX-34). */
  readonly pacing: PacingIndicatorView | undefined;
  /** The "More" menu. */
  readonly menu: JSX.Element;
  /** The pacing chip was tapped: open the Pacing dialog. */
  readonly onShowPacing: () => void;
  /** The monitor chip was tapped: open the panel "Monitor" (MX-72). */
  readonly onShowMonitor: () => void;
  /** The code chip was tapped: open the dialog "Connection QR" (MX-73). */
  readonly onShowQr: () => void;
}

/** Props of the pacing chip. */
interface PacingChipProps {
  readonly view: PacingIndicatorView;
  readonly onShow: () => void;
}

/** The pacing chip, a `chip` button with the words of PS-03; a tap opens the Pacing dialog (MX-34). */
const PacingChip: Component<PacingChipProps> = (props) => (
  <span class={styles["pacing"]}>
    <Button
      variant="chip"
      label={`${props.view.line} · ${props.view.values}`}
      accessibleName={props.view.name}
      onClick={props.onShow}
    />
  </span>
);

/** Props of the title block. */
interface RunTitleProps {
  readonly client: InstructorSessionClient;
}

/** The scenario title in bold and the patient line under it, muted (MX-71). */
const RunTitle: Component<RunTitleProps> = (props) => {
  const { t } = useTranslator();
  const title = createMemo(() => {
    const current = props.client.scenarioProgress();
    return runTitleOf(
      t,
      current,
      current === undefined ? undefined : findScenarioDefinition(current.scenarioId),
    );
  });
  return (
    <div class={styles["title"]}>
      <h1 class={styles["name"]}>{title().title}</h1>
      <Show when={title().line}>{(line) => <p class={styles["line"]}>{line()}</p>}</Show>
    </div>
  );
};

/** Props of the monitor chip. */
interface MonitorChipProps {
  readonly client: InstructorSessionClient;
  readonly onShow: () => void;
}

/**
 * The monitor chip (MX-72): the controlled monitor with its state and "+N", a red border and dot
 * while it needs attention, "No monitor" without a device, "Monitor" below 700 px; a tap opens the
 * panel.
 */
const MonitorChip: Component<MonitorChipProps> = (props) => {
  const translator = useTranslator();
  const services = useServices();
  const controlled = useControlledDevice();
  const wide = useMinWidth(PANEL_WIDTHS_PX.tablet);
  const modelName = modelNamer(translator, services.devices);
  const chip = createMemo(() => {
    const device = controlled.controlled();
    return monitorChipOf({
      t: translator.t,
      devices: controlled.devices(),
      controlled: device,
      controlledName:
        device === undefined
          ? ""
          : (deviceListNames(controlled.devices(), modelName).get(device.deviceInstanceId) ??
            deviceBaseName(device, modelName)),
      status:
        device === undefined
          ? undefined
          : statusOfInstance(props.client.statuses(), device.deviceInstanceId),
      conditions: props.client.conditions(),
      compact: !wide(),
    });
  });
  return (
    <span class={styles["monitor"]}>
      <Button
        variant="chip"
        label={chip().label}
        accessibleName={chip().name}
        tone={chip().tone}
        attention={chip().attention}
        chevron
        onClick={props.onShow}
      />
    </span>
  );
};

/**
 * The header of the run screen (MX-71): the `run` variant of the shared `AppHeader` with the
 * scenario title and the patient line at the left, and at the right the pacing chip while a device
 * paces, the monitor chip (MX-72), the code chip from 700 px (MX-73) and the "More" menu. There is
 * no logo tile, no app name, no theme toggle and no patient state button, and no label of an ended
 * run: the bar under the strip says that (MX-83).
 */
export const RunHeader: Component<RunHeaderProps> = (props) => {
  const { t } = useTranslator();
  const code = (): string => props.client.session()?.sessionCode ?? "";
  return (
    <div class={styles["area"]}>
      <AppHeader
        width="full"
        variant="run"
        context={<RunTitle client={props.client} />}
        status={
          <>
            <Show when={props.pacing}>
              {(view) => <PacingChip view={view()} onShow={props.onShowPacing} />}
            </Show>
            <MonitorChip client={props.client} onShow={props.onShowMonitor} />
          </>
        }
        trailingWide={
          <Show when={code()}>
            <span class={styles["code"]} data-analytics-mask="">
              <Button
                variant="chip"
                mono
                label={code()}
                accessibleName={t("controlPanel.run.header.sessionCode", { code: code() })}
                onClick={props.onShowQr}
              />
            </span>
          </Show>
        }
        trailing={props.menu}
      />
    </div>
  );
};
