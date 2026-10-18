/**
 * `NaN` as an argument (compat, GXT_MODE).
 *
 * Glimmer semantics: what reads an argument runs again when the argument's
 * reference is invalidated, not when its value differs from the last one read.
 * An argument that holds `NaN`, which is not equal to itself, is like any
 * other value: a classic component gets its update hooks, a Glimmer
 * component's getter is read, a helper is computed and a modifier is updated
 * once per change of the argument, and not at all by a render that changes
 * nothing or something else.
 *
 * Each test renders the same thing twice, once with `NaN` and once with a
 * number that changes at the same steps, and records what runs under `nan` and
 * `num`. A record that keeps growing throws, so that a render that never
 * settles fails the test.
 *
 * The test page loads this file only in GXT builds (`virtual:gxt-tests`).
 */
import {
  defineSimpleModifier,
  expectClassicComponentDeprecation,
  moduleFor,
  RenderingTestCase,
  runTask,
} from 'internal-test-helpers';
import EmberComponent from '@ember/component';
import { set, setProperties } from '@ember/object';
import { precompileTemplate } from '@ember/template-compilation';
import Component from '@glimmer/component';
import { setComponentTemplate } from '@glimmer/manager';

const RECORD_LIMIT = 50;

class Records {
  nan: string[] = [];
  num: string[] = [];

  add(name: 'nan' | 'num', entry: string): void {
    let list = this[name];
    list.push(entry);
    if (list.length > RECORD_LIMIT) {
      throw new Error(`\`${name}\` keeps running: ${list.slice(-5).join(', ')}`);
    }
  }

  // What ran since the last call, under each name.
  take(): { nan: string[]; num: string[] } {
    let taken = { nan: this.nan, num: this.num };
    this.nan = [];
    this.num = [];
    return taken;
  }
}

moduleFor(
  'GXT NaN arguments',
  class extends RenderingTestCase {
    ['@test a classic component given NaN gets its update hooks once per change']() {
      expectClassicComponentDeprecation();
      let records = new Records();
      class ShowValue extends EmberComponent {
        declare name: 'nan' | 'num';
        declare value: number;

        didReceiveAttrs() {
          records.add(this.name, 'didReceiveAttrs');
        }
        didUpdateAttrs() {
          records.add(this.name, 'didUpdateAttrs');
        }
        didUpdate() {
          records.add(this.name, 'didUpdate');
        }
        didRender() {
          records.add(this.name, 'didRender');
        }
      }
      this.owner.register(
        'component:show-value',
        setComponentTemplate(precompileTemplate('({{this.value}})'), ShowValue)
      );
      let created = ['didReceiveAttrs', 'didRender'];
      let updated = ['didUpdateAttrs', 'didReceiveAttrs', 'didUpdate', 'didRender'];

      this.render(
        '{{show-value name="nan" value=this.n}}{{show-value name="num" value=this.m}}[{{this.other}}]',
        { n: NaN, m: 1, other: 'a' }
      );
      this.assertText('(NaN)(1)[a]');
      this.assert.deepEqual(records.take(), { nan: created, num: created }, 'rendered');

      runTask(() => this.rerender());
      this.assertText('(NaN)(1)[a]');
      this.assert.deepEqual(records.take(), { nan: [], num: [] }, 'rendered again');

      runTask(() => set(this.context, 'other', 'b'));
      this.assertText('(NaN)(1)[b]');
      this.assert.deepEqual(records.take(), { nan: [], num: [] }, 'another value changed');

      runTask(() => setProperties(this.context, { n: 5, m: 2 }));
      this.assertText('(5)(2)[b]');
      this.assert.deepEqual(records.take(), { nan: updated, num: updated }, 'changed to a number');

      runTask(() => setProperties(this.context, { n: NaN, m: 1 }));
      this.assertText('(NaN)(1)[b]');
      this.assert.deepEqual(records.take(), { nan: updated, num: updated }, 'changed back to NaN');

      runTask(() => this.rerender());
      runTask(() => set(this.context, 'other', 'c'));
      this.assertText('(NaN)(1)[c]');
      this.assert.deepEqual(records.take(), { nan: [], num: [] }, 'settled on NaN');
    }

    // The property set in `didReceiveAttrs` renders in the same run loop: an
    // argument that looked changed in that render would run the hook again.
    ['@test a classic component given NaN that sets a property in didReceiveAttrs settles']() {
      expectClassicComponentDeprecation();
      let records = new Records();
      class DoubleValue extends EmberComponent {
        declare name: 'nan' | 'num';
        declare value: number;

        didReceiveAttrs() {
          records.add(this.name, 'didReceiveAttrs');
          set(this, 'doubled', this.value * 2);
        }
      }
      this.owner.register(
        'component:double-value',
        setComponentTemplate(precompileTemplate('({{this.doubled}})'), DoubleValue)
      );
      let once = { nan: ['didReceiveAttrs'], num: ['didReceiveAttrs'] };

      this.render(
        '{{double-value name="nan" value=this.n}}{{double-value name="num" value=this.m}}',
        { n: NaN, m: 1 }
      );
      this.assertText('(NaN)(2)');
      this.assert.deepEqual(records.take(), once, 'rendered');

      runTask(() => this.rerender());
      this.assertText('(NaN)(2)');
      this.assert.deepEqual(records.take(), { nan: [], num: [] }, 'rendered again');

      runTask(() => setProperties(this.context, { n: 5, m: 2 }));
      this.assertText('(10)(4)');
      this.assert.deepEqual(records.take(), once, 'changed to a number');

      runTask(() => setProperties(this.context, { n: NaN, m: 1 }));
      this.assertText('(NaN)(2)');
      this.assert.deepEqual(records.take(), once, 'changed back to NaN');
    }

    ['@test a Glimmer component given NaN reads it once per change']() {
      let records = new Records();
      class ShowValue extends Component<{ Args: { name: 'nan' | 'num'; value: number } }> {
        get text() {
          records.add(this.args.name, 'read');
          return String(this.args.value);
        }
      }
      this.owner.register(
        'component:show-value',
        setComponentTemplate(precompileTemplate('({{this.text}})'), ShowValue)
      );

      this.render(
        '<ShowValue @name="nan" @value={{this.n}} /><ShowValue @name="num" @value={{this.m}} />[{{this.other}}]',
        { n: NaN, m: 1, other: 'a' }
      );
      this.assertText('(NaN)(1)[a]');
      this.assert.deepEqual(records.take(), { nan: ['read'], num: ['read'] }, 'rendered');

      runTask(() => this.rerender());
      this.assertText('(NaN)(1)[a]');
      this.assert.deepEqual(records.take(), { nan: [], num: [] }, 'rendered again');

      runTask(() => set(this.context, 'other', 'b'));
      this.assertText('(NaN)(1)[b]');
      this.assert.deepEqual(records.take(), { nan: [], num: [] }, 'another value changed');

      runTask(() => setProperties(this.context, { n: 5, m: 2 }));
      this.assertText('(5)(2)[b]');
      this.assert.deepEqual(
        records.take(),
        { nan: ['read'], num: ['read'] },
        'changed to a number'
      );

      runTask(() => setProperties(this.context, { n: NaN, m: 1 }));
      this.assertText('(NaN)(1)[b]');
      this.assert.deepEqual(
        records.take(),
        { nan: ['read'], num: ['read'] },
        'changed back to NaN'
      );

      runTask(() => this.rerender());
      runTask(() => set(this.context, 'other', 'c'));
      this.assertText('(NaN)(1)[c]');
      this.assert.deepEqual(records.take(), { nan: [], num: [] }, 'settled on NaN');
    }

    ['@test a helper and a modifier given NaN run once per change']() {
      let records = new Records();
      this.registerHelper('show-value', ([name, value]: ['nan' | 'num', number]) => {
        records.add(name, 'compute');
        return `(${value})`;
      });
      this.owner.register(
        'modifier:track-value',
        defineSimpleModifier((element: Element, [name, value]: ['nan' | 'num', number]) => {
          records.add(name, 'modify');
          element.setAttribute('data-value', String(value));
        })
      );
      let ran = ['compute', 'modify'];

      this.render(
        '<p {{track-value "nan" this.n}}>{{show-value "nan" this.n}}</p>' +
          '<p {{track-value "num" this.m}}>{{show-value "num" this.m}}</p>[{{this.other}}]',
        { n: NaN, m: 1, other: 'a' }
      );
      let values = () =>
        Array.from(this.element.querySelectorAll('p'), (p) => p.getAttribute('data-value'));
      let sorted = () => {
        let taken = records.take();
        return { nan: taken.nan.sort(), num: taken.num.sort() };
      };
      this.assertText('(NaN)(1)[a]');
      this.assert.deepEqual(values(), ['NaN', '1']);
      this.assert.deepEqual(sorted(), { nan: ran, num: ran }, 'rendered');

      runTask(() => this.rerender());
      this.assertText('(NaN)(1)[a]');
      this.assert.deepEqual(sorted(), { nan: [], num: [] }, 'rendered again');

      runTask(() => set(this.context, 'other', 'b'));
      this.assertText('(NaN)(1)[b]');
      this.assert.deepEqual(sorted(), { nan: [], num: [] }, 'another value changed');

      runTask(() => setProperties(this.context, { n: 5, m: 2 }));
      this.assertText('(5)(2)[b]');
      this.assert.deepEqual(values(), ['5', '2']);
      this.assert.deepEqual(sorted(), { nan: ran, num: ran }, 'changed to a number');

      runTask(() => setProperties(this.context, { n: NaN, m: 1 }));
      this.assertText('(NaN)(1)[b]');
      this.assert.deepEqual(values(), ['NaN', '1']);
      this.assert.deepEqual(sorted(), { nan: ran, num: ran }, 'changed back to NaN');

      runTask(() => this.rerender());
      runTask(() => set(this.context, 'other', 'c'));
      this.assertText('(NaN)(1)[c]');
      this.assert.deepEqual(sorted(), { nan: [], num: [] }, 'settled on NaN');
    }
  }
);
