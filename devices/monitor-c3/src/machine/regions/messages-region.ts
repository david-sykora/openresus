import { and } from "xstate";

import { machineSetup } from "../machine-setup.js";

/**
 * NI01, NI03, NI05: the short press of Event, Alarm and Browser shows the notice at the release
 * (a release before the hold timer fired is `shortPress`); the open main menu or submenu restarts
 * its timeout (NI32).
 */
const noticeOnShortRelease = {
  guard: and(["noticeAllowed", "shortPress"]),
  actions: ["showNotice", "restartListMenuTimer"],
} as const;

/** NI02, NI04, NI06, NI07: the hold of Event, Alarm, Browser and Home shows the notice once at the threshold; the later release does nothing (UI39). */
const noticeOnHold = {
  guard: "noticeAllowed",
  actions: ["showNotice", "restartListMenuTimer"],
} as const;

/**
 * NI08, NI09, NI11: a softkey whose label is `Views`, `Trend` or `LT-ECG` shows the notice after
 * the part `ui` closed a main menu or context menu (UI30). These labels sit in slots 2 to 4 of the
 * monitoring line only; `D-ECG` in slot 5 opens the diagnostic ECG (NI10 is retired, DG01). A power
 * prompt takes the softkeys first (Input routing, order 4 and 5).
 */
const noticeOnSoftkey = {
  guard: and(["noPowerPrompt", "noticeAllowed", "softkeyShowsNotice"]),
  actions: "showNotice",
} as const;

/**
 * The region `messages` (MS01 to MS05): the active technical texts and message-line items. Other
 * regions only add and remove messages; this region never evaluates their conditions, and the
 * selection of what is shown is the pure function of `messages/message-model.ts` (C3-MSG-015).
 *
 * The part `notice` of 11 (NI01 to NI19, NI33) is the message-line item `notImplemented`: shown
 * means the item is active, so `msg.add` restarts its 3 s (C3-OPT-018) and `timer.msg` ends it
 * (NI15). A prompt, the code entry or the countdown ends it in `addMessage` (NI17); the switch-off
 * clears every message (NI18, MS07). The notice never consumes an input (NI16).
 */
export const messagesRegion = machineSetup.createStateConfig({
  initial: "active",
  states: {
    active: {
      on: {
        "msg.add": { actions: "addMessage" },
        "msg.remove": { actions: "removeMessage" },
        "timer.msg": { actions: "expireMessage" },
        /** NI33, NI13, NI12: asked for by a context-menu row, a submenu entry and the `Connect` softkey; NI14 gives no effect while a pacer prompt or the placement picture blocks it. */
        "notice.show": { guard: "noticeAllowed", actions: "showNotice" },
        /** OQ-823: a pacer prompt or the placement picture ends a notice that is shown. */
        "notice.blocked": { actions: "endNotice" },
        "release.event": noticeOnShortRelease,
        "release.alarm": noticeOnShortRelease,
        "release.browser": noticeOnShortRelease,
        "timer.hold.event": noticeOnHold,
        "timer.hold.alarm": noticeOnHold,
        "timer.hold.browser": noticeOnHold,
        "timer.hold.home": noticeOnHold,
        "press.soft2": noticeOnSoftkey,
        "press.soft3": noticeOnSoftkey,
        "press.soft4": noticeOnSoftkey,
      },
    },
  },
});
