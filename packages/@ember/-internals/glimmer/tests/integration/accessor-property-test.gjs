// A getter or an accessor pair that a template reads stays what its object
// defines: the template follows the value, a read in JavaScript runs the
// getter, a write runs the setter, and the object gets no property of its own
// in the getter's place.
//
// The property is the component's (an accessor pair or a getter of its class
// over a tracked field, or over a plain one with `notifyPropertyChange`, a
// `@cached` getter, a computed property, an alias, a getter or a pair defined
// on the instance, a `@tracked` field, a class field changed with `set()`),
// or that of another object the template reaches: `this.model`, `@model`, a
// service, the item of an `{{#each}}`, the value of a `{{#let}}`, a value a
// component yields. It is read by an `{{#if}}` or an `{{#unless}}`, an inline
// `(if)`, as content, by a `{{#let}}`, an `{{#each}}`, as an argument, an
// attribute, an argument of a modifier or of a helper, by `(get)`, as a
// member of a `(hash)`, by a `{{yield}}`, as the component of an invocation
// and as the destination of an `{{#in-element}}`; in a `<template>` and in a
// template string.
import Component from '@glimmer/component';
import { setComponentTemplate } from '@ember/component';
import EmberObject, { computed, notifyPropertyChange, set } from '@ember/object';
import { alias } from '@ember/-internals/metal';
import Service, { service } from '@ember/service';
import { get, hash } from '@ember/helper';
import { capabilities, setModifierManager } from '@ember/modifier';
import { precompileTemplate } from '@ember/template-compilation';
import { cached, tracked } from '@glimmer/tracking';
import { module, test } from 'qunit';
import { setupRenderingTest } from 'ember-qunit';
import { render, settled } from '@ember/test-helpers';

// The two values of the test: what the property is at first, and what it
// changes to.
let on = true;
let off = false;
// How many times a setter of the test ran.
let calls = 0;
// What the getters that hold no value of their own read.
let state = null;
// The component of the test, and the object whose property the template reads.
let host = null;
let target = null;

class State {
  @tracked flag = on;
}

const First = <template>A</template>;
const Second = <template>B</template>;
let firstElement = null;
let secondElement = null;

// The values per kind of reader: a condition, text, a list, an element, a
// component.
const VALUES = {
  condition: () => [true, false],
  text: () => ['on', 'off'],
  list: () => [['x', 'y'], ['x']],
  element: () => [firstElement, secondElement],
  component: () => [First, Second],
};

const Show = <template>{{@value}}</template>;
const ShowMember = <template>{{@h.a}}</template>;
const Provide = <template>{{yield @value}}</template>;
const echo = (value) => `<${value}>`;
// What a block of the test's own template shows for what the component
// yields: the value, or the member of a `(hash)`.
const yielded = (value) => (value !== null && typeof value === 'object' ? value.a : value);

// Writes its argument to the `data-value` attribute of its element.
class Mark {}
setModifierManager(
  () => ({
    capabilities: capabilities('3.22'),
    createModifier() {
      return { element: null };
    },
    installModifier(instance, element, args) {
      instance.element = element;
      element.setAttribute('data-value', args.positional[0]);
    },
    updateModifier(instance, args) {
      instance.element.setAttribute('data-value', args.positional[0]);
    },
    destroyModifier() {},
  }),
  Mark
);
const mark = Mark;

class Capture extends Component {
  constructor(...args) {
    super(...args);
    host = this;
  }
}

// A second reader of the service's property.
class Peer extends Component {
  @service('flags') flags;
  <template>({{this.flags.flag}})</template>
}

// The component's own `flag`: its class, how the value changes, how a write
// through the property is made (`write`), whether the class defines a setter
// that counts its calls (`counts`), whether the property has no setter
// (`readOnly`), and the own property the instance has for it (`own`; left out
// for a decorated field, which the decorators of a build define on the class
// or on the instance, and for a class field, which is the instance's).
const OWN = {
  getter: () => ({
    Base: class extends Capture {
      get flag() {
        return state.flag;
      }
    },
    change: (value) => (state.flag = value),
    readOnly: true,
    own: 'none',
  }),
  'accessor pair over a tracked field': () => ({
    Base: class extends Capture {
      @tracked _flag = on;
      get flag() {
        return this._flag;
      }
      set flag(value) {
        calls++;
        this._flag = value;
      }
    },
    change: (value) => (host._flag = value),
    write: (value) => (host.flag = value),
    counts: true,
    own: 'none',
  }),
  'accessor pair over a plain field with notifyPropertyChange': () => ({
    Base: class extends Capture {
      _flag = on;
      get flag() {
        return this._flag;
      }
      set flag(value) {
        calls++;
        this._flag = value;
        notifyPropertyChange(this, 'flag');
      }
    },
    change: (value) => {
      host._flag = value;
      notifyPropertyChange(host, 'flag');
    },
    write: (value) => (host.flag = value),
    counts: true,
    own: 'none',
  }),
  'getter over a plain field with notifyPropertyChange': () => ({
    Base: class extends Capture {
      _flag = on;
      get flag() {
        return this._flag;
      }
    },
    change: (value) => {
      host._flag = value;
      notifyPropertyChange(host, 'flag');
    },
    readOnly: true,
    own: 'none',
  }),
  '@cached getter': () => ({
    Base: class extends Capture {
      @cached
      get flag() {
        return state.flag;
      }
    },
    change: (value) => (state.flag = value),
    readOnly: true,
    own: 'none',
  }),
  'computed getter': () => ({
    Base: class extends Capture {
      source = on;
      @computed('source')
      get flag() {
        return this.source;
      }
    },
    change: (value) => set(host, 'source', value),
    own: 'none',
  }),
  'computed property with a setter': () => ({
    Base: class extends Capture {
      source = on;
      @computed('source')
      get flag() {
        return this.source;
      }
      set flag(value) {
        calls++;
        set(this, 'source', value);
      }
    },
    change: (value) => set(host, 'source', value),
    write: (value) => set(host, 'flag', value),
    counts: true,
    own: 'none',
  }),
  alias: () => ({
    Base: class extends Capture {
      source = on;
      @alias('source') flag;
    },
    change: (value) => set(host, 'source', value),
    write: (value) => set(host, 'flag', value),
  }),
  'getter defined on the instance': () => ({
    Base: class extends Capture {
      constructor(...args) {
        super(...args);
        Object.defineProperty(this, 'flag', { get: () => state.flag, configurable: true });
      }
    },
    change: (value) => (state.flag = value),
    readOnly: true,
    own: 'getter',
  }),
  'accessor pair defined on the instance': () => ({
    Base: class extends Capture {
      constructor(...args) {
        super(...args);
        Object.defineProperty(this, 'flag', {
          get: () => state.flag,
          set: (value) => {
            calls++;
            state.flag = value;
          },
          configurable: true,
        });
      }
    },
    change: (value) => (state.flag = value),
    write: (value) => (host.flag = value),
    counts: true,
    own: 'accessor pair',
  }),
  '@tracked field': () => ({
    Base: class extends Capture {
      @tracked flag = on;
    },
    change: (value) => (host.flag = value),
  }),
  'class field changed with set()': () => ({
    Base: class extends Capture {
      flag = on;
    },
    change: (value) => set(host, 'flag', value),
  }),
};

// `flag` of another object: the object, and the same as above.
const OTHER = {
  'getter of a class': () => {
    class Model {
      get flag() {
        return state.flag;
      }
    }
    return {
      holder: new Model(),
      change: (value) => (state.flag = value),
      readOnly: true,
      own: 'none',
    };
  },
  'accessor pair of a class': () => {
    class Model {
      @tracked _flag = on;
      get flag() {
        return this._flag;
      }
      set flag(value) {
        calls++;
        this._flag = value;
      }
    }
    return {
      holder: new Model(),
      change: (value) => (target._flag = value),
      write: (value) => (target.flag = value),
      counts: true,
      own: 'none',
    };
  },
  'getter of an object literal': () => ({
    holder: {
      get flag() {
        return state.flag;
      },
    },
    change: (value) => (state.flag = value),
    readOnly: true,
    own: 'getter',
  }),
  'accessor pair of an object literal': () => ({
    holder: {
      get flag() {
        return state.flag;
      },
      set flag(value) {
        calls++;
        state.flag = value;
      },
    },
    change: (value) => (state.flag = value),
    write: (value) => (target.flag = value),
    counts: true,
    own: 'accessor pair',
  }),
  'computed property of an EmberObject': () => {
    let Model = EmberObject.extend({
      flag: computed('source', function () {
        return this.source;
      }),
    });
    return {
      holder: Model.create({ source: on }),
      change: (value) => set(target, 'source', value),
      own: 'none',
    };
  },
};

// `flag` of a service, registered as `service:flags`.
const SERVICE = {
  'getter of a service': (owner) => {
    owner.register(
      'service:flags',
      class extends Service {
        get flag() {
          return state.flag;
        }
      }
    );
    return {
      holder: owner.lookup('service:flags'),
      change: (value) => (state.flag = value),
      readOnly: true,
      own: 'none',
    };
  },
  'accessor pair of a service': (owner) => {
    owner.register(
      'service:flags',
      class extends Service {
        @tracked _flag = on;
        get flag() {
          return this._flag;
        }
        set flag(value) {
          calls++;
          this._flag = value;
        }
      }
    );
    return {
      holder: owner.lookup('service:flags'),
      change: (value) => (target._flag = value),
      write: (value) => (target.flag = value),
      counts: true,
      own: 'none',
    };
  },
};

// The shapes of the classic object model, which a build with the
// UNSTABLE_EMBER_DROP_CLASSIC_FEATURES flag does not have.
const CLASSIC = new Set([
  'computed getter',
  'computed property with a setter',
  'computed property of an EmberObject',
]);
const NO_CLASSIC = Boolean(import.meta.env?.UNSTABLE_EMBER_DROP_CLASSIC_FEATURES);

// A value a `<template>` yields, where its change is a
// `notifyPropertyChange()`, is tested in a template string only: the compat
// backend's `<template>` does not follow such a change through `{{yield}}`.
const YIELDS = new Set(['{{yield}}: this.flag', 'a member of a yielded (hash): this.flag']);
const NOTIFIED = new Set([
  'accessor pair over a plain field with notifyPropertyChange',
  'getter over a plain field with notifyPropertyChange',
]);

// The component whose template reads the other object's property.
function hostOf(holder) {
  return class extends Capture {
    model = holder;
    models = [holder];
    @service('flags') flags;
  };
}

// What a write to `object.flag` throws.
function writeError(object, value) {
  try {
    object.flag = value;
  } catch (error) {
    return error;
  }
  return null;
}

function ownProperty(object) {
  let descriptor = Object.getOwnPropertyDescriptor(object, 'flag');
  if (descriptor === undefined) return 'none';
  if ('value' in descriptor) return 'value';
  return descriptor.set ? 'accessor pair' : 'getter';
}

// [what reads the property, the kind of value, where the result shows, what
// shows for the two values, the shapes, the component in a `<template>` and
// in a template string]
const CASES = [
  [
    '{{#if}}: this.flag',
    'condition',
    'text',
    ['yes', ''],
    {
      OWN: [
        'accessor pair over a tracked field',
        'accessor pair over a plain field with notifyPropertyChange',
        'getter over a plain field with notifyPropertyChange',
        '@cached getter',
        'computed getter',
        'computed property with a setter',
        'alias',
        'getter defined on the instance',
        'accessor pair defined on the instance',
        '@tracked field',
        'class field changed with set()',
      ],
    },
    (Base) =>
      class extends Base {
        <template>{{#if this.flag}}yes{{/if}}</template>
      },
    (Base) =>
      setComponentTemplate(
        precompileTemplate('{{#if this.flag}}yes{{/if}}', {
          strictMode: true,
          scope: () => ({ Show, ShowMember, Provide, echo, mark, hash, get }),
        }),
        class extends Base {}
      ),
  ],
  [
    '{{#unless}}: this.flag',
    'condition',
    'text',
    ['', 'no'],
    {
      OWN: [
        'accessor pair over a tracked field',
        'accessor pair over a plain field with notifyPropertyChange',
        'getter over a plain field with notifyPropertyChange',
        '@cached getter',
        'computed getter',
        'computed property with a setter',
        'alias',
        'getter defined on the instance',
        'accessor pair defined on the instance',
        '@tracked field',
        'class field changed with set()',
      ],
    },
    (Base) =>
      class extends Base {
        <template>{{#unless this.flag}}no{{/unless}}</template>
      },
    (Base) =>
      setComponentTemplate(
        precompileTemplate('{{#unless this.flag}}no{{/unless}}', {
          strictMode: true,
          scope: () => ({ Show, ShowMember, Provide, echo, mark, hash, get }),
        }),
        class extends Base {}
      ),
  ],
  [
    'an inline (if): this.flag',
    'condition',
    'text',
    ['yes', 'no'],
    {
      OWN: [
        'getter',
        'accessor pair over a tracked field',
        'accessor pair over a plain field with notifyPropertyChange',
        'getter over a plain field with notifyPropertyChange',
      ],
    },
    (Base) =>
      class extends Base {
        <template>{{if this.flag 'yes' 'no'}}</template>
      },
    (Base) =>
      setComponentTemplate(
        precompileTemplate('{{if this.flag "yes" "no"}}', {
          strictMode: true,
          scope: () => ({ Show, ShowMember, Provide, echo, mark, hash, get }),
        }),
        class extends Base {}
      ),
  ],
  [
    'content: this.flag',
    'text',
    'text',
    ['on', 'off'],
    {
      OWN: [
        'getter',
        'accessor pair over a tracked field',
        'accessor pair over a plain field with notifyPropertyChange',
        'getter over a plain field with notifyPropertyChange',
      ],
    },
    (Base) =>
      class extends Base {
        <template>{{this.flag}}</template>
      },
    (Base) =>
      setComponentTemplate(
        precompileTemplate('{{this.flag}}', {
          strictMode: true,
          scope: () => ({ Show, ShowMember, Provide, echo, mark, hash, get }),
        }),
        class extends Base {}
      ),
  ],
  [
    '{{#let}}: this.flag',
    'text',
    'text',
    ['on', 'off'],
    {
      OWN: [
        'getter',
        'accessor pair over a tracked field',
        'accessor pair over a plain field with notifyPropertyChange',
        'getter over a plain field with notifyPropertyChange',
      ],
    },
    (Base) =>
      class extends Base {
        <template>{{#let this.flag as |it|}}{{it}}{{/let}}</template>
      },
    (Base) =>
      setComponentTemplate(
        precompileTemplate('{{#let this.flag as |it|}}{{it}}{{/let}}', {
          strictMode: true,
          scope: () => ({ Show, ShowMember, Provide, echo, mark, hash, get }),
        }),
        class extends Base {}
      ),
  ],
  [
    '{{#each}}: this.flag',
    'list',
    'text',
    ['xy', 'x'],
    {
      OWN: [
        'getter',
        'accessor pair over a tracked field',
        'accessor pair over a plain field with notifyPropertyChange',
        'getter over a plain field with notifyPropertyChange',
      ],
    },
    (Base) =>
      class extends Base {
        <template>{{#each this.flag as |it|}}{{it}}{{/each}}</template>
      },
    (Base) =>
      setComponentTemplate(
        precompileTemplate('{{#each this.flag as |it|}}{{it}}{{/each}}', {
          strictMode: true,
          scope: () => ({ Show, ShowMember, Provide, echo, mark, hash, get }),
        }),
        class extends Base {}
      ),
  ],
  [
    'an argument: this.flag',
    'text',
    'text',
    ['on', 'off'],
    {
      OWN: [
        'getter',
        'accessor pair over a tracked field',
        'accessor pair over a plain field with notifyPropertyChange',
        'getter over a plain field with notifyPropertyChange',
      ],
    },
    (Base) =>
      class extends Base {
        <template><Show @value={{this.flag}} /></template>
      },
    (Base) =>
      setComponentTemplate(
        precompileTemplate('<Show @value={{this.flag}} />', {
          strictMode: true,
          scope: () => ({ Show, ShowMember, Provide, echo, mark, hash, get }),
        }),
        class extends Base {}
      ),
  ],
  [
    'an attribute: this.flag',
    'text',
    'title',
    ['on', 'off'],
    {
      OWN: [
        'getter',
        'accessor pair over a tracked field',
        'accessor pair over a plain field with notifyPropertyChange',
        'getter over a plain field with notifyPropertyChange',
      ],
    },
    (Base) =>
      class extends Base {
        <template>
          <p data-test title={{this.flag}}></p>
        </template>
      },
    (Base) =>
      setComponentTemplate(
        precompileTemplate('<p data-test title={{this.flag}}></p>', {
          strictMode: true,
          scope: () => ({ Show, ShowMember, Provide, echo, mark, hash, get }),
        }),
        class extends Base {}
      ),
  ],
  [
    'a part of an attribute: this.flag',
    'text',
    'title',
    ['a on', 'a off'],
    {
      OWN: [
        'getter',
        'accessor pair over a tracked field',
        'accessor pair over a plain field with notifyPropertyChange',
        'getter over a plain field with notifyPropertyChange',
      ],
    },
    (Base) =>
      class extends Base {
        <template>
          <p data-test title='a {{this.flag}}'></p>
        </template>
      },
    (Base) =>
      setComponentTemplate(
        precompileTemplate('<p data-test title="a {{this.flag}}"></p>', {
          strictMode: true,
          scope: () => ({ Show, ShowMember, Provide, echo, mark, hash, get }),
        }),
        class extends Base {}
      ),
  ],
  [
    'an argument of a modifier: this.flag',
    'text',
    'data-value',
    ['on', 'off'],
    {
      OWN: [
        'getter',
        'accessor pair over a tracked field',
        'accessor pair over a plain field with notifyPropertyChange',
        'getter over a plain field with notifyPropertyChange',
      ],
    },
    (Base) =>
      class extends Base {
        <template>
          <p data-test {{mark this.flag}}></p>
        </template>
      },
    (Base) =>
      setComponentTemplate(
        precompileTemplate('<p data-test {{mark this.flag}}></p>', {
          strictMode: true,
          scope: () => ({ Show, ShowMember, Provide, echo, mark, hash, get }),
        }),
        class extends Base {}
      ),
  ],
  [
    'an argument of a helper: this.flag',
    'text',
    'text',
    ['<on>', '<off>'],
    {
      OWN: [
        'getter',
        'accessor pair over a tracked field',
        'accessor pair over a plain field with notifyPropertyChange',
        'getter over a plain field with notifyPropertyChange',
      ],
    },
    (Base) =>
      class extends Base {
        <template>{{echo this.flag}}</template>
      },
    (Base) =>
      setComponentTemplate(
        precompileTemplate('{{echo this.flag}}', {
          strictMode: true,
          scope: () => ({ Show, ShowMember, Provide, echo, mark, hash, get }),
        }),
        class extends Base {}
      ),
  ],
  [
    '(get): this.flag',
    'text',
    'text',
    ['on', 'off'],
    {
      OWN: [
        'getter',
        'accessor pair over a tracked field',
        'accessor pair over a plain field with notifyPropertyChange',
        'getter over a plain field with notifyPropertyChange',
      ],
    },
    (Base) =>
      class extends Base {
        <template>{{get this 'flag'}}</template>
      },
    (Base) =>
      setComponentTemplate(
        precompileTemplate('{{get this "flag"}}', {
          strictMode: true,
          scope: () => ({ Show, ShowMember, Provide, echo, mark, hash, get }),
        }),
        class extends Base {}
      ),
  ],
  [
    'a member of a (hash): this.flag',
    'text',
    'text',
    ['on', 'off'],
    {
      OWN: [
        'getter',
        'accessor pair over a tracked field',
        'accessor pair over a plain field with notifyPropertyChange',
        'getter over a plain field with notifyPropertyChange',
        'computed getter',
        'alias',
      ],
    },
    (Base) =>
      class extends Base {
        <template>{{#let (hash a=this.flag) as |it|}}{{it.a}}{{/let}}</template>
      },
    (Base) =>
      setComponentTemplate(
        precompileTemplate('{{#let (hash a=this.flag) as |it|}}{{it.a}}{{/let}}', {
          strictMode: true,
          scope: () => ({ Show, ShowMember, Provide, echo, mark, hash, get }),
        }),
        class extends Base {}
      ),
  ],
  [
    'a member of a (hash) argument: this.flag',
    'text',
    'text',
    ['on', 'off'],
    {
      OWN: [
        'getter',
        'accessor pair over a tracked field',
        'accessor pair over a plain field with notifyPropertyChange',
        'getter over a plain field with notifyPropertyChange',
        'computed getter',
        'alias',
      ],
    },
    (Base) =>
      class extends Base {
        <template><ShowMember @h={{hash a=this.flag}} /></template>
      },
    (Base) =>
      setComponentTemplate(
        precompileTemplate('<ShowMember @h={{hash a=this.flag}} />', {
          strictMode: true,
          scope: () => ({ Show, ShowMember, Provide, echo, mark, hash, get }),
        }),
        class extends Base {}
      ),
  ],
  [
    '{{yield}}: this.flag',
    'text',
    'text',
    ['[on]', '[off]'],
    {
      OWN: [
        'getter',
        'accessor pair over a tracked field',
        'accessor pair over a plain field with notifyPropertyChange',
        'getter over a plain field with notifyPropertyChange',
      ],
    },
    (Base) =>
      class extends Base {
        <template>{{yield this.flag}}</template>
      },
    (Base) =>
      setComponentTemplate(
        precompileTemplate('{{yield this.flag}}', {
          strictMode: true,
          scope: () => ({ Show, ShowMember, Provide, echo, mark, hash, get }),
        }),
        class extends Base {}
      ),
  ],
  [
    'a member of a yielded (hash): this.flag',
    'text',
    'text',
    ['[on]', '[off]'],
    {
      OWN: [
        'getter',
        'accessor pair over a tracked field',
        'accessor pair over a plain field with notifyPropertyChange',
        'getter over a plain field with notifyPropertyChange',
      ],
    },
    (Base) =>
      class extends Base {
        <template>{{yield (hash a=this.flag)}}</template>
      },
    (Base) =>
      setComponentTemplate(
        precompileTemplate('{{yield (hash a=this.flag)}}', {
          strictMode: true,
          scope: () => ({ Show, ShowMember, Provide, echo, mark, hash, get }),
        }),
        class extends Base {}
      ),
  ],
  [
    'the component of an invocation: this.flag',
    'component',
    'text',
    ['A', 'B'],
    {
      OWN: [
        'getter',
        'accessor pair over a tracked field',
        'accessor pair over a plain field with notifyPropertyChange',
        'getter over a plain field with notifyPropertyChange',
      ],
    },
    (Base) =>
      class extends Base {
        <template><this.flag /></template>
      },
    null,
  ],
  [
    'the destination of an {{#in-element}}: this.flag',
    'element',
    'destination',
    ['here', null],
    {
      OWN: [
        'getter',
        'accessor pair over a tracked field',
        'accessor pair over a plain field with notifyPropertyChange',
        'getter over a plain field with notifyPropertyChange',
      ],
    },
    (Base) =>
      class extends Base {
        <template>{{#in-element this.flag}}here{{/in-element}}</template>
      },
    (Base) =>
      setComponentTemplate(
        precompileTemplate('{{#in-element this.flag}}here{{/in-element}}', {
          strictMode: true,
          scope: () => ({ Show, ShowMember, Provide, echo, mark, hash, get }),
        }),
        class extends Base {}
      ),
  ],
  [
    '{{#if}}: this.model.flag',
    'condition',
    'text',
    ['yes', ''],
    {
      OTHER: [
        'getter of a class',
        'accessor pair of a class',
        'getter of an object literal',
        'accessor pair of an object literal',
        'computed property of an EmberObject',
      ],
    },
    (Base) =>
      class extends Base {
        <template>{{#if this.model.flag}}yes{{/if}}</template>
      },
    (Base) =>
      setComponentTemplate(
        precompileTemplate('{{#if this.model.flag}}yes{{/if}}', {
          strictMode: true,
          scope: () => ({ Show, ShowMember, Provide, echo, mark, hash, get }),
        }),
        class extends Base {}
      ),
  ],
  [
    'content: this.model.flag',
    'text',
    'text',
    ['on', 'off'],
    {
      OTHER: [
        'getter of a class',
        'accessor pair of a class',
        'getter of an object literal',
        'accessor pair of an object literal',
        'computed property of an EmberObject',
      ],
    },
    (Base) =>
      class extends Base {
        <template>{{this.model.flag}}</template>
      },
    (Base) =>
      setComponentTemplate(
        precompileTemplate('{{this.model.flag}}', {
          strictMode: true,
          scope: () => ({ Show, ShowMember, Provide, echo, mark, hash, get }),
        }),
        class extends Base {}
      ),
  ],
  [
    '{{#if}}: @model.flag',
    'condition',
    'text',
    ['yes', ''],
    {
      OTHER: [
        'getter of a class',
        'accessor pair of a class',
        'getter of an object literal',
        'accessor pair of an object literal',
        'computed property of an EmberObject',
      ],
    },
    (Base) =>
      class extends Base {
        <template>{{#if @model.flag}}yes{{/if}}</template>
      },
    (Base) =>
      setComponentTemplate(
        precompileTemplate('{{#if @model.flag}}yes{{/if}}', {
          strictMode: true,
          scope: () => ({ Show, ShowMember, Provide, echo, mark, hash, get }),
        }),
        class extends Base {}
      ),
  ],
  [
    'content: @model.flag',
    'text',
    'text',
    ['on', 'off'],
    {
      OTHER: [
        'getter of a class',
        'accessor pair of a class',
        'getter of an object literal',
        'accessor pair of an object literal',
        'computed property of an EmberObject',
      ],
    },
    (Base) =>
      class extends Base {
        <template>{{@model.flag}}</template>
      },
    (Base) =>
      setComponentTemplate(
        precompileTemplate('{{@model.flag}}', {
          strictMode: true,
          scope: () => ({ Show, ShowMember, Provide, echo, mark, hash, get }),
        }),
        class extends Base {}
      ),
  ],
  [
    '{{#if}}: item.flag in an {{#each}}',
    'condition',
    'text',
    ['yes', ''],
    {
      OTHER: [
        'getter of a class',
        'accessor pair of a class',
        'getter of an object literal',
        'accessor pair of an object literal',
        'computed property of an EmberObject',
      ],
    },
    (Base) =>
      class extends Base {
        <template>{{#each this.models as |item|}}{{#if item.flag}}yes{{/if}}{{/each}}</template>
      },
    (Base) =>
      setComponentTemplate(
        precompileTemplate('{{#each this.models as |item|}}{{#if item.flag}}yes{{/if}}{{/each}}', {
          strictMode: true,
          scope: () => ({ Show, ShowMember, Provide, echo, mark, hash, get }),
        }),
        class extends Base {}
      ),
  ],
  [
    'content: item.flag in an {{#each}}',
    'text',
    'text',
    ['on', 'off'],
    {
      OTHER: [
        'getter of a class',
        'accessor pair of a class',
        'getter of an object literal',
        'accessor pair of an object literal',
        'computed property of an EmberObject',
      ],
    },
    (Base) =>
      class extends Base {
        <template>{{#each this.models as |item|}}{{item.flag}}{{/each}}</template>
      },
    (Base) =>
      setComponentTemplate(
        precompileTemplate('{{#each this.models as |item|}}{{item.flag}}{{/each}}', {
          strictMode: true,
          scope: () => ({ Show, ShowMember, Provide, echo, mark, hash, get }),
        }),
        class extends Base {}
      ),
  ],
  [
    '{{#if}}: value.flag in a {{#let}}',
    'condition',
    'text',
    ['yes', ''],
    {
      OTHER: [
        'getter of a class',
        'accessor pair of a class',
        'getter of an object literal',
        'accessor pair of an object literal',
        'computed property of an EmberObject',
      ],
    },
    (Base) =>
      class extends Base {
        <template>{{#let this.model as |value|}}{{#if value.flag}}yes{{/if}}{{/let}}</template>
      },
    (Base) =>
      setComponentTemplate(
        precompileTemplate('{{#let this.model as |value|}}{{#if value.flag}}yes{{/if}}{{/let}}', {
          strictMode: true,
          scope: () => ({ Show, ShowMember, Provide, echo, mark, hash, get }),
        }),
        class extends Base {}
      ),
  ],
  [
    'content: value.flag in a {{#let}}',
    'text',
    'text',
    ['on', 'off'],
    {
      OTHER: [
        'getter of a class',
        'accessor pair of a class',
        'getter of an object literal',
        'accessor pair of an object literal',
        'computed property of an EmberObject',
      ],
    },
    (Base) =>
      class extends Base {
        <template>{{#let this.model as |value|}}{{value.flag}}{{/let}}</template>
      },
    (Base) =>
      setComponentTemplate(
        precompileTemplate('{{#let this.model as |value|}}{{value.flag}}{{/let}}', {
          strictMode: true,
          scope: () => ({ Show, ShowMember, Provide, echo, mark, hash, get }),
        }),
        class extends Base {}
      ),
  ],
  [
    '{{#if}}: value.flag of a yielded value',
    'condition',
    'text',
    ['yes', ''],
    {
      OTHER: [
        'getter of a class',
        'accessor pair of a class',
        'getter of an object literal',
        'accessor pair of an object literal',
        'computed property of an EmberObject',
      ],
    },
    (Base) =>
      class extends Base {
        <template>
          <Provide @value={{this.model}} as |value|>{{#if value.flag}}yes{{/if}}</Provide>
        </template>
      },
    (Base) =>
      setComponentTemplate(
        precompileTemplate(
          '<Provide @value={{this.model}} as |value|>{{#if value.flag}}yes{{/if}}</Provide>',
          {
            strictMode: true,
            scope: () => ({ Show, ShowMember, Provide, echo, mark, hash, get }),
          }
        ),
        class extends Base {}
      ),
  ],
  [
    'content: value.flag of a yielded value',
    'text',
    'text',
    ['on', 'off'],
    {
      OTHER: [
        'getter of a class',
        'accessor pair of a class',
        'getter of an object literal',
        'accessor pair of an object literal',
        'computed property of an EmberObject',
      ],
    },
    (Base) =>
      class extends Base {
        <template>
          <Provide @value={{this.model}} as |value|>{{value.flag}}</Provide>
        </template>
      },
    (Base) =>
      setComponentTemplate(
        precompileTemplate('<Provide @value={{this.model}} as |value|>{{value.flag}}</Provide>', {
          strictMode: true,
          scope: () => ({ Show, ShowMember, Provide, echo, mark, hash, get }),
        }),
        class extends Base {}
      ),
  ],
  [
    '{{#if}}: this.flags.flag',
    'condition',
    'text',
    ['yes', ''],
    { SERVICE: ['getter of a service', 'accessor pair of a service'] },
    (Base) =>
      class extends Base {
        <template>{{#if this.flags.flag}}yes{{/if}}</template>
      },
    (Base) =>
      setComponentTemplate(
        precompileTemplate('{{#if this.flags.flag}}yes{{/if}}', {
          strictMode: true,
          scope: () => ({ Show, ShowMember, Provide, echo, mark, hash, get }),
        }),
        class extends Base {}
      ),
  ],
  [
    'content: this.flags.flag',
    'text',
    'text',
    ['on', 'off'],
    { SERVICE: ['getter of a service', 'accessor pair of a service'] },
    (Base) =>
      class extends Base {
        <template>{{this.flags.flag}}</template>
      },
    (Base) =>
      setComponentTemplate(
        precompileTemplate('{{this.flags.flag}}', {
          strictMode: true,
          scope: () => ({ Show, ShowMember, Provide, echo, mark, hash, get }),
        }),
        class extends Base {}
      ),
  ],
];

module('A getter or an accessor pair read by a template', function (hooks) {
  setupRenderingTest(hooks);

  hooks.beforeEach(function () {
    firstElement = document.createElement('div');
    secondElement = document.createElement('div');
    document.body.appendChild(firstElement);
    document.body.appendChild(secondElement);
    calls = 0;
    host = null;
    target = null;
  });

  hooks.afterEach(function () {
    firstElement.remove();
    secondElement.remove();
  });

  for (let [title, kind, where, shown, shapes, inTag, inString] of CASES) {
    for (let [group, names] of Object.entries(shapes)) {
      for (let name of names) {
        if (NO_CLASSIC && CLASSIC.has(name)) continue;

        for (let [form, make] of [
          ['<template>', inTag],
          ['template string', inString],
        ]) {
          if (make === null) continue;
          if (form === '<template>' && YIELDS.has(title) && NOTIFIED.has(name)) continue;

          test(`${title}: ${name}, ${form}`, async function (assert) {
            [on, off] = VALUES[kind]();
            state = new State();
            let shape =
              group === 'OWN'
                ? OWN[name]()
                : (group === 'OTHER' ? OTHER : SERVICE)[name](this.owner);
            let holder = shape.holder;
            let Shape = make(shape.Base ?? hostOf(holder));
            let withPeer = group === 'SERVICE';
            let read = () => {
              if (where === 'text') return this.element.textContent.replace(/\s+/g, '');
              if (where === 'destination') return firstElement.textContent.trim();
              return this.element.querySelector('[data-test]').getAttribute(where);
            };
            // What the second reader of the service shows for a value.
            let peer = (value) => (withPeer ? `(${value})` : '');
            // Whether the template is expected to show the change (an
            // `{{#in-element}}` is not asked where it renders after its
            // destination changed).
            let follows = shown[1] !== null;
            // What the test saw at each step, and what the Glimmer VM shows
            // and does there.
            let seen = {};
            let expected = {};
            let note = (step, actual, wanted) => {
              seen[step] = actual;
              expected[step] = wanted;
            };

            await render(
              <template>
                <Shape @model={{holder}} as |value|>[{{yielded value}}]</Shape>
                {{#if withPeer}}<Peer />{{/if}}
              </template>
            );
            target = shape.Base ? host : holder;
            note('rendered', read(), shown[0] + peer(on));

            shape.change(off);
            await settled();
            if (follows) note('the template after the change', read(), shown[1] + peer(off));
            note('a read in JavaScript returns the new value', target.flag === off, true);

            shape.change(on);
            await settled();
            note('the template after the change back', read(), shown[0] + peer(on));
            note('a read in JavaScript returns the first value', target.flag === on, true);
            if (shape.own !== undefined) {
              note('the own property of the object', ownProperty(target), shape.own);
            }

            if (shape.write) {
              shape.write(off);
              await settled();
              if (shape.counts) note('the calls of the setter for one write', calls, 1);
              if (follows) note('the template after the write', read(), shown[1] + peer(off));
              note('a read in JavaScript returns what was written', target.flag === off, true);

              shape.change(on);
              await settled();
              note(
                'the template after a change that follows the write',
                read(),
                shown[0] + peer(on)
              );
            }
            if (shape.readOnly) {
              note(
                'a write to a getter without a setter throws a TypeError',
                writeError(target, off) instanceof TypeError,
                true
              );
              note('the getter is still the property', target.flag === on, true);
            }

            assert.deepEqual(seen, expected, 'what the template shows and what the object does');
          });
        }
      }
    }
  }
});
