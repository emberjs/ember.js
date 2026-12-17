import { compare, typeOf } from '@ember/utils';
import { moduleFor, AbstractTestCase, expectDeprecation, testUnless } from 'internal-test-helpers';
import { DEPRECATIONS } from '@ember/-internals/deprecations';

let data = [];
const UTILS = DEPRECATIONS.DEPRECATE_EMBER_UTILS;

moduleFor(
  'Ember.compare()',
  class extends AbstractTestCase {
    beforeEach() {
      data[0] = null;
      data[1] = false;
      data[2] = true;
      data[3] = -12;
      data[4] = 3.5;
      data[5] = 'a string';
      data[6] = 'another string';
      data[7] = 'last string';
      data[8] = [1, 2];
      data[9] = [1, 2, 3];
      data[10] = [1, 3];
      data[11] = { a: 'hash' };
      data[12] = function (a) {
        return a;
      };
      data[13] = new Date('2012/01/01');
      data[14] = new Date('2012/06/06');
    }

    [`${testUnless(UTILS.isRemoved)} @test ordering should work`](assert) {
      expectDeprecation(/from `@ember\/utils` is deprecated/, UTILS.isEnabled);

      let suspect, comparable, failureMessage, suspectIndex, comparableIndex;

      for (suspectIndex = 0; suspectIndex < data.length; suspectIndex++) {
        suspect = data[suspectIndex];

        assert.equal(compare(suspect, suspect), 0, suspectIndex + ' should equal itself');

        for (comparableIndex = suspectIndex + 1; comparableIndex < data.length; comparableIndex++) {
          comparable = data[comparableIndex];

          failureMessage =
            'data[' +
            suspectIndex +
            '] (' +
            typeOf(suspect) +
            ') should be smaller than data[' +
            comparableIndex +
            '] (' +
            typeOf(comparable) +
            ')';

          assert.equal(compare(suspect, comparable), -1, failureMessage);
        }
      }
    }
  }
);
