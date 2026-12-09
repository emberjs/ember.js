import type { InternalOwner } from '@ember/-internals/owner';
import { assert } from '@ember/debug';
import {
  associateDestroyableChild,
  destroy,
  isDestroyed,
  isDestroying,
  registerDestructor,
} from '@glimmer/destroyable';
import { DEBUG } from '@glimmer/env';
import type {
  Cursor,
  DebugRenderTree,
  Environment,
  RenderResult as GlimmerRenderResult,
  EvaluationContext,
  TreeBuilder,
  ClassicResolver,
} from '@glimmer/interfaces';

import { artifacts } from '@glimmer/program/lib/helpers';
import { RuntimeOpImpl } from '@glimmer/program/lib/opcode';
import { clientBuilder } from '@glimmer/runtime/lib/vm/element-builder';
import { inTransaction, runtimeOptions } from '@glimmer/runtime/lib/environment';
import { renderComponent as glimmerRenderComponent } from '@glimmer/runtime/lib/render';
import { CURRENT_TAG, validateTag, valueForTag } from '@glimmer/validator/lib/validators';
import type { SimpleDocument, SimpleElement } from '@simple-dom/interface';
import { hasDOM } from '../../browser-environment';
import {
  EmberEnvironmentDelegate,
  _setNotifyRevalidate,
  _beginRenderTransaction,
  _drainScheduledDestroys,
  _endRenderTransaction,
  _hasScheduledDestroys,
  _setDestroyQueueObserver,
} from './environment';
import ResolverImpl from './resolver';
import schedulerStrategy from '@ember/scheduler/strategy';
import { getOnerror } from '@ember/-internals/error-handling';
import { _setScheduledErrorHandler } from '@ember/-internals/utils/lib/microtask-scheduling';
import { renderers } from './renderers';
import { EvaluationContextImpl } from '@glimmer/opcode-compiler/lib/program-context';

/**
 * The parts of this module, in the order that they appear:
 *
 *   renderComponent()
 *         │
 *         │ finds or creates, one per owner
 *         ▼
 *   BaseRenderer ───► RendererState ───► RendererRoot[] ───► GlimmerRenderResult
 *
 *   the public        the roots and      one per             the rendered
 *   surface           the render loop    rendered tree       DOM
 *
 * Each arrow is also a destroyable parent → child link.
 * The destruction of a part destroys everything to its right.
 *
 * The scheduler hooks keep every renderer in the `renderers` list current.
 * They come after `BaseRenderer`.
 */

export type IBuilder = (env: Environment, cursor: Cursor) => TreeBuilder;

type IntoTarget = Cursor | Element | SimpleElement;

/**
 * Wraps a render function so that it runs until its first error.
 * After an error, each call only warns.
 *
 * A failed render leaves the tree in an unknown state.
 * A second render on that tree throws again and hides the first error,
 * and it can repeat without end.
 *
 * Production builds return `fn` as it is.
 */
export function errorLoopTransaction(fn: () => void) {
  if (DEBUG) {
    return () => {
      let didError = true;

      try {
        fn();
        didError = false;
      } finally {
        if (didError) {
          fn = () => {
            // eslint-disable-next-line no-console
            console.warn(
              'Attempted to rerender, but the Ember application has had an unrecoverable error occur during render. You should reload the application after fixing the cause of the error.'
            );
          };
        }
      }
    };
  } else {
    return fn;
  }
}

/**
 * ----------------------------------------------------------------------------
 * Roots
 * ----------------------------------------------------------------------------
 */

/**
 * What `RendererState` needs from a root.
 *
 * - `ComponentRootState` is the only root that this module creates.
 * - `ClassicRootState` in `./renderer` covers outlets and classic components.
 */
export interface RendererRoot {
  readonly type: string;
  readonly result: GlimmerRenderResult | undefined;
  readonly destroyed: boolean;
  render(): void;
  destroy(): void;
  isFor(possibleRoot: unknown): boolean;
}

export class ComponentRootState implements RendererRoot {
  readonly type = 'component';

  #result: GlimmerRenderResult | undefined;
  #render: () => void;

  constructor(
    state: RendererState,
    definition: object,
    options: { into: Cursor; args?: Record<string, unknown> }
  ) {
    /**
     * One guard covers the first render and every rerender.
     * An error in either one stops all later renders of this root.
     */
    this.#render = errorLoopTransaction(() => {
      let result = this.#result;

      if (result === undefined) {
        let iterator = glimmerRenderComponent(
          state.context,
          state.builder(state.env, options.into),
          state.owner,
          definition,
          options.args
        );

        this.#result = associateDestroyableChild(this, iterator.sync());
      } else if (!isDestroying(result)) {
        result.rerender({ alwaysRevalidate: false });
      }
    });
  }

  isFor(_possibleRoot: unknown): boolean {
    return false;
  }

  render(): void {
    /**
     * A root can be destroyed before its first render.
     * For example, a render transaction adds the root,
     * and the root is destroyed before the transaction gets to it.
     */
    if (isDestroying(this)) return;

    this.#render();
  }

  destroy(): void {
    destroy(this);
  }

  get destroyed(): boolean {
    return isDestroyed(this);
  }

  get result(): GlimmerRenderResult | undefined {
    return this.#result;
  }
}

/**
 * ----------------------------------------------------------------------------
 * RendererState
 * ----------------------------------------------------------------------------
 */

/**
 * The roots of one renderer, and the loop that renders them.
 */
export class RendererState {
  readonly owner: object;
  readonly context: EvaluationContext;
  readonly builder: IBuilder;

  readonly #renderer: BaseRenderer;

  #roots: RendererRoot[] = [];

  /**
   * Roots that were destroyed while `renderRoots` iterated `#roots`.
   * `renderRoots` removes them when it finishes.
   */
  #removedRoots: RendererRoot[] = [];

  /**
   * The value of the global revision counter at the end of the last render.
   * See `isValid`.
   */
  #lastRevision = -1;

  #inRenderTransaction = false;

  /**
   * True while the renderer is in the global `renderers` list.
   */
  #registered = false;

  constructor(
    renderer: BaseRenderer,
    data: { owner: object; context: EvaluationContext; builder: IBuilder }
  ) {
    this.#renderer = renderer;
    this.owner = data.owner;
    this.context = data.context;
    this.builder = data.builder;

    associateDestroyableChild(renderer, this);
    registerDestructor(this, () => {
      this.clearAllRoots();
      this.#stopTicks();
    });
  }

  /**
   * Cancels a pending tick and closes the message channel.
   *
   * An open port with an `onmessage` handler is never garbage.
   * Its handler holds this state, so without the close
   * every destroyed renderer stays in memory.
   */
  #stopTicks(): void {
    this.#flushScheduled = false;

    if (this.#rafHandle !== null) {
      cancelAnimationFrame(this.#rafHandle);
      this.#rafHandle = null;
    }

    if (this.#channel !== null) {
      this.#channel.port1.onmessage = null;
      this.#channel.port1.close();
      this.#channel.port2.close();
      this.#channel = null;
      this.#channelArmed = false;
    }
  }

  get debug() {
    return {
      roots: this.#roots,
      inRenderTransaction: this.#inRenderTransaction,
      isInteractive: this.isInteractive,
    };
  }

  get roots() {
    return this.#roots;
  }

  get env(): Environment {
    return this.context.env;
  }

  get isInteractive(): boolean {
    return this.context.env.isInteractive;
  }

  /**
   * Adds a root, and renders it.
   *
   * If a render is in progress, this returns before the root renders.
   * `root.result` is then `undefined` until the next pass of `renderRoots`.
   */
  renderRoot(root: RendererRoot): RendererRoot {
    this.#roots.push(root);
    associateDestroyableChild(this, root);

    /**
     * A destroyed root must leave `#roots`.
     *
     * If it stays, the root never becomes garbage.
     * The renderer does not become garbage either,
     * because a renderer with roots stays in the global `renderers` list.
     */
    registerDestructor(root, () => {
      if (this.#inRenderTransaction) {
        if (!this.#removedRoots.includes(root)) this.#removedRoots.push(root);
      } else {
        this.#removeRoot(root);
      }
    });

    this.#register();
    this.#renderRootsTransaction();

    return root;
  }

  #renderRootsTransaction(): void {
    /**
     * The `renderRoots` call that is in progress picks up new roots.
     */
    if (this.#inRenderTransaction) return;

    this.#inRenderTransaction = true;
    _beginRenderTransaction();

    let completedWithoutError = false;
    try {
      this.renderRoots();
      completedWithoutError = true;
    } finally {
      /**
       * After an error, mark the state as current.
       * If it stays invalid, the next tick renders again,
       * and that render throws the same error again.
       */
      if (!completedWithoutError) {
        this.#lastRevision = valueForTag(CURRENT_TAG);
      }
      this.#inRenderTransaction = false;
      _endRenderTransaction();
    }
  }

  /**
   * Renders every root, and repeats while a render adds more roots.
   *
   * A component can call `renderComponent` while it renders.
   * The new root waits for the next pass:
   *
   *   pass 1   roots = [a, b]      render a, render b      b adds c
   *   pass 2   roots = [a, b, c]   rerender a, b           render c
   *   stop     pass 2 added no root
   *
   * A rerender of a root with no changes does no DOM work.
   */
  renderRoots(): void {
    let roots = this.#roots;
    let removedRoots = this.#removedRoots;
    let initialRootsLength: number;

    do {
      initialRootsLength = roots.length;

      inTransaction(this.context.env, () => {
        /**
         * `roots.length` is read on each iteration, because a render can
         *
         * - add roots, which this pass skips
         * - remove roots, which makes the array shorter
         */
        for (let i = 0; i < roots.length; i++) {
          let root = roots[i];
          assert('has root', root);

          if (root.destroyed) {
            removedRoots.push(root);
            continue;
          }

          if (i >= initialRootsLength) continue;

          root.render();
        }

        this.#lastRevision = valueForTag(CURRENT_TAG);
      });
    } while (roots.length > initialRootsLength);

    while (removedRoots.length) {
      this.#removeRoot(removedRoots.pop()!);
    }
  }

  #removeRoot(root: RendererRoot): void {
    let roots = this.#roots;
    let rootIndex = roots.indexOf(root);

    if (rootIndex !== -1) {
      roots.splice(rootIndex, 1);
    }

    if (roots.length === 0) {
      this.#deregister();
    }
  }

  #register(): void {
    if (!this.#registered) {
      this.#registered = true;
      register(this.#renderer);
    }
  }

  #deregister(): void {
    if (this.#registered) {
      this.#registered = false;
      deregister(this.#renderer);
    }
  }

  #flushScheduled = false;
  #rafHandle: number | null = null;
  #channel: MessageChannel | null = null;
  #channelArmed = false;
  #flushesThisFrame = 0;
  #lastFrameAt = 0;
  #viaStream = false;

  /**
   * True during the microtask drain that follows a tick. Dirt arriving
   * in that window comes from the tick's own continuations
   * (render-coupled follow-ups: an after-render effect awaiting a
   * microtask before setting state), so the next tick is scheduled at
   * microtask speed; anything later takes the frame-paced legs. This is
   * the same classifier Angular's zoneless scheduler ships
   * (useMicrotaskScheduler + switchToMicrotaskScheduler): semantically
   * exact, no wall clocks, no misclassification under CPU throttle.
   */
  #microtaskWindow = false;

  #closeMicrotaskWindow = () => {
    this.#microtaskWindow = false;
  };

  // scheduling must not allocate per dirt event: dependent chains
  // (render -> effect -> set) re-enter scheduleRevalidate once per step,
  // and per-step closures were measurable GC pressure in exactly that
  // case, so every callback here is persistent
  #microtaskFlush = () => this.#flush(false);

  #frameFlush = () => {
    this.#lastFrameAt = performance.now();
    this.#flush(true);
  };

  /**
   * consecutive ticks that ended still-dirty (state was dirtied while
   * we were rendering). A few settle rounds run at microtask speed for
   * legitimate measure-then-adjust patterns; past that, ticking
   * degrades to the frame-paced stream legs so a pathological
   * render->dirty loop paints between ticks instead of freezing the
   * thread. Replaces the old unbounded flush-until-stable loop.
   */
  #settleRounds = 0;

  #flush(viaFrame: boolean): void {
    if (!this.#flushScheduled) return;

    if (viaFrame) {
      this.#flushesThisFrame = 0;
      this.#rafHandle = null;
    } else {
      if (this.#viaStream) {
        // only stream-scheduled flushes count toward the rAF
        // stand-down: chain flushes are same-task and invisible to
        // frames, and counting them would starve later stream dirt of
        // its macrotask leg
        this.#flushesThisFrame++;
      }
      if (this.#rafHandle !== null) {
        cancelAnimationFrame(this.#rafHandle);
        this.#rafHandle = null;
      }
    }

    this.#viaStream = false;

    // clock semantics: one render per tick, taking whatever has been
    // dirtied so far. Code that keeps dirtying state while we render
    // just accumulates work for the next tick -- the flag stays set
    // through revalidation so mid-render dirt dedupes into this tick's
    // snapshot rather than arming machinery, and clears before the
    // destroy drain, whose destructors may dirty state that genuinely
    // belongs to the next tick.
    let failure: { error: unknown } | null = null;

    try {
      this.revalidate();
    } catch (error) {
      failure = { error };
    }

    /**
     * Clear the flag also after an error.
     *
     * If it stays set, `scheduleRevalidate` returns early forever,
     * and no later change renders.
     */
    this.#flushScheduled = false;

    if (failure !== null) {
      _reportRenderError(failure.error);
    }

    this.#microtaskWindow = true;
    queueMicrotask(this.#closeMicrotaskWindow);

    _drainScheduledDestroys();

    if (this.isValid()) {
      this.#settleRounds = 0;
      schedulerStrategy._onRendererTick();
      resolveRenderPromiseIfSettled();
    } else if (this.#settleRounds < 3) {
      this.#settleRounds++;
      this.#flushScheduled = true;
      queueMicrotask(this.#microtaskFlush);
    } else {
      this.#armStreamTick(performance.now());
    }

    // the quiet edge for the settledness observer (a no-op while the
    // settle rounds above still hold the renderer invalid)
    sampleSettledState();
  }

  /**
   * SPIKE: task-coalesced flushing, zoneless-Angular shaped but
   * adaptive:
   *
   * - a flush is scheduled as a race between an UNCLAMPED macrotask
   *   (MessageChannel -- setTimeout's 4ms nesting clamp would make
   *   render->microtask->set chains crawl) and requestAnimationFrame
   * - every update inside the current task + microtasks coalesces into
   *   one flush; awaited (microtask) update loops stop paying a render
   *   per resume
   * - adaptive frame alignment: when several flushes land within one
   *   frame (a sustained external stream like a worker firehose), the
   *   macrotask leg stands down and flushes ride rAF until the burst
   *   subsides -- unless rAF itself has stopped being serviced (see
   *   below)
   */
  scheduleRevalidate(): void {
    if (this.#flushScheduled) {
      return;
    }

    this.#flushScheduled = true;

    // Dirt inside the post-tick microtask window is render-coupled
    // (chain) work and ticks at microtask speed, like the classic
    // runloop -- this cannot defeat coalescing of awaited update loops,
    // which drain their entire microtask chain before their first tick
    // ever runs. Everything else is stream dirt and takes the
    // frame-paced legs. SSR has no paint to schedule against, so it
    // always ticks on a microtask.
    if (this.#microtaskWindow || typeof requestAnimationFrame !== 'function') {
      queueMicrotask(this.#microtaskFlush);
      return;
    }

    this.#armStreamTick(performance.now());
  }

  /**
   * The frame-paced legs of the clock: a tick arrives at the next
   * rendering opportunity (rAF), raced by an unclamped macrotask that
   * stands down under sustained per-frame bursts so flushes ride the
   * frame.
   */
  #armStreamTick(now: number): void {
    this.#flushScheduled = true;
    this.#viaStream = true;
    this.#rafHandle = requestAnimationFrame(this.#frameFlush);

    // The stand-down only applies while rAF is actually being serviced:
    // backgrounded/occluded pages stop firing rAF entirely, and since
    // the per-frame counter is only reset by a frame firing, standing
    // the macrotask leg down there would strand all rendering until the
    // tab becomes visible again.
    const rafStarved = now - this.#lastFrameAt > 250;

    if (this.#flushesThisFrame < 3 || rafStarved) {
      if (this.#channel === null) {
        this.#channel = new MessageChannel();
        this.#channel.port1.onmessage = () => {
          this.#channelArmed = false;
          this.#flush(false);
        };
      }

      if (!this.#channelArmed) {
        this.#channelArmed = true;
        this.#channel.port2.postMessage(null);
      }
    }
  }

  /**
   * True when there is nothing to render:
   * no roots, or no tracked value changed after the last render.
   *
   * `CURRENT_TAG` stands for every tag,
   * so one changed value anywhere in the app makes every renderer invalid.
   * Each root then finds out for itself if the change applies to it.
   */
  isValid(): boolean {
    return this.#roots.length === 0 || validateTag(CURRENT_TAG, this.#lastRevision);
  }

  revalidate(): void {
    if (this.isValid()) {
      return;
    }
    this.#renderRootsTransaction();
  }

  clearAllRoots(): void {
    let roots = this.#roots;
    for (let root of roots) {
      destroy(root);
    }

    this.#removedRoots.length = 0;
    this.#roots = [];

    this.#deregister();
  }
}

/**
 * ----------------------------------------------------------------------------
 * BaseRenderer
 * ----------------------------------------------------------------------------
 */

export class BaseRenderer {
  /**
   * Creates a renderer that has no router.
   *
   * Its resolver does not know `{{outlet}}` and `{{mount}}`.
   * The `Renderer` in `./renderer` adds those.
   */
  static strict(
    owner: object,
    document: SimpleDocument | Document,
    options: { isInteractive: boolean; hasDOM?: boolean }
  ) {
    return new BaseRenderer(
      owner,
      { hasDOM: hasDOM, ...options },
      document as SimpleDocument,
      new ResolverImpl(),
      clientBuilder
    );
  }

  readonly state: RendererState;

  constructor(
    owner: object,
    envOptions: { isInteractive: boolean; hasDOM: boolean },
    document: SimpleDocument,
    resolver: ClassicResolver,
    builder: IBuilder
  ) {
    let sharedArtifacts = artifacts();

    /**
     * SAFETY: are there consequences for being looser with *this* owner?
     *         the public API for `owner` is kinda `Partial<InternalOwner>`
     *         aka: implement only what you need.
     *         But for actual ember apps, you *need* to implement everything
     *         an app needs (which will actually change and become less over time)
     */
    let env = new EmberEnvironmentDelegate(owner as InternalOwner, envOptions.isInteractive);
    let options = runtimeOptions({ document }, env, sharedArtifacts, resolver);
    let context = new EvaluationContextImpl(
      sharedArtifacts,
      (heap) => new RuntimeOpImpl(heap),
      options
    );

    this.state = new RendererState(this, { owner, context, builder });
  }

  get debugRenderTree(): DebugRenderTree {
    let { debugRenderTree } = this.state.env;

    assert(
      'Attempted to access the DebugRenderTree, but it did not exist. Is the Ember Inspector open?',
      debugRenderTree
    );

    return debugRenderTree;
  }

  isValid(): boolean {
    return this.state.isValid();
  }

  destroy() {
    destroy(this);
  }

  render(
    component: object,
    options: { into: IntoTarget; args?: Record<string, unknown> }
  ): RendererRoot {
    const root = new ComponentRootState(this.state, component, {
      args: options.args,
      into: toCursor(options.into),
    });
    return this.state.renderRoot(root);
  }

  rerender(): void {
    this.state.scheduleRevalidate();
  }
}

/**
 * ----------------------------------------------------------------------------
 * Scheduler hooks
 * ----------------------------------------------------------------------------
 *
 * A changed tag tells every registered renderer to schedule a tick:
 *
 *   tag dirtied ───► rerender()   each renderer arms one flush
 *     │
 *     ▼
 *   flush           `revalidate` renders the roots,
 *     │             then pending destructors run
 *     ▼
 *   valid?          yes → resolve `renderSettled()`
 *                   no  → up to 3 more ticks on a microtask,
 *                         then ticks wait for the next frame
 */

export function _resetRenderers() {
  renderers.length = 0;
}

function register(renderer: BaseRenderer): void {
  assert('Cannot register the same renderer twice', renderers.indexOf(renderer) === -1);
  renderers.push(renderer);
}

function deregister(renderer: BaseRenderer): void {
  let index = renderers.indexOf(renderer);
  assert('Cannot deregister unknown unregistered renderer', index !== -1);
  renderers.splice(index, 1);
}

// SPIKE (RFC 957 end state): tag invalidation notifies the renderer's
// scheduler directly -- there is no runloop in the render path. This
// replaces the classic wiring where every dirty tag spun up a
// backburner autorun whose `begin` hook rerendered the renderers.
_setNotifyRevalidate(() => {
  for (let renderer of renderers) {
    renderer.rerender();
  }

  // the pending edge for the settledness observer
  sampleSettledState();
});

// Settledness edges. Work is outstanding while any renderer awaits its
// flush or destruction awaits its drain -- the window classic's autorun
// instance covered. Rather than exporting that level as a probe, the
// renderer reports its EDGES to a single observer (test infrastructure
// registers a bridge that translates them into an @ember/test-waiters
// waiter, folding rendering into the one settledness protocol the
// ecosystem already has). The level is sampled at every site that can
// change it; with no observer registered the sites pay one null check.
let settledObserver: ((pending: boolean) => void) | null = null;
let observedPending = false;

function sampleSettledState(): void {
  if (settledObserver === null) return;

  const pending = renderers.some((renderer) => !renderer.isValid()) || _hasScheduledDestroys();

  if (pending !== observedPending) {
    observedPending = pending;
    settledObserver(pending);
  }
}

export function _onRenderSettledChange(observer: (pending: boolean) => void): void {
  settledObserver = observer;
  observedPending = false;
  sampleSettledState();
}

_setDestroyQueueObserver(sampleSettledState);

// The default @ember/scheduler strategy IS this clock: awaited phases
// request a tick here (a clean renderer revalidates as a no-op and the
// tick still arrives pre-paint), and every tick that leaves the
// renderer valid drives the strategy's phase windows below.
schedulerStrategy._setTickRequester(() => {
  for (let renderer of renderers) {
    renderer.rerender();
  }
});

interface RenderSettledDeferred {
  promise: Promise<void>;
  resolve: () => void;
  reject: (error: unknown) => void;
}

let renderSettledDeferred: RenderSettledDeferred | null = null;

/**
 * A render error that no `renderSettled()` call has received yet.
 */
let unclaimedRenderError: { error: unknown } | null = null;

/**
 * Reports an error of scheduled work that has no caller to throw to:
 * a scheduler tick, the outlet render of a transition,
 * or a job of an `@ember/runloop` queue.
 *
 * The run loop threw such an error out of the `run` call
 * that scheduled the work.
 * With microtasks, nothing waits on that call.
 *
 * 1. A pending `renderSettled()` promise rejects with the error.
 * 2. Else the next `renderSettled()` call rejects with it.
 *    `visit()` makes that call after its transition resolves.
 * 3. If no call takes it before the next task,
 *    `Ember.onerror` gets it, or it is thrown as an uncaught error.
 */
export function _reportRenderError(error: unknown): void {
  if (renderSettledDeferred !== null) {
    let { reject } = renderSettledDeferred;
    renderSettledDeferred = null;
    reject(error);
    return;
  }

  let report = { error };
  unclaimedRenderError = report;

  setTimeout(() => {
    if (unclaimedRenderError !== report) return;

    unclaimedRenderError = null;

    let onerror = getOnerror();

    if (onerror) {
      onerror(error);
    } else {
      throw error;
    }
  });
}

_setScheduledErrorHandler(_reportRenderError);
/*
  Returns a promise which will resolve when rendering has settled. Settled in
  this context is defined as when all of the tags in use are "current" (e.g.
  `renderers.every(r => r._isValid())`). Resolution is attempted at the end
  of every scheduler flush; if nothing is dirty when this is called, it
  settles on a microtask.

  @method renderSettled
  @returns {Promise<void>} a promise which fulfills when rendering has settled
*/
export function renderSettled() {
  if (unclaimedRenderError !== null) {
    let { error } = unclaimedRenderError;
    unclaimedRenderError = null;
    return Promise.reject(error);
  }

  if (renderSettledDeferred === null) {
    let resolve!: () => void;
    let reject!: (error: unknown) => void;
    let promise = new Promise<void>((res, rej) => {
      resolve = res;
      reject = rej;
    });
    renderSettledDeferred = { promise, resolve, reject };
    // Resolution belongs to the end of a scheduler flush -- classic
    // resolved at the end of the next runloop flush, whose render queue
    // had already run. Request a tick (a no-op revalidation when
    // nothing is dirty) and the flush resolves on its way out; work
    // that lands before that tick, like an un-awaited render() call
    // dirtying the renderer, coalesces into the same flush and is
    // rendered before resolution. With no renderers yet (pre-boot),
    // settle on a microtask.
    if (renderers.length === 0) {
      queueMicrotask(resolveRenderPromiseIfSettled);
    } else {
      for (let renderer of renderers) {
        renderer.rerender();
      }
    }
  }

  return renderSettledDeferred.promise;
}

function resolveRenderPromiseIfSettled() {
  if (renderSettledDeferred === null) return;

  for (let renderer of renderers) {
    if (!renderer.isValid()) return;
  }

  let resolve = renderSettledDeferred.resolve;
  renderSettledDeferred = null;
  resolve();
}

/**
 * ----------------------------------------------------------------------------
 * renderComponent
 * ----------------------------------------------------------------------------
 */

/**
 * The returned object from `renderComponent`
 * @public
 * @module @ember/renderer
 */
export interface RenderResult {
  /**
   * Destroys the render tree and removes all rendered content from the element rendered into
   */
  destroy(): void;
}

interface RenderComponentEnv {
  /**
   * When false, modifiers will not run.
   */
  isInteractive?: boolean;
  /**
   * All other options are forwarded to the underlying renderer.
   * (its API is currently private and out of scope for this RFC,
   *  so passing additional things here is also considered private API)
   */
  [rendererOption: string]: unknown;
}

interface LastRender {
  result: RenderResult;
  /**
   * `undefined` when the render waits for a render transaction to get to it.
   */
  glimmerResult: GlimmerRenderResult | undefined;
}

/**
 * One renderer per owner.
 *
 * Two renderers for one owner have two `EvaluationContext`s,
 * and their tracking frames can conflict.
 */
const RENDERER_FOR_OWNER = new WeakMap<object, BaseRenderer>();

/**
 * The last `renderComponent` call for each element.
 * The next call for the same element replaces that content.
 *
 * The key is the element, also when the caller passes a `Cursor`.
 * A `Cursor` is a new object on each call, and it fails during application teardown.
 */
const LAST_RENDER_INTO = new WeakMap<Element | SimpleElement, LastRender>();

/**
 * The application seeds its `renderer:-dom` service which allows for
 * router-aware resolver to resolve {{mount}}
 */
export function setRenderer(owner: object, renderer: BaseRenderer): void {
  RENDERER_FOR_OWNER.set(owner, renderer);
}

/**
 * `env` applies only to the first render for an owner.
 * Later renders use the renderer that the first render created.
 */
function rendererFor(owner: object, env: RenderComponentEnv | undefined): BaseRenderer {
  let renderer = RENDERER_FOR_OWNER.get(owner);

  if (!renderer) {
    /**
     * SAFETY: we should figure out what we need out of a `document` and narrow the API.
     *         this exercise should also end up beginning to define what we need for CLI rendering (or to other outputs)
     */
    let document =
      env && 'document' in env
        ? (env['document'] as SimpleDocument | Document)
        : globalThis.document;

    renderer = BaseRenderer.strict(owner, document, {
      ...env,
      isInteractive: env?.isInteractive ?? true,
      hasDOM: env && 'hasDOM' in env ? Boolean(env['hasDOM']) : true,
    });
    associateDestroyableChild(owner, renderer);
    RENDERER_FOR_OWNER.set(owner, renderer);
  }

  return renderer;
}

const isCursor = (into: IntoTarget): into is Cursor => 'element' in into;

const isDOMElement = (into: IntoTarget): into is Element => 'innerHTML' in into;

function toCursor(into: IntoTarget): Cursor {
  return isCursor(into) ? into : { element: into as SimpleElement, nextSibling: null };
}

/**
 * Makes room for a render into `element`, and returns where to render.
 *
 * A second `renderComponent` call for one element replaces the first
 * ([RFC 1099](https://github.com/emberjs/rfcs/blob/main/text/1099-renderComponent.md)).
 * `destroy()` only schedules the removal of the old nodes,
 * so they are still in the DOM when the new content renders.
 * The new content goes before the first old node, and keeps that position:
 *
 *   start                   <into> x a1 a2 y </into>      `a` is the last render
 *   destroy a (scheduled)   <into> x a1 a2 y </into>
 *   render b before a1      <into> x b1 b2 a1 a2 y </into>
 *   removal of a runs       <into> x b1 b2 y </into>
 *
 * `x` and `y` are nodes that `renderComponent` did not make.
 *
 * For the first render into a DOM element, there is nothing to destroy.
 * That render clears the element.
 * A `Cursor` target is never cleared.
 */
function replaceLastRender(into: IntoTarget, element: Element | SimpleElement): IntoTarget {
  let last = LAST_RENDER_INTO.get(element);

  if (last?.glimmerResult) {
    last.result.destroy();

    return { element: element as SimpleElement, nextSibling: last.glimmerResult.firstNode() };
  }

  if (!last && isDOMElement(into)) {
    /**
     * We have to clear the element before we can render in to it again.
     * But CSP + the Trusted Types API has some constraints on how we can do this.
     *
     * - https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/trusted-types
     * - https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/require-trusted-types-for
     * - https://developer.mozilla.org/en-US/docs/Web/API/Trusted_Types_API
     *
     * `replaceChildren()` clears the element as other techniques do (such as setting `innerHTML`)
     * and with the same performance.
     */
    into.replaceChildren();
  }

  return into;
}

/**
 * Render a component into a DOM element.
 *
 * @method renderComponent
 * @static
 * @for @ember/renderer
 * @param {Object} component The component to render.
 * @param {Object} options
 * @param {Element} options.into Where to render the component in to.
 * @param {Object} [options.owner] Optionally specify the owner to use. This will be used for injections, and overall cleanup.
 * @param {Object} [options.env] Optional renderer configuration
 * @param {Object} [options.args] Optionally pass args in to the component. These may be reactive as long as it is an object or object-like
 * @public
 */
export function renderComponent(
  /**
   * The component definition to render.
   *
   * Any component that has had its manager registered is valid.
   * For the component-types that ship with ember, manager registration
   * does not need to be worried about.
   */
  component: object,
  {
    owner = {},
    env,
    into,
    args,
  }: {
    /**
     * The element to render the component in to.
     */
    into: IntoTarget;

    /**
     * Optional owner. Defaults to `{}`, can be any object, but will need to implement the [Owner](https://api.emberjs.com/ember/release/classes/Owner) API for components within this render tree to access services.
     */
    owner?: object;
    /**
     * Optionally configure the rendering environment
     */
    env?: RenderComponentEnv;

    /**
     * These args get passed to the rendered component
     *
     * If your args are reactive, re-rendering will happen automatically.
     *
     */
    args?: Record<string, unknown>;
  }
): RenderResult {
  let renderer = rendererFor(owner, env);
  let element = isCursor(into) ? into.element : into;

  let root = renderer.render(component, { into: replaceLastRender(into, element), args });
  let glimmerResult = root.result;
  let result: RenderResult = {
    destroy() {
      destroy(root);
    },
  };

  LAST_RENDER_INTO.set(element, { result, glimmerResult });

  if (glimmerResult) {
    /**
     * A later render into the same element can own the entry at this time.
     * Delete the entry only if it still belongs to this render.
     */
    registerDestructor(glimmerResult, () => {
      if (LAST_RENDER_INTO.get(element)?.glimmerResult === glimmerResult) {
        LAST_RENDER_INTO.delete(element);
      }
    });
  }

  return result;
}
