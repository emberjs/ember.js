import { DEPRECATIONS } from '@ember/-internals/deprecations';
import { expectDeprecation } from './ember-dev/deprecation';

/**
  Expects the `deprecate-readonly-helper` deprecation for the rest of the test.

  While the deprecation is not enabled, this expects nothing. The usual
  `expectDeprecation(message, false)` form expects no deprecations at all, and
  that conflicts with a test that expects other deprecations.
*/
export function expectReadonlyHelperDeprecation(): void {
  if (DEPRECATIONS.DEPRECATE_READONLY_HELPER.isEnabled) {
    expectDeprecation(/The `readonly` template helper is deprecated/);
  }
}
