import { untrack } from "solid-js";

import type { PresetSummary, RhythmSummary } from "@openresus/protocol";

import { useTranslator } from "../../i18n/translator-context.js";
import { useServices } from "../../services/services-context.js";
import { NoteDraftMemoryContext, createNoteDraftMemory } from "../checklist/note-drafts.js";
import { ControlledDeviceContext, createControlledDevice } from "../device/controlled-device.js";
import { MonitorPanelContext, createMonitorPanelState } from "../device/monitor-panel-state.js";
import { LastCableContext, createLastCable } from "../device/sensors/last-cable.js";
import { DeviceTabStateContext, createDeviceState } from "../device/shared-device-tab-state.js";
import { DeskDraftsContext, createDeskDrafts } from "../patient/desk-drafts.js";
import { discardNotice } from "../patient/draft-notice.js";
import { DraftMemoryContext, createDraftMemory } from "../settings/draft-memory.js";
import { NavigationGuardContext, createNavigationGuard } from "./navigation-guard.js";
import { RunFrame } from "./RunFrame.js";
import { ToastsContext, createToasts } from "./toast-store.js";

import type { InstructorSessionClient } from "../client/instructor-session-client.js";
import type { Component } from "solid-js";

/** Props of the run screen. */
export interface RunScreenProps {
  readonly client: InstructorSessionClient;
  readonly rhythms: readonly RhythmSummary[];
  readonly presets: readonly PresetSummary[];
}

/**
 * The run screen at `/control/:sessionId`: the contexts that views with unsaved work use
 * (the navigation guard and the drafts), the controlled device (PV-05), the last cable of the ECG
 * this tab saw (MX-63), the mode and the unsent changes of the mixing desk (MX-53..MX-57), the
 * toasts (MX-60), the panel "Monitor" and the state of the monitors that it shares with the
 * settings editor (MX-74, MX-77) around the grid of the screen.
 */
export const RunScreen: Component<RunScreenProps> = (props) => {
  const services = useServices();
  const { t } = useTranslator();
  const toasts = createToasts();
  const deskDrafts = createDeskDrafts({
    client: untrack(() => props.client),
    store: services.localStore,
    onDiscarded: (reason) => {
      toasts.show(discardNotice(t, reason), "neutral");
    },
  });
  const guard = createNavigationGuard();
  const drafts = createDraftMemory();
  const noteDrafts = createNoteDraftMemory();
  const controlled = createControlledDevice(
    untrack(() => props.client),
    services.localStore,
  );
  const lastCable = createLastCable(untrack(() => props.client));
  const monitorPanel = createMonitorPanelState();
  // The panel "Monitor" and the settings editor share one state of the monitors (MX-77).
  const deviceState = createDeviceState(
    untrack(() => props.client),
    controlled,
    monitorPanel.wanted,
  );
  return (
    <NavigationGuardContext.Provider value={guard}>
      <DraftMemoryContext.Provider value={drafts}>
        <NoteDraftMemoryContext.Provider value={noteDrafts}>
          <ControlledDeviceContext.Provider value={controlled}>
            <LastCableContext.Provider value={lastCable}>
              <ToastsContext.Provider value={toasts}>
                <DeskDraftsContext.Provider value={deskDrafts}>
                  <MonitorPanelContext.Provider value={monitorPanel}>
                    <DeviceTabStateContext.Provider value={deviceState}>
                      <RunFrame
                        client={props.client}
                        rhythms={props.rhythms}
                        presets={props.presets}
                      />
                    </DeviceTabStateContext.Provider>
                  </MonitorPanelContext.Provider>
                </DeskDraftsContext.Provider>
              </ToastsContext.Provider>
            </LastCableContext.Provider>
          </ControlledDeviceContext.Provider>
        </NoteDraftMemoryContext.Provider>
      </DraftMemoryContext.Provider>
    </NavigationGuardContext.Provider>
  );
};
