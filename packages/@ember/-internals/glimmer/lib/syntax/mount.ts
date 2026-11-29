/**
@module @ember/helper
*/
import type { InternalOwner } from '@ember/-internals/owner';
import { assert } from '@ember/debug';
import { DEBUG } from '@glimmer/env';
import type { Nullable } from '@ember/-internals/utility-types';
import type { CapturedArguments, CurriedComponent } from '@glimmer/interfaces';
import type { Reference } from '@glimmer/reference/lib/reference';
import { createComputeRef, valueForRef } from '@glimmer/reference/lib/reference';
import type { CurriedValue } from '@glimmer/runtime/lib/curried-value';
import { createCapturedArgs, EMPTY_POSITIONAL } from '@glimmer/runtime/lib/vm/arguments';
import { curry } from '@glimmer/runtime/lib/curried-value';
import { MountDefinition } from '../component-managers/mount';
import { internalHelper } from '../helpers/internal-helper';

/**
  The `{{mount}}` helper lets you embed a routeless engine in a template.
  Mounting an engine will cause an instance to be booted and its `application`
  template to be rendered. As with a route, the `application` template can be a
  component, which receives the engine's model as `@model` and its application
  controller as `@controller`.

  For example, the following template mounts the `ember-chat` engine:

  ```gjs {data-filename="app/templates/application.gjs"}
  {{mount "ember-chat"}}
  ```

  Additionally, you can also pass in a `model` argument that will be
  set as the engines model. This can be an existing object:

  ```hbs
  <div>
    {{mount 'admin' model=userSettings}}
  </div>
  ```

  Or an inline `hash`, and you can even pass components:

  ```gjs
  import SignInButton from '../components/sign-in-button';
  <template>
    <div>
      <h1>Application template!</h1>
      {{mount 'admin' model=(hash
          title='Secret Admin'
          signInButton=SignInButton
      )}}
    </div>
  </template>
  ```
 
 `mount` is built-in and does not need to be imported.

  @method mount
  @param {String} name Name of the engine to mount.
  @param {Object} [model] Object that will be set as
                          the model of the engine.
  @for Keywords
  @static
  @noimport
  @public
*/
export const mountHelper = /*@__PURE__*/ internalHelper(
  (args: CapturedArguments, owner?: InternalOwner): Reference<CurriedValue | null> => {
    assert('{{mount}} must be used within a component that has an owner', owner);
    let nameRef = args.positional[0] as Reference<Nullable<string>>;
    let captured: CapturedArguments | null;

    assert(
      'You can only pass a single positional argument to the {{mount}} helper, e.g. {{mount "chat-engine"}}.',
      args.positional.length === 1
    );

    if (DEBUG && args.named) {
      let keys = Object.keys(args.named);
      let extra = keys.filter((k) => k !== 'model');

      assert(
        'You can only pass a `model` argument to the {{mount}} helper, ' +
          'e.g. {{mount "profile-engine" model=this.profile}}. ' +
          `You passed ${extra.join(',')}.`,
        extra.length === 0
      );
    }

    captured = createCapturedArgs(args.named, EMPTY_POSITIONAL);

    let lastName: string | null, lastDef: CurriedValue | null;

    return createComputeRef(() => {
      let name = valueForRef(nameRef);

      if (typeof name === 'string') {
        if (lastName === name) {
          return lastDef;
        }

        assert(
          `You used \`{{mount '${name}'}}\`, but the engine '${name}' can not be found.`,
          owner.hasRegistration(`engine:${name}`)
        );

        lastName = name;
        lastDef = curry(0 as CurriedComponent, new MountDefinition(name), owner, captured, true);

        return lastDef;
      } else {
        assert(
          `Invalid engine name '${name}' specified, engine name must be either a string, null or undefined.`,
          name === null || name === undefined
        );
        lastDef = null;
        lastName = null;
        return null;
      }
    });
  }
);
