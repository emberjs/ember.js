import Service, { overrideService, service } from '@ember/service';
import { getOwner, setOwner } from '@ember/owner';
import { registerDestructor } from '@ember/destroyable';
import { AbstractTestCase, buildOwner, moduleFor, runDestroy } from 'internal-test-helpers';

class Host {
  constructor(owner) {
    setOwner(this, owner);
  }
}

moduleFor(
  'service - class keys',
  class extends AbstractTestCase {
    ['@test @service(Key) makes one instance per owner on first access'](assert) {
      let owner = buildOwner();

      class Counter {
        constructor(owner) {
          assert.step('constructor');
          this.ownerArg = owner;
        }
      }

      class Demo extends Host {
        @service(Counter) counter;
      }

      let demo = new Demo(owner);

      assert.verifySteps([], 'nothing is made before the first access');

      let counter = demo.counter;

      assert.verifySteps(['constructor']);
      assert.ok(counter instanceof Counter);
      assert.strictEqual(counter.ownerArg, owner, 'the constructor gets the owner');
      assert.strictEqual(getOwner(counter), owner, 'the instance has the owner');
      assert.strictEqual(demo.counter, counter);
      assert.strictEqual(service(owner, Counter), counter, 'service(owner, Key) is the same');
      assert.verifySteps([]);

      runDestroy(owner);
    }

    ['@test an object with lookup and register methods is not an owner'](assert) {
      let owner = buildOwner();

      class Analytics {}

      class Shortcuts extends Service {
        @service(Analytics) analytics;

        handlers = new Map();

        register(key, handler) {
          this.handlers.set(key, handler);
        }

        lookup(key) {
          return this.handlers.get(key);
        }
      }

      let shortcuts = service(owner, Shortcuts);

      assert.strictEqual(shortcuts.analytics, service(owner, Analytics));
      assert.strictEqual(service(shortcuts, Analytics), service(owner, Analytics));
      assert.strictEqual(getOwner(shortcuts.analytics), owner);

      runDestroy(owner);
    }

    ['@test each owner has its own instance'](assert) {
      let first = buildOwner();
      let second = buildOwner();

      class Counter {}

      assert.notStrictEqual(service(first, Counter), service(second, Counter));

      runDestroy(first);
      runDestroy(second);
    }

    ['@test service(this, Key) resolves from an object that has an owner'](assert) {
      let owner = buildOwner();

      class Counter {}

      class Demo extends Host {
        counter = service(this, Counter);
      }

      let demo = new Demo(owner);

      assert.strictEqual(demo.counter, service(owner, Counter));

      runDestroy(owner);
    }

    ['@test a thunk resolves the key on first access'](assert) {
      let owner = buildOwner();

      class Demo extends Host {
        @service(() => () => History) history;
      }

      class History {}

      let demo = new Demo(owner);

      assert.ok(demo.history instanceof History);
      assert.strictEqual(
        service(owner, () => History),
        demo.history
      );

      runDestroy(owner);
    }

    ['@test a subclass of Service can inject in a field'](assert) {
      let owner = buildOwner();

      class Logger {}

      class Audit extends Service {
        logger = service(this, Logger);
      }

      let audit = service(owner, Audit);

      assert.ok(audit instanceof Audit);
      assert.strictEqual(getOwner(audit), owner);
      assert.strictEqual(audit.logger, service(owner, Logger));

      runDestroy(owner);
    }

    ['@test a factory object is a key'](assert) {
      let owner = buildOwner();

      let clock = {
        name: 'clock',
        create(props) {
          assert.strictEqual(getOwner(props), owner, 'create gets the owner on its props');

          return { now: () => 1 };
        },
      };

      class Demo extends Host {
        @service(clock) clock;
      }

      let demo = new Demo(owner);

      assert.strictEqual(demo.clock.now(), 1);
      assert.strictEqual(getOwner(demo.clock), owner);
      assert.strictEqual(service(owner, clock), demo.clock);

      runDestroy(owner);
    }

    ['@test a class key does not fall back to the resolver'](assert) {
      let owner = buildOwner();

      class Session extends Service {}

      owner.register('service:session', Session);

      assert.notStrictEqual(service(owner, Session), owner.lookup('service:session'));

      runDestroy(owner);
    }

    ['@test a factory can return an object with no prototype'](assert) {
      let owner = buildOwner();

      let bare = Object.create(null);
      let factory = { create: () => bare };

      assert.strictEqual(service(owner, factory), bare);

      runDestroy(owner);
    }

    ['@test a destructor of the owner can read a resolved service'](assert) {
      let owner = buildOwner();

      class Counter {}

      let counter = service(owner, Counter);

      registerDestructor(owner, () => {
        assert.step('owner destructor');
        assert.strictEqual(service(owner, Counter), counter);
      });

      runDestroy(owner);

      assert.verifySteps(['owner destructor']);
    }

    ['@test a lookup after the owner is destroyed throws'](assert) {
      let owner = buildOwner();

      class Counter {}

      service(owner, Counter);
      runDestroy(owner);

      assert.throws(
        () => service(owner, Counter),
        /Cannot look up Counter after the owner has been destroyed/
      );
    }

    ['@test instances are destroyed with their owner'](assert) {
      let owner = buildOwner();

      class Socket {
        constructor() {
          registerDestructor(this, () => assert.step('socket destroyed'));
        }
      }

      class Audit extends Service {
        constructor(owner) {
          super(owner);
          registerDestructor(this, () => assert.step('audit destroyed'));
        }
      }

      service(owner, Socket);
      service(owner, Audit);

      runDestroy(owner);

      assert.verifySteps(['socket destroyed', 'audit destroyed']);
    }

    ['@test assignment replaces the value on one instance'](assert) {
      let owner = buildOwner();

      class Counter {}

      class Demo extends Host {
        @service(Counter) counter;
      }

      let stubbed = new Demo(owner);
      let stub = {};

      stubbed.counter = stub;

      assert.strictEqual(stubbed.counter, stub);
      assert.strictEqual(new Demo(owner).counter, service(owner, Counter));

      runDestroy(owner);
    }

    ['@test string names still look up the container'](assert) {
      let owner = buildOwner();

      class Session extends Service {}

      class Demo extends Host {
        @service('session') named;
        @service session;
      }

      owner.register('service:session', Session);

      let demo = new Demo(owner);

      assert.strictEqual(demo.named, owner.lookup('service:session'));
      assert.strictEqual(demo.session, owner.lookup('service:session'));

      runDestroy(owner);
    }

    ['@test service() asserts for undefined']() {
      expectAssertion(() => service(undefined), /import cycle/);
      expectAssertion(() => service({}, undefined), /import cycle/);
    }

    ['@test service() throws for undefined in every build'](assert) {
      assert.throws(() => service(undefined), /service\(\) was called with undefined/);
      assert.throws(() => service({}, undefined), /service\(\) was called with undefined/);
    }

    ['@test service() asserts for a value that is not a key']() {
      let owner = buildOwner();

      expectAssertion(
        () => service({}),
        /service\(\) was called with an object, which is not a key/
      );
      expectAssertion(
        () => service(Symbol('token')),
        /service\(\) was called with Symbol\(token\), which is not a key/
      );
      expectAssertion(() => service(42), /service\(\) was called with 42, which is not a key/);
      expectAssertion(
        () => service(owner, {}),
        /service\(\) was called with an object, which is not a key/
      );
      expectAssertion(
        () => service(owner, null),
        /service\(\) was called with null, which is not a key/
      );

      runDestroy(owner);
    }

    ['@test service() asserts when a thunk does not return a key']() {
      let owner = buildOwner();

      expectAssertion(
        () => service(owner, () => undefined),
        /A thunk passed to service\(\) returned undefined, which is not a key\. .* has not finished evaluating/
      );
      expectAssertion(
        () => service(owner, () => 'counter'),
        /A thunk passed to service\(\) returned counter, which is not a key/
      );
      expectAssertion(
        () => service(owner, async () => class {}),
        /A thunk passed to service\(\) returned an object, which is not a key/
      );

      runDestroy(owner);
    }

    ['@test service() asserts when a thunk keeps returning thunks']() {
      let owner = buildOwner();
      let thunk = () => thunk;

      expectAssertion(
        () => service(owner, thunk),
        /A thunk returned another thunk more than 10 times/
      );

      runDestroy(owner);
    }

    ['@test service(this, Key) asserts without an owner']() {
      class Counter {}

      class Broken {
        counter = service(this, Counter);
      }

      expectAssertion(() => new Broken(), /Cannot resolve Counter from Broken: it has no owner/);
    }

    ['@test service(context, Key) asserts when the context is undefined or null']() {
      class Counter {}

      class Broken {
        counter = service(getOwner(this), Counter);
      }

      expectAssertion(() => new Broken(), /Cannot resolve Counter from undefined: it has no owner/);
      expectAssertion(
        () => service(null, Counter),
        /Cannot resolve Counter from null: it has no owner/
      );
    }
  }
);

moduleFor(
  'overrideService',
  class extends AbstractTestCase {
    ['@test makes the implementation for a key'](assert) {
      let owner = buildOwner();

      class Greeter {
        greet() {
          return 'hello';
        }
      }

      class MockGreeter extends Greeter {
        greet() {
          return 'stubbed';
        }
      }

      class Demo extends Host {
        @service(Greeter) greeter;
      }

      overrideService(owner, Greeter, MockGreeter);

      let demo = new Demo(owner);

      assert.ok(demo.greeter instanceof MockGreeter);
      assert.strictEqual(demo.greeter.greet(), 'stubbed');
      assert.strictEqual(service(owner, Greeter), demo.greeter);

      runDestroy(owner);
    }

    ['@test only changes one owner'](assert) {
      let first = buildOwner();
      let second = buildOwner();

      class Greeter {}
      class MockGreeter extends Greeter {}

      overrideService(first, Greeter, MockGreeter);

      assert.ok(service(first, Greeter) instanceof MockGreeter);
      assert.notOk(service(second, Greeter) instanceof MockGreeter);

      runDestroy(first);
      runDestroy(second);
    }

    ['@test a factory object can override a class key through its prototype'](assert) {
      let owner = buildOwner();

      class Greeter {}

      let fake = {
        __proto__: Greeter,
        create() {
          return new Greeter();
        },
      };

      overrideService(owner, Greeter, fake);

      assert.ok(service(owner, Greeter) instanceof Greeter);

      runDestroy(owner);
    }

    ['@test an engine that borrows the host instance does not destroy it'](assert) {
      let host = buildOwner();
      let engine = buildOwner({ ownerType: 'engine' });

      class Session {
        constructor() {
          registerDestructor(this, () => assert.step('session destroyed'));
        }
      }

      overrideService(engine, Session, {
        __proto__: Session,
        create: () => service(host, Session),
      });

      let shared = service(host, Session);

      assert.strictEqual(service(engine, Session), shared);

      runDestroy(engine);

      assert.verifySteps([], 'the host still owns the session');
      assert.strictEqual(service(host, Session), shared);

      runDestroy(host);

      assert.verifySteps(['session destroyed']);
    }

    ['@test any key can override a factory key'](assert) {
      let owner = buildOwner();

      let clock = { create: () => ({ now: () => 1 }) };

      class FakeClock {
        now() {
          return 2;
        }
      }

      overrideService(owner, clock, FakeClock);

      assert.strictEqual(service(owner, clock).now(), 2);

      runDestroy(owner);
    }

    ['@test asserts if the implementation does not inherit from a class key']() {
      let owner = buildOwner();

      class Greeter {}
      class Unrelated {}

      expectAssertion(
        () => overrideService(owner, Greeter, Unrelated),
        /Cannot override Greeter with Unrelated: Unrelated is neither Greeter nor a subclass of it/
      );

      runDestroy(owner);
    }

    ['@test asserts if a factory override returns something else']() {
      let owner = buildOwner();

      class Greeter {}

      let fake = { __proto__: Greeter, name: 'fake', create: () => ({}) };

      overrideService(owner, Greeter, fake);

      expectAssertion(
        () => service(owner, Greeter),
        /fake.create\(\) must return an instance of Greeter/
      );

      runDestroy(owner);
    }

    ['@test asserts after the key is resolved']() {
      let owner = buildOwner();

      class Greeter {}
      class MockGreeter extends Greeter {}

      service(owner, Greeter);

      expectAssertion(
        () => overrideService(owner, Greeter, MockGreeter),
        /Greeter has already been resolved on this owner/
      );

      runDestroy(owner);
    }
  }
);
