import { describe, expect, it } from "vitest";

import { createFakeClock } from "@openresus/kernel";

import {
  boundedRefusalLog,
  DEVICE_MESSAGES_PER_SECOND,
  INSTRUCTOR_MESSAGES_PER_SECOND,
  MAX_LOGGED_FIELDS,
  MAX_LOGGED_TEXT_LENGTH,
  MESSAGE_BURST_SECONDS,
  REFUSAL_LIMIT,
  REFUSAL_LOG_LINES,
  REFUSAL_LOG_WINDOW_MS,
  REFUSAL_WINDOW_MS,
  SocketGuard,
} from "./socket-guard.js";

import type { GatewayLogger, RejectedMessageLog } from "./gateway-context.js";
import type { GuardedSocket } from "./socket-guard.js";

interface LoggedLine {
  readonly context: RejectedMessageLog;
  readonly message: string;
}

interface Recorder {
  readonly logger: GatewayLogger;
  readonly lines: LoggedLine[];
}

function recorder(): Recorder {
  const lines: LoggedLine[] = [];
  return {
    lines,
    logger: {
      warn: (context, message): void => {
        lines.push({ context, message });
      },
      debug: (): void => {
        // The guard writes no debug lines.
      },
      error: (): void => {
        // The guard writes no error lines.
      },
    },
  };
}

interface FakeSocket extends GuardedSocket {
  readonly closed: () => boolean;
}

function fakeSocket(id = "socket-1"): FakeSocket {
  let closed = false;
  return {
    id,
    disconnect: (): void => {
      closed = true;
    },
    closed: () => closed,
  };
}

function refusal(error = "invalidPayload", fields?: readonly string[]): RejectedMessageLog {
  return {
    event: "device:event",
    error,
    reason: "Invalid payload",
    socketId: "socket-1",
    role: "device",
    sessionId: undefined,
    ...(fields === undefined ? {} : { fields }),
  };
}

describe("SocketGuard message rate", () => {
  it("allows a device a burst of 60 messages and an instructor one of 120", () => {
    expect(DEVICE_MESSAGES_PER_SECOND).toBe(20);
    expect(INSTRUCTOR_MESSAGES_PER_SECOND).toBe(40);
    expect(MESSAGE_BURST_SECONDS).toBe(3);
    const guard = new SocketGuard(createFakeClock(0), recorder().logger);
    for (let message = 0; message < 60; message += 1) {
      expect(guard.takeMessage("device", 20)).toBe(true);
    }
    expect(guard.takeMessage("device", 20)).toBe(false);
    for (let message = 0; message < 120; message += 1) {
      expect(guard.takeMessage("instructor", 40)).toBe(true);
    }
    expect(guard.takeMessage("instructor", 40)).toBe(false);
  });

  it("refills the budget with the time: one message per 50 ms for a device", () => {
    const clock = createFakeClock(0);
    const guard = new SocketGuard(clock, recorder().logger);
    for (let message = 0; message < 60; message += 1) {
      guard.takeMessage("device", 20);
    }
    clock.advanceBy(49);
    expect(guard.takeMessage("device", 20)).toBe(false);
    clock.advanceBy(1);
    expect(guard.takeMessage("device", 20)).toBe(true);
    clock.advanceBy(10_000);
    for (let message = 0; message < 60; message += 1) {
      expect(guard.takeMessage("device", 20)).toBe(true);
    }
    expect(guard.takeMessage("device", 20)).toBe(false);
  });

  it("holds a steady sender to its rate: 20 messages a second for a device", () => {
    const clock = createFakeClock(0);
    const guard = new SocketGuard(clock, recorder().logger);
    let accepted = 0;
    for (let tick = 0; tick < 1000; tick += 1) {
      clock.advanceBy(10);
      accepted += guard.takeMessage("device", 20) ? 1 : 0;
    }
    // Ten seconds at 100 messages a second: the burst of 60 plus 20 a second.
    expect(accepted).toBeGreaterThanOrEqual(255);
    expect(accepted).toBeLessThanOrEqual(261);
  });

  it("counts every socket on its own and starts a forgotten one afresh", () => {
    const guard = new SocketGuard(createFakeClock(0), recorder().logger);
    for (let message = 0; message < 60; message += 1) {
      guard.takeMessage("first", 20);
    }
    expect(guard.takeMessage("first", 20)).toBe(false);
    expect(guard.takeMessage("second", 20)).toBe(true);
    guard.forget("first");
    expect(guard.takeMessage("first", 20)).toBe(true);
  });
});

describe("SocketGuard refusals", () => {
  it("sends the answer and logs a refusal", () => {
    const { logger, lines } = recorder();
    const guard = new SocketGuard(createFakeClock(0), logger);
    let answered = false;
    guard.refuse(fakeSocket(), refusal(), "socket message rejected", () => {
      answered = true;
    });
    expect(answered).toBe(true);
    expect(lines).toEqual([{ context: refusal(), message: "socket message rejected" }]);
  });

  it("logs at most five refusals of a socket in ten seconds and counts the others in the next line", () => {
    const clock = createFakeClock(0);
    const { logger, lines } = recorder();
    const guard = new SocketGuard(clock, logger);
    const socket = fakeSocket();
    for (let attempt = 0; attempt < 12; attempt += 1) {
      guard.refuse(socket, refusal("conflict"), "socket message rejected", () => undefined);
    }
    expect(lines).toHaveLength(REFUSAL_LOG_LINES);
    clock.advanceBy(REFUSAL_LOG_WINDOW_MS);
    guard.refuse(socket, refusal("conflict"), "socket message rejected", () => undefined);
    expect(lines.at(-1)?.context.suppressed).toBe(7);
  });

  it("closes the socket after more than 20 refusals for misuse in a minute, after the answer", () => {
    const { logger, lines } = recorder();
    const guard = new SocketGuard(createFakeClock(0), logger);
    const socket = fakeSocket();
    for (let attempt = 0; attempt < REFUSAL_LIMIT; attempt += 1) {
      guard.refuse(socket, refusal(), "socket message rejected", () => undefined);
    }
    expect(socket.closed()).toBe(false);
    let closedBeforeAnswer = true;
    guard.refuse(socket, refusal(), "socket message rejected", () => {
      closedBeforeAnswer = socket.closed();
    });
    expect(closedBeforeAnswer).toBe(false);
    expect(socket.closed()).toBe(true);
    expect(lines.at(-1)).toMatchObject({
      message: "socket closed after repeated refusals",
      context: { refusals: REFUSAL_LIMIT + 1 },
    });
  });

  it("starts the refusal count again in a new minute", () => {
    const clock = createFakeClock(0);
    const guard = new SocketGuard(clock, recorder().logger);
    const socket = fakeSocket();
    for (let attempt = 0; attempt < REFUSAL_LIMIT; attempt += 1) {
      guard.refuse(socket, refusal(), "socket message rejected", () => undefined);
    }
    clock.advanceBy(REFUSAL_WINDOW_MS);
    for (let attempt = 0; attempt < REFUSAL_LIMIT; attempt += 1) {
      guard.refuse(socket, refusal(), "socket message rejected", () => undefined);
    }
    expect(socket.closed()).toBe(false);
  });

  it("does not count a refusal of state, such as a conflict, towards closing the socket", () => {
    const guard = new SocketGuard(createFakeClock(0), recorder().logger);
    const socket = fakeSocket();
    for (let attempt = 0; attempt < 3 * REFUSAL_LIMIT; attempt += 1) {
      guard.refuse(socket, refusal("conflict"), "socket message rejected", () => undefined);
    }
    expect(socket.closed()).toBe(false);
  });

  it("does not count rateLimited towards closing the socket, so a client may send again later", () => {
    const guard = new SocketGuard(createFakeClock(0), recorder().logger);
    const socket = fakeSocket();
    for (let attempt = 0; attempt < 3 * REFUSAL_LIMIT; attempt += 1) {
      guard.refuse(socket, refusal("rateLimited"), "socket message rejected", () => undefined);
    }
    expect(socket.closed()).toBe(false);
  });
});

describe("boundedRefusalLog", () => {
  it("cuts the event name and every field path to 64 characters", () => {
    const long = "x".repeat(500);
    const bounded = boundedRefusalLog({ ...refusal(), event: long, fields: [long] });
    expect(MAX_LOGGED_TEXT_LENGTH).toBe(64);
    expect(bounded.event).toHaveLength(64);
    expect(bounded.fields).toEqual(["x".repeat(64)]);
  });

  it("keeps ten field paths and counts the rest", () => {
    const fields = Array.from({ length: 25 }, (_, index) => `items.${String(index)}`);
    const bounded = boundedRefusalLog(refusal("invalidPayload", fields));
    expect(MAX_LOGGED_FIELDS).toBe(10);
    expect(bounded.fields).toEqual(fields.slice(0, 10));
    expect(bounded.moreFields).toBe(15);
  });

  it("leaves a short entry as it is", () => {
    expect(boundedRefusalLog(refusal("invalidPayload", ["a"]))).toEqual(
      refusal("invalidPayload", ["a"]),
    );
  });
});
