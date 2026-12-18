import type { Channel2Selection, Channel3Selection } from "../menus/index.js";

/** Channel 2 was set to a source in its dialog (`ui.channel`, UI26). */
export interface Channel2SourceEvent extends Channel2Selection {
  readonly type: "ui.channel";
}

/** Channel 3 was set to a source in its dialog (`ui.channel`, UI26). */
export interface Channel3SourceEvent extends Channel3Selection {
  readonly type: "ui.channel";
}

/** A channel was set to a source in its dialog (UI26). */
export type ChannelSourceEvent = Channel2SourceEvent | Channel3SourceEvent;
