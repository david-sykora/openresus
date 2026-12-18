import { createEffect, createSignal } from "solid-js";

import type { DeviceId, SessionDevice, SessionId, SetupProfileSummary } from "@openresus/protocol";

import { createDeviceSheet } from "./use-device-sheet.js";
import { createModelProfiles } from "./use-model-profiles.js";
import { createPendingDevices } from "./use-pending-devices.js";

import type { AppServices } from "../../services/app-services.js";
import type { InstructorSessionClient } from "../client/instructor-session-client.js";
import type { ControlledDevice } from "./controlled-device.js";
import type { DeviceCommandHandlers } from "./device-commands.js";
import type { DeviceSheet } from "./use-device-sheet.js";
import type { ModelProfiles } from "./use-model-profiles.js";
import type { PendingDevices } from "./use-pending-devices.js";
import type { Accessor } from "solid-js";

/** Inputs for the device-tab local state. */
export interface DeviceTabStateInput {
  readonly client: InstructorSessionClient;
  readonly services: AppServices;
  /** The controlled device of the run screen (PV-05). */
  readonly controlled: ControlledDevice;
  /** The session time now, which dates and ages the pending slots. */
  readonly nowMs: Accessor<number>;
  readonly refusedMessage: string;
  /**
   * Whether the panel "Monitor" has been opened; the profile lists load only then. Always when absent.
   */
  readonly wanted?: Accessor<boolean>;
}

/** Local state and helpers of the panel "Monitor". */
export interface DeviceTabState {
  readonly busy: Accessor<boolean>;
  readonly refusal: Accessor<string>;
  /** The settings editor replaces the tab body (ST-01). */
  readonly editing: Accessor<boolean>;
  /** The setup profiles of the controlled model, once loaded. */
  readonly profiles: Accessor<readonly SetupProfileSummary[] | undefined>;
  /** The setup profiles of every monitor model (PV-04, PV-06). */
  readonly modelProfiles: ModelProfiles;
  readonly devices: Accessor<readonly SessionDevice[]>;
  /** The controlled device; `undefined` is the placeholder of the monitor model (PV-05). */
  readonly selected: Accessor<SessionDevice | undefined>;
  readonly code: Accessor<string>;
  readonly handlers: () => DeviceCommandHandlers;
  readonly pending: PendingDevices;
  readonly sheet: DeviceSheet;
  readonly setRefusal: (text: string) => void;
  /** "Control": makes a device the controlled one. */
  readonly selectDevice: (deviceInstanceId: string) => void;
  readonly openEditor: () => void;
  readonly closeEditor: () => void;
  /** Loads the setup profile lists again after the editor changed them. */
  readonly refreshProfiles: () => Promise<void>;
  /** Counts the loads of the profile lists, so values derived from them are read again. */
  readonly profilesRevision: Accessor<number>;
}

/** Whether the settings editor is open; it belongs to the device instance it was opened for. */
interface EditorSwitch {
  readonly editing: Accessor<boolean>;
  readonly open: () => void;
  readonly close: () => void;
}

/**
 * The editor edits one device instance for its whole life: it closes when another instance is
 * controlled or the edited one leaves, so it can never save or apply to a different device (ST-06).
 */
function createEditorSwitch(selected: Accessor<SessionDevice | undefined>): EditorSwitch {
  const [openFor, setOpenFor] = createSignal<string | undefined>();
  const selectedId = (): string | undefined => selected()?.deviceInstanceId;
  createEffect(() => {
    if (selectedId() !== openFor()) {
      setOpenFor(undefined);
    }
  });
  return {
    editing: (): boolean => {
      const id = selectedId();
      return id !== undefined && id === openFor();
    },
    open: (): void => {
      setOpenFor(selectedId());
    },
    close: (): void => {
      setOpenFor(undefined);
    },
  };
}

/** The monitor models of the registry, whose profile lists the tab loads. */
function monitorModels(services: AppServices): readonly DeviceId[] {
  return services.devices
    .filter((definition) => definition.manifest.kind === "monitor")
    .map((definition) => definition.manifest.id);
}

/**
 * Signals and derived values for {@link DeviceTab}.
 *
 * @param input - Client, services and the controlled device.
 */
export function createDeviceTabState(input: DeviceTabStateInput): DeviceTabState {
  const { client, controlled } = input;
  const [busy, setBusy] = createSignal(false);
  const [refusal, setRefusal] = createSignal("");
  const [revision, setRevision] = createSignal(0);
  const sessionId = (): SessionId | undefined => client.session()?.sessionId;
  const wanted = input.wanted ?? ((): boolean => true);
  const modelProfiles = createModelProfiles(input.services, sessionId, () =>
    wanted() ? monitorModels(input.services) : [],
  );
  const shownModel = (): DeviceId | undefined => controlled.controlled()?.deviceId;
  const pending = createPendingDevices({
    store: input.services.sessionStore,
    sessionId,
    devices: controlled.devices,
    nowMs: input.nowMs,
  });
  const editor = createEditorSwitch(controlled.controlled);
  return {
    busy,
    refusal,
    editing: editor.editing,
    profiles: () => modelProfiles.of(shownModel()),
    modelProfiles,
    devices: controlled.devices,
    selected: controlled.controlled,
    code: () => client.session()?.sessionCode ?? "",
    handlers: (): DeviceCommandHandlers => ({
      setBusy,
      onRefusal: (): void => {
        setRefusal(input.refusedMessage);
      },
    }),
    pending,
    sheet: createDeviceSheet(pending),
    setRefusal,
    selectDevice: controlled.select,
    openEditor: editor.open,
    closeEditor: editor.close,
    refreshProfiles: async (): Promise<void> => {
      await modelProfiles.refresh();
      setRevision((count) => count + 1);
    },
    profilesRevision: revision,
  };
}
