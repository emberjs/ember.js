import ComputedProperty, {
  alias,
  and,
  bool,
  collect,
  deprecatingAlias,
  empty,
  equal,
  expandProperties,
  filter,
  filterBy,
  gt,
  gte,
  intersect,
  lt,
  lte,
  map,
  mapBy,
  match,
  max,
  min,
  none,
  not,
  notEmpty,
  oneWay,
  or,
  readOnly,
  reads,
  setDiff,
  sort,
  sum,
  union,
  uniq,
  uniqBy,
} from '@ember/object/computed';
import { computed } from '@ember/object';
import { moduleFor, AbstractTestCase } from 'internal-test-helpers';

/*
  The flag is a build-time value. Build with
  `UNSTABLE_EMBER_DROP_CLASSIC_FEATURES=true` to run this module.
*/
if (import.meta.env?.UNSTABLE_EMBER_DROP_CLASSIC_FEATURES) {
  moduleFor(
    'UNSTABLE_EMBER_DROP_CLASSIC_FEATURES build flag: computed macros',
    class extends AbstractTestCase {
      ['@test the computed macros are not exported'](assert) {
        let macros = {
          alias,
          and,
          bool,
          collect,
          deprecatingAlias,
          empty,
          equal,
          filter,
          filterBy,
          gt,
          gte,
          intersect,
          lt,
          lte,
          map,
          mapBy,
          match,
          max,
          min,
          none,
          not,
          notEmpty,
          oneWay,
          or,
          readOnly,
          reads,
          setDiff,
          sort,
          sum,
          union,
          uniq,
          uniqBy,
        };

        for (let [name, macro] of Object.entries(macros)) {
          assert.strictEqual(macro, undefined, name);
        }
      }

      ['@test the other computed exports are not exported'](assert) {
        let exports = {
          computed,
          ComputedProperty,
          expandProperties,
        };

        for (let [name, value] of Object.entries(exports)) {
          assert.strictEqual(value, undefined, name);
        }
      }
    }
  );
}
