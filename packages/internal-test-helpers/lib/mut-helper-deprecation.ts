import { DEPRECATIONS } from '@ember/-internals/deprecations';
import { expectDeprecation } from './ember-dev/deprecation';

/**
  Expects the `deprecate-mut-helper` deprecation for the rest of the test.

  Call it first in a test that renders the `mut` helper.

  While the deprecation is not enabled, this expects nothing.
  It can sit next to `expectClassicComponentDeprecation()` in the same test.
*/
export function expectMutHelperDeprecation(): void {
  if (DEPRECATIONS.DEPRECATE_MUT_HELPER.isEnabled) {
    expectDeprecation(/The `mut` template helper is deprecated/);
  }
}
