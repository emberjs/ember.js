import { AbstractTestCase } from 'internal-test-helpers';
import { runArrayTests } from '../../../../../../../@ember/-internals/runtime/tests/helpers/array';

if (!import.meta.env?.UNSTABLE_EMBER_DROP_CLASSIC_FEATURES) {
  class PushObjectsTests extends AbstractTestCase {
    '@test should raise exception if not Iterable is passed to pushObjects'() {
      let obj = this.newObject([]);

      expectAssertion(() => obj.pushObjects('string'));
    }
  }

  runArrayTests(
    'without UNSTABLE_EMBER_DROP_CLASSIC_FEATURES: pushObjects',
    PushObjectsTests,
    'MutableArray',
    'NativeArray',
    'ArrayProxy'
  );
}
