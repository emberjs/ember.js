import {
  moduleFor,
  ApplicationTestCase,
  RenderingTestCase,
  RouterNonApplicationTestCase,
  runTask,
} from 'internal-test-helpers';
import Router from '@ember/routing/router';
import Route from '@ember/routing/route';
import Controller from '@ember/controller';
import { set } from '@ember/object';
import { precompileTemplate } from '@ember/template-compilation';
import { DEBUG } from '@glimmer/env';

if (!import.meta.env?.UNSTABLE_EMBER_DROP_CLASSIC_FEATURES) {
  moduleFor(
    'without UNSTABLE_EMBER_DROP_CLASSIC_FEATURES: <LinkTo /> component (rendering tests)',
    class extends ApplicationTestCase {
      async [`@test it throws a useful error if you invoke it wrong`](assert) {
        this.add('template:application', precompileTemplate(`<LinkTo>Index</LinkTo>`));

        return assert.rejectsAssertion(
          this.visit('/'),
          /You must provide at least one of the `@route`, `@model`, `@models` or `@query` arguments to `<LinkTo>`/
        );
      }

      async [`@test it throws a useful error if you pass the href argument`](assert) {
        this.add(
          'template:application',
          precompileTemplate(`<LinkTo @href="nope" @route="index">Index</LinkTo>`)
        );

        if (DEBUG) {
          await assert.rejects(
            this.visit('/'),
            /Passing the `@href` argument to <LinkTo> is not supported\./
          );
        } else {
          assert.expect(0);
        }
      }

      async ['@test it should be able to be inserted in DOM when the router is not present']() {
        this.add(
          'template:application',
          precompileTemplate(`<LinkTo @route='index'>Go to Index</LinkTo>`)
        );

        await this.visit('/');

        this.assertText('Go to Index');
      }

      async ['@test it re-renders when title changes']() {
        let controller;

        this.add(
          'template:application',
          precompileTemplate(`<LinkTo @route='index'>{{this.title}}</LinkTo>`)
        );

        this.add(
          'controller:application',
          class extends Controller {
            constructor(...args) {
              super(...args);
              controller = this;
            }

            title = 'foo';
          }
        );

        await this.visit('/');

        this.assertText('foo');

        runTask(() => set(controller, 'title', 'bar'));

        this.assertText('bar');
      }

      async ['@test it re-computes active class when params change'](assert) {
        let controller;

        this.add(
          'template:application',
          precompileTemplate('<LinkTo @route={{this.routeName}}>foo</LinkTo>')
        );

        this.add(
          'controller:application',
          class extends Controller {
            constructor(...args) {
              super(...args);
              controller = this;
            }

            routeName = 'index';
          }
        );

        this.router.map(function () {
          this.route('bar', { path: '/bar' });
        });

        await this.visit('/bar');

        assert.equal(this.firstChild.classList.contains('active'), false);

        runTask(() => set(controller, 'routeName', 'bar'));

        assert.equal(this.firstChild.classList.contains('active'), true);
      }

      async ['@test able to popolate innermost dynamic segment when immediate parent route is active']() {
        this.add('template:application', precompileTemplate('{{outlet}}'));

        this.add('template:parents', precompileTemplate('{{outlet}}'));

        this.add(
          'template:parents.parent',
          precompileTemplate(
            '<LinkTo @route="parents.parent.child" @model=1>Link To Child</LinkTo>'
          )
        );

        this.add(
          'template:parents.parent.child',
          precompileTemplate('<LinkTo @route="parents.parent">Link To Parent</LinkTo>')
        );

        this.add(
          'route:parents.parent',
          class extends Route {
            async model({ id }) {
              return { value: id };
            }
          }
        );

        this.router.map(function () {
          this.route('parents', function () {
            this.route('parent', { path: '/:parent_id' }, function () {
              this.route('children');
              this.route('child', { path: '/child/:child_id' });
            });
          });
        });

        await this.visit('/parents/1');

        this.assertText('Link To Child');
      }

      async ['@test it does not read unknown properties from the model'](assert) {
        // WarpDrive records in PolarisMode throw on fields that are not in their schema.
        let rental = new Proxy(
          { id: 'grand-old-mansion' },
          {
            get(target, key, receiver) {
              if (typeof key === 'string' && !(key in target)) {
                throw new Error(`No field named ${key} on rental`);
              }

              return Reflect.get(target, key, receiver);
            },
          }
        );

        this.add(
          'template:application',
          precompileTemplate('<LinkTo @route="rental" @model={{this.rental}}>Rental</LinkTo>')
        );

        this.add(
          'controller:application',
          class extends Controller {
            rental = rental;
          }
        );

        this.router.map(function () {
          this.route('rental', { path: '/rentals/:rental_id' });
        });

        await this.visit('/');

        assert.strictEqual(this.firstChild.getAttribute('href'), '/rentals/grand-old-mansion');
      }
    }
  );

  moduleFor(
    'without UNSTABLE_EMBER_DROP_CLASSIC_FEATURES: <LinkTo /> component (rendering tests, without router)',
    class extends RenderingTestCase {
      ['@test it should be able to be inserted in DOM when the router is not present - block']() {
        this.render(`<LinkTo @route='index'>Go to Index</LinkTo>`);

        this.assertComponentElement(this.element.firstChild, {
          tagName: 'a',
          attrs: { href: '#/' },
          content: 'Go to Index',
        });
      }
    }
  );

  moduleFor(
    'without UNSTABLE_EMBER_DROP_CLASSIC_FEATURES: <LinkTo /> component (rendering tests, with router not started)',
    class extends RouterNonApplicationTestCase {
      constructor(...args) {
        super(...args);

        this.resolver.add(
          'router:main',
          class extends Router {
            location = 'none';
          }
        );

        this.router.map(function () {
          this.route('dynamicWithChild', { path: '/dynamic-with-child/:dynamic_id' }, function () {
            this.route('child');
          });
        });
      }

      get routerOptions() {
        return {
          location: 'none',
        };
      }

      get router() {
        return this.owner.resolveRegistration('router:main');
      }

      ['@test it should be able to be inserted in DOM when initial transition not started']() {
        this.render(`<LinkTo @route="dynamicWithChild.child">Link</LinkTo>`);

        this.assertComponentElement(this.element.firstChild, {
          tagName: 'a',
          attrs: {
            href: null,
          },
          content: 'Link',
        });
      }

      ['@test it should be able to be inserted in DOM with valid href when complete models are passed even if initial transition is not started']() {
        this.render(`<LinkTo @route="dynamicWithChild.child" @model="1">Link</LinkTo>`);

        this.assertComponentElement(this.element.firstChild, {
          tagName: 'a',
          attrs: {
            href: '/dynamic-with-child/1/child',
          },
          content: 'Link',
        });
      }
    }
  );
}
