import { createEffect, createSignal, untrack } from "solid-js";

import type { EcgLeadSet, EcgLeads, ElectrodeId } from "@openresus/protocol";

import { ecgLeadsValue } from "./ecg-leads.js";

import type { Accessor } from "solid-js";

/** Inputs of the form state of the ECG dialog. */
export interface EcgFormInput {
  readonly open: Accessor<boolean>;
  /** What the form starts from when the dialog opens: the cable now, or the cable a switch turned on preselects (MX-63, MX-64). */
  readonly seed: Accessor<EcgLeads>;
}

/** Cable, off electrodes and hinted electrode of the ECG dialog (EL-03..EL-09). */
export interface EcgForm {
  readonly set: Accessor<EcgLeadSet>;
  readonly off: Accessor<readonly ElectrodeId[]>;
  readonly hinted: Accessor<ElectrodeId | undefined>;
  /** The value "Apply" would send. */
  readonly value: Accessor<EcgLeads>;
  readonly chooseCable: (set: EcgLeadSet) => void;
  readonly toggle: (electrode: ElectrodeId) => void;
  readonly connectAll: () => void;
  readonly hint: (electrode: ElectrodeId) => void;
}

/**
 * Form state of the ECG dialog. It is seeded only when the dialog opens, so later snapshots change
 * nothing.
 *
 * @param input - Open flag and the value the form starts from.
 */
export function createEcgForm(input: EcgFormInput): EcgForm {
  const [set, setSet] = createSignal<EcgLeadSet>("none");
  const [off, setOff] = createSignal<readonly ElectrodeId[]>([]);
  const [hinted, setHinted] = createSignal<ElectrodeId | undefined>();
  createEffect(() => {
    if (!input.open()) {
      return;
    }
    const seed = untrack(() => input.seed());
    const form = ecgLeadsValue(seed.set, seed.off);
    setSet(form.set);
    setOff(form.off);
    setHinted(undefined);
  });
  return {
    set,
    off,
    hinted,
    value: (): EcgLeads => ecgLeadsValue(set(), off()),
    chooseCable: (next: EcgLeadSet): void => {
      setSet(next);
      setOff(ecgLeadsValue(next, off()).off);
    },
    toggle: (electrode: ElectrodeId): void => {
      const current = off();
      setOff(
        current.includes(electrode)
          ? current.filter((item) => item !== electrode)
          : [...current, electrode],
      );
    },
    connectAll: (): void => {
      setOff([]);
    },
    hint: setHinted,
  };
}
