import { getOnerror, setOnerror } from '@ember/-internals/error-handling';
import Helper, { helper } from '@ember/component/helper';
import Controller from '@ember/controller';
import Engine from '@ember/engine';
import { action } from '@ember/object';
import NoneLocation from '@ember/routing/none-location';
import Route from '@ember/routing/route';
import { next, schedule } from '@ember/runloop';
import { service } from '@ember/service';
import { precompileTemplate } from '@ember/template-compilation';
import { tracked } from '@glimmer/tracking';
import {
  ApplicationTestCase,
  ModuleBasedTestResolver,
  defineSimpleModifier,
  runDestroy,
  runLoopSettled,
} from 'internal-test-helpers';
import { defer, reject } from 'rsvp';

import V742 from './classic_lifecycle_v742_logs';

// The app that the scenarios of `classic_lifecycle_test.js` drive. A scenario
// takes the app through one kind of navigation and logs every route hook,
// route action, router service event, URL update and render in the order they
// happen. `classic_lifecycle_v742_logs.js` holds what v7.4.2, the last release
// before the route manager, logged for the same scenario. The app and the
// scenarios use public classic APIs only, so they run unchanged against the
// v7.4.2 tag, which is how those logs were captured. The scenarios that use
// `Route#send`, `templateName` and `controllerName` are in
// `without-EMBER_DROP_CLASSIC_FEATURES/ember/routing/classic_lifecycle_test.js`.
//
// Some of what v7.4.2 did is a bug, and classic routing reproduces it on
// purpose until the router is replaced. The code that reproduces such a bug
// has a comment tagged V742-PARITY-BUG, so that a search finds every one of
// them when the time comes to correct them.

// The route templates. Each one logs when it renders, when its element is
// inserted and when it is removed.
const TEMPLATES = {
  application: precompileTemplate(
    '<div {{inserted "application"}}>{{rendered "application" @model this.model}}{{nav}}app:{{outlet}}</div>'
  ),
  index: precompileTemplate(
    '<div {{inserted "index"}}>{{rendered "index" @model this.model}}index</div>'
  ),
  a: precompileTemplate(
    '<div {{inserted "a"}}>{{rendered "a" @model this.model}}a:{{outlet}}</div>'
  ),
  'a.index': precompileTemplate(
    '<div {{inserted "a.index"}}>{{rendered "a.index" @model this.model}}a-index</div>'
  ),
  'a.b': precompileTemplate('<div {{inserted "a.b"}}>{{rendered "a.b" @model this.model}}b</div>'),
  'a.c': precompileTemplate('<div {{inserted "a.c"}}>{{rendered "a.c" @model this.model}}c</div>'),
  'a.d': precompileTemplate(
    '<div {{inserted "a.d"}}>{{rendered "a.d" @model this.model}}d{{@model.d_id}}</div>'
  ),
  x: precompileTemplate(
    '<div {{inserted "x"}}>{{rendered "x" @model this.model}}x:{{outlet}}</div>'
  ),
  'x.y': precompileTemplate('<div {{inserted "x.y"}}>{{rendered "x.y" @model this.model}}y</div>'),
  p: precompileTemplate(
    '<div {{inserted "p"}}>{{rendered "p" @model this.model}}p{{@model.p_id}}[{{this.filter}}]:{{outlet}}</div>'
  ),
  'p.m': precompileTemplate(
    '<div {{inserted "p.m"}}>{{rendered "p.m" @model this.model}}m[{{this.tab}}]</div>'
  ),
  'p.n': precompileTemplate('<div {{inserted "p.n"}}>{{rendered "p.n" @model this.model}}n</div>'),
  g: precompileTemplate(
    '<div {{inserted "g"}}>{{rendered "g" @model this.model}}g{{@model.g_id}}:{{outlet}}</div>'
  ),
  'g.h': precompileTemplate(
    '<div {{inserted "g.h"}}>{{rendered "g.h" @model this.model}}h{{@model.h_id}}:{{outlet}}</div>'
  ),
  'g.h.i': precompileTemplate(
    '<div {{inserted "g.h.i"}}>{{rendered "g.h.i" @model this.model}}i</div>'
  ),
  'g.h.j': precompileTemplate(
    '<div {{inserted "g.h.j"}}>{{rendered "g.h.j" @model this.model}}j</div>'
  ),
  q: precompileTemplate(
    '<div {{inserted "q"}}>{{rendered "q" @model this.model}}q[{{this.page}},{{this.sort}},{{this.tab}}]</div>'
  ),
  redirector: precompileTemplate(
    '<div {{inserted "redirector"}}>{{rendered "redirector" @model this.model}}redirector</div>'
  ),
  slow: precompileTemplate(
    '<div {{inserted "slow"}}>{{rendered "slow" @model this.model}}slow</div>'
  ),
  broken: precompileTemplate(
    '<div {{inserted "broken"}}>{{rendered "broken" @model this.model}}broken</div>'
  ),
  lost: precompileTemplate(
    '<div {{inserted "lost"}}>{{rendered "lost" @model this.model}}lost[{{@model.path}}]</div>'
  ),
  loading: precompileTemplate(
    '<div {{inserted "loading"}}>{{rendered "loading" @model this.model}}loading</div>'
  ),
  error: precompileTemplate(
    '<div {{inserted "error"}}>{{rendered "error" @model this.model}}error[{{@model.message}}]</div>'
  ),
};

// Substates a scenario can add with `define`. No scenario has them otherwise.
const OPTIONAL_TEMPLATES = {
  application_loading: precompileTemplate(
    '<div {{inserted "application_loading"}}>{{rendered "application_loading" @model this.model}}application_loading</div>'
  ),
  application_error: precompileTemplate(
    '<div {{inserted "application_error"}}>{{rendered "application_error" @model this.model}}application_error[{{@model.message}}]</div>'
  ),
  'p.loading': precompileTemplate(
    '<div {{inserted "p.loading"}}>{{rendered "p.loading" @model this.model}}p.loading</div>'
  ),
  'p.error': precompileTemplate(
    '<div {{inserted "p.error"}}>{{rendered "p.error" @model this.model}}p.error[{{@model.message}}]</div>'
  ),
  p_loading: precompileTemplate(
    '<div {{inserted "p_loading"}}>{{rendered "p_loading" @model this.model}}p_loading</div>'
  ),
  p_error: precompileTemplate(
    '<div {{inserted "p_error"}}>{{rendered "p_error" @model this.model}}p_error[{{@model.message}}]</div>'
  ),
  'p.n_loading': precompileTemplate(
    '<div {{inserted "p.n_loading"}}>{{rendered "p.n_loading" @model this.model}}p.n_loading</div>'
  ),
  'p.n_error': precompileTemplate(
    '<div {{inserted "p.n_error"}}>{{rendered "p.n_error" @model this.model}}p.n_error[{{@model.message}}]</div>'
  ),
  'g.loading': precompileTemplate(
    '<div {{inserted "g.loading"}}>{{rendered "g.loading" @model this.model}}g.loading</div>'
  ),
  'g.error': precompileTemplate(
    '<div {{inserted "g.error"}}>{{rendered "g.error" @model this.model}}g.error[{{@model.message}}]</div>'
  ),
  'g.h.loading': precompileTemplate(
    '<div {{inserted "g.h.loading"}}>{{rendered "g.h.loading" @model this.model}}g.h.loading</div>'
  ),
  'g.h.error': precompileTemplate(
    '<div {{inserted "g.h.error"}}>{{rendered "g.h.error" @model this.model}}g.h.error[{{@model.message}}]</div>'
  ),
};

// The application template with a link to several routes, for the scenarios
// that log the state of each `<LinkTo>`. A scenario asks for it with `withLinks`.
const APPLICATION_WITH_LINKS = precompileTemplate(
  '<div {{inserted "application"}}>{{rendered "application" @model this.model}}{{nav}}<LinkTo @route="a" id="link-a" /><LinkTo @route="a.b" id="link-a.b" /><LinkTo @route="x.y" id="link-x.y" /><LinkTo @route="slow" id="link-slow" /><LinkTo @route="broken" id="link-broken" /><LinkTo @route="p.m" @model="2" id="link-p.m(2)" /><LinkTo @route="q" @query={{hash page="2"}} id="link-q?page=2" />app:{{outlet}}</div>'
);

// The template of the routes `s1` and `s2`, which share it and a controller.
const SHARED_TEMPLATE = precompileTemplate(
  '<div {{inserted "shared"}}>{{rendered "shared" @model this.model}}shared[{{@model.label}}]</div>'
);

// The routes of the `blog` engine, which is mounted at `/blog`. They log as
// `blog`, `blog.index` and `blog.post`.
const ENGINE_TEMPLATES = {
  application: precompileTemplate(
    '<div {{inserted "blog"}}>{{rendered "blog" @model this.model}}blog:{{outlet}}</div>'
  ),
  index: precompileTemplate(
    '<div {{inserted "blog.index"}}>{{rendered "blog.index" @model this.model}}blog-index</div>'
  ),
  post: precompileTemplate(
    '<div {{inserted "blog.post"}}>{{rendered "blog.post" @model this.model}}post{{@model.post_id}}</div>'
  ),
};

// Substates of the engine that a scenario can add with `define`.
const OPTIONAL_ENGINE_TEMPLATES = {
  loading: precompileTemplate(
    '<div {{inserted "blog.loading"}}>{{rendered "blog.loading" @model this.model}}blog.loading</div>'
  ),
  error: precompileTemplate(
    '<div {{inserted "blog.error"}}>{{rendered "blog.error" @model this.model}}blog.error[{{@model.message}}]</div>'
  ),
};

// The `p` route's template with links to its children that pass no model, so
// that they take the dynamic segment from the current route. Used with
// `withLinks`.
const P_WITH_LINKS = precompileTemplate(
  '<div {{inserted "p"}}>{{rendered "p" @model this.model}}<LinkTo @route="p.m" id="link-p.m" /><LinkTo @route="p.n" id="link-p.n" />p{{@model.p_id}}[{{this.filter}}]:{{outlet}}</div>'
);

// The hooks that schedule work when a scenario asks for it with
// `scheduleFromHooks`.
const SCHEDULING_HOOKS = new Set(['activate', 'setupController', 'deactivate', 'didTransition']);

// A deferred made of a native promise, where `defer` from rsvp makes an RSVP
// one. RSVP callbacks run inside the run loop and native ones do not.
function nativeDefer() {
  let deferred = {};
  deferred.promise = new Promise((resolve, reject) => {
    deferred.resolve = resolve;
    deferred.reject = reject;
  });
  return deferred;
}

// How a model reads in the log. A model built by a recording route has a
// label, and the model of an error substate is the error.
function describeModel(model) {
  if (model === undefined || model === null) {
    return String(model);
  }
  if (model.label !== undefined) {
    return model.label;
  }
  if (model.message !== undefined) {
    return `error(${model.message})`;
  }
  return String(model);
}

// An object as JSON with its keys in order, so that it reads the same however
// it was built.
export function sortedJSON(object) {
  if (object === undefined || object === null) {
    return String(object);
  }
  let sorted = {};
  for (let key of Object.keys(object).sort()) {
    sorted[key] = object[key];
  }
  return JSON.stringify(sorted);
}

// How a public `RouteInfo` reads in the log: its name, its params, and its
// query params and metadata when it has any.
function describeInfo(info) {
  if (info === undefined || info === null) {
    return String(info);
  }

  let queryParams =
    Object.keys(info.queryParams ?? {}).length > 0 ? sortedJSON(info.queryParams) : '';
  let metadata = info.metadata?.label === undefined ? '' : `<${info.metadata.label}>`;

  return `${info.name}${sortedJSON(info.params)}${queryParams}${metadata}`;
}

function parentOf(name) {
  if (name === 'application') {
    return null;
  }
  let lastDot = name.lastIndexOf('.');
  return lastDot === -1 ? 'application' : name.slice(0, lastDot);
}

// A classic route that logs each hook and action as
// `<route name> <hook> @<current route name>`, and then does whatever the
// scenario asked of that hook with `when`. `parent` is the name its `model`
// hook passes to `modelFor`, and `parentLogName` the name the parent logs as.
function recordingRoute(test, name, parent = parentOf(name), parentLogName = parent) {
  let log = (entry, route, transition) => {
    test.log.push(`${name} ${entry} @${test.currentRouteName}`);
    if (test.probing) {
      test.log.push(`  ${name} reads ${test.reads(route, parent, parentLogName, transition)}`);
    }

    let hook = entry.split(' ')[0];
    if (test.scheduling && SCHEDULING_HOOKS.has(hook)) {
      test.scheduleFrom(`${name} ${hook}`);
    }
  };
  let behave = (hook, context) => test.behave(name, hook, context);

  // Runs what the scenario asked of a model hook. With `asyncHooks` the hook
  // behaves like an `async` method: it returns a native promise, and a throw
  // becomes a rejection.
  let resolveHook = (hook, context, fallback) => {
    let call = () => {
      let result = behave(hook, context);
      return result === undefined ? fallback : result;
    };
    return test.nativeHooks ? (async () => call())() : call();
  };
  let modelCount = 0;

  // An action bubbles unless the scenario's behaviour returns something else.
  let bubble = (result) => (result === undefined ? true : result);

  return class extends Route {
    constructor() {
      super(...arguments);
      test.routes[name] = this;
    }

    beforeModel(transition) {
      log('beforeModel', this, transition);
      return resolveHook('beforeModel', { route: this, transition });
    }

    model(params, transition) {
      let parentModel = parent === null ? '' : ` parent=${describeModel(this.modelFor(parent))}`;
      log(`model${parentModel}`, this, transition);

      let values = Object.values(params).filter((value) => typeof value === 'string');
      let label = `${name}${values.length > 0 ? `(${values.join(',')})` : ''}#${++modelCount}`;
      let value = { ...params, label };

      return resolveHook('model', { route: this, transition, value }, value);
    }

    afterModel(model, transition) {
      log(`afterModel ${describeModel(model)}`, this, transition);
      return resolveHook('afterModel', { route: this, transition, model });
    }

    redirect(model, transition) {
      log('redirect', this, transition);
      behave('redirect', { route: this, transition, model });
    }

    serialize(model, params) {
      log(`serialize ${describeModel(model)}`, this);
      return super.serialize(model, params);
    }

    activate(transition) {
      log('activate', this, transition);
      behave('activate', { route: this, transition });
    }

    setupController(controller, model, transition) {
      super.setupController(controller, model, transition);
      log(`setupController ${describeModel(model)}`, this, transition);
      behave('setupController', { route: this, transition, model });
    }

    resetController(controller, isExiting, transition) {
      log(`resetController isExiting=${isExiting}`, this, transition);
      behave('resetController', { route: this, transition });
    }

    deactivate(transition) {
      log('deactivate', this, transition);
      behave('deactivate', { route: this, transition });
    }

    @action
    willTransition(transition) {
      log('willTransition', this, transition);
      return bubble(behave('willTransition', { route: this, transition }));
    }

    @action
    didTransition() {
      log('didTransition', this);
      return bubble(behave('didTransition', { route: this }));
    }

    @action
    loading(transition) {
      log('loading', this, transition);
      return bubble(behave('loading', { route: this, transition }));
    }

    // An action of the app's own, for the scenarios that send one.
    @action
    ping(sender) {
      log(`ping from ${sender}`, this);
      return bubble(behave('ping', { route: this }));
    }

    @action
    error(error, transition) {
      log(`error ${describeModel(error)}`, this, transition);
      return bubble(behave('error', { route: this, transition, error }));
    }
  };
}

// Behaviours for `when`.

export function redirectTo(...args) {
  return ({ test }) => {
    test.routerService.transitionTo(...args);
  };
}

export function redirectWithReplace(...args) {
  return ({ test }) => {
    test.routerService.replaceWith(...args);
  };
}

export function abort({ transition }) {
  transition.abort();
}

export function rejectWith(message) {
  return () => reject({ message });
}

export function throwError(message) {
  return () => {
    throw new Error(message);
  };
}

export function doNotBubble() {
  return false;
}

// For an action: enters a route with an intermediate transition and handles
// the action.
export function intermediateTo(...args) {
  return ({ route }) => {
    route.intermediateTransitionTo(...args);
    return false;
  };
}

// The app that every scenario drives, and the steps a scenario is written with.
export class LifecycleApp extends ApplicationTestCase {
  constructor() {
    super(...arguments);

    this.log = [];
    this.behaviours = {};
    this.deferreds = {};
    this.routes = {};
    this.omitted = new Set();
    this.defined = new Set();
    this.links = false;
    this.probing = false;
    this.nativeHooks = false;
    this.scheduling = false;
    this.metadata = false;
    this.engineLoading = undefined;
    this.engineLoaded = false;

    this.router.map(function () {
      this.route('a', function () {
        this.route('b');
        this.route('c');
        this.route('d', { path: '/d/:d_id' });
      });
      this.route('x', function () {
        this.route('y');
      });
      this.route('p', { path: '/p/:p_id' }, function () {
        this.route('m');
        this.route('n');
      });
      this.route('g', { path: '/g/:g_id' }, function () {
        this.route('h', { path: '/h/:h_id' }, function () {
          this.route('i');
          this.route('j');
        });
      });
      this.route('q');
      this.route('redirector');
      this.route('slow');
      this.route('broken');
      this.route('s1');
      this.route('s2');
      this.route('lost', { path: '/lost/*path' });
      this.mount('blog');
    });

    this.previousOnerror = getOnerror();
    setOnerror((error) => {
      // A production build has no debug assertions, so they stay out of the
      // log. What the router does next is logged either way.
      if (String(error?.message).startsWith('Assertion Failed:')) {
        return;
      }
      this.log.push(`onerror ${describeModel(error)}`);
    });
  }

  // A hook that a scenario made throw or redirect does nothing once the
  // scenario has been checked. Otherwise a `deactivate` that throws would fail
  // the test while the app is torn down.
  afterEach() {
    this.behaviours = {};
    return super.afterEach();
  }

  teardown() {
    setOnerror(this.previousOnerror);
    return super.teardown();
  }

  get routerOptions() {
    let test = this;

    return {
      location: 'recording',

      setupRouter() {
        let isNewSetup = this._super(...arguments);
        if (isNewSetup) {
          test.delayEngineRoutes(this);
        }
        return isNewSetup;
      },
    };
  }

  // Makes the engine's routes load only once `releaseEngine` is called, the way
  // a lazily loaded engine does. It does nothing unless the scenario called
  // `holdEngine`.
  delayEngineRoutes(router) {
    let getRoute = router._routerMicrolib.getRoute;

    router._routerMicrolib.getRoute = (name) => {
      let isEngineRoute = router._engineInfoByRoute[name] !== undefined;
      if (!isEngineRoute || this.engineLoading === undefined || this.engineLoaded) {
        return getRoute(name);
      }
      return this.engineLoading.promise.then(() => getRoute(name));
    };
  }

  get routerService() {
    return this.applicationInstance.lookup('service:router');
  }

  // What the router service reports as the current route. It cannot be read
  // while the app is being destroyed.
  get currentRouteName() {
    try {
      return String(this.routerService.currentRouteName);
    } catch {
      return '(destroyed)';
    }
  }

  get rendered() {
    return this.element.textContent;
  }

  // Leaves a default route or substate out of the app. Call before `boot`.
  omit(...names) {
    for (let name of names) {
      this.omitted.add(name);
    }
  }

  // Adds an optional substate to the app. Call before `boot`.
  define(...names) {
    for (let name of names) {
      this.defined.add(name);
    }
  }

  // Renders the application template that has links in it. Call before `boot`.
  withLinks() {
    this.links = true;
  }

  // Makes every hook also log what the route can read at that moment: its
  // params and model, its parent's, the controllers' models, and what the
  // router service and the transition report. Call before `boot`.
  probe() {
    this.probing = true;
  }

  // Gives every route a `buildRouteInfoMetadata` that logs, and logs the
  // metadata that the router service events carry. Call before `boot`.
  withMetadata() {
    this.metadata = true;
  }

  // What a route can read in a hook, as text for the log.
  reads(route, parent, parentLogName, transition) {
    let attempt = (read) => {
      try {
        return read();
      } catch {
        return '(threw)';
      }
    };
    let controllerModel = (owner) =>
      owner?.controller === undefined ? 'none' : describeModel(owner.controller.model);

    let parts = [
      `routeName=${route.routeName} fullRouteName=${route.fullRouteName}`,
      `params=${attempt(() => sortedJSON(route.paramsFor(route.routeName)))}`,
      `model=${attempt(() => describeModel(route.modelFor(route.routeName)))}`,
      `controller=${controllerModel(route)}`,
    ];

    if (parent !== null) {
      parts.push(
        `parent params=${attempt(() => sortedJSON(route.paramsFor(parent)))}`,
        `parent model=${attempt(() => describeModel(route.modelFor(parent)))}`,
        `parent controller=${controllerModel(this.routes[parentLogName])}`
      );
    }

    parts.push(
      `isActive=${attempt(() => this.routerService.isActive(route.fullRouteName))}`,
      `currentRoute=${attempt(() => describeInfo(this.routerService.currentRoute))}`
    );

    if (transition !== undefined) {
      parts.push(`to=${describeInfo(transition.to)}`, `from=${describeInfo(transition.from)}`);
    }

    return parts.join(' | ');
  }

  // Makes `beforeModel`, `model` and `afterModel` of every route return a
  // native promise, as an `async` method does.
  asyncHooks() {
    this.nativeHooks = true;
  }

  // Makes `activate`, `setupController`, `deactivate`, the `didTransition`
  // action and the router service events each schedule work for `afterRender`
  // and for the next run loop, and logs when that work runs and what the DOM
  // holds then.
  scheduleFromHooks() {
    this.scheduling = true;
  }

  scheduleFrom(label) {
    schedule('afterRender', () => {
      this.log.push(`  afterRender from ${label} | dom ${this.rendered}`);
    });
    next(() => {
      this.log.push(`  next from ${label} | dom ${this.rendered}`);
    });
  }

  // Makes the engine load lazily. Call before `boot`.
  holdEngine() {
    this.engineLoading = defer();
  }

  releaseEngine() {
    this.log.push('--- the engine loads ---');
    this.engineLoaded = true;
    this.engineLoading.resolve();
  }

  failEngine(message) {
    this.log.push('--- the engine fails to load ---');
    this.engineLoading.reject({ message });
  }

  // Makes a hook or action of a route do something after it logs. The behaviour
  // gets `{ route, transition, model, error, value }`, whichever of them the
  // hook has. `times` limits how often it applies.
  when(routeName, hook, behaviour, times = Infinity) {
    this.behaviours[`${routeName} ${hook}`] = { behaviour, times };
  }

  behave(routeName, hook, context) {
    let entry = this.behaviours[`${routeName} ${hook}`];
    if (entry === undefined || entry.times === 0) {
      return undefined;
    }
    entry.times--;
    return entry.behaviour({ test: this, ...context });
  }

  // Makes a model hook of a route wait until `release` or `fail` is called.
  hold(routeName, hook, deferred = defer()) {
    this.deferreds[`${routeName} ${hook}`] = deferred;
    this.when(routeName, hook, ({ value }) => deferred.promise.then(() => value), 1);
  }

  // The same, with a native promise.
  holdNative(routeName, hook) {
    this.hold(routeName, hook, nativeDefer());
  }

  release(routeName, hook) {
    this.log.push(`--- ${routeName} ${hook} resolves ---`);
    this.deferreds[`${routeName} ${hook}`].resolve();
  }

  fail(routeName, hook, message) {
    this.log.push(`--- ${routeName} ${hook} rejects ---`);
    this.deferreds[`${routeName} ${hook}`].reject({ message });
  }

  // Registers the routes, templates and helpers, builds the application
  // instance and logs the router service events.
  async boot() {
    let test = this;

    this.add(
      'location:recording',
      class extends NoneLocation {
        setURL(path) {
          test.log.push(`setURL ${path}`);
          super.setURL(path);
        }

        replaceURL(path) {
          test.log.push(`replaceURL ${path}`);
          super.setURL(path);
        }
      }
    );

    let rendered = helper(([name, argModel, controllerModel]) => {
      test.log.push(
        `render ${name} @model=${describeModel(argModel)} controller=${describeModel(controllerModel)}`
      );
    });

    let inserted = defineSimpleModifier((_element, [name]) => {
      test.log.push(`inserted ${name} | dom ${test.rendered}`);
      return () => test.log.push(`removed ${name}`);
    });

    this.add('helper:rendered', rendered);
    this.add('modifier:inserted', inserted);

    // Logs each time a template sees the router service report a new route or
    // URL.
    this.add(
      'helper:nav',
      class extends Helper {
        @service router;

        compute() {
          test.log.push(`nav sees ${this.router.currentRouteName} ${this.router.currentURL}`);
        }
      }
    );

    let templates = { ...TEMPLATES };
    if (this.links) {
      templates.application = APPLICATION_WITH_LINKS;
      templates.p = P_WITH_LINKS;
    }
    for (let name of this.defined) {
      if (OPTIONAL_TEMPLATES[name] !== undefined) {
        templates[name] = OPTIONAL_TEMPLATES[name];
      }
    }
    for (let name of this.omitted) {
      delete templates[name];
    }

    let engineTemplates = { ...ENGINE_TEMPLATES };
    for (let name of ['loading', 'error']) {
      if (this.defined.has(`blog.${name}`)) {
        engineTemplates[name] = OPTIONAL_ENGINE_TEMPLATES[name];
      }
    }

    this.add('route-map:blog', function () {
      this.route('post', { path: '/post/:post_id' });
    });

    this.add(
      'engine:blog',
      class extends Engine {
        Resolver = ModuleBasedTestResolver;

        init() {
          super.init(...arguments);

          this.register('helper:rendered', rendered);
          this.register('modifier:inserted', inserted);

          for (let [name, template] of Object.entries(engineTemplates)) {
            let isApplication = name === 'application';
            let logName = isApplication ? 'blog' : `blog.${name}`;
            let parent = isApplication ? null : 'application';

            // An engine route is not allowed its own `serialize`.
            let RecordingRoute = recordingRoute(test, logName, parent, 'blog');
            delete RecordingRoute.prototype.serialize;
            test.addMetadataHook(RecordingRoute, logName);

            this.register(`route:${name}`, RecordingRoute);
            this.register(`template:${name}`, template);
          }
        }
      }
    );

    for (let [name, template] of Object.entries(templates)) {
      let RecordingRoute = recordingRoute(this, name);
      if (name === 'q') {
        RecordingRoute = class extends RecordingRoute {
          queryParams = { page: { refreshModel: true }, tab: { replace: true } };
        };
      }
      if (name === 'p') {
        RecordingRoute = class extends RecordingRoute {
          queryParams = { filter: { refreshModel: true } };
        };
      }
      this.addMetadataHook(RecordingRoute, name);
      this.add(`route:${name}`, RecordingRoute);
      this.add(`template:${name}`, template);
    }

    // Two routes that render the same template with the same controller.
    for (let name of ['s1', 's2']) {
      let RecordingRoute = class extends recordingRoute(this, name) {
        templateName = 'shared';
        controllerName = 'shared';
      };
      this.addMetadataHook(RecordingRoute, name);
      this.add(`route:${name}`, RecordingRoute);
    }
    this.add('template:shared', SHARED_TEMPLATE);
    this.add('controller:shared', class extends Controller {});

    this.add(
      'controller:q',
      class extends Controller {
        queryParams = ['page', 'sort', 'tab'];
        @tracked page = '1';
        @tracked sort = 'asc';
        @tracked tab = 'one';
      }
    );

    this.add(
      'controller:p',
      class extends Controller {
        queryParams = ['filter'];
        @tracked filter = 'all';
      }
    );

    // A query param on a route under a dynamic segment is remembered for each
    // model of that segment.
    this.add(
      'controller:p.m',
      class extends Controller {
        queryParams = ['tab'];
        @tracked tab = 'one';
      }
    );

    await this._ensureInstance();

    let describe = (transition) => {
      let from = transition.from?.name ?? 'null';
      let to = transition.to?.name ?? 'null';
      let aborted = transition.isAborted ? ' (aborted)' : '';
      let intermediate = transition.isIntermediate ? ' (intermediate)' : '';
      let metadata = this.metadata
        ? ` | metadata ${transition.from?.metadata?.label} -> ${transition.to?.metadata?.label}`
        : '';
      return `${from} -> ${to}${aborted}${intermediate} | ${this.where()}${metadata}`;
    };

    this.routerService.on('routeWillChange', (transition) => {
      this.log.push(`routeWillChange ${describe(transition)}`);
      if (this.scheduling) {
        this.scheduleFrom('routeWillChange');
      }
      this.behave('service', 'routeWillChange', { transition });
    });
    this.routerService.on('routeDidChange', (transition) => {
      this.log.push(`routeDidChange ${describe(transition)}`);
      if (this.scheduling) {
        this.scheduleFrom('routeDidChange');
      }
      this.behave('service', 'routeDidChange', { transition });
    });
  }

  // Gives a route class a `buildRouteInfoMetadata` that logs, when the scenario
  // asked for it with `withMetadata`.
  addMetadataHook(RecordingRoute, name) {
    if (!this.metadata) {
      return;
    }

    let test = this;
    RecordingRoute.prototype.buildRouteInfoMetadata = function () {
      test.log.push(`${name} buildRouteInfoMetadata @${test.currentRouteName}`);
      return { label: `meta:${name}` };
    };
  }

  // Where the router says it is and what is in the DOM, as text for the log.
  where() {
    let { currentRouteName, currentURL } = this.routerService;
    let where = `current ${currentRouteName} ${currentURL} | dom ${this.rendered}`;

    let links = [...this.element.querySelectorAll('a[id^="link-"]')].map((link) => {
      let classes = [...link.classList].filter((name) => name !== 'ember-view');
      let href = link.getAttribute('href');
      return `${link.id.slice('link-'.length)}[${classes.join(',')}](${href})`;
    });

    return links.length > 0 ? `${where} | links ${links.join(' ')}` : where;
  }

  // Waits until nothing has been logged for three turns of the event loop.
  async idle() {
    let quietTurns = 0;
    let size = this.log.length;

    while (quietTurns < 3) {
      await runLoopSettled();
      await new Promise((done) => setTimeout(done, 0));

      if (this.log.length === size) {
        quietTurns++;
      } else {
        quietTurns = 0;
        size = this.log.length;
      }
    }
  }

  // Waits for everything to finish, then logs where the router is and what is
  // rendered.
  async settle() {
    await this.idle();
    this.log.push(`settled | ${this.where()}`);
  }

  // Logs how a transition, or any other promise, ends.
  track(label, promise, describeValue = () => '') {
    return promise.then(
      (value) => {
        this.log.push(`${label} resolved${describeValue(value)}`);
      },
      (reason) => {
        this.log.push(`${label} rejected ${reason?.name ?? reason?.message ?? reason}`);
      }
    );
  }

  // Starts the first visit without waiting for it. Call `boot` first.
  beginVisit(url) {
    this.log.push(`> visit ${url}`);
    return this.track(`visit ${url}`, this.visit(url));
  }

  // Boots, visits the URL and waits for everything to finish. The log keeps
  // the first visit.
  async bootAt(url) {
    await this.boot();
    await this.beginVisit(url);
    await this.settle();
  }

  // Boots, visits the starting URL and drops what that visit logged.
  async startAt(url) {
    await this.boot();
    await this.visit(url);
    await this.idle();
    this.log.length = 0;
  }

  describeArgs(args) {
    return args
      .map((arg) => {
        if (typeof arg === 'string') {
          return arg;
        }
        if (arg.queryParams !== undefined) {
          let pairs = Object.entries(arg.queryParams).map(([key, value]) => `${key}=${value}`);
          return `?${pairs.join('&')}`;
        }
        return describeModel(arg);
      })
      .join(' ');
  }

  // Logs the step, runs it, and logs how the transition it returns ends, when
  // it ends. A step that throws is logged too.
  step(label, run) {
    this.log.push(`> ${label}`);

    let transition;
    try {
      transition = run();
    } catch (error) {
      this.log.push(`${label} threw ${describeModel(error)}`);
      return undefined;
    }

    if (transition !== undefined) {
      this.track(label, transition);
    }
    return transition;
  }

  // Starts a transition without waiting for it.
  begin(...args) {
    return this.step(`transitionTo ${this.describeArgs(args)}`, () =>
      this.routerService.transitionTo(...args)
    );
  }

  beginReplace(...args) {
    return this.step(`replaceWith ${this.describeArgs(args)}`, () =>
      this.routerService.replaceWith(...args)
    );
  }

  beginRefresh(...args) {
    return this.step(`refresh ${this.describeArgs(args)}`.trim(), () =>
      this.routerService.refresh(...args)
    );
  }

  retry(transition) {
    return this.step('retry', () => transition.retry());
  }

  abort(transition) {
    this.step('abort', () => {
      transition.abort();
    });
  }

  // Changes the URL the way the back button does.
  changeURL(url) {
    this.step(`the URL changes to ${url}`, () => {
      this.appRouter.location.handleURL(url);
    });
  }

  // Sets a query param property on a controller.
  setOnController(name, property, value) {
    this.step(`controller:${name} ${property} = ${value}`, () => {
      this.applicationInstance.lookup(`controller:${name}`)[property] = value;
    });
  }

  // Calls `refresh` on a route instance, which is a different path from the
  // router service's `refresh`. The route is looked up, because the router has
  // not made a route it has not needed yet.
  refreshRoute(name) {
    return this.step(`route:${name} refresh`, () =>
      this.applicationInstance.lookup(`route:${name}`).refresh()
    );
  }

  // Sends the `ping` action, or another, from a route.
  send(routeName, actionName = 'ping') {
    this.step(`send ${actionName} from ${routeName}`, () => {
      this.routes[routeName].send(actionName, routeName);
    });
  }

  // Logs what a call returns, or that it threw.
  ask(label, read) {
    try {
      this.log.push(`${label} = ${read()}`);
    } catch (error) {
      this.log.push(`${label} threw ${describeModel(error)}`);
    }
  }

  // Logs when the other promise methods of a transition settle.
  observe(transition) {
    transition.catch((reason) => {
      this.log.push(`catch called with ${reason?.name ?? reason?.message ?? reason}`);
    });
    transition.finally(() => {
      this.log.push('finally called');
    });
    this.track('transition.promise', transition.promise);
  }

  recognize(url) {
    this.ask(`recognize ${url}`, () => describeInfo(this.routerService.recognize(url)));
  }

  // Starts `recognizeAndLoad` without waiting for it.
  beginRecognizeAndLoad(url) {
    let label = `recognizeAndLoad ${url}`;
    this.log.push(`> ${label}`);
    return this.track(
      label,
      this.routerService.recognizeAndLoad(url),
      (info) => ` with ${describeInfo(info)} attributes=${describeModel(info.attributes)}`
    );
  }

  // Clicks one of the links of the application template that `withLinks` asks
  // for.
  click(name) {
    this.step(`click the link to ${name}`, () => {
      this.element.querySelector(`[id="link-${name}"]`).click();
    });
  }

  // Destroys the application instance and waits for everything to finish. The
  // router service is gone afterwards, so only the DOM is logged.
  async destroyApp() {
    this.step('the app is destroyed', () => {
      runDestroy(this.applicationInstance);
    });
    await this.idle();
    this.log.push(`destroyed | dom ${this.rendered}`);
  }

  // Starts a transition and waits for everything to finish.
  async navigate(...args) {
    this.begin(...args);
    await this.settle();
  }

  check(assert, name) {
    let expected = V742[name];

    if (expected === undefined) {
      assert.ok(false, `no v7.4.2 log has been captured for "${name}"`);
      return;
    }

    assert.deepEqual([...this.log], expected, `${name} logs what v7.4.2 logged`);
  }
}
