import { isArray } from '@ember/array';
import ArrayProxy from '@ember/array/proxy';
import EmberObject from '@ember/object';
import {
  moduleFor,
  AbstractTestCase,
  expectDeprecation,
  ignoreDeprecation,
  testUnless,
} from 'internal-test-helpers';
import { DEPRECATIONS } from '@ember/-internals/deprecations';

if (!import.meta.env?.UNSTABLE_EMBER_DROP_CLASSIC_FEATURES) {
  let global = this;
  let { isEnabled, isRemoved } = DEPRECATIONS.DEPRECATE_EMBER_ARRAY_FUNCTIONS;
  let IS_ARRAY_DEPRECATION = /`isArray` from `@ember\/array` is deprecated/;

  moduleFor(
    'without UNSTABLE_EMBER_DROP_CLASSIC_FEATURES: Ember Type Checking',
    class extends AbstractTestCase {
      [`${testUnless(isRemoved)} @test Ember.isArray`](assert) {
        expectDeprecation(IS_ARRAY_DEPRECATION, isEnabled);

        let numarray = [1, 2, 3];
        let number = 23;
        let strarray = ['Hello', 'Hi'];
        let string = 'Hello';
        let object = {};
        let length = { length: 12 };
        let strangeLength = { length: 'yes' };
        let fn = function () {};
        let asyncFn = async function () {};

        assert.equal(isArray(numarray), true, '[1,2,3]');
        assert.equal(isArray(number), false, '23');
        assert.equal(isArray(strarray), true, '["Hello", "Hi"]');
        assert.equal(isArray(string), false, '"Hello"');
        assert.equal(isArray(object), false, '{}');
        assert.equal(isArray(length), true, '{ length: 12 }');
        assert.equal(isArray(strangeLength), false, '{ length: "yes" }');
        assert.equal(isArray(global), false, 'global');
        assert.equal(isArray(fn), false, 'function() {}');
        assert.equal(isArray(asyncFn), false, 'async function() {}');
      }

      [`${testUnless(
        isRemoved || DEPRECATIONS.DEPRECATE_ARRAY_PROXY.isRemoved
      )} @test Ember.isArray with an ArrayProxy`](assert) {
        let arrayProxy = ignoreDeprecation(() => ArrayProxy.create({ content: [] }));

        expectDeprecation(IS_ARRAY_DEPRECATION, isEnabled);

        assert.equal(isArray(arrayProxy), true, 'ArrayProxy');
      }

      [`${testUnless(
        isRemoved
      )} @test Ember.isArray does not trigger proxy assertion when probing for length GH#16495`](
        assert
      ) {
        expectDeprecation(IS_ARRAY_DEPRECATION, isEnabled);

        let instance = class extends EmberObject {
          // intentionally returning non-null / non-undefined
          unknownProperty() {
            return false;
          }
        }.create();

        assert.equal(isArray(instance), false);
      }

      [`${testUnless(isRemoved)} @test Ember.isArray(fileList)`](assert) {
        expectDeprecation(IS_ARRAY_DEPRECATION, isEnabled);

        let fileListElement = document.createElement('input');
        fileListElement.type = 'file';
        let fileList = fileListElement.files;
        assert.equal(isArray(fileList), false, 'fileList');
      }
    }
  );
}
