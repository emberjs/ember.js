/**
 * SPIKE (runloop removal): the minimal scheduling vocabulary the
 * framework actually needed from the runloop, rebuilt on microtasks.
 * Rendering no longer flushes at runloop end, so "later in this loop"
 * semantics collapse to "on a microtask" -- batched behind the current
 * task's synchronous work, ahead of the scheduler's next tick.
 */

const SCHEDULED_METHODS = new WeakMap<object, Set<PropertyKey>>();

/**
 * Receives an error of scheduled work.
 *
 * A microtask has no caller to throw to,
 * so the renderer sets a handler that gives the error
 * to the code that waits for the render.
 */
let scheduledErrorHandler = (error: unknown): void => {
  throw error;
};

export function _setScheduledErrorHandler(handler: (error: unknown) => void): void {
  scheduledErrorHandler = handler;
}

export function _reportScheduledError(error: unknown): void {
  scheduledErrorHandler(error);
}

/**
 * `once(target, method)` replacement: coalesces repeat requests for the
 * same (target, method) until the scheduled microtask runs.
 */
export function scheduleMethodOnce(target: object, method: PropertyKey): void {
  let methods = SCHEDULED_METHODS.get(target);

  if (methods === undefined) {
    methods = new Set();
    SCHEDULED_METHODS.set(target, methods);
  }

  if (methods.has(method)) return;

  methods.add(method);

  queueMicrotask(() => {
    methods.delete(method);

    try {
      (target as Record<PropertyKey, () => void>)[method]!();
    } catch (error) {
      _reportScheduledError(error);
    }
  });
}

export interface CancelableMicrotask {
  cancelled: boolean;
}

/**
 * `scheduleOnce` + `cancel` replacement for one-shot deferred work.
 */
export function scheduleCancelableMicrotask(fn: () => void): CancelableMicrotask {
  const token: CancelableMicrotask = { cancelled: false };

  queueMicrotask(() => {
    if (token.cancelled) return;

    try {
      fn();
    } catch (error) {
      _reportScheduledError(error);
    }
  });

  return token;
}
