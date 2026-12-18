import { assertEvent } from "xstate";

import {
  HR_FIRST_DELAY_MS,
  HR_UPDATE_MS,
  TRACE_START_MS,
  appendSegment,
  beatsInWindow,
  clampSizeIndex,
  toggledSource,
  weightedRate,
} from "../../monitoring/index.js";
import { base } from "../base-setup.js";
import { MENU_OPEN_DELAY_MS, SWITCHING_MESSAGE_MS } from "../constants.js";
import { signalOf } from "../monitoring-signals.js";

import type { Ch1Source, EcgContext } from "../../monitoring/index.js";
import type { MachineContext } from "../context.js";

/** The ecg part of the monitoring state with changes. */
function withEcg(context: MachineContext, change: Partial<EcgContext>): Partial<MachineContext> {
  return { monitoring: { ...context.monitoring, ecg: { ...context.monitoring.ecg, ...change } } };
}

/** The time from which a change of lead shows: the trace of the new lead starts 0.4 s later (L15-ECG-002). */
function leadChangeAt(context: MachineContext): number {
  return context.clock.now() + TRACE_START_MS;
}

/**
 * An action that switches channel 1 to a source and says so for 3 s; the trace of the new source
 * starts 0.4 s later (L15-ECG-002).
 *
 * @param source - The new source.
 * @param key - The message that says it.
 * @param applies - Whether the switch applies to the source that channel 1 shows now.
 * @returns The action.
 */
function channel1Switch(
  source: Ch1Source,
  key: "switchingToPaddles" | "switchingToLeadII",
  applies: (current: Ch1Source) => boolean,
): ReturnType<typeof base.enqueueActions> {
  return base.enqueueActions(({ context, enqueue }) => {
    if (!applies(context.settings.channel1)) {
      return;
    }
    enqueue.assign({
      settings: { ...context.settings, channel1: source },
      ...withEcg(context, {
        timeline: appendSegment(
          context.monitoring.ecg.timeline,
          {
            fromMs: leadChangeAt(context),
            source,
            sizeIndex: context.monitoring.ecg.sizeIndex,
          },
          context.clock.now(),
        ),
      }),
    });
    enqueue.raise({ type: "msg.add", key, durationMs: SWITCHING_MESSAGE_MS });
  });
}

/** Actions of the ecg region: LEAD, SIZE, the signal of channel 1 and the heart rate (L15-ECG-001 to L15-ECG-014). */
export const ecgActions = {
  /** L15-ECG-002: the first press of LEAD switches channel 1 at once, between `Paddles` and a lead. */
  toggleChannel1: base.assign(({ context }) => {
    const source = toggledSource(context.settings.channel1);
    return {
      settings: { ...context.settings, channel1: source },
      ...withEcg(context, {
        timeline: appendSegment(
          context.monitoring.ecg.timeline,
          { fromMs: leadChangeAt(context), source, sizeIndex: context.monitoring.ecg.sizeIndex },
          context.clock.now(),
        ),
      }),
    };
  }),

  /**
   * EC16, L15-AED-013: the AED protocol makes channel 1 `Paddles` when it shows a lead, with
   * `Switching Primary to Paddles` for 3 s; the trace of the pads starts 0.4 s later.
   */
  switchToPaddles: channel1Switch(
    "paddles",
    "switchingToPaddles",
    (current) => current !== "paddles",
  ),

  /**
   * EC17, L15-PAC-012: PACER with channel 1 on `Paddles` makes it `II` with `Switching Primary to
   * Lead II` for 3 s, because the pads cannot sense the ECG while pacing.
   */
  switchToLeadII: channel1Switch("II", "switchingToLeadII", (current) => current === "paddles"),

  /** L15-ECG-012: a lead of the `Lead` menu was selected; the combined entry also sets channels 2 and 3 and leaves the menu open (OQ-261). */
  selectLead: base.enqueueActions(({ context, event, enqueue }) => {
    assertEvent(event, "lead.select");
    const { entry } = event;
    const source = entry.kind === "combo" ? "II" : entry.source;
    const ecg = context.monitoring.ecg;
    const channels =
      entry.kind === "combo"
        ? { channel1: source, channel2: "none" as const, channel3: "co2" as const }
        : { channel1: source };
    enqueue.assign({
      settings: { ...context.settings, ...channels },
      ...withEcg(
        context,
        source === context.settings.channel1
          ? {}
          : {
              timeline: appendSegment(
                ecg.timeline,
                { fromMs: leadChangeAt(context), source, sizeIndex: ecg.sizeIndex },
                context.clock.now(),
              ),
            },
      ),
    });
  }),

  /** L15-ECG-003: the size changes from now on; what is drawn already keeps its size. */
  selectSize: base.assign(({ context, event }) => {
    assertEvent(event, "size.select");
    const ecg = context.monitoring.ecg;
    const sizeIndex = clampSizeIndex(event.index);
    if (sizeIndex === ecg.sizeIndex) {
      return {};
    }
    const source = context.settings.channel1;
    return withEcg(context, {
      sizeIndex,
      timeline: appendSegment(
        ecg.timeline,
        { fromMs: context.clock.now(), source, sizeIndex },
        context.clock.now(),
      ),
    });
  }),

  /** L15-ECG-008: the QRS volume of the HR area menu. */
  setQrsVolume: base.assign(({ context, event }) => {
    assertEvent(event, "ui.qrsVolume");
    return withEcg(context, { qrsVolume: Math.min(10, Math.max(0, Math.round(event.volume))) });
  }),

  /** L15-ECG-004 to L15-ECG-006: the ECG is lost. */
  markSourceLost: base.assign(({ context }) =>
    withEcg(context, { sourceLost: true, offLabels: signalOf(context).offLabels }),
  ),

  /** L15-ECG-004 to L15-ECG-006: the ECG is back. */
  clearSourceLost: base.assign(({ context }) =>
    withEcg(context, { sourceLost: false, offLabels: [] }),
  ),

  /** L15-ECG-004 to L15-ECG-006: the messages of a lost ECG. */
  addSignalMessages: base.enqueueActions(({ context, enqueue }) => {
    const { kind, offLabels } = signalOf(context);
    if (kind === "paddlesOff") {
      enqueue.raise({ type: "msg.add", key: "paddlesLeadsOff" });
    } else if (kind === "noLeads") {
      enqueue.raise({ type: "msg.add", key: "connectEcgLeads" });
    } else if (kind === "electrodesOff" && offLabels.length === 1) {
      enqueue.raise({ type: "msg.add", key: "leadOff", params: { label: offLabels.join("") } });
    } else if (kind === "electrodesOff") {
      enqueue.raise({ type: "msg.add", key: "ecgLeadsOff" });
    }
  }),

  /** L15-ECG-004 to L15-ECG-006: the ECG is back, so its messages go. */
  removeSignalMessages: base.enqueueActions(({ enqueue }) => {
    enqueue.raise({ type: "msg.remove", key: "paddlesLeadsOff" });
    enqueue.raise({ type: "msg.remove", key: "connectEcgLeads" });
    enqueue.raise({ type: "msg.remove", key: "leadOff" });
    enqueue.raise({ type: "msg.remove", key: "ecgLeadsOff" });
  }),

  /** L15-ECG-013: the HR source changed, so the average starts again. */
  resetHr: base.enqueueActions(({ context, enqueue }) => {
    enqueue.cancel("hrFirst");
    enqueue.cancel("hrUpdate");
    enqueue.assign(
      withEcg(context, {
        beats: [],
        firstBeatAtMs: undefined,
        hrReady: false,
        hrBpm: undefined,
        lastQrsAtMs: undefined,
      }),
    );
  }),

  /** L15-ECG-007, L15-ECG-008, L15-SCR-039: a QRS complex; the HR appears 3 s after the first one (OQ-177). */
  recordQrs: base.enqueueActions(({ context, event, enqueue }) => {
    assertEvent(event, "qrs.detected");
    const ecg = context.monitoring.ecg;
    const now = context.clock.now();
    enqueue.assign(
      withEcg(context, {
        beats: beatsInWindow([...ecg.beats, event.at], now),
        lastQrsAtMs: event.at,
        firstBeatAtMs: ecg.firstBeatAtMs ?? event.at,
      }),
    );
    if (ecg.firstBeatAtMs === undefined) {
      enqueue.raise({ type: "timer.hrFirst" }, { id: "hrFirst", delay: HR_FIRST_DELAY_MS });
    }
    if (ecg.qrsVolume > 0) {
      enqueue.emit({ type: "playTone", id: "tone-qrs" });
    }
  }),

  /** L15-SCR-039: computes the HR and schedules the next update 2 s later. */
  updateHr: base.enqueueActions(({ context, enqueue }) => {
    const now = context.clock.now();
    const beats = beatsInWindow(context.monitoring.ecg.beats, now);
    enqueue.assign(withEcg(context, { beats, hrReady: true, hrBpm: weightedRate(beats, now) }));
    enqueue.raise({ type: "timer.hrUpdate" }, { id: "hrUpdate", delay: HR_UPDATE_MS });
  }),

  /** L15-MAN-026, OQ-132: after a shock the HR shows dashes until the next HR update brings a value. */
  dashHr: base.assign(({ context }) => withEcg(context, { hrReady: false })),

  /** L15-ECG-002: LEAD with no menu: the menu opens about 0.1 s later. */
  raiseLeadMenuLater: base.raise(
    { type: "ui.open", id: "lead" },
    { id: "openLead", delay: MENU_OPEN_DELAY_MS },
  ),

  /** OQ-161: LEAD while pacing only opens the menu. */
  raiseLeadMenu: base.raise({ type: "ui.open", id: "lead" }),

  /** L15-ECG-003: SIZE with no menu opens the `Size` menu; the size does not change. */
  raiseSizeMenu: base.raise({ type: "ui.open", id: "size" }),
};
