import { SOCKET_EVENTS } from "@openresus/protocol";
import type { InstructorLocale } from "@openresus/protocol";

import { instructorLocaleRoom } from "./broadcast.js";

import type { AckReply, AckSuccessReply } from "./ack.js";
import type { GatewayContext } from "./gateway-context.js";
import type { ReceiveSpec } from "./receive.js";
import type { JoinedClient, JoinedInstructor, SessionSocket } from "./socket-types.js";

const ACCEPTED: AckSuccessReply = { ok: true };

const selectInstructor = (joined: JoinedClient): JoinedInstructor | undefined =>
  joined.role === "instructor" ? joined : undefined;

/**
 * How `instructor:locale` is checked and handled (SL-06): only an instructor socket may
 * send it (SE-04) and the payload is validated against `TEXT_LOCALES` (SE-01). The socket moves to
 * the room of its new language, and after the acknowledgement it gets the whole view of the
 * scenario in that language at once. The language is not written to the run record.
 *
 * @param context - The gateway.
 * @param socket - The socket that sends the event.
 * @returns The spec for `receive`.
 */
export function instructorLocaleSpec(
  context: GatewayContext,
  socket: SessionSocket,
): ReceiveSpec<InstructorLocale, JoinedInstructor> {
  return {
    event: "instructor:locale",
    schema: SOCKET_EVENTS.clientToServer["instructor:locale"].payload,
    selectRole: selectInstructor,
    handle: (instructor, { locale }, after): AckReply => {
      const { sessionId } = instructor;
      const before = context.presence.instructorLocale(sessionId, socket.id);
      context.presence.setInstructorLocale(sessionId, socket.id, locale);
      void socket.leave(instructorLocaleRoom(sessionId, before));
      void socket.join(instructorLocaleRoom(sessionId, locale));
      after(() => {
        const scenario = context.scenarios.find(sessionId);
        if (scenario !== undefined) {
          socket.emit("scenario:progress", scenario.viewFor(locale, socket.id));
        }
      });
      return ACCEPTED;
    },
  };
}
