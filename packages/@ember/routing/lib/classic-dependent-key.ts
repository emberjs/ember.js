import { dependentKeyCompat } from '@ember/object/compat';

/**
  A `@computed` property can depend on a native getter of the router
  services only through `dependentKeyCompat`. With the flag, the getters
  stay plain.
*/
export const classicDependentKey = (
  import.meta.env?.UNSTABLE_EMBER_DROP_CLASSIC_FEATURES
    ? (_target: unknown, _key: unknown, desc?: PropertyDescriptor) => desc
    : dependentKeyCompat
) as typeof dependentKeyCompat;
