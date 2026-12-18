import type { Translator } from "@openresus/i18n";

/** What a hotspot reported: it was pressed, released or clicked. */
export type HotspotEventKind = "down" | "up" | "click";

/** The last event of a hotspot, shown on the layout developer page. */
export interface HotspotEventRecord {
  /** The layout element ID of the hotspot. */
  readonly id: string;
  readonly kind: HotspotEventKind;
}

/** Formats an event for the overlay, for example `power_button_outline down`, in the translator's language. */
export function formatHotspotEvent(translator: Translator, event: HotspotEventRecord): string {
  switch (event.kind) {
    case "down":
      return translator.t("common.dev.layout.eventDown", { id: event.id });
    case "up":
      return translator.t("common.dev.layout.eventUp", { id: event.id });
    case "click":
      return translator.t("common.dev.layout.eventClick", { id: event.id });
  }
}
