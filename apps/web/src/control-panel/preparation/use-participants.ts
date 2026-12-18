import { createMemo, createSignal } from "solid-js";

import { deviceJoinLink, isLoopbackHost } from "../../landing/links.js";
import { useServices } from "../../services/services-context.js";
import { isCodeFolded, monitorOverview } from "./monitor-overview.js";

import type { InstructorSessionClient } from "../client/instructor-session-client.js";
import type { MonitorOverview } from "./monitor-overview.js";
import type { Accessor } from "solid-js";

/** What the participants' monitor block knows: the code, the link and the monitors (SX-09). */
export interface Participants {
  /** The training code; empty until the client has joined. */
  readonly code: Accessor<string>;
  /** The absolute link `/d/<code>` the QR code and the link field carry. */
  readonly link: Accessor<string>;
  /** The monitors of the session. */
  readonly overview: Accessor<MonitorOverview>;
  /** The page is opened on an address a tablet cannot reach (SX-07). */
  readonly loopback: boolean;
  /** Whether the code shows one line instead of the QR code and the link (SX-09). */
  readonly folded: Accessor<boolean>;
  /** Unfolds the block, or folds it again when only the user unfolded it. */
  readonly toggleFold: () => void;
}

/**
 * The state of the participants' monitor block. The user's unfold is kept here, above the block, so
 * it stays when the block moves between the column and the compact block, and until the page
 * reloads (SX-09).
 *
 * @param client - The instructor client.
 */
export function createParticipants(client: InstructorSessionClient): Participants {
  const services = useServices();
  const [unfolded, setUnfolded] = createSignal(false);
  const code = (): string => client.session()?.sessionCode ?? "";
  const overview = createMemo(() =>
    monitorOverview(client.sessionState()?.devices ?? [], services.devices),
  );
  const folded = (): boolean => isCodeFolded(overview(), unfolded());
  return {
    code,
    link: (): string => deviceJoinLink(window.location.origin, code()),
    overview,
    loopback: isLoopbackHost(window.location.hostname),
    folded,
    toggleFold: (): void => {
      setUnfolded(folded());
    },
  };
}
