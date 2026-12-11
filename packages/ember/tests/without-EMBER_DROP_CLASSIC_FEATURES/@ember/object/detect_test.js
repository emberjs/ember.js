import EmberObject from '@ember/object';
import { moduleFor, AbstractTestCase } from 'internal-test-helpers';

if (!import.meta.env?.UNSTABLE_EMBER_DROP_CLASSIC_FEATURES) {
  moduleFor(
    'without UNSTABLE_EMBER_DROP_CLASSIC_FEATURES: system/object/detect',
    class extends AbstractTestCase {
      ['@test detect detects classes correctly'](assert) {
        let A = class extends EmberObject {};
        let B = class extends A {};
        let C = class extends A {};

        assert.ok(EmberObject.detect(EmberObject), 'EmberObject is an EmberObject class');
        assert.ok(EmberObject.detect(A), 'A is an EmberObject class');
        assert.ok(EmberObject.detect(B), 'B is an EmberObject class');
        assert.ok(EmberObject.detect(C), 'C is an EmberObject class');

        assert.ok(!A.detect(EmberObject), 'EmberObject is not an A class');
        assert.ok(A.detect(A), 'A is an A class');
        assert.ok(A.detect(B), 'B is an A class');
        assert.ok(A.detect(C), 'C is an A class');

        assert.ok(!B.detect(EmberObject), 'EmberObject is not a B class');
        assert.ok(!B.detect(A), 'A is not a B class');
        assert.ok(B.detect(B), 'B is a B class');
        assert.ok(!B.detect(C), 'C is not a B class');

        assert.ok(!C.detect(EmberObject), 'EmberObject is not a C class');
        assert.ok(!C.detect(A), 'A is not a C class');
        assert.ok(!C.detect(B), 'B is not a C class');
        assert.ok(C.detect(C), 'C is a C class');
      }
    }
  );
}
