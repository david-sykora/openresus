import type { SessionDevice } from "@openresus/protocol";

import { useTranslator } from "../../i18n/translator-context.js";
import { useServices } from "../../services/services-context.js";
import { useControlledDevice } from "../device/controlled-device.js";
import { captureState, connectedRows, pacingRows } from "../patient/pacing/pacing-readout.js";
import { modelNamer } from "../preparation/default-monitor-model.js";
import { deviceListNames } from "./device-title.js";
import { pacingIndicator } from "./pacing-indicator-model.js";

import type { InstructorSessionClient } from "../client/instructor-session-client.js";
import type { PacingIndicatorView } from "./pacing-indicator-model.js";
import type { Accessor } from "solid-js";

/** The devices with the controlled one first; the order of the others stays (PV-05). */
function controlledFirst(
  devices: readonly SessionDevice[],
  controlledId: string | undefined,
): readonly SessionDevice[] {
  return [
    ...devices.filter((device) => device.deviceInstanceId === controlledId),
    ...devices.filter((device) => device.deviceInstanceId !== controlledId),
  ];
}

/**
 * The texts of the header's pacing chip while a connected device paces and the panel is joined;
 * `undefined` otherwise, and then the header has no chip (PS-03). The controlled device leads the
 * chip while it paces, the others are counted after it (PV-05).
 *
 * @param client - The instructor client.
 * @param enabled - The panel is joined.
 */
export function usePacingIndicator(
  client: Accessor<InstructorSessionClient>,
  enabled: Accessor<boolean>,
): Accessor<PacingIndicatorView | undefined> {
  const translator = useTranslator();
  const { t } = translator;
  const services = useServices();
  const controlled = useControlledDevice();
  return () => {
    if (!enabled()) {
      return undefined;
    }
    const devices = controlledFirst(
      client().sessionState()?.devices ?? [],
      controlled.controlled()?.deviceInstanceId,
    );
    const names = deviceListNames(devices, modelNamer(translator, services.devices));
    const rows = connectedRows(pacingRows(devices, client().statuses(), names));
    return pacingIndicator(rows, captureState(client().snapshot()?.flags), t);
  };
}
