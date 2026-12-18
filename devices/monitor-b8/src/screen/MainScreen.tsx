import { For, createMemo } from "solid-js";

import type { FrameScheduler } from "@openresus/device-sdk/sweep";
import type { Translator } from "@openresus/i18n";
import type { Clock } from "@openresus/kernel";
import type { MonitorB8SetupProfile } from "@openresus/protocol";

import {
  PATIENT_BOX_ID,
  TIME_BOX_ID,
  alarmAreaOf,
  iconSlotFor,
  monitorViewOf,
  nibpViewOf,
  waveformAreaOf,
  windowAlarmsFor,
  windowTargetId,
} from "../machine/index.js";
import { AlarmArea } from "./AlarmArea.js";
import { InformationArea } from "./InformationArea.js";
import { SCREEN_SURFACE } from "./layout.js";
import { MenuLayer } from "./MenuLayer.js";
import { ParameterWindow } from "./ParameterWindow.js";
import { reuseUnchanged, samePicture } from "./reuse-unchanged.js";
import styles from "./Screen.module.css";
import { SeparatorGrid } from "./SeparatorGrid.js";
import { TwelveLeadLayer } from "./TwelveLeadLayer.js";
import { fieldsOf } from "./waveform-fields.js";
import { WaveformLabels } from "./WaveformLabels.js";
import { WaveformSweeps } from "./WaveformSweeps.js";
import { windowsOf } from "./windows.js";

import type { IconSlotModel } from "../alarm/alarm-display.js";
import type { WindowAlarms } from "../alarm/alarm-window-signals.js";
import type { MachineSnapshot, WaveformOrigin } from "../machine/index.js";
import type { AreaBox } from "../messages/message-model.js";
import type { NibpWindowView } from "../nibp/nibp-view.js";
import type { TwelveLeadSources } from "../twelve-lead/twelve-lead-sources.js";
import type { FieldView } from "./waveform-fields.js";
import type { WindowView } from "./windows.js";
import type { Accessor, Component } from "solid-js";

/** Props of {@link MainScreen}. */
export interface MainScreenProps {
  readonly snapshot: Accessor<MachineSnapshot>;
  /** The clock time as the screen reads it: it changes at every half second (B8-SCR-024). */
  readonly tick: Accessor<number>;
  readonly clock: Clock;
  readonly scheduler?: FrameScheduler;
  /** What the traces of the 12-lead view are drawn from (B8-L12-010). */
  readonly twelveLead: TwelveLeadSources;
  readonly i18n: Translator;
}

/** The four lines of the patient box: lines 1 to 3 are empty and line 4 is the profile name (B8-SCR-022). */
function patientLinesOf(profileName: string): readonly string[] {
  return ["", "", "", profileName];
}

/** The information box that has the focus, if any (B8-SCR-079). */
function focusedBoxOf(focus: string | undefined): "patient" | "time" | undefined {
  return focus === PATIENT_BOX_ID ? "patient" : focus === TIME_BOX_ID ? "time" : undefined;
}

/** What the main screen draws, derived from the machine state and the time: memos that redraw a part only when its picture changes. */
interface ScreenViews {
  readonly settings: Accessor<MonitorB8SetupProfile>;
  readonly origin: Accessor<WaveformOrigin>;
  readonly slot: Accessor<IconSlotModel>;
  readonly windows: Accessor<readonly WindowView[]>;
  readonly fields: Accessor<readonly FieldView[]>;
  readonly boxes: Accessor<readonly AreaBox[]>;
}

/** The pictures of the main screen as memos of the snapshot, the tick and the language (UI-41). */
function createScreenViews(props: MainScreenProps): ScreenViews {
  const settings = createMemo(() => props.snapshot().context.settings);
  const origin = createMemo(() => waveformAreaOf(props.snapshot().context));
  const monitor = createMemo(() => monitorViewOf(props.snapshot().context));
  const nibp = createMemo(
    (): NibpWindowView => nibpViewOf(props.snapshot().context, props.tick()),
    undefined,
    { equals: samePicture },
  );
  const windowAlarms = createMemo(
    (): WindowAlarms => windowAlarmsFor(props.snapshot(), props.tick()),
    undefined,
    { equals: samePicture },
  );
  const slot = createMemo(
    (): IconSlotModel => iconSlotFor(props.snapshot(), props.tick()),
    undefined,
    { equals: samePicture },
  );
  // A window whose picture did not change is the same object as before, so `<For>` draws only the changed windows again.
  const windows = createMemo((previous: readonly WindowView[] | undefined): readonly WindowView[] =>
    reuseUnchanged(
      previous,
      windowsOf(
        settings(),
        props.i18n,
        monitor(),
        nibp(),
        windowAlarms(),
        props.snapshot().context.apneaAlarmOn,
      ),
      samePicture,
    ),
  );
  const fields = createMemo((): readonly FieldView[] =>
    fieldsOf(settings(), origin().area, props.i18n, monitor()),
  );
  const boxes = createMemo(
    (): readonly AreaBox[] => alarmAreaOf(props.snapshot(), props.tick()),
    undefined,
    { equals: samePicture },
  );
  return { settings, origin, slot, windows, fields, boxes };
}

/**
 * The normal screen (B8-SCR-006 to B8-SCR-048): the alarm area, the information area, the labels
 * and markers of the four waveform fields with their sweeps, and the parameter windows of the
 * factory page with the values and texts of the monitoring channels and of the NIBP (04), in the one dark palette (B8-SCR-093), the main menu bar (B8-SCR-049 to B8-SCR-067)
 * and, while a menu is open, the menu panel over the left of the waveform area and the lower slots
 * 1 and 2 (B8-SCR-052). It renders machine selectors (UI-41); the picture of a monitor that has
 * measured nothing yet.
 */
export const MainScreen: Component<MainScreenProps> = (props) => {
  const { settings, origin, slot, windows, fields, boxes } = createScreenViews(props);
  const panelOpen = (): boolean => props.snapshot().context.panel !== undefined;
  const focus = (): string | undefined => props.snapshot().context.focus;
  return (
    <>
      <svg
        class={styles["layer"]}
        width={SCREEN_SURFACE.width}
        height={SCREEN_SURFACE.height}
        viewBox={`0 0 ${String(SCREEN_SURFACE.width)} ${String(SCREEN_SURFACE.height)}`}
        data-testid="main-screen"
      >
        <AlarmArea boxes={boxes()} slot={slot()} i18n={props.i18n} />
        <InformationArea
          patientLines={patientLinesOf(settings().general.profileName)}
          clockMs={props.tick()}
          localTimeMs={props.snapshot().context.localTime(props.tick())}
          focusedBox={focusedBoxOf(focus())}
        />
        <WaveformLabels fields={fields()} />
        <SeparatorGrid panelOpen={panelOpen()} />
        <For each={windows()}>
          {(view) => (
            <ParameterWindow
              view={view}
              focused={focus() === windowTargetId(view.id)}
              i18n={props.i18n}
            />
          )}
        </For>
        <MenuLayer snapshot={props.snapshot} tick={props.tick} i18n={props.i18n} />
      </svg>
      <WaveformSweeps
        fields={fields()}
        originMs={origin().originMs}
        clock={props.clock}
        patient={() => props.snapshot().context.patient}
        {...(props.scheduler === undefined ? {} : { scheduler: props.scheduler })}
      />
      <TwelveLeadLayer
        snapshot={props.snapshot}
        sources={props.twelveLead}
        clock={props.clock}
        {...(props.scheduler === undefined ? {} : { scheduler: props.scheduler })}
        i18n={props.i18n}
      />
    </>
  );
};
