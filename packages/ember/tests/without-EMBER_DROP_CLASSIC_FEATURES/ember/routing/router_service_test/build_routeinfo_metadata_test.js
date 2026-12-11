import { RouterTestCase, moduleFor } from 'internal-test-helpers';
import { service } from '@ember/service';
import Route from '@ember/routing/route';

if (!import.meta.env?.UNSTABLE_EMBER_DROP_CLASSIC_FEATURES) {
  moduleFor(
    'without UNSTABLE_EMBER_DROP_CLASSIC_FEATURES: buildRouteInfoMetadata',
    class extends RouterTestCase {
      '@test basic metadata'(assert) {
        assert.expect(4);
        this.add(
          `route:application`,
          class extends Route {
            @service
            router;
            constructor(owner) {
              super(owner);
              this.router.on('routeWillChange', (transition) => {
                assert.equal(transition.to.name, 'parent.index');
                assert.equal(transition.to.metadata, 'parent-index-page');
              });

              this.router.on('routeDidChange', (transition) => {
                assert.equal(transition.to.name, 'parent.index');
                assert.equal(transition.to.metadata, 'parent-index-page');
              });
            }
          }
        );

        this.add(
          `route:parent.index`,
          class extends Route {
            buildRouteInfoMetadata() {
              return 'parent-index-page';
            }
          }
        );

        return this.visit('/');
      }

      '@test hierarchical metadata'(assert) {
        this.add(
          `route:application`,
          class extends Route {
            @service
            router;
            buildRouteInfoMetadata() {
              return 'application-shell';
            }
            constructor(owner) {
              super(owner);

              this.router.on('routeWillChange', (transition) => {
                assert.equal(transition.to.name, 'parent.index');
                assert.equal(transition.to.metadata, 'parent-index-page');
                assert.equal(transition.to.parent.name, 'parent');
                assert.equal(transition.to.parent.metadata, 'parent-page');
                assert.equal(transition.to.parent.parent.name, 'application');
                assert.equal(transition.to.parent.parent.metadata, 'application-shell');
              });

              this.router.on('routeDidChange', (transition) => {
                assert.equal(transition.to.name, 'parent.index');
                assert.equal(transition.to.metadata, 'parent-index-page');
                assert.equal(transition.to.parent.name, 'parent');
                assert.equal(transition.to.parent.metadata, 'parent-page');
                assert.equal(transition.to.parent.parent.name, 'application');
                assert.equal(transition.to.parent.parent.metadata, 'application-shell');
              });
            }
          }
        );

        this.add(
          `route:parent`,
          class extends Route {
            buildRouteInfoMetadata() {
              return 'parent-page';
            }
          }
        );

        this.add(
          `route:parent.index`,
          class extends Route {
            buildRouteInfoMetadata() {
              return 'parent-index-page';
            }
          }
        );

        return this.visit('/');
      }

      '@test metadata can be complex objects'(assert) {
        this.add(
          `route:application`,
          class extends Route {
            @service
            router;
            constructor(owner) {
              super(owner);

              this.router.on('routeWillChange', (transition) => {
                assert.equal(transition.to.name, 'parent.index');
                assert.equal(transition.to.metadata.name, 'parent-index-page');
                assert.equal(transition.to.metadata.title('PARENT'), 'My Name is PARENT');
              });

              this.router.on('routeDidChange', (transition) => {
                assert.equal(transition.to.name, 'parent.index');
                assert.equal(transition.to.metadata.name, 'parent-index-page');
                assert.equal(transition.to.metadata.title('PARENT'), 'My Name is PARENT');
              });
            }
          }
        );

        this.add(`route:parent`, class extends Route {});

        this.add(
          `route:parent.index`,
          class extends Route {
            buildRouteInfoMetadata() {
              return {
                name: 'parent-index-page',
                title: (name) => `My Name is ${name}`,
              };
            }
          }
        );

        return this.visit('/');
      }

      '@test metadata is placed on the `from`'(assert) {
        assert.expect(12);
        this.add(
          `route:application`,
          class extends Route {
            @service
            router;
            constructor(owner) {
              super(owner);

              this.router.on('routeWillChange', (transition) => {
                if (transition.to.name === 'parent.index') {
                  assert.equal(transition.to.metadata.name, 'parent-index-page');
                  assert.equal(transition.to.metadata.title('INDEX'), 'My Name is INDEX');
                } else {
                  assert.equal(transition.from.metadata.name, 'parent-index-page');
                  assert.equal(transition.from.metadata.title('INDEX'), 'My Name is INDEX');
                  assert.equal(transition.to.metadata.name, 'parent-child-page');
                  assert.equal(transition.to.metadata.title('CHILD'), 'My Name is CHILD!!');
                }
              });

              this.router.on('routeDidChange', (transition) => {
                if (transition.to.name === 'parent.index') {
                  assert.equal(transition.to.metadata.name, 'parent-index-page');
                  assert.equal(transition.to.metadata.title('INDEX'), 'My Name is INDEX');
                } else {
                  assert.equal(transition.from.metadata.name, 'parent-index-page');
                  assert.equal(transition.from.metadata.title('INDEX'), 'My Name is INDEX');
                  assert.equal(transition.to.metadata.name, 'parent-child-page');
                  assert.equal(transition.to.metadata.title('CHILD'), 'My Name is CHILD!!');
                }
              });
            }
          }
        );

        this.add(`route:parent`, class extends Route {});

        this.add(
          `route:parent.index`,
          class extends Route {
            buildRouteInfoMetadata() {
              return {
                name: 'parent-index-page',
                title: (name) => `My Name is ${name}`,
              };
            }
          }
        );

        this.add(
          `route:parent.child`,
          class extends Route {
            buildRouteInfoMetadata() {
              return {
                name: 'parent-child-page',
                title: (name) => `My Name is ${name}!!`,
              };
            }
          }
        );

        return this.visit('/').then(() => {
          return this.visit('/child');
        });
      }

      '@test can be used with model data from `attributes`'(assert) {
        assert.expect(6);
        this.add(
          `route:application`,
          class extends Route {
            @service
            router;
            constructor(owner) {
              super(owner);

              this.router.on('routeDidChange', (transition) => {
                if (transition.to.name === 'parent.index') {
                  assert.equal(transition.to.metadata.name, 'parent-index-page');
                  assert.equal(
                    transition.to.metadata.title(transition.to.attributes),
                    'My Name is INDEX'
                  );
                } else {
                  assert.equal(transition.from.metadata.name, 'parent-index-page');
                  assert.equal(
                    transition.from.metadata.title(transition.from.attributes),
                    'My Name is INDEX'
                  );
                  assert.equal(transition.to.metadata.name, 'parent-child-page');
                  assert.equal(
                    transition.to.metadata.title(transition.to.attributes),
                    'My Name is CHILD!!'
                  );
                }
              });
            }
          }
        );

        this.add(`route:parent`, class extends Route {});

        this.add(
          `route:parent.index`,
          class extends Route {
            model() {
              return { name: 'INDEX' };
            }
            buildRouteInfoMetadata() {
              return {
                name: 'parent-index-page',
                title: (model) => `My Name is ${model.name}`,
              };
            }
          }
        );

        this.add(
          `route:parent.child`,
          class extends Route {
            model() {
              return { name: 'CHILD' };
            }
            buildRouteInfoMetadata() {
              return {
                name: 'parent-child-page',
                title: (model) => `My Name is ${model.name}!!`,
              };
            }
          }
        );

        return this.visit('/').then(() => {
          return this.visit('/child');
        });
      }
    }
  );
}
