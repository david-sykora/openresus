/** Who an analytics event is about: the person running the control panel or a person at a device page. */
export type AnalyticsRole = "instructor" | "participant";

/** The properties of an event as the app has them; the sink decides which of them are sent (AE-03). */
export type AnalyticsProperties = Readonly<Record<string, unknown>>;

/** What every event of a page carries besides its own properties (AE-05). */
export interface AnalyticsContext {
  /** The role of this page. */
  readonly role: AnalyticsRole;
  /** The pseudonymous reference of the training; absent until it is known or without Web Crypto. */
  readonly trainingRef?: string | undefined;
}

/** The protocol messages an event is made of, named by the part of the name before the colon. */
export type ForwardedFamily = "instructor" | "device" | "device-event";

/**
 * A protocol message the app sent: an `instructor:command`, a `device:action` or an entry of a
 * `device:event`. `type` names the event; for an entry the fields are in `payload`.
 */
export interface ForwardedMessage {
  readonly type: string;
  readonly [field: string]: unknown;
}

/**
 * Where the app reports what its user did (AE-01). Every method returns at once and never throws:
 * a missing or failing analytics script costs the app nothing.
 */
export interface AnalyticsSink {
  /**
   * Reports one event. Only allowed properties are sent (AE-03), and events with the same name that
   * follow each other closely are sent as one (AE-06). Lifecycle events are sent at once.
   *
   * @param name - The event name, at most 50 characters.
   * @param properties - The properties; the sink drops what is not allowed.
   */
  track(name: string, properties?: AnalyticsProperties): void;
  /**
   * Sets the role and the training reference of the events that follow (AE-05).
   *
   * @param context - The new context; it replaces the previous one.
   */
  setContext(context: AnalyticsContext): void;
  /**
   * Reports a protocol message the app sent (AE-02), named `<family>:<type>`.
   *
   * @param family - Which kind of message.
   * @param message - The message after it passed its protocol schema.
   */
  forward(family: ForwardedFamily, message: ForwardedMessage): void;
  /**
   * Sets the role and the reference of the training with this session id for the events that
   * follow. The reference is computed once per training (AE-05).
   *
   * @param role - The role of this page.
   * @param sessionId - The id of the session the page joined or created.
   */
  joinTraining(role: AnalyticsRole, sessionId: string): void;
}

/**
 * The sink the entry owns: it holds the events of the first moments of a page until the server has
 * said whether analytics is on (AE-01).
 */
export interface AnalyticsGate extends AnalyticsSink {
  /** Analytics is on: hands the held events to the sink, in order, and sends every later one to it. */
  open(sink: AnalyticsSink): void;
  /** Analytics is off or could not start: drops the held events; every later call does nothing. */
  close(): void;
}

/** The most calls the gate holds while the question whether analytics is on is open; the oldest is dropped first. */
export const MAX_HELD_CALLS = 100;

function ignore(): void {
  // Analytics is off: nothing is kept and nothing is sent.
}

/** A sink that does nothing and allocates nothing per call. It is the state of a page with analytics off. */
export const NO_ANALYTICS_SINK: AnalyticsSink = {
  track: ignore,
  setContext: ignore,
  forward: ignore,
  joinTraining: ignore,
};

/** The gate of an app that never starts analytics (a test): every call does nothing. */
export const NO_ANALYTICS: AnalyticsGate = {
  ...NO_ANALYTICS_SINK,
  open: ignore,
  close: ignore,
};

/** One call made while the gate was undecided. */
type HeldCall = (sink: AnalyticsSink) => void;

/** A sink that keeps its calls, as functions that replay them on the sink that is chosen later. */
function createHoldingSink(hold: (call: HeldCall) => void): AnalyticsSink {
  return {
    track: (name, properties): void => {
      hold((sink) => {
        sink.track(name, properties);
      });
    },
    setContext: (context): void => {
      hold((sink) => {
        sink.setContext(context);
      });
    },
    forward: (family, message): void => {
      hold((sink) => {
        sink.forward(family, message);
      });
    },
    joinTraining: (role, sessionId): void => {
      hold((sink) => {
        sink.joinTraining(role, sessionId);
      });
    },
  };
}

/**
 * Creates the sink of a page (AE-01). Until `open` or `close` it holds at most
 * {@link MAX_HELD_CALLS} calls; after `close` it is {@link NO_ANALYTICS_SINK}. The server's answer
 * decides once: a second `open` or `close` changes nothing.
 */
export function createAnalyticsGate(): AnalyticsGate {
  const held: HeldCall[] = [];
  let target: AnalyticsSink = createHoldingSink((call) => {
    held.push(call);
    if (held.length > MAX_HELD_CALLS) {
      held.shift();
    }
  });
  let decided = false;
  const settle = (sink: AnalyticsSink): void => {
    if (decided) {
      return;
    }
    decided = true;
    target = sink;
    for (const call of held.splice(0)) {
      call(sink);
    }
  };
  return {
    track: (name, properties): void => {
      target.track(name, properties);
    },
    setContext: (context): void => {
      target.setContext(context);
    },
    forward: (family, message): void => {
      target.forward(family, message);
    },
    joinTraining: (role, sessionId): void => {
      target.joinTraining(role, sessionId);
    },
    open: settle,
    close: (): void => {
      held.length = 0;
      settle(NO_ANALYTICS_SINK);
    },
  };
}
