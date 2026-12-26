import type Owner from '@ember/owner';
import type { FrameworkObject } from '@ember/object/-internals';
import EmberObject from '@ember/object';
import Service, { inject, overrideService, service } from '@ember/service';
import { expectTypeOf } from 'expect-type';
import type { InjectionDecorator } from '@ember/-internals/metal/lib/decorator-util';

// Good enough for tests
let owner = {} as Owner;

class MainService extends Service {}
class FooService extends Service {}
class BarService extends Service {}
class BazService extends Service {}

let mainService = new MainService(owner);

expectTypeOf(mainService).toMatchTypeOf<FrameworkObject>();


expectTypeOf(inject()).toEqualTypeOf<InjectionDecorator>();
expectTypeOf(inject('foo')).toEqualTypeOf<InjectionDecorator>();

class Foo extends EmberObject {
  @inject('main') declare main: MainService;
  @inject declare foo: FooService;
  @service('bar') declare bar: BarService;
  @service declare baz: BazService;
}
new Foo(owner);

const Legacy = EmberObject.extend({
  main: inject('main'),
  foo: inject(),
  bar: service('bar'),
  baz: service(),
});
Legacy.create();

class Counter {
  count = 0;
}

abstract class Greeter {
  abstract greet(): string;
}

class MockGreeter extends Greeter {
  greet() {
    return 'stubbed';
  }
}

const clock = { create: () => ({ now: () => 1 }) };

expectTypeOf(service(Counter)).toEqualTypeOf<InjectionDecorator>();
expectTypeOf(service(() => Counter)).toEqualTypeOf<InjectionDecorator>();
expectTypeOf(service(owner, Counter)).toEqualTypeOf<Counter>();
expectTypeOf(service(owner, () => Counter)).toEqualTypeOf<Counter>();
expectTypeOf(service(owner, Greeter)).toEqualTypeOf<Greeter>();
expectTypeOf(service(owner, MainService)).toEqualTypeOf<MainService>();
expectTypeOf(service(owner, clock)).toEqualTypeOf<{ now: () => number }>();

class WithKeys extends EmberObject {
  @service(Counter) declare counter: Counter;
  @service(() => Greeter) declare greeter: Greeter;
  main = service(this, MainService);
}
expectTypeOf(new WithKeys(owner).main).toEqualTypeOf<MainService>();

overrideService(owner, Greeter, MockGreeter);
overrideService(owner, clock, { create: () => ({ now: () => 2 }) });
// @ts-expect-error -- the implementation must make the same type
overrideService(owner, Counter, MockGreeter);
