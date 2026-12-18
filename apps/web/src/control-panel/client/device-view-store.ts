import { createSignal } from "solid-js";

import type {
  DeviceConditionsEnvelope,
  DeviceStatusEnvelope,
  PatientTrends,
  ScenarioProgress,
  ShockState,
} from "@openresus/protocol";

import type { Accessor } from "solid-js";

/** A server message that belongs to one device instance. */
interface InstanceMessage {
  readonly deviceInstanceId: string;
}

/**
 * What the control panel shows of the devices and the run of one session, as the server last sent
 * it: one status and one set of conditions per device instance, the trends, the shock state
 * and the scenario progress.
 */
export interface DeviceViewStore {
  /** The latest status of every device instance, in the order the instances first reported. */
  readonly statuses: Accessor<readonly DeviceStatusEnvelope[]>;
  /** The latest conditions of every device instance, in the order the instances first reported. */
  readonly conditions: Accessor<readonly DeviceConditionsEnvelope[]>;
  /** The trends of the patient; `undefined` until the server has sent them. */
  readonly trends: Accessor<PatientTrends | undefined>;
  /** The armed outcome of the next shock; `undefined` until the server has sent it (SO-04). */
  readonly shockState: Accessor<ShockState | undefined>;
  /** The whole view of the scenario; `undefined` until the server has sent it. */
  readonly scenarioProgress: Accessor<ScenarioProgress | undefined>;
  /** Keeps a status: it replaces the one of the same device instance, or is added. */
  offerStatus(status: DeviceStatusEnvelope): void;
  /** Keeps conditions: they replace the ones of the same device instance, or are added. */
  offerConditions(conditions: DeviceConditionsEnvelope): void;
  /** Replaces the trends. */
  replaceTrends(trends: PatientTrends): void;
  /** Replaces the shock state. */
  replaceShockState(state: ShockState): void;
  /** Replaces the scenario progress. */
  replaceScenarioProgress(progress: ScenarioProgress): void;
  /** Forgets the view: the session has no scenario (any more). */
  clearScenarioProgress(): void;
}

function replaceByInstance<TItem extends InstanceMessage>(
  items: readonly TItem[],
  item: TItem,
): readonly TItem[] {
  const index = items.findIndex((current) => current.deviceInstanceId === item.deviceInstanceId);
  if (index < 0) {
    return [...items, item];
  }
  return items.map((current, position) => (position === index ? item : current));
}

/** Creates an empty {@link DeviceViewStore}. */
export function createDeviceViewStore(): DeviceViewStore {
  const [statuses, setStatuses] = createSignal<readonly DeviceStatusEnvelope[]>([]);
  const [conditions, setConditions] = createSignal<readonly DeviceConditionsEnvelope[]>([]);
  const [trends, setTrends] = createSignal<PatientTrends | undefined>(undefined);
  const [shockState, setShockState] = createSignal<ShockState | undefined>(undefined);
  const [scenarioProgress, setScenarioProgress] = createSignal<ScenarioProgress | undefined>(
    undefined,
  );
  return {
    statuses,
    conditions,
    trends,
    shockState,
    scenarioProgress,
    offerStatus(status: DeviceStatusEnvelope): void {
      setStatuses((current) => replaceByInstance(current, status));
    },
    offerConditions(envelope: DeviceConditionsEnvelope): void {
      setConditions((current) => replaceByInstance(current, envelope));
    },
    replaceTrends(next: PatientTrends): void {
      setTrends(next);
    },
    replaceShockState(next: ShockState): void {
      setShockState(next);
    },
    replaceScenarioProgress(next: ScenarioProgress): void {
      setScenarioProgress(next);
    },
    clearScenarioProgress(): void {
      setScenarioProgress(undefined);
    },
  };
}
