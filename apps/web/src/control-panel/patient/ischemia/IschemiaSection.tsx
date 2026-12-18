import { createMemo, untrack } from "solid-js";

import type { Clock } from "@openresus/kernel";
import type { EcgPathologyValue, PatientSnapshot } from "@openresus/protocol";

import { useTranslator } from "../../../i18n/translator-context.js";
import { AdvancedSection } from "../AdvancedSection.js";
import { pathologyHidden } from "./ischemia-model.js";
import { IschemiaControls } from "./IschemiaControls.js";
import { createIschemiaSt } from "./use-ischemia-st.js";

import type { Component } from "solid-js";

/** Props of {@link IschemiaSection} (IC-02..IC-07). */
export interface IschemiaSectionProps {
  /** The snapshot of the patient; `undefined` before the first one. */
  readonly snapshot: PatientSnapshot | undefined;
  /** The panel is joined. */
  readonly enabled: boolean;
  /** A `setEcgPathology` is in flight. */
  readonly busy: boolean;
  /** The injected clock of the session, for the coalescing of the ST value. */
  readonly clock: Clock;
  /** Sends `setEcgPathology`; resolves to whether the session accepted it. */
  readonly onSet: (value: EcgPathologyValue) => Promise<boolean>;
}

/**
 * "Myocardial ischemia" inside "Advanced" of the rhythm column (MX-32): the preset, the ST value
 * and the stage of the ECG pathology of the patient and a hint while the current rhythm does not
 * show it (IC-02..IC-07). It has no card and no collapsible header of its own.
 */
export const IschemiaSection: Component<IschemiaSectionProps> = (props) => {
  const { t } = useTranslator();
  const pathology = createMemo(() => props.snapshot?.ecgPathology);
  const st = createIschemiaSt({
    clock: untrack(() => props.clock),
    pathology,
    send: (value) => props.onSet(value),
  });
  const hidden = (): boolean => {
    const snapshot = props.snapshot;
    return snapshot !== undefined && pathologyHidden(snapshot.ecgPathology, snapshot.rhythm);
  };
  return (
    <AdvancedSection title={t("controlPanel.patient.ischemia.title")}>
      <IschemiaControls
        pathology={pathology()}
        hidden={hidden()}
        disabled={!props.enabled || pathology() === undefined}
        busy={props.busy}
        st={st}
        onSet={(value) => {
          void props.onSet(value);
        }}
      />
    </AdvancedSection>
  );
};
