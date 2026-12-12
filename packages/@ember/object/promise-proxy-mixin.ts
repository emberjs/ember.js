import { get } from '@ember/-internals/metal/lib/property_get';
import setProperties from '@ember/-internals/metal/lib/set_properties';
import computed from '@ember/-internals/metal/lib/computed';
import { InternalMixin } from '@ember/object/mixin-internal';
import { DEPRECATIONS, deprecateUntil } from '@ember/-internals/deprecations';
import type { AnyFn, MethodNamesOf } from '@ember/-internals/utility-types';
import type RSVP from 'rsvp';
import type CoreObject from '@ember/object/core';

/**
  @module @ember/object/promise-proxy-mixin
  @deprecated
*/

// RSVP Promise internal state constants (see rsvp/lib/rsvp/-internal.js).
// Exposing these as local constants avoids importing private RSVP internals
// while still letting us synchronously fast-path already-settled promises.
const RSVP_STATE_FULFILLED = 1;
const RSVP_STATE_REJECTED = 2;

function tap<T>(proxy: PromiseProxyMixin<T>, promise: RSVP.Promise<T>) {
  setProperties(proxy, {
    isFulfilled: false,
    isRejected: false,
  });

  // GXT fast-path (GXT builds only): when the supplied promise is already-settled (RSVP sets
  // `_state` synchronously for `Promise.resolve(x)` and friends), mirror the
  // fulfillment onto the proxy immediately. In classic Ember, the backburner
  // `actions` queue would have run the `.then` callback before the render
  // queue flushed; under GXT we render synchronously from `runAppend`, so we
  // must populate `content` before the first render pass rather than waiting
  // for the microtask/backburner flush.
  const settledPromise = promise as RSVP.Promise<T> & {
    _state?: number;
    _result?: unknown;
  };
  if (
    __GXT_MODE__ &&
    settledPromise &&
    typeof settledPromise === 'object' &&
    !(proxy as unknown as CoreObject).isDestroyed &&
    !(proxy as unknown as CoreObject).isDestroying
  ) {
    if (settledPromise._state === RSVP_STATE_FULFILLED) {
      setProperties(proxy, {
        content: settledPromise._result as T,
        isFulfilled: true,
      });
    } else if (settledPromise._state === RSVP_STATE_REJECTED) {
      setProperties(proxy, {
        reason: settledPromise._result,
        isRejected: true,
      });
    }
  }

  return promise.then(
    (value) => {
      if (
        !(proxy as unknown as CoreObject).isDestroyed &&
        !(proxy as unknown as CoreObject).isDestroying
      ) {
        setProperties(proxy, {
          content: value,
          isFulfilled: true,
        });
      }
      return value;
    },
    (reason) => {
      if (
        !(proxy as unknown as CoreObject).isDestroyed &&
        !(proxy as unknown as CoreObject).isDestroying
      ) {
        setProperties(proxy, {
          reason,
          isRejected: true,
        });
      }
      throw reason;
    },
    'Ember: PromiseProxy'
  );
}

/**
  A low level mixin making ObjectProxy promise-aware.

  ```javascript
  import { resolve } from 'rsvp';
  import $ from 'jquery';
  import ObjectProxy from '@ember/object/proxy';
  import PromiseProxyMixin from '@ember/object/promise-proxy-mixin';

  let ObjectPromiseProxy = ObjectProxy.extend(PromiseProxyMixin);

  let proxy = ObjectPromiseProxy.create({
    promise: resolve($.getJSON('/some/remote/data.json'))
  });

  proxy.then(function(json){
     // the json
  }, function(reason) {
     // the reason why you have no json
  });
  ```

  the proxy has bindable attributes which
  track the promises life cycle

  ```javascript
  proxy.get('isPending')   //=> true
  proxy.get('isSettled')  //=> false
  proxy.get('isRejected')  //=> false
  proxy.get('isFulfilled') //=> false
  ```

  When the $.getJSON completes, and the promise is fulfilled
  with json, the life cycle attributes will update accordingly.
  Note that $.getJSON doesn't return an ECMA specified promise,
  it is useful to wrap this with an `RSVP.resolve` so that it behaves
  as a spec compliant promise.

  ```javascript
  proxy.get('isPending')   //=> false
  proxy.get('isSettled')   //=> true
  proxy.get('isRejected')  //=> false
  proxy.get('isFulfilled') //=> true
  ```

  As the proxy is an ObjectProxy, and the json now its content,
  all the json properties will be available directly from the proxy.

  ```javascript
  // Assuming the following json:
  {
    firstName: 'Stefan',
    lastName: 'Penner'
  }

  // both properties will accessible on the proxy
  proxy.get('firstName') //=> 'Stefan'
  proxy.get('lastName')  //=> 'Penner'
  ```

  @class PromiseProxyMixin
  @public
  @deprecated Use native `async`/`await` and promises directly instead.
*/
interface PromiseProxyMixin<T> {
  /**
    If the proxied promise is rejected this will contain the reason
    provided.

    @property reason
    @default null
    @public
  */
  reason: unknown;

  /**
    Once the proxied promise has settled this will become `false`.

    @property isPending
    @default true
    @public
  */
  readonly isPending: boolean;
  /**
    Once the proxied promise has settled this will become `true`.

    @property isSettled
    @default false
    @public
  */
  readonly isSettled: boolean;

  /**
    Will become `true` if the proxied promise is rejected.

    @property isRejected
    @default false
    @public
  */
  isRejected: boolean;
  /**
    Will become `true` if the proxied promise is fulfilled.

    @property isFulfilled
    @default false
    @public
  */
  isFulfilled: boolean;

  /**
    The promise whose fulfillment value is being proxied by this object.

    This property must be specified upon creation, and should not be
    changed once created.

    Example:

    ```javascript
    import ObjectProxy from '@ember/object/proxy';
    import PromiseProxyMixin from '@ember/object/promise-proxy-mixin';

    ObjectProxy.extend(PromiseProxyMixin).create({
      promise: <thenable>
    });
    ```

    @property promise
    @public
  */
  promise: Promise<T>;

  /**
    An alias to the proxied promise's `then`.

    See RSVP.Promise.then.

    @method then
    @param {Function} callback
    @return {RSVP.Promise}
    @public
  */
  then: this['promise']['then'];
  /**
    An alias to the proxied promise's `catch`.

    See RSVP.Promise.catch.

    @method catch
    @param {Function} callback
    @return {RSVP.Promise}
    @since 1.3.0
    @public
  */
  catch: this['promise']['catch'];
  /**
    An alias to the proxied promise's `finally`.

    See RSVP.Promise.finally.

    @method finally
    @param {Function} callback
    @return {RSVP.Promise}
    @since 1.3.0
    @public
  */
  finally: this['promise']['finally'];
}
const PromiseProxyMixin = InternalMixin.create({
  init() {
    this._super(...arguments);

    deprecateUntil(
      '`PromiseProxyMixin` is deprecated. Use native `async`/`await` and promises directly, tracking the loading state on your own class instead.',
      DEPRECATIONS.DEPRECATE_PROMISE_PROXY_MIXIN
    );
  },

  reason: null,

  isPending: computed('isSettled', function () {
    return !get(this, 'isSettled');
  }).readOnly(),

  isSettled: computed('isRejected', 'isFulfilled', function () {
    return get(this, 'isRejected') || get(this, 'isFulfilled');
  }).readOnly(),

  isRejected: false,

  isFulfilled: false,

  promise: computed({
    get() {
      throw new Error("PromiseProxy's promise must be set");
    },
    set(_key, promise: RSVP.Promise<unknown>) {
      return tap(this, promise);
    },
  }),

  then: promiseAlias('then'),

  catch: promiseAlias('catch'),

  finally: promiseAlias('finally'),
});

function promiseAlias<T, N extends MethodNamesOf<Promise<T>>>(name: N) {
  return function (this: PromiseProxyMixin<T>, ...args: Parameters<Promise<T>[N]>) {
    let promise = get(this, 'promise');

    // We need this cast because `Parameters` is deferred so that it is not
    // possible for TS to see it will always produce the right type. However,
    // since `AnyFn` has a rest type, it is allowed. See discussion on [this
    // issue](https://github.com/microsoft/TypeScript/issues/47615).
    return (promise[name] as AnyFn)(...args);
  };
}

const ExportedPromiseProxyMixin = (
  import.meta.env?.UNSTABLE_EMBER_DROP_CLASSIC_FEATURES ? undefined : PromiseProxyMixin
) as typeof PromiseProxyMixin;
type ExportedPromiseProxyMixin<T> = PromiseProxyMixin<T>;

export default ExportedPromiseProxyMixin;
