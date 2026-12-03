import { moduleFor, RenderingTestCase, runTask } from 'internal-test-helpers';

import { notifyPropertyChange } from '@ember/-internals/metal';
import { set } from '@ember/object';

class ArrayDelegate {
  constructor(content, target) {
    this._array = content;
    this._target = target || this;
  }

  // The following methods are APIs used by the tests

  toArray() {
    return this._array.slice();
  }

  objectAt(idx) {
    return this._array[idx];
  }

  clear() {
    this._array.length = 0;
    this.arrayContentDidChange();
  }

  replace(idx, del, ins) {
    this._array.splice(idx, del, ...ins);
    this.arrayContentDidChange();
  }

  unshiftObject(obj) {
    this._array.unshift(obj);
    this.arrayContentDidChange();
  }

  unshiftObjects(arr) {
    this._array.unshift(...arr);
    this.arrayContentDidChange();
  }

  pushObject(obj) {
    this._array.push(obj);
    this.arrayContentDidChange();
  }

  pushObjects(arr) {
    this._array.push(...arr);
    this.arrayContentDidChange();
  }

  shiftObject() {
    let obj = this._array.shift();
    this.arrayContentDidChange();
    return obj;
  }

  popObject() {
    let obj = this._array.pop();
    this.arrayContentDidChange();
    return obj;
  }

  insertAt(idx, obj) {
    this._array.splice(idx, 0, obj);
    this.arrayContentDidChange();
  }

  removeAt(idx, len = 1) {
    this._array.splice(idx, len);
    this.arrayContentDidChange();
  }

  arrayContentDidChange() {
    notifyPropertyChange(this._target, '[]');
    notifyPropertyChange(this._target, 'length');
  }

  toString() {
    return `#<${this.constructor.name || 'UnknownArrayDelegate'}>`;
  }

  toJSON() {
    return this.toString();
  }
}

class AbstractEachTest extends RenderingTestCase {
  /* abstract */
  createList(/* items */) {
    throw new Error('Not implemented: `createList`');
  }

  makeList(items) {
    let { list, delegate } = this.createList(items);

    this.list = list;
    this.delegate = delegate;
  }

  replaceList(list) {
    runTask(() => set(this.context, 'list', this.createList(list).list));
  }

  forEach(callback) {
    return this.delegate.toArray().forEach(callback);
  }

  objectAt(idx) {
    return this.delegate.objectAt(idx);
  }

  clear() {
    return this.delegate.clear();
  }

  replace(idx, del, ins) {
    return this.delegate.replace(idx, del, ins);
  }

  unshiftObject(obj) {
    return this.delegate.unshiftObject(obj);
  }

  unshiftObjects(arr) {
    return this.delegate.unshiftObjects(arr);
  }

  pushObject(obj) {
    return this.delegate.pushObject(obj);
  }

  pushObjects(arr) {
    return this.delegate.pushObjects(arr);
  }

  shiftObject() {
    return this.delegate.shiftObject();
  }

  popObject() {
    return this.delegate.popObject();
  }

  insertAt(idx, obj) {
    return this.delegate.insertAt(idx, obj);
  }

  removeAt(idx, len) {
    return this.delegate.removeAt(idx, len);
  }

  render(template, context = {}) {
    if (this.list !== undefined) {
      context.list = this.list;
    }

    return super.render(template, context);
  }
}

moduleFor(
  'non-strict-mode-templates: Syntax test: {{#each}} with native arrays',
  class extends AbstractEachTest {
    createList(items) {
      return { list: items, delegate: new ArrayDelegate(items, items) };
    }

    ['@test the scoped variable is not available outside the {{#each}} block.']() {
      this.makeList(['Yehuda']);

      this.render(`{{name}}-{{#each this.list as |name|}}{{name}}{{/each}}-{{name}}`);

      this.assertText('-Yehuda-');

      runTask(() => this.rerender());

      this.assertText('-Yehuda-');

      runTask(() => this.pushObjects([' ', 'Katz']));

      this.assertText('-Yehuda Katz-');

      runTask(() => set(this.context, 'name', 'Tom'));

      this.assertText('-Yehuda Katz-');

      runTask(() => set(this.context, 'name', 'Stef'));
      this.replaceList(['Yehuda']);

      this.assertText('-Yehuda-');
    }

    ['@test the scoped variable is not available outside the {{#each}} block']() {
      let first = this.createList(['Limbo']);
      let fifth = this.createList(['Wrath']);
      let ninth = this.createList(['Treachery']);

      this.render(
        `{{ring}}-{{#each this.first as |ring|}}{{ring}}-{{#each this.fifth as |ring|}}{{ring}}-{{#each this.ninth as |ring|}}{{ring}}-{{/each}}{{ring}}-{{/each}}{{ring}}-{{/each}}{{ring}}`,
        {
          first: first.list,
          fifth: fifth.list,
          ninth: ninth.list,
        }
      );

      this.assertText('-Limbo-Wrath-Treachery-Wrath-Limbo-');

      runTask(() => this.rerender());

      this.assertText('-Limbo-Wrath-Treachery-Wrath-Limbo-');

      runTask(() => {
        fifth.delegate.insertAt(0, 'D');
      });

      this.assertText('-Limbo-D-Treachery-D-Wrath-Treachery-Wrath-Limbo-');

      runTask(() => {
        first.delegate.pushObject('I');
        ninth.delegate.replace(0, 1, ['K']);
      });

      this.assertText('-Limbo-D-K-D-Wrath-K-Wrath-Limbo-I-D-K-D-Wrath-K-Wrath-I-');

      runTask(() => {
        set(this.context, 'first', this.createList(['Limbo']).list);
        set(this.context, 'fifth', this.createList(['Wrath']).list);
        set(this.context, 'ninth', this.createList(['Treachery']).list);
      });

      this.assertText('-Limbo-Wrath-Treachery-Wrath-Limbo-');
    }
  }
);
