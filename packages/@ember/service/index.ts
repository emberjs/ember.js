import { FrameworkObject } from '@ember/object/-internals';
import { DEPRECATIONS, deprecateUntil } from '@ember/-internals/deprecations';
import { assert } from '@ember/debug';
import type {
  DecoratorPropertyDescriptor,
  ElementDescriptor,
} from '@ember/-internals/metal/lib/decorator';
import metalInject, { injectWith } from '@ember/-internals/metal/lib/injected_property';
import {
  type InjectionDecorator,
  isModernDecoratorArgs,
} from '@ember/-internals/metal/lib/decorator-util';
import type Owner from '@ember/-internals/owner';
import { getOwner, setOwner } from '@ember/-internals/owner';
import {
  assertKeyOrThunk,
  type Context,
  type Instance,
  isKeyOrThunk,
  type Key,
  type KeyOrThunk,
  lookup,
  resolveKey,
} from './lib/class-keys';

export { overrideService } from './lib/class-keys';

/**
 @module @ember/service
 @public
 */

/**
  @method inject
  @static
  @since 1.10.0
  @for @ember/service
  @param {String} name (optional) name of the service to inject, defaults to
         the property's name
  @return {ComputedDecorator} injection decorator instance
  @public
  @deprecated Please import `service` instead.
*/
export function inject(name: string): InjectionDecorator;
export function inject(...args: [ElementDescriptor[0], ElementDescriptor[1]]): void;
export function inject(...args: ElementDescriptor): DecoratorPropertyDescriptor;
export function inject(): InjectionDecorator;
export function inject(value: undefined, context: ClassFieldDecoratorContext): void;
export function inject<This, Value>(
  value: ClassAccessorDecoratorTarget<This, Value>,
  context: ClassAccessorDecoratorContext<This, Value>
): void;
export function inject(
  ...args: [] | [name: string] | ElementDescriptor | [value: unknown, context: DecoratorContext]
): InjectionDecorator | DecoratorPropertyDescriptor | void {
  deprecateUntil(
    'Importing `inject` from `@ember/service` is deprecated. Please import `service` instead.',
    DEPRECATIONS.DEPRECATE_IMPORT_INJECT
  );

  return metalInject('service', ...args);
}

/**
  Creates a property that lazily looks up a service. There are no
  restrictions as to what objects a service can be injected into.

  Pass the class of the service. The first access makes one instance per
  owner, and later accesses return that instance. The class does not need a
  registration, and it does not have to extend `Service`.

  ```app/routes/application.js
  import Route from '@ember/routing/route';
  import { service } from '@ember/service';
  import { Auth } from 'my-app/auth';

  export default class ApplicationRoute extends Route {
    @service(Auth) authManager;

    model() {
      return this.authManager.findCurrentUser();
    }
  }
  ```

  If two services import each other, pass a function that returns the class
  on both sides: `@service(() => Auth) authManager`.

  To resolve a service now, without a decorator, pass an owner, or an object
  that has an owner, as the first argument:

  ```js
  class Demo extends Component {
    auth = service(this, Auth);
  }
  ```

  A plain class gets its owner after its constructor returns, so its field
  initializers cannot use this form. Use a getter there.

  A string name looks up `service:<name>` in the container. With no name, the
  name of the property is used:

  ```js
  class Demo extends Component {
    @service('auth') authManager;
    @service session;
  }
  ```

  A class key never falls back to the resolver. `service(this, Auth)` and
  `@service('auth')` give two different instances.

  The instance is destroyed with its owner. For cleanup, use
  `registerDestructor`.

  ```js
  import { registerDestructor } from '@ember/destroyable';

  export class Socket {
    constructor() {
      registerDestructor(this, () => this.close());
    }

    close() {
      // release what this service holds
    }
  }
  ```

  @method service
  @static
  @since 4.1.0
  @for @ember/service
  @param {String|Class|Object|Function} key (optional) the class of the
         service, an object with a `create` method, a function that returns
         one of those, or the name of the service. A name defaults to the
         property's name.
  @return {ComputedDecorator} injection decorator instance
  @public
*/
export function service(name: string): InjectionDecorator;
export function service<K extends Key>(keyOrThunk: KeyOrThunk<K>): InjectionDecorator;
export function service<K extends Key>(context: Context, keyOrThunk: KeyOrThunk<K>): Instance<K>;
export function service(...args: [ElementDescriptor[0], ElementDescriptor[1]]): void;
export function service(...args: ElementDescriptor): DecoratorPropertyDescriptor;
export function service(): InjectionDecorator;
export function service(value: undefined, context: ClassFieldDecoratorContext): void;
export function service<This, Value>(
  value: ClassAccessorDecoratorTarget<This, Value>,
  context: ClassAccessorDecoratorContext<This, Value>
): void;
export function service(
  ...args: unknown[]
): InjectionDecorator | DecoratorPropertyDescriptor | object | void {
  if (args.length === 1 && typeof args[0] !== 'string') {
    assertKeyOrThunk(args[0]);

    if (isKeyOrThunk(args[0])) {
      let keyOrThunk = args[0];
      /**
        Resolved on first access, not here, because the thunk exists
        for classes in an import cycle that are not defined yet.
      */
      let key: Key | undefined;

      return injectWith(function (this: object) {
        key ??= resolveKey(keyOrThunk);

        return lookup(this, key);
      });
    }
  }

  if (args.length === 2) {
    if (isKeyOrThunk(args[1])) {
      return lookup(args[0] as Context, resolveKey(args[1]));
    }

    if (!isModernDecoratorArgs(args) && typeof args[1] !== 'string') {
      assertKeyOrThunk(args[1]);
    }
  }

  return metalInject(
    'service',
    ...(args as
      | []
      | [name: string]
      | ElementDescriptor
      | [value: unknown, context: DecoratorContext])
  );
}

/**
  @class Service
  @extends EmberObject
  @since 1.10.0
  @public
*/
class Service extends FrameworkObject {}

/**
  The `Service` base class when the `UNSTABLE_EMBER_DROP_CLASSIC_FEATURES` build flag
  is set. It extends no other class.

  The owner passes itself to the constructor, as it does for Glimmer
  components. When the owner is destroyed, the container destroys the
  service with `@ember/destroyable`, so teardown goes in a destructor that
  `registerDestructor` adds.
*/
class PlainService {
  /** The container creates instances only through `create`. */
  static create<T extends PlainService>(this: new (owner: Owner) => T, props: object): T {
    let owner = getOwner(props);
    assert('A service must be created by its owner', owner);

    return Object.assign(new this(owner), props);
  }

  constructor(owner: Owner) {
    setOwner(this, owner);
  }
}

const ExportedService = (
  import.meta.env?.UNSTABLE_EMBER_DROP_CLASSIC_FEATURES ? PlainService : Service
) as typeof Service;
type ExportedService = Service;

export default ExportedService;

/**
  A type registry for Ember `Service`s. Meant to be declaration-merged so string
  lookups resolve to the correct type.

  Blueprints should include such a declaration merge for TypeScript:

  ```ts
  import Service from '@ember/service';

  export default class ExampleService extends Service {
    // ...
  }

  declare module '@ember/service' {
    export interface Registry {
      example: ExampleService;
    }
  }
  ```

  Then `@service` can check that the service is registered correctly, and APIs
  like `owner.lookup('service:example')` can return `ExampleService`.
 */
// NOTE: this cannot be `Record<string, Service | undefined>`, convenient as
// that would be for end users, because there is no actual contract to that
// effect with Ember -- and in the future this choice would allow us to have
// registered services which have no base class.
// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export interface Registry extends Record<string, object | undefined> {}
