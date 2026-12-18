import { batch, createSignal, untrack } from "solid-js";

import type {
  Attachments,
  DeviceInstanceId,
  EcgLeads,
  NibpFailureKind,
  SessionDevice,
  SwitchAttachment,
} from "@openresus/protocol";

import { sessionCapabilities } from "../../shell/session-capabilities.js";
import { useControlledDevice } from "../controlled-device.js";
import {
  sendEcgLeads,
  sendFailNibpNow,
  sendNextNibpFailure,
  sendSwitchAttachment,
  sendTherapyCable,
} from "../device-commands.js";
import { ecgLeadsValue } from "../ecg-leads.js";
import { FIRST_CABLE, useLastCable } from "./last-cable.js";

import type { InstructorSessionClient } from "../../client/instructor-session-client.js";
import type { DeviceCommandHandlers } from "../device-commands.js";
import type { Accessor } from "solid-js";

/** The dialogs of the advanced settings that the sliders icons open (MX-64, MX-65, MX-66). */
export type SensorDialogName = "ecg" | "nibp" | "pads";

/** What the controls of the sensors read from their owner; the fields are read when they are used. */
export interface SensorControlsSource {
  readonly client: InstructorSessionClient;
  /** The panel is joined. */
  readonly enabled: boolean;
  /** Called when the session refused a command of a sensor. */
  readonly onVitalRefusal: () => void;
}

/** The state and the commands of the sensor switches, the pads card and their dialogs (MX-61..MX-68). */
export interface SensorControls {
  readonly client: InstructorSessionClient;
  /** What is attached to the patient now. */
  readonly attachments: Accessor<Attachments | undefined>;
  /** The controlled monitor (PV-05); `undefined` while the session has none. */
  readonly device: Accessor<SessionDevice | undefined>;
  /** Every switch, the pads card and the sliders icons are disabled: no controlled monitor, or not joined (MX-68). */
  readonly disabled: Accessor<boolean>;
  /** The pads card stands in the desk: some monitor of the session can shock or pace (NT-04). */
  readonly padsShown: Accessor<boolean>;
  /** A command of a sensor is in flight. */
  readonly busy: Accessor<boolean>;
  readonly dialog: Accessor<SensorDialogName | undefined>;
  /** The cable and electrodes the ECG dialog starts from when it opens (MX-63, MX-64). */
  readonly ecgSeed: Accessor<EcgLeads>;
  /** Opens a dialog, with the form seeded from what is attached now; nothing opens while the controls are disabled (MX-68). */
  readonly open: (name: SensorDialogName) => void;
  /** The ECG switch was turned on: opens the ECG dialog with the last cable of this tab, else three leads. */
  readonly openEcgOn: () => void;
  readonly close: () => void;
  /** Sends `setAttachment` of a probe or the pads; resolves to whether the session accepted it. */
  readonly setAttachment: (attachment: SwitchAttachment, value: boolean) => Promise<boolean>;
  /** Sends `setAttachment` of the ECG leads; "None" is `{ set: "none", off: [] }` (MX-63). */
  readonly setEcgLeads: (value: EcgLeads) => Promise<boolean>;
  /** Sends `setTherapyCable` for the controlled monitor (MX-66). */
  readonly setTherapyCable: (connected: boolean) => void;
  /** Sends `setNextNibpFailure` for the controlled monitor; `null` clears it (MX-65). */
  readonly armNibp: (kind: NibpFailureKind | null) => Promise<boolean>;
  /** Sends `failNibpNow` for the controlled monitor (MX-65). */
  readonly failNibp: (kind: NibpFailureKind) => Promise<boolean>;
}

/** The value of "None": no cable, so no electrode is off. */
const NO_CABLE: EcgLeads = ecgLeadsValue("none", []);

/** The commands of the controls: each is refused while the controls are disabled (MX-68). */
type SensorSends = Pick<
  SensorControls,
  "setAttachment" | "setEcgLeads" | "setTherapyCable" | "armNibp" | "failNibp"
>;

/** What the commands need: the client, the controlled instance, the busy flag and whether anything may be sent. */
interface SendContext {
  readonly client: InstructorSessionClient;
  readonly instance: () => DeviceInstanceId | undefined;
  readonly disabled: () => boolean;
  readonly handlers: () => DeviceCommandHandlers;
}

function createSends(context: SendContext): SensorSends {
  const { client } = context;
  const refused = (): Promise<boolean> => Promise.resolve(false);
  return {
    setAttachment: (attachment, value) =>
      context.disabled()
        ? refused()
        : sendSwitchAttachment(client, attachment, value, context.handlers()),
    setEcgLeads: (value) =>
      context.disabled() ? refused() : sendEcgLeads(client, value, context.handlers()),
    setTherapyCable: (connected): void => {
      const id = context.instance();
      if (id !== undefined && !context.disabled()) {
        sendTherapyCable(client, id, connected, context.handlers());
      }
    },
    armNibp: (kind): Promise<boolean> => {
      const id = context.instance();
      return id === undefined || context.disabled()
        ? refused()
        : sendNextNibpFailure(client, id, kind, context.handlers());
    },
    failNibp: (kind): Promise<boolean> => {
      const id = context.instance();
      return id === undefined || context.disabled()
        ? refused()
        : sendFailNibpNow(client, id, kind, context.handlers());
    },
  };
}

/**
 * The state and the commands of the sensors of the desk. The sensors belong to the patient, the
 * dialogs to the controlled monitor (its lead table, its NIBP and its therapy cable); with no
 * controlled monitor or a panel that is not joined nothing can be changed and no dialog opens (MX-68).
 *
 * @param source - The client, whether the panel is joined and the refusal callback.
 */
export function createSensorControls(source: SensorControlsSource): SensorControls {
  const client = untrack(() => source.client);
  const controlled = useControlledDevice();
  const lastCable = useLastCable(client);
  const [busy, setBusy] = createSignal(false);
  const [dialog, setDialog] = createSignal<SensorDialogName | undefined>();
  const [ecgSeed, setEcgSeed] = createSignal<EcgLeads>(NO_CABLE);
  const attachments = (): Attachments | undefined => client.snapshot()?.attachments;
  const disabled = (): boolean => !source.enabled || controlled.controlled() === undefined;
  const show = (name: SensorDialogName, seed: EcgLeads): void => {
    if (disabled()) {
      return;
    }
    batch(() => {
      setEcgSeed(seed);
      setDialog(name);
    });
  };
  return {
    client,
    attachments,
    device: controlled.controlled,
    disabled,
    padsShown: (): boolean => {
      const capabilities = sessionCapabilities(client.sessionState());
      return capabilities.shock || capabilities.pacing;
    },
    busy,
    dialog,
    ecgSeed,
    open: (name): void => {
      show(name, attachments()?.ecgLeads ?? NO_CABLE);
    },
    openEcgOn: (): void => {
      show("ecg", ecgLeadsValue(lastCable.cable() ?? FIRST_CABLE, []));
    },
    close: (): void => {
      setDialog(undefined);
    },
    ...createSends({
      client,
      instance: () => controlled.controlled()?.deviceInstanceId,
      disabled,
      handlers: () => ({ setBusy, onRefusal: source.onVitalRefusal }),
    }),
  };
}
