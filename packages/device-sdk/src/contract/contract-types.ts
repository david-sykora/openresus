import type { TranslationKey, Translator } from "@openresus/i18n";
import type { Clock, Rng } from "@openresus/kernel";
import type {
  DeviceAction,
  DeviceActionType,
  DeviceCommand,
  DeviceId,
  DeviceInstanceId,
  EcgLeadSet,
  ElectrodeId,
  EventLogEntry,
  PatientSnapshot,
  ReportId,
  SetupProfileId,
  Vitals,
} from "@openresus/protocol";

import type { AudioService } from "../audio/audio-types.js";
import type { StageSize } from "../stage/stage-transform.js";
import type { TwelveLeadRecord } from "../twelve-lead/twelve-lead-types.js";
import type {
  DerivedSetupValue,
  SetupFieldDescriptor,
  SetupLabelLookups,
} from "./setup-descriptors.js";
import type { Accessor, Component } from "solid-js";
import type { ZodType } from "zod";

/** Read-only reactive value: Solid's `Accessor`. Calling it reads (and tracks) the current value. */
export type ReadonlySignal<TValue> = Accessor<TValue>;

/** The kind of a device model; decides where the control panel groups it. */
export type DeviceKind = "monitor" | "pump" | "ventilator";

/** A patient parameter a device can display: one key of the protocol's `Vitals`. */
export type PatientParameterKey = keyof Vitals;

/** Static description of a device model. */
export interface DeviceManifest {
  /** Device model ID as the protocol knows it (for example `monitor-l15`). */
  readonly id: DeviceId;
  /** Kind of device. */
  readonly kind: DeviceKind;
  /** Translation key of the display name. */
  readonly titleKey: TranslationKey;
  /**
   * Size of the fixed stage the device scene is drawn on, in stage px: the stage of a device with
   * art, the landscape stage of a device with a `portraitStage`.
   */
  readonly stage: StageSize;
  /**
   * The portrait stage of a device without art (ADR 0029). The host uses it while the window is
   * taller than it is wide; a device without it renders `stage` at every size.
   */
  readonly portraitStage?: StageSize;
  /** The patient parameters the device displays. */
  readonly parameters: readonly PatientParameterKey[];
  /** The action types the device may send; the server rejects all others. */
  readonly actions: readonly DeviceActionType[];
}

/** A lead of the monitor and the electrodes it is measured between. */
export interface EcgLeadElectrodes {
  /** Name of the lead as the model shows it (for example `II`). */
  readonly lead: string;
  /** The electrodes the lead is made from; the reference electrode is not listed. */
  readonly electrodes: readonly ElectrodeId[];
}

/**
 * The ECG leads a monitor model offers. The control panel's ECG dialog explains with it which
 * leads an electrode takes part in.
 */
export interface EcgLeadsDescription {
  /** The names of the leads the model offers for each lead set (cable) of the server, in menu order. */
  readonly offeredLeads: Readonly<Record<EcgLeadSet, readonly string[]>>;
  /** The electrodes of each lead the model offers. */
  readonly electrodesOfLeads: readonly EcgLeadElectrodes[];
}

/**
 * Called with every command the server sends to the device, after it was validated against the
 * command schema of the device's model.
 *
 * @typeParam TCommand - The command type of the device's model.
 */
export type DeviceCommandListener<TCommand = DeviceCommand> = (command: TCommand) => void;

/** Stops a subscription to the device commands. Safe to call more than once. */
export type DeviceCommandUnsubscribe = () => void;

/**
 * The commands the server sends to a device of one model: a condition of the device, the
 * next-decision override or a setup profile to apply.
 *
 * @typeParam TCommand - The command type of the device's model.
 */
export interface DeviceCommands<TCommand = DeviceCommand> {
  /**
   * Registers a listener for the device commands.
   *
   * The host gives the first subscriber the commands that arrived before it subscribed
   * (the conditions the server sends right after the join), then every later command.
   *
   * @param listener - Called synchronously with each validated command.
   * @returns A function that removes the listener.
   */
  readonly subscribe: (listener: DeviceCommandListener<TCommand>) => DeviceCommandUnsubscribe;
}

/**
 * Everything the host gives a device when it creates an instance.
 *
 * @typeParam TSetup - The device's setup profile type.
 * @typeParam TCommand - The command type of the device's model.
 */
export interface DeviceContext<TSetup, TCommand = DeviceCommand> {
  /** Injected time source; devices never use real timers. */
  readonly clock: Clock;
  /** Injected, seeded random source. */
  readonly rng: Rng;
  /** Tone and sample playback. */
  readonly audio: AudioService;
  /** Translator of the session language. */
  readonly i18n: Translator;
  /** The active setup profile, already validated against the device's schema. */
  readonly setup: TSetup;
  /**
   * Id of {@link setup}. The host starts the device with `factory`, or with the
   * development query parameter `profile`. Later `applySetupProfile` commands
   * carry their own id.
   */
  readonly setupProfileId: SetupProfileId;
  /**
   * The identity the server gave this device at the join (the session client's
   * `deviceInstanceId`). A device that creates 12-lead records puts it in their
   * `deviceInstanceId` (TL-01).
   */
  readonly deviceInstanceId: DeviceInstanceId;
  /** The latest validated patient snapshot, or `undefined` before the first one arrives. */
  readonly patient: ReadonlySignal<PatientSnapshot | undefined>;
  /** Sends an action to the server; the action type must be in the manifest. */
  readonly sendAction: (action: DeviceAction) => void;
  /** Adds an entry to the session event log. */
  readonly logEvent: (entry: EventLogEntry) => void;
  /** Reports the device status to the server (mirrored to the instructor); validated with the status schema. */
  readonly reportStatus: (status: unknown) => void;
  /** The commands of the server to this model: conditions, the decision override and setup profiles. */
  readonly commands: DeviceCommands<TCommand>;
}

/**
 * A device's request to the host to open the 12-lead view for a record (TL-12). A request with a
 * new `seq` asks again for the same record.
 */
export interface TwelveLeadOpenRequest {
  /** The record to show. */
  readonly recordId: ReportId;
  /** Counts the requests of the device; a new value makes a new request. */
  readonly seq: number;
}

/**
 * What a device publishes for the shared 12-lead view: its records in the order they
 * were acquired and its latest request to open one. The records live in the memory of the device
 * page only (TL-02).
 */
export interface TwelveLeadPublication {
  /** The records of the device instance, oldest first. */
  readonly records: ReadonlySignal<readonly TwelveLeadRecord[]>;
  /** The latest request to open a record; `undefined` before the first one. */
  readonly openRequest: ReadonlySignal<TwelveLeadOpenRequest | undefined>;
}

/**
 * A running device.
 *
 * @typeParam TStatus - The device's status type.
 */
export interface DeviceInstance<TStatus> {
  /** Solid root component, rendered inside the `FixedStage`. */
  readonly View: Component;
  /** The current device status. */
  readonly status: ReadonlySignal<TStatus>;
  /** The 12-lead records of the device and its open requests; absent for a device without a 12-lead. */
  readonly twelveLead?: TwelveLeadPublication;
  /** Stops timers and subscriptions of the instance. */
  readonly dispose: () => void;
}

/**
 * What a device package exports: a manifest, setup profiles with their schema,
 * the status schema and the factory that creates an instance.
 *
 * `TSetup` and `TCommand` appear in both a schema (output) and the `createDevice` parameter,
 * so a `DeviceDefinition<TSetup, TStatus, TCommand>` is not assignable to
 * {@link AnyDeviceDefinition}. `defineDevice` converts it safely.
 *
 * @typeParam TSetup - The device's setup profile type.
 * @typeParam TStatus - The device's status type.
 * @typeParam TCommand - The command type of the device's model.
 */
export interface DeviceDefinition<TSetup, TStatus, TCommand = DeviceCommand> {
  readonly manifest: DeviceManifest;
  /** Schema of one setup profile. */
  readonly setupProfileSchema: ZodType<TSetup>;
  /** Named setup profiles; always contains `factory`. */
  readonly setupProfiles: Readonly<Record<string, TSetup>>;
  /** Schema of the status the device reports. */
  readonly statusSchema: ZodType<TStatus>;
  /** Schema of the commands the server sends to the device: the entry of the model in the protocol's registry. */
  readonly commandSchema: ZodType<TCommand>;
  /**
   * One descriptor per leaf of {@link setupProfileSchema}, for a generated settings form.
   * The form reads choice lists from the schema; they are not stored here.
   */
  readonly setupFields: readonly SetupFieldDescriptor<TSetup>[];
  /**
   * Values the settings form computes from the profile. Shortcuts on these values
   * are a convenience of the form, not device behaviour.
   */
  readonly derivedSetupValues: readonly DerivedSetupValue<TSetup>[];
  /**
   * Label lookups for the settings form: option, group and derived-result texts. Absent for a
   * device without a settings form; the form then shows raw values.
   */
  readonly setupLabels?: SetupLabelLookups;
  /**
   * The ECG leads the model offers per lead set, and the electrodes of each lead. Absent for a
   * model without an ECG lead choice; the control panel then explains no leads.
   */
  readonly ecgLeads?: EcgLeadsDescription;
  /**
   * The label of each battery slot of the model's conditions view, by slot key (the keys of the
   * model's entry of the protocol's conditions view registry). Absent for a model without battery
   * slots; the control panel then shows the slot key.
   */
  readonly batterySlotLabelKeys?: Readonly<Record<string, TranslationKey>>;
  /**
   * The key of the hint under the profile select of the control panel: which settings apply at
   * once and which at the next power-on (FD-04). The control panel shows it; absent
   * for a device without a settings form.
   */
  readonly profileHintKey?: TranslationKey;
  /** Creates a device instance from what the host provides and returns the running device. */
  readonly createDevice: (context: DeviceContext<TSetup, TCommand>) => DeviceInstance<TStatus>;
}

/**
 * A device definition of any setup and status type, for registries. Create it
 * with `defineDevice`, which checks the setup profile with the device's schema
 * before it reaches the typed `createDevice`.
 */
export type AnyDeviceDefinition = DeviceDefinition<unknown, unknown, unknown>;
