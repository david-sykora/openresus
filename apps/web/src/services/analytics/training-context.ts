import { trainingRefOf } from "./training-ref.js";

import type { AnalyticsRole } from "./analytics-sink.js";
import type { DigestApi } from "./training-ref.js";

/**
 * The role and training reference an event is sent with (AE-05). A cell is made when the context
 * changes. While the reference of a training is being computed the cell is not settled, and the
 * events that hold it wait in the queue (in order) until it is.
 */
export class ContextCell {
  private ref: string | undefined;
  private done: boolean;

  /**
   * @param role - The role, or `undefined` before the page knows it.
   * @param ref - The training reference when known.
   * @param settled - Whether the reference is final.
   */
  public constructor(
    public readonly role: AnalyticsRole | undefined,
    ref: string | undefined,
    settled: boolean,
  ) {
    this.ref = ref;
    this.done = settled;
  }

  /** Whether the reference is final: computed, or known to be absent. */
  public get settled(): boolean {
    return this.done;
  }

  /** The training reference; `undefined` while it is computed and when there is none. */
  public get trainingRef(): string | undefined {
    return this.ref;
  }

  /**
   * Fixes the reference.
   *
   * @param ref - The reference, or `undefined` when none could be computed.
   */
  public settle(ref: string | undefined): void {
    this.ref = ref;
    this.done = true;
  }
}

/** The training whose reference was computed last. */
interface KnownTraining {
  readonly sessionId: string;
  readonly ref: string | undefined;
}

/** Keeps the current context and computes the reference of a training once. */
export class ContextTracker {
  private cell = new ContextCell(undefined, undefined, true);
  private sessionId: string | undefined;
  private known: KnownTraining | undefined;

  /**
   * @param digest - Web Crypto; `undefined` where the page has none.
   * @param onSettled - Called when a reference has been computed, so waiting events can go.
   */
  public constructor(
    private readonly digest: DigestApi | undefined,
    private readonly onSettled: () => void,
  ) {}

  /** @returns The cell the events made now are sent with. */
  public current(): ContextCell {
    return this.cell;
  }

  /**
   * Replaces the context (AE-01 `setContext`).
   *
   * @param role - The role.
   * @param trainingRef - The reference, when known.
   */
  public set(role: AnalyticsRole, trainingRef: string | undefined): void {
    this.sessionId = undefined;
    this.cell = new ContextCell(role, trainingRef, true);
  }

  /**
   * Makes the context of a training. The reference is computed once per training: joining the same
   * training again, as the same role, changes nothing, and another role reuses the digest.
   *
   * @param role - The role of this page.
   * @param sessionId - The id of the session.
   */
  public join(role: AnalyticsRole, sessionId: string): void {
    if (this.cell.role === role && this.sessionId === sessionId) {
      return;
    }
    this.sessionId = sessionId;
    if (this.known?.sessionId === sessionId) {
      this.cell = new ContextCell(role, this.known.ref, true);
      return;
    }
    const cell = new ContextCell(role, undefined, false);
    this.cell = cell;
    void trainingRefOf(sessionId, this.digest).then((ref) => {
      this.known = { sessionId, ref };
      cell.settle(ref);
      this.onSettled();
    });
  }
}
