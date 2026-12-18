import type { SessionId } from "@openresus/protocol";

/** Called when a session has ended without its participants asking for it. */
export type SessionEndListener = (sessionId: SessionId) => void;

/** Stops a subscription. Safe to call more than once. */
export type StopListening = () => void;

/**
 * Carries the news that a session ended (the expiry job ended it) from the
 * code that ends sessions to the code that has connections to close.
 */
export interface SessionEndFeed {
  /**
   * @param listener - Called for every session that ends from now on.
   * @returns A function that removes the listener.
   */
  subscribe(listener: SessionEndListener): StopListening;

  /**
   * Tells every listener that a session ended. A listener that throws does not
   * stop the others; its error goes to the feed's error handler.
   *
   * @param sessionId - The session that ended.
   */
  publish(sessionId: SessionId): void;
}

/**
 * Creates a feed with no listeners.
 *
 * @param onListenerError - Receives the error of a listener that threw.
 * @returns The feed.
 */
export function createSessionEndFeed(onListenerError: (error: unknown) => void): SessionEndFeed {
  const listeners = new Set<SessionEndListener>();
  return {
    subscribe: (listener: SessionEndListener): StopListening => {
      listeners.add(listener);
      return (): void => {
        listeners.delete(listener);
      };
    },
    publish: (sessionId: SessionId): void => {
      for (const listener of [...listeners]) {
        try {
          listener(sessionId);
        } catch (error: unknown) {
          // One failing listener must not hide the news from the others; report it.
          onListenerError(error);
        }
      }
    },
  };
}
