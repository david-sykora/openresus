import { render } from "@solidjs/testing-library";

import { catalogues, createTranslator } from "@openresus/i18n";
import { monitorC3FactoryProfile } from "@openresus/protocol";
import type { MonitorC3SetupProfile } from "@openresus/protocol";

import { createTestHost } from "./host.test-support.js";
import { MonitorC3View } from "./MonitorC3View.js";
import { createMonitorC3Runtime } from "./runtime.js";

import type { TestHost } from "./host.test-support.js";
import type { MachineEvent } from "./machine/index.js";
import type { MonitorC3Runtime } from "./runtime.js";

/** A running device rendered into the document. */
export interface RenderedDevice {
  readonly view: ReturnType<typeof render>;
  readonly host: TestHost;
  readonly runtime: MonitorC3Runtime;
  /** Every event the view sent to the machine, in order. */
  readonly sent: MachineEvent[];
}

/**
 * Starts a device on a fake clock and renders its view.
 *
 * @param locale - The language of the session.
 * @param setup - The setup profile the device starts with.
 * @returns The view, the host and the runtime.
 */
export function renderDevice(
  locale = "en",
  setup: MonitorC3SetupProfile = monitorC3FactoryProfile,
): RenderedDevice {
  const host = createTestHost(setup);
  const i18n = createTranslator({ locale, catalogues });
  const runtime = createMonitorC3Runtime({ ...host.context, i18n });
  const sent: MachineEvent[] = [];
  const viewRuntime = {
    snapshot: runtime.snapshot,
    tick: runtime.tick,
    signalHistory: runtime.signalHistory,
    historyCoveredFromMs: runtime.historyCoveredFromMs,
    ecg12Window: runtime.ecg12Window,
    send: (event: MachineEvent): void => {
      sent.push(event);
      runtime.send(event);
    },
  };
  const view = render(() => (
    <MonitorC3View runtime={viewRuntime} i18n={i18n} clock={host.context.clock} />
  ));
  return { view, host, runtime, sent };
}
