import type { Clock } from "@openresus/kernel";

import { ReconnectSchedule } from "../../session/reconnect-schedule.js";
import { isFullJoinError, isPermanentJoinError } from "./join-errors.js";

import type { SessionLogger } from "../../session/session-logger.js";
import type { SessionSocket } from "../../session/session-socket.js";
import type { InstructorLinkState } from "./instructor-client-types.js";
import type { Accessor } from "solid-js";

/**
 * Whether the connection of the panel is over for good: closed, refused or a full training.
 *
 * @param state - Where the connection is.
 */
export function isFinalLink(state: InstructorLinkState): boolean {
  return state === "closed" || state === "refused" || state === "full";
}

/** What {@link LinkRecovery} needs from the instructor client. */
export interface LinkRecoveryOptions {
  readonly socket: SessionSocket;
  readonly clock: Clock;
  readonly logger: SessionLogger;
  readonly state: Accessor<InstructorLinkState>;
  readonly setState: (state: InstructorLinkState) => void;
  /** Whether the panel has joined once. */
  readonly seenJoin: () => boolean;
  /** Whether the training has ended (`session:state` with the status `ended`). */
  readonly ended: () => boolean;
}

/**
 * What the instructor client does when the server closes its connection or refuses its join: it
 * stops for good, or it connects again itself after a wait (MX-85).
 */
export class LinkRecovery {
  private readonly schedule: ReconnectSchedule;

  constructor(private readonly options: LinkRecoveryOptions) {
    this.schedule = new ReconnectSchedule(
      options.clock,
      () => {
        options.socket.connect();
      },
      () => isFinalLink(options.state()),
    );
  }

  /**
   * The server closed the connection: at the end of the training (`session:state` with the status
   * `ended` came first) and before the first join the panel closes; otherwise, as on a shutdown for
   * a restart, it connects again after a short wait, because the transport does not reconnect after
   * a close by the server.
   */
  serverClosed(): void {
    const { logger, setState } = this.options;
    if (!this.options.seenJoin() || this.options.ended()) {
      logger.warn("The server closed the instructor connection");
      setState("closed");
      return;
    }
    logger.warn("The server closed the instructor connection; it connects again");
    setState("reconnecting");
    this.schedule.afterServerClose();
  }

  /**
   * The join was refused or got no answer. A full training and a refused link stop for good; the
   * join limit of the address, a failure of the server and no answer pass, so the panel tries again
   * after a wait that grows with every refusal and does not use up the limit.
   *
   * @param error - The error code of the acknowledgement, or a local failure code.
   */
  joinFailed(error: string): void {
    const { logger, setState, socket } = this.options;
    logger.warn("The instructor join failed", { error });
    socket.disconnect();
    if (isFullJoinError(error) || isPermanentJoinError(error)) {
      setState(isFullJoinError(error) ? "full" : "refused");
      return;
    }
    setState(this.options.seenJoin() ? "reconnecting" : "connecting");
    this.schedule.afterRefusal();
  }

  /** The panel joined: the next refusal waits the shortest time again. */
  joined(): void {
    this.schedule.joined();
  }

  /** Drops a pending attempt. */
  cancel(): void {
    this.schedule.cancel();
  }
}
