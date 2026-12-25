import { calculateCacheKey, normalizeControllerQueryParams, shallowEqual } from '../lib/utils';
import { moduleFor, AbstractTestCase } from 'internal-test-helpers';

moduleFor(
  'Routing query parameter utils - normalizeControllerQueryParams',
  class extends AbstractTestCase {
    ['@test converts array style into verbose object style'](assert) {
      let paramName = 'foo';
      let params = [paramName];
      let normalized = normalizeControllerQueryParams(params);

      assert.ok(normalized[paramName], 'turns the query param name into key');
      assert.equal(normalized[paramName].as, null, "includes a blank alias in 'as' key");
      assert.equal(normalized[paramName].scope, 'model', 'defaults scope to model');
    }

    ["@test converts object style [{foo: 'an_alias'}]"](assert) {
      let paramName = 'foo';
      let params = [{ foo: 'an_alias' }];
      let normalized = normalizeControllerQueryParams(params);

      assert.ok(normalized[paramName], 'retains the query param name as key');
      assert.equal(normalized[paramName].as, 'an_alias', "includes the provided alias in 'as' key");
      assert.equal(normalized[paramName].scope, 'model', 'defaults scope to model');
    }

    ["@test retains maximally verbose object style [{foo: {as: 'foo'}}]"](assert) {
      let paramName = 'foo';
      let params = [{ foo: { as: 'an_alias' } }];
      let normalized = normalizeControllerQueryParams(params);

      assert.ok(normalized[paramName], 'retains the query param name as key');
      assert.equal(normalized[paramName].as, 'an_alias', "includes the provided alias in 'as' key");
      assert.equal(normalized[paramName].scope, 'model', 'defaults scope to model');
    }

    ['@test handles Object.prototype property names without losing default descriptor fields'](
      assert
    ) {
      let normalized = normalizeControllerQueryParams([
        'toString',
        { valueOf: 'val' },
        { constructor: { scope: 'controller' } },
      ]);

      assert.deepEqual(normalized.toString, { as: null, scope: 'model' });
      assert.deepEqual(normalized.valueOf, { as: 'val', scope: 'model' });
      assert.deepEqual(normalized.constructor, { as: null, scope: 'controller' });
    }
  }
);

moduleFor(
  'Routing query parameter utils - shallowEqual',
  class extends AbstractTestCase {
    ['@test checks own properties rather than matching absent keys or Object.prototype'](assert) {
      assert.false(
        shallowEqual({ foo: undefined }, { bar: '1' }),
        'explicit undefined key does not match an absent key on the other object'
      );
      assert.false(
        shallowEqual({ toString: Object.prototype.toString }, { bar: '1' }),
        'own property matching Object.prototype method does not match absent key'
      );
      assert.true(
        shallowEqual(
          { toString: 'a', hasOwnProperty: 'b' },
          { toString: 'a', hasOwnProperty: 'b' }
        ),
        'matching Object.prototype-named own keys are equal'
      );
    }
  }
);

moduleFor(
  'Routing query parameter utils - calculateCacheKey',
  class extends AbstractTestCase {
    ['@test checks own properties rather than matching Object.prototype'](assert) {
      assert.strictEqual(
        calculateCacheKey('toString', ['toString.name'], {}),
        'toString::toString-name:undefined',
        'does not read Object.prototype properties when route params are absent'
      );
      assert.strictEqual(
        calculateCacheKey('toString', ['toString.name'], { toString: { name: 'custom' } }),
        'toString::toString-name:custom',
        'reads own route params when present'
      );
    }
  }
);
