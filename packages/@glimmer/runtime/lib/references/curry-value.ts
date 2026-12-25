import { DEBUG } from '@glimmer/env';
import type {
  CapturedArguments,
  ClassicResolver,
  CurriedType,
  Dict,
  Maybe,
  Nullable,
  Owner,
} from '@glimmer/interfaces';
import type { Reference } from '@glimmer/reference/lib/reference';
import { CURRIED_COMPONENT } from '@glimmer/constants/lib/curried';
import { expect } from '@glimmer/debug-util/lib/platform-utils';
import { createComputeRef, valueForRef } from '@glimmer/reference/lib/reference';
import { isIndexable } from '@glimmer/util/lib/collections';

import { curry, isCurriedType } from '../curried-value';

export default function createCurryRef(
  type: CurriedType,
  inner: Reference,
  owner: Owner,
  args: Nullable<CapturedArguments>,
  resolver: Nullable<ClassicResolver>,
  isStrict: boolean
) {
  let initialized = false;
  let lastValue: Maybe<Dict> | string;
  let curriedDefinition: object | string | null = null;

  return createComputeRef(() => {
    let value = valueForRef(inner) as Maybe<Dict> | string;

    if (initialized && value === lastValue) {
      return curriedDefinition;
    }

    if (isCurriedType(value, type)) {
      curriedDefinition = args ? curry(type, value, owner, args) : value;
    } else if (type === CURRIED_COMPONENT && typeof value === 'string' && value) {
      // Only components should enter this path, as helpers and modifiers do not
      // support string based resolution

      if (DEBUG) {
        if (isStrict) {
          throw new Error(
            `Attempted to resolve a dynamic component with a string definition, \`${value}\` in a strict mode template. In strict mode, using strings to resolve component definitions is prohibited. You can instead import the component definition and use it directly.`
          );
        }

        let resolvedDefinition =
          expect(
            resolver,
            'BUG: expected resolver for curried component definitions'
          ).lookupComponent?.(value, owner) ?? null;

        if (!resolvedDefinition) {
          throw new Error(
            `Attempted to resolve \`${value}\`, which was expected to be a component, but nothing was found.`
          );
        }
      }

      curriedDefinition = curry(type, value, owner, args);
    } else if (isIndexable(value)) {
      curriedDefinition = curry(type, value, owner, args);
    } else {
      curriedDefinition = null;
    }

    lastValue = value;
    initialized = true;

    return curriedDefinition;
  });
}
