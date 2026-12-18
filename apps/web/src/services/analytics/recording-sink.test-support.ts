import type {
  AnalyticsContext,
  AnalyticsGate,
  AnalyticsProperties,
  AnalyticsRole,
  ForwardedFamily,
  ForwardedMessage,
} from "./analytics-sink.js";

/** A call of `track`. */
export interface RecordedTrack {
  readonly kind: "track";
  readonly name: string;
  readonly properties: AnalyticsProperties | undefined;
}

/** A call of `setContext`. */
export interface RecordedSetContext {
  readonly kind: "setContext";
  readonly context: AnalyticsContext;
}

/** A call of `forward`. */
export interface RecordedForward {
  readonly kind: "forward";
  readonly family: ForwardedFamily;
  readonly message: ForwardedMessage;
}

/** A call of `joinTraining`. */
export interface RecordedJoin {
  readonly kind: "joinTraining";
  readonly role: AnalyticsRole;
  readonly sessionId: string;
}

/** One call a {@link RecordingSink} received. */
export type RecordedCall = RecordedTrack | RecordedSetContext | RecordedForward | RecordedJoin;

/** A gate that records every call, for the tests of the places that report events. */
export interface RecordingSink extends AnalyticsGate {
  /** Every call, in order. */
  readonly calls: readonly RecordedCall[];
  /** The names an event would have: `track` names and `<family>:<type>` of forwards, in order. */
  eventNames(): readonly string[];
}

/** Creates a sink that only records. */
export function createRecordingSink(): RecordingSink {
  const calls: RecordedCall[] = [];
  return {
    calls,
    eventNames: (): readonly string[] =>
      calls.flatMap((call) => {
        if (call.kind === "track") {
          return [call.name];
        }
        return call.kind === "forward" ? [`${call.family}:${call.message.type}`] : [];
      }),
    track: (name, properties): void => {
      calls.push({ kind: "track", name, properties });
    },
    setContext: (context): void => {
      calls.push({ kind: "setContext", context });
    },
    forward: (family, message): void => {
      calls.push({ kind: "forward", family, message });
    },
    joinTraining: (role, sessionId): void => {
      calls.push({ kind: "joinTraining", role, sessionId });
    },
    open: (): void => undefined,
    close: (): void => undefined,
  };
}
