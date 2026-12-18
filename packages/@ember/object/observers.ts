import { DEPRECATIONS, deprecateUntil } from '@ember/-internals/deprecations';
import {
  addObserver as metalAddObserver,
  removeObserver as metalRemoveObserver,
} from '@ember/-internals/metal/lib/observer';

/**
@module @ember/object
*/

/**
  Calls `method` on `target` when `path` on `obj` changes.

  @method addObserver
  @static
  @for @ember/object/observers
  @param obj
  @param {String} path
  @param {Object|Function} target
  @param {Function|String} [method]
  @public
  @deprecated Use tracked properties and getters instead. See https://deprecations.emberjs.com/id/deprecate-ember-object-observers
*/
export function addObserver(
  obj: any,
  path: string,
  target: object | Function | null,
  method?: string | Function,
  sync?: boolean
): void {
  deprecateUntil(
    '`addObserver` from `@ember/object/observers` is deprecated. Use tracked properties and getters instead.',
    DEPRECATIONS.DEPRECATE_EMBER_OBJECT_OBSERVERS
  );

  metalAddObserver(obj, path, target, method, sync);
}

/**
  Removes an observer that `addObserver` added.

  @method removeObserver
  @static
  @for @ember/object/observers
  @param obj
  @param {String} path
  @param {Object|Function} target
  @param {Function|String} [method]
  @public
  @deprecated Use tracked properties and getters instead. See https://deprecations.emberjs.com/id/deprecate-ember-object-observers
*/
export function removeObserver(
  obj: any,
  path: string,
  target: object | Function | null,
  method?: string | Function,
  sync?: boolean
): void {
  deprecateUntil(
    '`removeObserver` from `@ember/object/observers` is deprecated. Use tracked properties and getters instead.',
    DEPRECATIONS.DEPRECATE_EMBER_OBJECT_OBSERVERS
  );

  metalRemoveObserver(obj, path, target, method, sync);
}
