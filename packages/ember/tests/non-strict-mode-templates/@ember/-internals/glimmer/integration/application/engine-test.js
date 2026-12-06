import { moduleFor, ApplicationTestCase, ModuleBasedTestResolver } from 'internal-test-helpers';

import Component from '@glimmer/component';
import { RSVP } from '@ember/-internals/runtime';
import Controller from '@ember/controller';
import Engine from '@ember/engine';
import Router from '@ember/routing/router';

import { precompileTemplate } from '@ember/template-compilation';
import { setComponentTemplate } from '@glimmer/manager';
import templateOnlyComponent from '@ember/component/template-only';

moduleFor(
  'non-strict-mode-templates: Application test: engine rendering',
  class extends ApplicationTestCase {
    get routerClass() {
      return class extends Router {
        location = 'none';

        setupRouter() {
          super.setupRouter(...arguments);
          let getRoute = this._routerMicrolib.getRoute;
          this._enginePromises = Object.create(null);
          this._resolvedEngines = Object.create(null);

          this._routerMicrolib.getRoute = (name) => {
            let engineInfo = this._engineInfoByRoute[name];
            if (!engineInfo) {
              return getRoute(name);
            }

            let engineName = engineInfo.name;
            if (this._resolvedEngines[engineName]) {
              return getRoute(name);
            }

            let enginePromise = this._enginePromises[engineName];

            if (!enginePromise) {
              enginePromise = new RSVP.Promise((resolve) => {
                setTimeout(() => {
                  this._resolvedEngines[engineName] = true;

                  resolve();
                }, 1);
              });
              this._enginePromises[engineName] = enginePromise;
            }

            return enginePromise.then(() => getRoute(name));
          };
        }
      };
    }

    ['@test sharing a template between engine and application has separate refinements']() {
      this.assert.expect(1);

      let sharedTemplate = precompileTemplate(
        '<h1>{{this.contextType}}</h1>{{ambiguous-curlies}}{{outlet}}'
      );

      this.add('template:application', sharedTemplate);
      this.add(
        'controller:application',
        class extends Controller {
          contextType = 'Application';
          'ambiguous-curlies' = 'Controller Data!';
        }
      );

      this.router.map(function () {
        this.mount('blog');
      });
      this.add('route-map:blog', function () {});

      this.add(
        'engine:blog',
        class extends Engine {
          Resolver = ModuleBasedTestResolver;

          init() {
            super.init(...arguments);

            this.register(
              'controller:application',
              class extends Controller {
                contextType = 'Engine';
              }
            );
            this.register('template:application', sharedTemplate);
            this.register(
              'component:ambiguous-curlies',
              setComponentTemplate(precompileTemplate(`<p>Component!</p>`), templateOnlyComponent())
            );
          }
        }
      );

      return this.visit('/blog').then(() => {
        this.assertText('ApplicationEngineComponent!');
      });
    }

    ['@test sharing a layout between engine and application has separate refinements']() {
      this.assert.expect(1);

      let sharedLayout = precompileTemplate('{{ambiguous-curlies}}');

      let sharedComponent = setComponentTemplate(sharedLayout, class extends Component {});

      this.add(
        'template:application',
        precompileTemplate(
          '<h1>Application</h1>{{my-component ambiguous-curlies="Local Data!"}}{{outlet}}'
        )
      );

      this.add('component:my-component', sharedComponent);

      this.router.map(function () {
        this.mount('blog');
      });
      this.add('route-map:blog', function () {});

      this.add(
        'engine:blog',
        class extends Engine {
          Resolver = ModuleBasedTestResolver;

          init() {
            super.init(...arguments);
            this.register(
              'template:application',
              precompileTemplate('<h1>Engine</h1>{{my-component}}{{outlet}}')
            );
            this.register('component:my-component', sharedComponent);
            this.register(
              'component:ambiguous-curlies',
              setComponentTemplate(precompileTemplate(`<p>Component!</p>`), templateOnlyComponent())
            );
          }
        }
      );

      return this.visit('/blog').then(() => {
        this.assertText('ApplicationEngineComponent!');
      });
    }
  }
);
