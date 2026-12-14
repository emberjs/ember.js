import { DEPRECATIONS, deprecateUntil } from '@ember/-internals/deprecations';
import {
  addObserver as metalAddObserver,
  removeObserver as metalRemoveObserver,
} from '@ember/-internals/metal/lib/observer';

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
