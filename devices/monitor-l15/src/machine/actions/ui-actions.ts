import { assertEvent } from "xstate";

import { highlightedItem as definedHighlight } from "@openresus/device-sdk";

import {
  highlightedItem,
  moveHighlight,
  openMenu,
  sourceOfChannel,
  stepMenuWithSelections,
  cprSelectionOf,
} from "../../menus/index.js";
import { base } from "../base-setup.js";
import { eventOfSelection } from "../menu-events.js";
import { menuForArea, moveOutline } from "../outline.js";
import { transmitReportIn, transmitSiteIn } from "../transmission-context.js";

import type {
  AreaMenuContext,
  ListItem,
  ListMenu,
  LowerChannel,
  MenuOpenContext,
  OpenMenu,
} from "../../menus/index.js";
import type { CprSelection } from "../../metronome/index.js";
import type { MachineContext } from "../context.js";
import type { LeadSelectEvent, SizeSelectEvent } from "../events.js";

/** What the `Lead` and `Size` menus open with. */
function menuContextOf(context: MachineContext): MenuOpenContext {
  return {
    channel1: context.settings.channel1,
    cableSet: context.patient?.attachments.ecgLeads.set ?? "none",
    sizeIndex: context.monitoring.ecg.sizeIndex,
    cprSetting: context.metronome.setting,
    pacing: context.pacer.on,
  };
}

/** What the area menus open with (SC-072, SC-074, SC-075, SC-078, SC-079). */
function areaContextOf(context: MachineContext): AreaMenuContext {
  const { ecg, spo2, co2 } = context.monitoring;
  const channel: LowerChannel = context.outline === "channel3" ? "channel3" : "channel2";
  return {
    qrsVolume: ecg.qrsVolume,
    spo2: {
      parameter: spo2.parameter,
      volume: spo2.volume,
      sensitivity: spo2.sensitivity,
      averagingS: spo2.averagingS,
    },
    co2Scale: co2.scale,
    nibp: {
      interval: context.nibp.interval,
      initialPressureMmHg: context.nibp.initialPressureMmHg,
    },
    channel,
    channelSource: sourceOfChannel(context.settings, channel),
    transmit: {
      report: transmitReportIn(context.setup, context.transmission.report),
      site: transmitSiteIn(context.setup, context.transmission.site),
      sites: context.setup.transmission.sites,
      twelveLeadAvailable: context.twelveLead.twelveLeadCount > 0,
    },
  };
}

/** The event that selects what a list menu now highlights (L15-ECG-002, L15-ECG-003). */
function selectionOf(menu: ListMenu): LeadSelectEvent | SizeSelectEvent | undefined {
  const item: ListItem | undefined = highlightedItem(menu);
  if (item === undefined) {
    return undefined;
  }
  return item.kind === "lead"
    ? { type: "lead.select", entry: item.entry }
    : { type: "size.select", index: item.index };
}

/** The row a press selects in the `CPR Metronome` menu; `undefined` for every other menu (UI16, UI17). */
function cprSelectionOfMenu(menu: OpenMenu): CprSelection | undefined {
  if (menu.kind !== "defined" || menu.id !== "cpr") {
    return undefined;
  }
  const row = definedHighlight(menu.state);
  return row === undefined ? undefined : cprSelectionOf(row.id);
}

/** Actions of the ui region (UI01 to UI33). */
export const uiActions = {
  /** UI01: the first detent in either direction outlines channel 1. */
  startOutline: base.assign({ outline: "channel1" }),

  /** UI02: one area per detent, clamped at the ends (OQ-188). */
  moveOutline: base.assign(({ context, event }) => {
    assertEvent(event, "dial.rotate");
    return { outline: moveOutline(context.outline, event.delta) };
  }),

  /** UI06, and when a menu closes: the outline goes. */
  clearOutline: base.assign({ outline: undefined }),

  /** UI03: opens the menu of the outlined area. */
  openOutlinedMenu: base.assign(({ context }) => {
    const id = context.outline === undefined ? undefined : menuForArea(context.outline);
    const areas = areaContextOf(context);
    return { menu: id === undefined ? undefined : openMenu(id, menuContextOf(context), areas) };
  }),

  /** UI07: opens the `Options` menu. */
  openOptionsMenu: base.assign({ menu: openMenu("options") }),

  /** UI09: opens the menu a region asked for; a menu already open is replaced. */
  openRequestedMenu: base.assign(({ context, event }) => {
    assertEvent(event, "ui.open");
    return { menu: openMenu(event.id, menuContextOf(context), areaContextOf(context)) };
  }),

  /**
   * UI10, UI18 to UI21, UI25 to UI33: a turn of the dial in the menu; in a list menu the
   * highlighted entry is selected at once, in an area menu a value that changes live is told to the
   * machine.
   */
  turnMenu: base.enqueueActions(({ context, event, enqueue }) => {
    assertEvent(event, "dial.rotate");
    const { menu } = context;
    if (menu === undefined) {
      return;
    }
    const step = stepMenuWithSelections(menu, { type: "rotate", delta: event.delta });
    enqueue.assign({ menu: step.menu });
    for (const selection of step.selections) {
      enqueue.raise(eventOfSelection(selection));
    }
    const selection = step.menu?.kind === "list" ? selectionOf(step.menu) : undefined;
    if (selection !== undefined) {
      enqueue.raise(selection);
    }
  }),

  /** L15-ECG-002: LEAD with the `Lead` menu open highlights and selects the next lead. */
  nextListEntry: base.enqueueActions(({ context, enqueue }) => {
    const { menu } = context;
    if (menu?.kind !== "list") {
      return;
    }
    const next = moveHighlight(menu, 1);
    enqueue.assign({ menu: next });
    const selection = selectionOf(next);
    if (selection !== undefined) {
      enqueue.raise(selection);
    }
  }),

  /**
   * UI16 to UI21, UI25 to UI33: a press of the dial in the menu; in the `CPR Metronome` menu it
   * selects the highlighted row, in an area menu it tells the machine the setting it made.
   */
  pressMenu: base.enqueueActions(({ context, enqueue }) => {
    const { menu } = context;
    if (menu === undefined) {
      return;
    }
    const step = stepMenuWithSelections(menu, { type: "press" });
    enqueue.assign({ menu: step.menu });
    for (const selection of step.selections) {
      enqueue.raise(eventOfSelection(selection));
    }
    const cprSelection = cprSelectionOfMenu(menu);
    if (cprSelection !== undefined) {
      enqueue.raise({ type: "cpr.select", setting: cprSelection });
    }
  }),

  /** UI26: the `Waveform` row of the channel dialog set a source of channel 2 or channel 3. */
  setChannelSource: base.assign(({ context, event }) => {
    assertEvent(event, "ui.channel");
    const settings =
      event.channel === "channel2"
        ? { ...context.settings, channel2: event.source }
        : { ...context.settings, channel3: event.source };
    return { settings };
  }),

  /** UI13, `menu.close`: closes the menu. */
  closeMenu: base.assign({ menu: undefined }),

  /** UI14: the timeout closes the menu and tells the regions which menu it was (the 12-lead prompts accept the value they show, AQ07). */
  closeMenuByTimeout: base.enqueueActions(({ context, enqueue }) => {
    if (context.menu !== undefined) {
      enqueue.raise({ type: "ui.menuTimeout", id: context.menu.id });
    }
    enqueue.assign({ menu: undefined });
  }),
};
