import type { Clock } from "@openresus/kernel";

import { Coalescer } from "./coalescer.js";
import { forwardedEventName, isLifecycleEvent, isUsableEventName } from "./event-names.js";
import { EventPipe } from "./event-pipe.js";
import { filterProperties } from "./property-filter.js";
import { ContextTracker } from "./training-context.js";

import type { AnalyticsSink, ForwardedFamily, ForwardedMessage } from "./analytics-sink.js";
import type { DigestApi } from "./training-ref.js";

/** What the sink needs from the page. */
export interface UmamiSinkDeps {
  /** The injected clock; it runs the coalescing windows (AE-06). */
  readonly clock: Clock;
  /** The window of the page; the tracker is `window.umami`. */
  readonly scope: object;
  /** Web Crypto for the training reference; `undefined` where the page has none (AE-05). */
  readonly digest: DigestApi | undefined;
  /** The coalescing window in milliseconds; 1000 by default. */
  readonly windowMs?: number;
  /** The bound of the queue before the tracker; 100 by default. */
  readonly queueLimit?: number;
}

/** The sink of a page with analytics on. */
export interface UmamiSink extends AnalyticsSink {
  /** Sends every held event now and everything that waits for the tracker; used when the page is hidden. */
  flush(): void;
}

/** The properties of a message: the message itself, or the `payload` of an entry of the event log. */
function propertiesOf(family: ForwardedFamily, message: ForwardedMessage): unknown {
  return family === "device-event" ? Reflect.get(message, "payload") : message;
}

/**
 * Creates the sink that sends through `window.umami.track` (AE-01). Every event passes the allowlist
 * (AE-03), joins its group of events with the same name (AE-06) and carries the role and the
 * training reference of its time (AE-05). The sink never throws.
 *
 * @param deps - The clock, the window and Web Crypto.
 */
export function createUmamiSink(deps: UmamiSinkDeps): UmamiSink {
  const pipe = new EventPipe(deps.scope, deps.queueLimit);
  const context = new ContextTracker(deps.digest, () => {
    pipe.drain();
  });
  const coalescer = new Coalescer(
    deps.clock,
    (event) => {
      pipe.push(event);
    },
    deps.windowMs,
  );
  const track = (name: string, properties?: unknown): void => {
    if (!isUsableEventName(name)) {
      return;
    }
    const event = { name, properties: filterProperties(properties), cell: context.current() };
    if (isLifecycleEvent(name)) {
      // A lifecycle event is a moment, not a burst: what happened before it goes out first, then it.
      coalescer.flush();
      pipe.push({ ...event, count: 1 });
    } else {
      coalescer.add(event);
    }
  };
  return {
    track,
    setContext: (next): void => {
      context.set(next.role, next.trainingRef);
    },
    joinTraining: (role, sessionId): void => {
      context.join(role, sessionId);
    },
    forward: (family, message): void => {
      track(forwardedEventName(family, message.type), propertiesOf(family, message));
    },
    flush: (): void => {
      coalescer.flush();
      pipe.drain();
    },
  };
}
