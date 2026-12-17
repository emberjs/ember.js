import Route from '@ember/routing/route';
import { QueryParamTestCase, moduleFor } from 'internal-test-helpers';

/*
  The merge of `queryParams` across `Route.extend` calls is classic API. The
  `UNSTABLE_EMBER_DROP_CLASSIC_FEATURES` build flag removes it, so these tests run only
  in builds without the flag.
*/
if (!import.meta.env?.UNSTABLE_EMBER_DROP_CLASSIC_FEATURES) {
  moduleFor(
    'without UNSTABLE_EMBER_DROP_CLASSIC_FEATURES: Query Params - main (classic)',
    class extends QueryParamTestCase {
      async ["@test warn user that Route's queryParams configuration must be an Object, not an Array"](
        assert
      ) {
        assert.expect(1);

        this.add(
          'route:application',
          Route.extend({
            queryParams: [{ commitBy: { replace: true } }],
          })
        );

        await assert.rejectsAssertion(
          this.visit('/'),
          'You passed in `[{"commitBy":{"replace":true}}]` as the value for `queryParams` but `queryParams` cannot be an Array'
        );
      }
    }
  );
}
