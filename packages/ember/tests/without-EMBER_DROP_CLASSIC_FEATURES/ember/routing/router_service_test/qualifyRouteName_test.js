import Engine from '@ember/engine';
import RouterService from '@ember/routing/router-service';
import { precompileTemplate } from '@ember/template-compilation';
import { ApplicationTestCase, ModuleBasedTestResolver, moduleFor } from 'internal-test-helpers';

if (!import.meta.env?.EMBER_DROP_CLASSIC_FEATURES) {
  moduleFor(
    'without EMBER_DROP_CLASSIC_FEATURES: Router Service - qualifyRouteName',
    class extends ApplicationTestCase {
      // Nothing creates an engine's router service before its first <LinkTo>,
      // and a classic class only gets its methods when it is first created.
      async ['@test <LinkTo> in an engine uses qualifyRouteName from a classic RouterService subclass'](
        assert
      ) {
        this.router.map(function () {
          this.route('about');
          this.mount('routable');
        });

        this.add('route-map:routable', function () {});

        this.add(
          'engine:routable',
          class extends Engine {
            Resolver = ModuleBasedTestResolver;

            init() {
              super.init(...arguments);
              this.register(
                'service:router',
                RouterService.extend({
                  qualifyRouteName(routeName) {
                    return routeName === 'home' ? 'about' : routeName;
                  },
                })
              );
              this.register(
                'template:application',
                precompileTemplate(`<LinkTo @route='home' id='host-link'>Home</LinkTo>`)
              );
            }
          }
        );

        await this.visit('/routable');

        assert.equal(this.element.querySelector('#host-link').getAttribute('href'), '/about');
      }
    }
  );
}
