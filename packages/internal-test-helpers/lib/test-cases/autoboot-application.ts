import TestResolverApplicationTestCase from './test-resolver-application';
import Application from '@ember/application';
import Router from '@ember/routing/router';
import Resolver from '../test-resolver';
import { assert } from '@ember/debug';
import type ApplicationInstance from '@ember/application/instance';

export default abstract class AutobootApplicationTestCase extends TestResolverApplicationTestCase {
  resolver?: Resolver;

  createApplication(options: object, MyApplication = Application) {
    // SAFETY: Types for `create` are a bit flaky
    let application = (this.application = MyApplication.create({
      ...this.applicationOptions,
      ...options,
    }));
    let resolver = application.__registry__.resolver;
    assert('expected a resolver', resolver instanceof Resolver);
    this.resolver = resolver;

    let routerOptions = this.routerOptions;

    /**
      Without the flag, `routerOptions` can use `init` and `_super`, which
      only `extend` supports. With the flag, the router has no `extend`.
    */
    resolver.add(
      'router:main',
      import.meta.env?.EMBER_DROP_CLASSIC_FEATURES
        ? class extends Router {
            static {
              Object.assign(this.prototype, routerOptions);
            }
          }
        : Router.extend(routerOptions)
    );

    return application;
  }

  visit(url: string) {
    return this.application.boot().then(() => {
      return this.applicationInstance!.visit(url);
    });
  }

  get applicationInstance(): ApplicationInstance | undefined {
    let { application } = this;

    if (!application) {
      return undefined;
    }

    return application.__deprecatedInstance__;
  }
}
