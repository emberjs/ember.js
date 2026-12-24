import { applyMixins, moduleFor } from 'internal-test-helpers';

import { IfUnlessHelperTest } from '../../../../../../../../@ember/-internals/glimmer/tests/utils/shared-conditional-tests';
import {
  IfUnlessWithTestCases,
  TogglingHelperTestCases,
} from '../../utils/shared-conditional-tests';

if (!import.meta.env?.UNSTABLE_EMBER_DROP_CLASSIC_FEATURES) {
  class ClassicIfUnlessHelperTest extends IfUnlessHelperTest {}

  applyMixins(ClassicIfUnlessHelperTest, ...IfUnlessWithTestCases, TogglingHelperTestCases);

  moduleFor(
    'without UNSTABLE_EMBER_DROP_CLASSIC_FEATURES: Helpers test: nested {{if}} helpers (returning truthy values)',
    class extends ClassicIfUnlessHelperTest {
      templateFor({ cond, truthy, falsy }) {
        return `{{if (if ${cond} ${cond} false) ${truthy} ${falsy}}}`;
      }
    }
  );

  moduleFor(
    'without UNSTABLE_EMBER_DROP_CLASSIC_FEATURES: Helpers test: nested {{if}} helpers (returning falsy values)',
    class extends ClassicIfUnlessHelperTest {
      templateFor({ cond, truthy, falsy }) {
        return `{{if (if ${cond} true ${cond}) ${truthy} ${falsy}}}`;
      }
    }
  );

  moduleFor(
    'without UNSTABLE_EMBER_DROP_CLASSIC_FEATURES: Helpers test: {{if}} used with another helper',
    class extends ClassicIfUnlessHelperTest {
      wrapperFor(templates) {
        return `{{concat ${templates.join(' ')}}}`;
      }

      templateFor({ cond, truthy, falsy }) {
        return `(if ${cond} ${truthy} ${falsy})`;
      }
    }
  );

  moduleFor(
    'without UNSTABLE_EMBER_DROP_CLASSIC_FEATURES: Helpers test: {{if}} used in attribute position',
    class extends ClassicIfUnlessHelperTest {
      wrapperFor(templates) {
        return `<div data-foo="${templates.join('')}" />`;
      }

      templateFor({ cond, truthy, falsy }) {
        return `{{if ${cond} ${truthy} ${falsy}}}`;
      }

      textValue() {
        return this.$('div').attr('data-foo');
      }
    }
  );

  moduleFor(
    'without UNSTABLE_EMBER_DROP_CLASSIC_FEATURES: Helpers test: inline {{if}} and {{unless}} without the inverse argument',
    class extends ClassicIfUnlessHelperTest {
      templateFor({ cond, truthy, falsy }) {
        return `{{if ${cond} ${truthy}}}{{unless ${cond} ${falsy}}}`;
      }
    }
  );

  moduleFor(
    'without UNSTABLE_EMBER_DROP_CLASSIC_FEATURES: Helpers test: nested {{unless}} helpers (returning truthy values)',
    class extends ClassicIfUnlessHelperTest {
      templateFor({ cond, truthy, falsy }) {
        return `{{unless (unless ${cond} false ${cond}) ${falsy} ${truthy}}}`;
      }
    }
  );

  moduleFor(
    'without UNSTABLE_EMBER_DROP_CLASSIC_FEATURES: Helpers test: nested {{unless}} helpers (returning falsy values)',
    class extends ClassicIfUnlessHelperTest {
      templateFor({ cond, truthy, falsy }) {
        return `{{unless (unless ${cond} ${cond} true) ${falsy} ${truthy}}}`;
      }
    }
  );

  moduleFor(
    'without UNSTABLE_EMBER_DROP_CLASSIC_FEATURES: Helpers test: {{unless}} used with another helper',
    class extends ClassicIfUnlessHelperTest {
      wrapperFor(templates) {
        return `{{concat ${templates.join(' ')}}}`;
      }

      templateFor({ cond, truthy, falsy }) {
        return `(unless ${cond} ${falsy} ${truthy})`;
      }
    }
  );

  moduleFor(
    'without UNSTABLE_EMBER_DROP_CLASSIC_FEATURES: Helpers test: {{unless}} used in attribute position',
    class extends ClassicIfUnlessHelperTest {
      wrapperFor(templates) {
        return `<div data-foo="${templates.join('')}" />`;
      }

      templateFor({ cond, truthy, falsy }) {
        return `{{unless ${cond} ${falsy} ${truthy}}}`;
      }

      textValue() {
        return this.$('div').attr('data-foo');
      }
    }
  );
}
