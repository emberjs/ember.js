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
  moduleFor,
  ApplicationTestCase,
  ModuleBasedTestResolver,
  defineSimpleModifier,
  runDestroy,
  runLoopSettled,
} from 'internal-test-helpers';
import { defer, reject } from 'rsvp';

import V742 from './classic_lifecycle_v742_logs';

// Each scenario below drives a classic app through one kind of navigation and
// logs every route hook, route action, router service event, URL update and
// render in the order they happen. `classic_lifecycle_v742_logs.js` holds what
// v7.4.2, the last release before the route manager, logged for the same
// scenario. This file uses public classic APIs only, so it runs unchanged
// against the v7.4.2 tag, which is how those logs were captured.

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
function sortedJSON(object) {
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

function redirectTo(...args) {
  return ({ test }) => {
    test.routerService.transitionTo(...args);
  };
}

function redirectWithReplace(...args) {
  return ({ test }) => {
    test.routerService.replaceWith(...args);
  };
}

function abort({ transition }) {
  transition.abort();
}

function rejectWith(message) {
  return () => reject({ message });
}

function throwError(message) {
  return () => {
    throw new Error(message);
  };
}

function doNotBubble() {
  return false;
}

// For an action: enters a route with an intermediate transition and handles
// the action.
function intermediateTo(...args) {
  return ({ route }) => {
    route.intermediateTransitionTo(...args);
    return false;
  };
}

// The app that every scenario drives, and the steps a scenario is written with.
class LifecycleApp extends ApplicationTestCase {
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

const SCENARIOS = {
  // The first visit

  'first visit': async (app) => {
    await app.bootAt('/a/b');
  },

  'first visit to the index route': async (app) => {
    await app.bootAt('/');
  },

  "first visit to a parent's index route": async (app) => {
    await app.bootAt('/a');
  },

  'first visit with dynamic segments at three levels': async (app) => {
    await app.bootAt('/g/1/h/2/i');
  },

  'first visit with a query param in the URL': async (app) => {
    await app.bootAt('/q?page=2&sort=desc');
  },

  'first visit to a route with a slow model': async (app) => {
    app.hold('slow', 'model');
    await app.boot();
    let visit = app.beginVisit('/slow');
    await app.settle();
    app.release('slow', 'model');
    await visit;
    await app.settle();
  },

  'first visit to a route whose model rejects': async (app) => {
    app.when('broken', 'model', rejectWith('broken'));
    await app.bootAt('/broken');
  },

  'first visit redirected from beforeModel': async (app) => {
    app.when('redirector', 'beforeModel', redirectTo('x.y'));
    await app.bootAt('/redirector');
  },

  'first visit redirected from the redirect hook': async (app) => {
    app.when('redirector', 'redirect', redirectTo('x.y'));
    await app.bootAt('/redirector');
  },

  'first visit redirected from afterModel': async (app) => {
    app.when('redirector', 'afterModel', redirectTo('x.y'));
    await app.bootAt('/redirector');
  },

  'first visit aborted in beforeModel': async (app) => {
    app.when('redirector', 'beforeModel', abort);
    await app.bootAt('/redirector');
  },

  // Navigation between routes

  'nested to nested': async (app) => {
    await app.startAt('/a/b');
    await app.navigate('x.y');
  },

  'sibling under a shared parent': async (app) => {
    await app.startAt('/a/b');
    await app.navigate('a.c');
  },

  "child to its parent's index route": async (app) => {
    await app.startAt('/a/b');
    await app.navigate('a');
  },

  "parent's index route to a child": async (app) => {
    await app.startAt('/a');
    await app.navigate('a.b');
  },

  'to the route that is already current': async (app) => {
    await app.startAt('/a/b');
    await app.navigate('a.b');
  },

  'same route with a new dynamic segment': async (app) => {
    await app.startAt('/a/d/1');
    await app.navigate('a.d', '2');
  },

  'same route with the same dynamic segment': async (app) => {
    await app.startAt('/a/d/1');
    await app.navigate('a.d', '1');
  },

  'parent with a new dynamic segment and a different child': async (app) => {
    await app.startAt('/p/1/m');
    await app.navigate('p.n', '2');
  },

  'parent with a new dynamic segment and the same child': async (app) => {
    await app.startAt('/p/1/m');
    await app.navigate('p.m', '2');
  },

  'grandparent with a new dynamic segment': async (app) => {
    await app.startAt('/g/1/h/1/i');
    await app.navigate('g.h.i', '2', '1');
  },

  'middle route with a new dynamic segment': async (app) => {
    await app.startAt('/g/1/h/1/i');
    await app.navigate('g.h.i', '1', '2');
  },

  'middle route with a new dynamic segment and a different leaf': async (app) => {
    await app.startAt('/g/1/h/1/i');
    await app.navigate('g.h.j', '1', '2');
  },

  'different leaf under unchanged dynamic parents': async (app) => {
    await app.startAt('/g/1/h/1/i');
    await app.navigate('g.h.j');
  },

  'transitionTo with a URL': async (app) => {
    await app.startAt('/a/b');
    await app.navigate('/p/2/n');
  },

  'transitionTo with a model object': async (app) => {
    await app.startAt('/a/b');
    await app.navigate('p.n', { id: '7', p_id: '7', label: 'given p(7)' });
  },

  'transitionTo with a model object for the route that is current': async (app) => {
    await app.startAt('/p/1/m');
    await app.navigate('p.m', { id: '7', p_id: '7', label: 'given p(7)' });
  },

  replaceWith: async (app) => {
    await app.startAt('/a/b');
    app.beginReplace('x.y');
    await app.settle();
  },

  'the URL changes': async (app) => {
    await app.startAt('/a/b');
    app.changeURL('/x/y');
    await app.settle();
  },

  'the URL changes to a new dynamic segment': async (app) => {
    await app.startAt('/p/1/m');
    app.changeURL('/p/2/m');
    await app.settle();
  },

  'refresh from the application route': async (app) => {
    await app.startAt('/a/b');
    app.beginRefresh();
    await app.settle();
  },

  'refresh from a parent route': async (app) => {
    await app.startAt('/a/b');
    app.beginRefresh('a');
    await app.settle();
  },

  'refresh of the leaf route': async (app) => {
    await app.startAt('/a/b');
    app.beginRefresh('a.b');
    await app.settle();
  },

  'refresh of a route with a dynamic segment': async (app) => {
    await app.startAt('/p/1/m');
    app.beginRefresh('p');
    await app.settle();
  },

  // Query params

  'query param with refreshModel': async (app) => {
    await app.startAt('/q');
    await app.navigate('q', { queryParams: { page: '2' } });
  },

  'query param without refreshModel': async (app) => {
    await app.startAt('/q');
    await app.navigate('q', { queryParams: { sort: 'desc' } });
  },

  'query param with refreshModel set on the controller': async (app) => {
    await app.startAt('/q');
    app.setOnController('q', 'page', '2');
    await app.settle();
  },

  'query param without refreshModel set on the controller': async (app) => {
    await app.startAt('/q');
    app.setOnController('q', 'sort', 'desc');
    await app.settle();
  },

  'query param with replace set on the controller': async (app) => {
    await app.startAt('/q');
    app.setOnController('q', 'tab', 'two');
    await app.settle();
  },

  'to a route with a query param': async (app) => {
    await app.startAt('/a/b');
    await app.navigate('q', { queryParams: { page: '2' } });
  },

  'leaving a route with a query param and coming back': async (app) => {
    await app.startAt('/q?page=2&sort=desc');
    await app.navigate('a.b');
    await app.navigate('q');
  },

  'the URL changes to a new query param': async (app) => {
    await app.startAt('/q');
    app.changeURL('/q?page=3');
    await app.settle();
  },

  // Redirects

  'redirect from beforeModel': async (app) => {
    app.when('redirector', 'beforeModel', redirectTo('x.y'));
    await app.startAt('/a/b');
    await app.navigate('redirector');
  },

  'redirect from model': async (app) => {
    app.when('redirector', 'model', redirectTo('x.y'));
    await app.startAt('/a/b');
    await app.navigate('redirector');
  },

  'redirect from afterModel': async (app) => {
    app.when('redirector', 'afterModel', redirectTo('x.y'));
    await app.startAt('/a/b');
    await app.navigate('redirector');
  },

  'redirect from the redirect hook': async (app) => {
    app.when('redirector', 'redirect', redirectTo('x.y'));
    await app.startAt('/a/b');
    await app.navigate('redirector');
  },

  'redirect from activate': async (app) => {
    app.when('redirector', 'activate', redirectTo('x.y'));
    await app.startAt('/a/b');
    await app.navigate('redirector');
  },

  'redirect from setupController': async (app) => {
    app.when('redirector', 'setupController', redirectTo('x.y'));
    await app.startAt('/a/b');
    await app.navigate('redirector');
  },

  'redirect from the didTransition action': async (app) => {
    app.when('redirector', 'didTransition', redirectTo('x.y'));
    await app.startAt('/a/b');
    await app.navigate('redirector');
  },

  'redirect from the willTransition action': async (app) => {
    app.when('a.b', 'willTransition', redirectTo('a.c'), 1);
    await app.startAt('/a/b');
    await app.navigate('x.y');
  },

  'redirect from beforeModel with replaceWith': async (app) => {
    app.when('redirector', 'beforeModel', redirectWithReplace('x.y'));
    await app.startAt('/a/b');
    await app.navigate('redirector');
  },

  'redirect from replaceWith with transitionTo': async (app) => {
    app.when('redirector', 'beforeModel', redirectTo('x.y'));
    await app.startAt('/a/b');
    app.beginReplace('redirector');
    await app.settle();
  },

  'redirect back to the route the transition left': async (app) => {
    app.when('redirector', 'beforeModel', redirectTo('a.b'));
    await app.startAt('/a/b');
    await app.navigate('redirector');
  },

  'two redirects in a row': async (app) => {
    app.when('redirector', 'beforeModel', redirectTo('x.y'));
    app.when('x', 'redirect', redirectTo('a.c'));
    await app.startAt('/a/b');
    await app.navigate('redirector');
  },

  'parent redirects into its child from beforeModel': async (app) => {
    app.when('a', 'beforeModel', redirectTo('a.c'), 1);
    await app.startAt('/x/y');
    await app.navigate('a');
  },

  'parent redirects into its child from afterModel': async (app) => {
    app.when('a', 'afterModel', redirectTo('a.c'), 1);
    await app.startAt('/x/y');
    await app.navigate('a');
  },

  'parent redirects into its child from the redirect hook': async (app) => {
    app.when('a', 'redirect', redirectTo('a.c'), 1);
    await app.startAt('/x/y');
    await app.navigate('a');
  },

  'index route redirects to a sibling from beforeModel': async (app) => {
    app.when('a.index', 'beforeModel', redirectTo('a.c'));
    await app.startAt('/x/y');
    await app.navigate('a');
  },

  'index route redirects to a sibling from the redirect hook': async (app) => {
    app.when('a.index', 'redirect', redirectTo('a.c'));
    await app.startAt('/x/y');
    await app.navigate('a');
  },

  'parent with a new dynamic segment redirects into another child from the redirect hook': async (
    app
  ) => {
    app.when('p', 'redirect', redirectTo('p.n'), 1);
    await app.startAt('/p/1/m');
    await app.navigate('p.m', '2');
  },

  'redirect to the same route with another dynamic segment': async (app) => {
    app.when('p', 'afterModel', redirectTo('p.m', '3'), 1);
    await app.startAt('/a/b');
    await app.navigate('p.m', '2');
  },

  // Aborts

  'abort from willTransition': async (app) => {
    app.when('a.b', 'willTransition', abort);
    await app.startAt('/a/b');
    await app.navigate('x.y');
  },

  'abort from the routeWillChange event': async (app) => {
    await app.startAt('/a/b');
    app.when('service', 'routeWillChange', abort, 1);
    await app.navigate('x.y');
  },

  'abort from beforeModel': async (app) => {
    app.when('x.y', 'beforeModel', abort);
    await app.startAt('/a/b');
    await app.navigate('x.y');
  },

  'abort from model': async (app) => {
    app.when('x.y', 'model', abort);
    await app.startAt('/a/b');
    await app.navigate('x.y');
  },

  'abort from afterModel': async (app) => {
    app.when('x.y', 'afterModel', abort);
    await app.startAt('/a/b');
    await app.navigate('x.y');
  },

  'abort from the redirect hook': async (app) => {
    app.when('x.y', 'redirect', abort);
    await app.startAt('/a/b');
    await app.navigate('x.y');
  },

  "abort from a parent's afterModel": async (app) => {
    app.when('x', 'afterModel', abort);
    await app.startAt('/a/b');
    await app.navigate('x.y');
  },

  'abort from setupController': async (app) => {
    app.when('x.y', 'setupController', abort);
    await app.startAt('/a/b');
    await app.navigate('x.y');
  },

  'abort by the caller while a model loads': async (app) => {
    app.omit('loading');
    app.hold('slow', 'model');
    await app.startAt('/a/b');
    let transition = app.begin('slow');
    await app.settle();
    app.abort(transition);
    await app.settle();
    app.release('slow', 'model');
    await app.settle();
  },

  'abort from beforeModel, then retry': async (app) => {
    app.when('x.y', 'beforeModel', abort, 1);
    await app.startAt('/a/b');
    let transition = app.begin('x.y');
    await app.settle();
    app.retry(transition);
    await app.settle();
  },

  'abort from willTransition, then retry': async (app) => {
    app.when('a.b', 'willTransition', abort, 1);
    await app.startAt('/a/b');
    let transition = app.begin('x.y');
    await app.settle();
    app.retry(transition);
    await app.settle();
  },

  'a new transition replaces one whose model is loading': async (app) => {
    app.omit('loading');
    app.hold('slow', 'model');
    await app.startAt('/a/b');
    app.begin('slow');
    await app.settle();
    app.begin('x.y');
    await app.settle();
    app.release('slow', 'model');
    await app.settle();
  },

  'a new transition to the same route replaces one whose model is loading': async (app) => {
    app.omit('loading');
    app.hold('slow', 'model');
    await app.startAt('/a/b');
    app.begin('slow');
    await app.settle();
    app.begin('slow');
    await app.settle();
    app.release('slow', 'model');
    await app.settle();
  },

  // Loading substates

  'loading substate': async (app) => {
    await app.startAt('/a/b');
    app.hold('slow', 'model');
    app.begin('slow');
    await app.settle();
    app.release('slow', 'model');
    await app.settle();
  },

  'loading substate for a slow beforeModel': async (app) => {
    await app.startAt('/a/b');
    app.hold('slow', 'beforeModel');
    app.begin('slow');
    await app.settle();
    app.release('slow', 'beforeModel');
    await app.settle();
  },

  'loading substate for a slow afterModel': async (app) => {
    await app.startAt('/a/b');
    app.hold('slow', 'afterModel');
    app.begin('slow');
    await app.settle();
    app.release('slow', 'afterModel');
    await app.settle();
  },

  'slow model with a loading action that does not bubble': async (app) => {
    await app.startAt('/a/b');
    app.hold('slow', 'model');
    app.when('slow', 'loading', doNotBubble);
    app.begin('slow');
    await app.settle();
    app.release('slow', 'model');
    await app.settle();
  },

  'slow model with no loading substate': async (app) => {
    app.omit('loading');
    await app.startAt('/a/b');
    app.hold('slow', 'model');
    app.begin('slow');
    await app.settle();
    app.release('slow', 'model');
    await app.settle();
  },

  'slow child under a parent with a loading substate': async (app) => {
    app.define('p.loading');
    await app.startAt('/p/1/m');
    app.hold('p.n', 'model');
    app.begin('p.n');
    await app.settle();
    app.release('p.n', 'model');
    await app.settle();
  },

  'slow child under a parent without a loading substate': async (app) => {
    await app.startAt('/p/1/m');
    app.hold('p.n', 'model');
    app.begin('p.n');
    await app.settle();
    app.release('p.n', 'model');
    await app.settle();
  },

  'slow child with a sibling loading substate': async (app) => {
    app.define('p.n_loading');
    await app.startAt('/p/1/m');
    app.hold('p.n', 'model');
    app.begin('p.n');
    await app.settle();
    app.release('p.n', 'model');
    await app.settle();
  },

  "parent's model changes while a different child loads": async (app) => {
    app.define('p.loading');
    await app.startAt('/p/1/m');
    app.hold('p.n', 'model');
    app.begin('p.n', '2');
    await app.settle();
    app.release('p.n', 'model');
    await app.settle();
  },

  "parent's model changes while the same child loads": async (app) => {
    app.define('p.loading');
    await app.startAt('/p/1/m');
    app.hold('p.m', 'model');
    app.begin('p.m', '2');
    await app.settle();
    app.release('p.m', 'model');
    await app.settle();
  },

  "parent's model changes while a different child loads, with no loading substate under the parent":
    async (app) => {
      await app.startAt('/p/1/m');
      app.hold('p.n', 'model');
      app.begin('p.n', '2');
      await app.settle();
      app.release('p.n', 'model');
      await app.settle();
    },

  "parent's model changes again while its child loads": async (app) => {
    app.define('p.loading');
    await app.startAt('/p/1/m');
    app.hold('p.n', 'model');
    app.begin('p.n', '2');
    await app.settle();
    app.begin('p.n', '3');
    await app.settle();
    app.release('p.n', 'model');
    await app.settle();
  },

  'slow parent with a sibling loading substate': async (app) => {
    app.define('p_loading');
    await app.startAt('/a/b');
    app.hold('p', 'model');
    app.begin('p.m', '1');
    await app.settle();
    app.release('p', 'model');
    await app.settle();
  },

  'slow parent, then slow child': async (app) => {
    app.define('g.loading', 'g.h.loading');
    await app.startAt('/a/b');
    app.hold('g', 'model');
    app.hold('g.h', 'model');
    app.hold('g.h.i', 'model');
    app.begin('g.h.i', '1', '1');
    await app.settle();
    app.release('g', 'model');
    await app.settle();
    app.release('g.h', 'model');
    await app.settle();
    app.release('g.h.i', 'model');
    await app.settle();
  },

  'new transition from a loading substate': async (app) => {
    await app.startAt('/a/b');
    app.hold('slow', 'model');
    app.begin('slow');
    await app.settle();
    app.begin('x.y');
    await app.settle();
    app.release('slow', 'model');
    await app.settle();
  },

  'back to the route it left from a loading substate': async (app) => {
    await app.startAt('/a/b');
    app.hold('slow', 'model');
    app.begin('slow');
    await app.settle();
    app.begin('a.b');
    await app.settle();
    app.release('slow', 'model');
    await app.settle();
  },

  'abort by the caller in a loading substate': async (app) => {
    await app.startAt('/a/b');
    app.hold('slow', 'model');
    let transition = app.begin('slow');
    await app.settle();
    app.abort(transition);
    await app.settle();
    app.release('slow', 'model');
    await app.settle();
  },

  'slow model rejects after the loading substate': async (app) => {
    await app.startAt('/a/b');
    app.hold('slow', 'model');
    app.begin('slow');
    await app.settle();
    app.fail('slow', 'model', 'too slow');
    await app.settle();
  },

  'first visit with a slow application model': async (app) => {
    app.hold('application', 'model');
    await app.boot();
    let visit = app.beginVisit('/a/b');
    await app.settle();
    app.release('application', 'model');
    await visit;
    await app.settle();
  },

  'first visit with a slow application model and an application_loading substate': async (app) => {
    app.define('application_loading');
    app.hold('application', 'model');
    await app.boot();
    let visit = app.beginVisit('/a/b');
    await app.settle();
    app.release('application', 'model');
    await visit;
    await app.settle();
  },

  // Error substates

  'error substate': async (app) => {
    await app.startAt('/a/b');
    app.when('broken', 'model', rejectWith('broken'));
    await app.navigate('broken');
  },

  'error substate for a beforeModel that rejects': async (app) => {
    await app.startAt('/a/b');
    app.when('broken', 'beforeModel', rejectWith('broken'));
    await app.navigate('broken');
  },

  'error substate for an afterModel that rejects': async (app) => {
    await app.startAt('/a/b');
    app.when('broken', 'afterModel', rejectWith('broken'));
    await app.navigate('broken');
  },

  'error substate for a model hook that throws': async (app) => {
    await app.startAt('/a/b');
    app.when('broken', 'model', throwError('broken'));
    await app.navigate('broken');
  },

  'error substate for a redirect hook that throws': async (app) => {
    await app.startAt('/a/b');
    app.when('broken', 'redirect', throwError('broken'));
    await app.navigate('broken');
  },

  'model rejects with an error action that does not bubble': async (app) => {
    await app.startAt('/a/b');
    app.when('broken', 'model', rejectWith('broken'));
    app.when('broken', 'error', doNotBubble);
    await app.navigate('broken');
  },

  'model rejects with an error action that redirects': async (app) => {
    await app.startAt('/a/b');
    app.when('broken', 'model', rejectWith('broken'));
    app.when('broken', 'error', ({ test }) => {
      test.routerService.transitionTo('x.y');
      return false;
    });
    await app.navigate('broken');
  },

  'model rejects with no error substate': async (app) => {
    app.omit('error');
    await app.startAt('/a/b');
    app.when('broken', 'model', rejectWith('broken'));
    await app.navigate('broken');
  },

  'child rejects under a parent with an error substate': async (app) => {
    app.define('p.error');
    await app.startAt('/p/1/m');
    app.when('p.n', 'model', rejectWith('broken'));
    await app.navigate('p.n');
  },

  'child rejects under a parent without an error substate': async (app) => {
    await app.startAt('/p/1/m');
    app.when('p.n', 'model', rejectWith('broken'));
    await app.navigate('p.n');
  },

  'child rejects with a sibling error substate': async (app) => {
    app.define('p.n_error');
    await app.startAt('/p/1/m');
    app.when('p.n', 'model', rejectWith('broken'));
    await app.navigate('p.n');
  },

  "parent's model changes and its child rejects": async (app) => {
    app.define('p.error');
    await app.startAt('/p/1/m');
    app.when('p.n', 'model', rejectWith('broken'));
    await app.navigate('p.n', '2');
  },

  "parent's model changes and the same child rejects": async (app) => {
    app.define('p.error');
    await app.startAt('/p/1/m');
    app.when('p.m', 'model', rejectWith('broken'));
    await app.navigate('p.m', '2');
  },

  'parent rejects with a sibling error substate': async (app) => {
    app.define('p_error');
    await app.startAt('/a/b');
    app.when('p', 'model', rejectWith('broken'));
    await app.navigate('p.m', '1');
  },

  'parent rejects for a new dynamic segment': async (app) => {
    app.define('p.error', 'p_error');
    await app.startAt('/p/1/m');
    app.when('p', 'model', rejectWith('broken'));
    await app.navigate('p.m', '2');
  },

  'middle route rejects': async (app) => {
    app.define('g.error', 'g.h.error');
    await app.startAt('/g/1/h/1/i');
    app.when('g.h', 'model', rejectWith('broken'));
    await app.navigate('g.h.i', '1', '2');
  },

  'leaf rejects under two dynamic parents': async (app) => {
    app.define('g.error', 'g.h.error');
    await app.startAt('/g/1/h/1/i');
    app.when('g.h.j', 'model', rejectWith('broken'));
    await app.navigate('g.h.j', '1', '2');
  },

  'same error substate entered again with a new error': async (app) => {
    await app.startAt('/a/b');
    let attempt = 0;
    app.when('broken', 'model', () => reject({ message: `broken ${++attempt}` }));
    await app.navigate('broken');
    await app.navigate('broken');
  },

  'new transition from an error substate': async (app) => {
    await app.startAt('/a/b');
    app.when('broken', 'model', rejectWith('broken'));
    await app.navigate('broken');
    await app.navigate('x.y');
  },

  'retry from an error substate': async (app) => {
    await app.startAt('/a/b');
    app.when('broken', 'model', rejectWith('broken'), 1);
    let transition = app.begin('broken');
    await app.settle();
    app.retry(transition);
    await app.settle();
  },

  'first visit to a route whose model rejects, with no error substate': async (app) => {
    app.omit('error');
    app.when('broken', 'model', rejectWith('broken'));
    await app.bootAt('/broken');
  },

  // Hooks that throw while routes are set up or torn down

  'activate throws on a route that is entered': async (app) => {
    await app.startAt('/a/b');
    app.when('x.y', 'activate', throwError('boom'));
    await app.navigate('x.y');
  },

  'setupController throws on a route that is entered': async (app) => {
    await app.startAt('/a/b');
    app.when('x.y', 'setupController', throwError('boom'));
    await app.navigate('x.y');
  },

  'setupController throws on a parent that is entered': async (app) => {
    await app.startAt('/a/b');
    app.when('x', 'setupController', throwError('boom'));
    await app.navigate('x.y');
  },

  'setupController throws with no error substate': async (app) => {
    app.omit('error');
    await app.startAt('/a/b');
    app.when('x.y', 'setupController', throwError('boom'));
    await app.navigate('x.y');
  },

  'setupController throws once, then the route is entered again': async (app) => {
    await app.startAt('/a/b');
    app.when('x.y', 'setupController', throwError('boom'), 1);
    await app.navigate('x.y');
    await app.navigate('x.y');
  },

  "setupController throws for a parent's new model with a different child": async (app) => {
    await app.startAt('/p/1/m');
    app.when('p', 'setupController', throwError('boom'));
    await app.navigate('p.n', '2');
  },

  "setupController throws for a parent's new model with the same child": async (app) => {
    await app.startAt('/p/1/m');
    app.when('p', 'setupController', throwError('boom'));
    await app.navigate('p.m', '2');
  },

  "setupController throws for a parent's new model while a different child loads": async (app) => {
    app.define('p.loading');
    await app.startAt('/p/1/m');
    app.when('p', 'setupController', throwError('boom'));
    app.hold('p.n', 'model');
    app.begin('p.n', '2');
    await app.settle();
    app.release('p.n', 'model');
    await app.settle();
  },

  "setupController throws once for a parent's new model while a different child loads": async (
    app
  ) => {
    app.define('p.loading');
    await app.startAt('/p/1/m');
    app.when('p', 'setupController', throwError('boom'), 1);
    app.hold('p.n', 'model');
    app.begin('p.n', '2');
    await app.settle();
    app.release('p.n', 'model');
    await app.settle();
  },

  "setupController throws once for a parent's new model while the same child loads": async (
    app
  ) => {
    app.define('p.loading');
    await app.startAt('/p/1/m');
    app.when('p', 'setupController', throwError('boom'), 1);
    app.hold('p.m', 'model');
    app.begin('p.m', '2');
    await app.settle();
    app.release('p.m', 'model');
    await app.settle();
  },

  'resetController throws on a route that is left': async (app) => {
    await app.startAt('/a/b');
    app.when('a.b', 'resetController', throwError('boom'));
    await app.navigate('x.y');
  },

  'deactivate throws on a route that is left': async (app) => {
    await app.startAt('/a/b');
    app.when('a.b', 'deactivate', throwError('boom'));
    await app.navigate('x.y');
  },

  'the willTransition action throws': async (app) => {
    await app.startAt('/a/b');
    app.when('a.b', 'willTransition', throwError('boom'));
    await app.navigate('x.y');
  },

  'the didTransition action throws': async (app) => {
    await app.startAt('/a/b');
    app.when('x.y', 'didTransition', throwError('boom'));
    await app.navigate('x.y');
  },

  "the error substate's setupController throws": async (app) => {
    await app.startAt('/a/b');
    app.when('broken', 'model', rejectWith('broken'));
    app.when('error', 'setupController', throwError('boom'));
    await app.navigate('broken');
  },

  "the loading substate's setupController throws": async (app) => {
    await app.startAt('/a/b');
    app.hold('slow', 'model');
    app.when('loading', 'setupController', throwError('boom'));
    app.begin('slow');
    await app.settle();
    app.release('slow', 'model');
    await app.settle();
  },

  'setupController throws on the first visit': async (app) => {
    app.when('a.b', 'setupController', throwError('boom'));
    await app.bootAt('/a/b');
  },

  // More navigation

  'wildcard route on the first visit': async (app) => {
    await app.bootAt('/lost/some/where');
  },

  'wildcard route with a new path': async (app) => {
    await app.startAt('/lost/some/where');
    await app.navigate('/lost/else/where');
  },

  'first visit to a URL that matches no route': async (app) => {
    await app.bootAt('/nowhere');
  },

  'the URL changes to one that matches no route': async (app) => {
    await app.startAt('/a/b');
    app.changeURL('/nowhere');
    await app.settle();
  },

  'transitionTo with a URL that matches no route': async (app) => {
    await app.startAt('/a/b');
    await app.navigate('/nowhere');
  },

  'transitionTo with the model object the route already has': async (app) => {
    await app.startAt('/p/1/m');
    await app.navigate('p.m', app.applicationInstance.lookup('controller:p').model);
  },

  'model hook returns null': async (app) => {
    await app.startAt('/a/b');
    app.when('x.y', 'model', () => null);
    await app.navigate('x.y');
  },

  'the app is destroyed': async (app) => {
    await app.startAt('/a/b');
    await app.destroyApp();
  },

  'the app is destroyed in a loading substate': async (app) => {
    await app.startAt('/a/b');
    app.hold('slow', 'model');
    app.begin('slow');
    await app.settle();
    await app.destroyApp();
  },

  'the app is destroyed while a model loads': async (app) => {
    app.omit('loading');
    await app.startAt('/a/b');
    app.hold('slow', 'model');
    app.begin('slow');
    await app.settle();
    await app.destroyApp();
  },

  // More query params

  'query param with refreshModel and a slow model': async (app) => {
    await app.startAt('/q');
    app.hold('q', 'model');
    app.begin('q', { queryParams: { page: '2' } });
    await app.settle();
    app.release('q', 'model');
    await app.settle();
  },

  'query param set back to its default': async (app) => {
    await app.startAt('/q?page=2');
    await app.navigate('q', { queryParams: { page: '1' } });
  },

  'two query params change together': async (app) => {
    await app.startAt('/q');
    await app.navigate('q', { queryParams: { page: '2', sort: 'desc' } });
  },

  'query param transition aborted from willTransition': async (app) => {
    await app.startAt('/q');
    app.when('q', 'willTransition', abort, 1);
    await app.navigate('q', { queryParams: { page: '2' } });
  },

  'redirect from beforeModel that only changes a query param': async (app) => {
    await app.startAt('/a/b');
    app.when('q', 'beforeModel', redirectTo('q', { queryParams: { sort: 'desc' } }), 1);
    await app.navigate('q');
  },

  "parent's query param with refreshModel changes under a child": async (app) => {
    await app.startAt('/p/1/m');
    await app.navigate('p.m', { queryParams: { filter: 'new' } });
  },

  "parent's query param set on its controller": async (app) => {
    await app.startAt('/p/1/m');
    app.setOnController('p', 'filter', 'new');
    await app.settle();
  },

  'query param and dynamic segment change together': async (app) => {
    await app.startAt('/p/1/m');
    await app.navigate('p.m', '2', { queryParams: { filter: 'new' } });
  },

  "child's query param is remembered for each parent model": async (app) => {
    await app.startAt('/p/1/m');
    await app.navigate('p.m', { queryParams: { tab: 'two' } });
    await app.navigate('p.m', '2');
    await app.navigate('p.m', '1');
  },

  // Redirects and aborts once a transition is under way or settling

  'redirect to a route with a slow model': async (app) => {
    await app.startAt('/a/b');
    app.when('redirector', 'beforeModel', redirectTo('slow'));
    app.hold('slow', 'model');
    app.begin('redirector');
    await app.settle();
    app.release('slow', 'model');
    await app.settle();
  },

  'slow model, then afterModel redirects': async (app) => {
    await app.startAt('/a/b');
    app.hold('slow', 'model');
    app.when('slow', 'afterModel', redirectTo('x.y'));
    app.begin('slow');
    await app.settle();
    app.release('slow', 'model');
    await app.settle();
  },

  'slow model, then the redirect hook redirects': async (app) => {
    await app.startAt('/a/b');
    app.hold('slow', 'model');
    app.when('slow', 'redirect', redirectTo('x.y'));
    app.begin('slow');
    await app.settle();
    app.release('slow', 'model');
    await app.settle();
  },

  'slow model, then afterModel aborts': async (app) => {
    await app.startAt('/a/b');
    app.hold('slow', 'model');
    app.when('slow', 'afterModel', abort);
    app.begin('slow');
    await app.settle();
    app.release('slow', 'model');
    await app.settle();
  },

  'slow model, then setupController redirects': async (app) => {
    await app.startAt('/a/b');
    app.hold('slow', 'model');
    app.when('slow', 'setupController', redirectTo('x.y'));
    app.begin('slow');
    await app.settle();
    app.release('slow', 'model');
    await app.settle();
  },

  'abort from the loading action': async (app) => {
    await app.startAt('/a/b');
    app.hold('slow', 'model');
    app.when('slow', 'loading', abort);
    app.begin('slow');
    await app.settle();
    app.release('slow', 'model');
    await app.settle();
  },

  'redirect from the loading action': async (app) => {
    await app.startAt('/a/b');
    app.hold('slow', 'model');
    app.when('slow', 'loading', redirectTo('x.y'));
    app.begin('slow');
    await app.settle();
    app.release('slow', 'model');
    await app.settle();
  },

  'same target again from a loading substate': async (app) => {
    await app.startAt('/a/b');
    app.hold('slow', 'model');
    app.begin('slow');
    await app.settle();
    app.begin('slow');
    await app.settle();
    app.release('slow', 'model');
    await app.settle();
  },

  'refresh in a loading substate': async (app) => {
    await app.startAt('/a/b');
    app.hold('slow', 'model');
    app.begin('slow');
    await app.settle();
    app.beginRefresh();
    await app.settle();
    app.release('slow', 'model');
    await app.settle();
  },

  'redirect from resetController': async (app) => {
    await app.startAt('/a/b');
    app.when('a.b', 'resetController', redirectTo('a.c'), 1);
    await app.navigate('x.y');
  },

  'redirect from deactivate': async (app) => {
    await app.startAt('/a/b');
    app.when('a.b', 'deactivate', redirectTo('a.c'), 1);
    await app.navigate('x.y');
  },

  "redirect from a parent's setupController": async (app) => {
    await app.startAt('/a/b');
    app.when('x', 'setupController', redirectTo('a.c'));
    await app.navigate('x.y');
  },

  "redirect from setupController for a parent's new model": async (app) => {
    await app.startAt('/p/1/m');
    app.when('p', 'setupController', redirectTo('x.y'));
    await app.navigate('p.n', '2');
  },

  'redirect from setupController on the first visit': async (app) => {
    app.when('redirector', 'setupController', redirectTo('x.y'));
    await app.bootAt('/redirector');
  },

  'redirect from the routeWillChange event': async (app) => {
    await app.startAt('/a/b');
    app.when('service', 'routeWillChange', ({ test, transition }) => {
      if (transition.to?.name === 'x.y') {
        transition.abort();
        test.routerService.transitionTo('a.c');
      }
    });
    await app.navigate('x.y');
  },

  // The example in the documentation of `routeWillChange`: a route that keeps
  // the user on it.
  'abort from the routeWillChange event unless the target is under the route': async (app) => {
    await app.startAt('/a/b');
    app.when('service', 'routeWillChange', ({ transition }) => {
      if (!transition.to.find((info) => info.name === 'a')) {
        transition.abort();
      }
    });
    await app.navigate('x.y');
    await app.navigate('a.c');
  },

  'transitionTo from the routeDidChange event': async (app) => {
    await app.startAt('/a/b');
    app.when('service', 'routeDidChange', redirectTo('a.c'), 1);
    await app.navigate('x.y');
  },

  // intermediateTransitionTo called by the app

  'intermediateTransitionTo from the loading action': async (app) => {
    await app.startAt('/a/b');
    app.hold('slow', 'model');
    app.when('application', 'loading', intermediateTo('x.y'));
    app.begin('slow');
    await app.settle();
    app.release('slow', 'model');
    await app.settle();
  },

  'intermediateTransitionTo from the error action': async (app) => {
    await app.startAt('/a/b');
    app.when('broken', 'model', rejectWith('broken'));
    app.when('application', 'error', intermediateTo('x.y'));
    await app.navigate('broken');
  },

  'intermediateTransitionTo from the error action with a model': async (app) => {
    await app.startAt('/a/b');
    app.when('broken', 'model', rejectWith('broken'));
    app.when(
      'application',
      'error',
      intermediateTo('p.m', { id: '7', p_id: '7', label: 'given p(7)' })
    );
    await app.navigate('broken');
  },

  'intermediateTransitionTo while nothing else is happening': async (app) => {
    await app.startAt('/a/b');
    app.step('intermediateTransitionTo x.y', () => {
      app.routes.application.intermediateTransitionTo('x.y');
    });
    await app.settle();
    await app.navigate('a.c');
  },

  // Links

  'links on the first visit': async (app) => {
    app.withLinks();
    await app.bootAt('/a/b');
  },

  'click a link': async (app) => {
    app.withLinks();
    await app.startAt('/a/b');
    app.click('x.y');
    await app.settle();
  },

  'click the link to the current route': async (app) => {
    app.withLinks();
    await app.startAt('/a/b');
    app.click('a.b');
    await app.settle();
  },

  "click the link to the current route's parent": async (app) => {
    app.withLinks();
    await app.startAt('/a/b');
    app.click('a');
    await app.settle();
  },

  'click a link with a model': async (app) => {
    app.withLinks();
    await app.startAt('/p/1/m');
    app.click('p.m(2)');
    await app.settle();
  },

  'click a link with a query param': async (app) => {
    app.withLinks();
    await app.startAt('/q');
    app.click('q?page=2');
    await app.settle();
  },

  'click a link to a route with a slow model': async (app) => {
    app.withLinks();
    await app.startAt('/a/b');
    app.hold('slow', 'model');
    app.click('slow');
    await app.settle();
    app.release('slow', 'model');
    await app.settle();
  },

  'click a link to a route with a slow model and no loading substate': async (app) => {
    app.withLinks();
    app.omit('loading');
    await app.startAt('/a/b');
    app.hold('slow', 'model');
    app.click('slow');
    await app.settle();
    app.release('slow', 'model');
    await app.settle();
  },

  'click a link to a route whose model rejects': async (app) => {
    app.withLinks();
    await app.startAt('/a/b');
    app.when('broken', 'model', rejectWith('broken'));
    app.click('broken');
    await app.settle();
  },

  // An engine

  'first visit to a route of an engine': async (app) => {
    await app.bootAt('/blog/post/1');
  },

  'into an engine': async (app) => {
    await app.startAt('/a/b');
    await app.navigate('blog.post', '1');
  },

  "into an engine's index route": async (app) => {
    await app.startAt('/a/b');
    await app.navigate('blog');
  },

  'between two routes of an engine': async (app) => {
    await app.startAt('/blog');
    await app.navigate('blog.post', '1');
  },

  'new dynamic segment in an engine': async (app) => {
    await app.startAt('/blog/post/1');
    await app.navigate('blog.post', '2');
  },

  'out of an engine': async (app) => {
    await app.startAt('/blog/post/1');
    await app.navigate('a.b');
  },

  'slow model in an engine': async (app) => {
    await app.startAt('/a/b');
    app.hold('blog.post', 'model');
    app.begin('blog.post', '1');
    await app.settle();
    app.release('blog.post', 'model');
    await app.settle();
  },

  'slow model in an engine that has a loading substate': async (app) => {
    app.define('blog.loading');
    await app.startAt('/a/b');
    app.hold('blog.post', 'model');
    app.begin('blog.post', '1');
    await app.settle();
    app.release('blog.post', 'model');
    await app.settle();
  },

  'model rejects in an engine': async (app) => {
    await app.startAt('/a/b');
    app.when('blog.post', 'model', rejectWith('broken'));
    await app.navigate('blog.post', '1');
  },

  'model rejects in an engine that has an error substate': async (app) => {
    app.define('blog.error');
    await app.startAt('/a/b');
    app.when('blog.post', 'model', rejectWith('broken'));
    await app.navigate('blog.post', '1');
  },

  'redirect out of an engine from beforeModel': async (app) => {
    await app.startAt('/a/b');
    app.when('blog.post', 'beforeModel', redirectTo('x.y'));
    await app.navigate('blog.post', '1');
  },

  'into an engine that loads lazily': async (app) => {
    app.holdEngine();
    await app.startAt('/a/b');
    app.begin('blog.post', '1');
    await app.settle();
    app.releaseEngine();
    await app.settle();
  },

  'first visit to a route of an engine that loads lazily': async (app) => {
    app.holdEngine();
    await app.boot();
    let visit = app.beginVisit('/blog/post/1');
    await app.settle();
    app.releaseEngine();
    await visit;
    await app.settle();
  },

  'a new transition replaces one into an engine that is loading': async (app) => {
    app.holdEngine();
    await app.startAt('/a/b');
    app.begin('blog.post', '1');
    await app.settle();
    app.begin('x.y');
    await app.settle();
    app.releaseEngine();
    await app.settle();
  },

  // Route#refresh, which is a different path from the router service's refresh

  'Route#refresh on the leaf route': async (app) => {
    await app.startAt('/a/b');
    app.refreshRoute('a.b');
    await app.settle();
  },

  'Route#refresh on a parent route': async (app) => {
    await app.startAt('/a/b');
    app.refreshRoute('a');
    await app.settle();
  },

  'Route#refresh on a route that was left': async (app) => {
    await app.startAt('/x/y');
    await app.navigate('a.b');
    app.refreshRoute('x.y');
    await app.settle();
  },

  'Route#refresh on a route that was never visited': async (app) => {
    await app.startAt('/a/b');
    app.refreshRoute('x.y');
    await app.settle();
  },

  'Route#refresh in a loading substate': async (app) => {
    await app.startAt('/a/b');
    app.hold('slow', 'model');
    app.begin('slow');
    await app.settle();
    app.refreshRoute('application');
    await app.settle();
    app.release('slow', 'model');
    await app.settle();
  },

  // The transition object

  'transition with method replace': async (app) => {
    await app.startAt('/a/b');
    app.step('transitionTo x.y with method replace', () =>
      app.routerService.transitionTo('x.y').method('replace')
    );
    await app.settle();
  },

  'transition with method replace that is redirected': async (app) => {
    await app.startAt('/a/b');
    app.when('redirector', 'beforeModel', redirectTo('x.y'));
    app.step('transitionTo redirector with method replace', () =>
      app.routerService.transitionTo('redirector').method('replace')
    );
    await app.settle();
  },

  'transition with method null': async (app) => {
    await app.startAt('/a/b');
    app.step('transitionTo x.y with method null', () =>
      app.routerService.transitionTo('x.y').method(null)
    );
    await app.settle();
  },

  'catch, finally and promise of a transition that completes': async (app) => {
    await app.startAt('/a/b');
    app.observe(app.begin('x.y'));
    await app.settle();
  },

  'catch, finally and promise of a transition that is aborted': async (app) => {
    await app.startAt('/a/b');
    app.when('x.y', 'beforeModel', abort);
    app.observe(app.begin('x.y'));
    await app.settle();
  },

  'catch, finally and promise of a transition that is redirected': async (app) => {
    await app.startAt('/a/b');
    app.when('redirector', 'afterModel', redirectTo('x.y'));
    app.observe(app.begin('redirector'));
    await app.settle();
  },

  'catch, finally and promise of a transition into an error substate': async (app) => {
    await app.startAt('/a/b');
    app.when('broken', 'model', rejectWith('broken'));
    app.observe(app.begin('broken'));
    await app.settle();
  },

  'followRedirects of a transition that is redirected twice': async (app) => {
    await app.startAt('/a/b');
    app.when('redirector', 'beforeModel', redirectTo('x.y'));
    app.when('x', 'redirect', redirectTo('a.c'));
    let transition = app.begin('redirector');
    app.track('followRedirects', transition.followRedirects());
    await app.settle();
  },

  'followRedirects of a transition that is aborted': async (app) => {
    await app.startAt('/a/b');
    app.when('x.y', 'afterModel', abort);
    let transition = app.begin('x.y');
    app.track('followRedirects', transition.followRedirects());
    await app.settle();
  },

  'transition data is kept for a retry': async (app) => {
    await app.startAt('/a/b');
    app.when('x.y', 'beforeModel', ({ test, transition }) => {
      test.log.push(`transition data ${sortedJSON(transition.data)}`);
      if (transition.data.attempts === undefined) {
        transition.data.attempts = 1;
        transition.abort();
      }
    });
    let transition = app.begin('x.y');
    await app.settle();
    app.retry(transition);
    await app.settle();
  },

  'an action triggered on the transition from beforeModel': async (app) => {
    await app.startAt('/a/b');
    app.when('x.y', 'beforeModel', ({ transition }) => {
      transition.trigger(false, 'ping', 'the transition');
    });
    await app.navigate('x.y');
  },

  'an action triggered on the transition from setupController': async (app) => {
    await app.startAt('/a/b');
    app.when('x', 'setupController', ({ transition }) => {
      transition.trigger(false, 'ping', 'the transition');
    });
    await app.navigate('x.y');
  },

  // What the router service answers

  // Recognising a URL is tested in recognize_test.js, but not for an engine.
  'recognize for a route of an engine': async (app) => {
    await app.startAt('/a/b');
    app.recognize('/blog/post/1');
    await app.settle();
  },

  recognizeAndLoad: async (app) => {
    await app.startAt('/a/b');
    await app.beginRecognizeAndLoad('/p/2/n');
    await app.settle();
  },

  'recognizeAndLoad for the routes that are current': async (app) => {
    await app.startAt('/p/1/m');
    await app.beginRecognizeAndLoad('/p/1/m');
    await app.settle();
  },

  'recognizeAndLoad for a route with a slow model': async (app) => {
    await app.startAt('/a/b');
    app.hold('slow', 'model');
    let loading = app.beginRecognizeAndLoad('/slow');
    await app.settle();
    app.release('slow', 'model');
    await loading;
    await app.settle();
  },

  'recognizeAndLoad for a route whose model rejects': async (app) => {
    await app.startAt('/a/b');
    app.when('broken', 'model', rejectWith('broken'));
    await app.beginRecognizeAndLoad('/broken');
    await app.settle();
  },

  'recognizeAndLoad for a route that redirects': async (app) => {
    await app.startAt('/a/b');
    app.when('redirector', 'beforeModel', redirectTo('x.y'));
    await app.beginRecognizeAndLoad('/redirector');
    await app.settle();
  },

  'isActive in a loading substate': async (app) => {
    await app.startAt('/a/b');
    app.hold('slow', 'model');
    app.begin('slow');
    await app.settle();
    let service = app.routerService;
    app.ask('isActive a.b', () => service.isActive('a.b'));
    app.ask('isActive a', () => service.isActive('a'));
    app.ask('isActive slow', () => service.isActive('slow'));
    app.ask('isActive loading', () => service.isActive('loading'));
    app.release('slow', 'model');
    await app.settle();
  },

  // buildRouteInfoMetadata

  'route info metadata on the first visit': async (app) => {
    app.withMetadata();
    await app.bootAt('/a/b');
  },

  'route info metadata between nested routes': async (app) => {
    app.withMetadata();
    await app.startAt('/a/b');
    await app.navigate('x.y');
  },

  'route info metadata with a new dynamic segment': async (app) => {
    app.withMetadata();
    await app.startAt('/p/1/m');
    await app.navigate('p.n', '2');
  },

  'route info metadata through a loading substate': async (app) => {
    app.withMetadata();
    await app.startAt('/a/b');
    app.hold('slow', 'model');
    app.begin('slow');
    await app.settle();
    app.release('slow', 'model');
    await app.settle();
  },

  // What a route can read in each hook

  'what routes can read on the first visit': async (app) => {
    app.probe();
    await app.bootAt('/p/1/m');
  },

  'what routes can read between nested routes': async (app) => {
    app.probe();
    await app.startAt('/a/b');
    await app.navigate('x.y');
  },

  'what routes can read when a parent gets a new dynamic segment and a different child': async (
    app
  ) => {
    app.probe();
    await app.startAt('/p/1/m');
    await app.navigate('p.n', '2');
  },

  'what routes can read when a parent gets a new dynamic segment and the same child': async (
    app
  ) => {
    app.probe();
    await app.startAt('/p/1/m');
    await app.navigate('p.m', '2');
  },

  'what routes can read when a query param with refreshModel changes': async (app) => {
    app.probe();
    await app.startAt('/q');
    await app.navigate('q', { queryParams: { page: '2' } });
  },

  'what routes can read on a refresh': async (app) => {
    app.probe();
    await app.startAt('/p/1/m');
    app.beginRefresh('p');
    await app.settle();
  },

  'what routes can read through a loading substate under a parent': async (app) => {
    app.probe();
    app.define('p.loading');
    await app.startAt('/p/1/m');
    app.hold('p.n', 'model');
    app.begin('p.n', '2');
    await app.settle();
    app.release('p.n', 'model');
    await app.settle();
  },

  'what routes can read on the way into an error substate': async (app) => {
    app.probe();
    app.define('p.error');
    await app.startAt('/p/1/m');
    app.when('p.n', 'model', rejectWith('broken'));
    await app.navigate('p.n', '2');
  },

  'what routes can read when afterModel redirects': async (app) => {
    app.probe();
    await app.startAt('/a/b');
    app.when('redirector', 'afterModel', redirectTo('x.y'));
    await app.navigate('redirector');
  },

  'what routes can read on the way into an engine': async (app) => {
    app.probe();
    await app.startAt('/a/b');
    await app.navigate('blog.post', '1');
  },

  // Model hooks that return native promises, as `async` methods do

  'first visit with async model hooks': async (app) => {
    app.asyncHooks();
    await app.bootAt('/a/b');
  },

  'nested to nested with async model hooks': async (app) => {
    app.asyncHooks();
    await app.startAt('/a/b');
    await app.navigate('x.y');
  },

  'parent with a new dynamic segment and a different child, with async model hooks': async (
    app
  ) => {
    app.asyncHooks();
    await app.startAt('/p/1/m');
    await app.navigate('p.n', '2');
  },

  'redirect from beforeModel with async model hooks': async (app) => {
    app.asyncHooks();
    await app.startAt('/a/b');
    app.when('redirector', 'beforeModel', redirectTo('x.y'));
    await app.navigate('redirector');
  },

  'query param with refreshModel and async model hooks': async (app) => {
    app.asyncHooks();
    await app.startAt('/q');
    await app.navigate('q', { queryParams: { page: '2' } });
  },

  'model hook that throws in an async method': async (app) => {
    app.asyncHooks();
    await app.startAt('/a/b');
    app.when('broken', 'model', throwError('broken'));
    await app.navigate('broken');
  },

  'loading substate for a slow native promise': async (app) => {
    await app.startAt('/a/b');
    app.holdNative('slow', 'model');
    app.begin('slow');
    await app.settle();
    app.release('slow', 'model');
    await app.settle();
  },

  'slow native promise with no loading substate': async (app) => {
    app.omit('loading');
    await app.startAt('/a/b');
    app.holdNative('slow', 'model');
    app.begin('slow');
    await app.settle();
    app.release('slow', 'model');
    await app.settle();
  },

  "parent's model changes while a different child loads a native promise": async (app) => {
    app.define('p.loading');
    await app.startAt('/p/1/m');
    app.holdNative('p.n', 'model');
    app.begin('p.n', '2');
    await app.settle();
    app.release('p.n', 'model');
    await app.settle();
  },

  'slow native promise rejects after the loading substate': async (app) => {
    await app.startAt('/a/b');
    app.holdNative('slow', 'model');
    app.begin('slow');
    await app.settle();
    app.fail('slow', 'model', 'too slow');
    await app.settle();
  },

  'a new transition replaces one whose native promise is loading': async (app) => {
    app.omit('loading');
    await app.startAt('/a/b');
    app.holdNative('slow', 'model');
    app.begin('slow');
    await app.settle();
    app.begin('x.y');
    await app.settle();
    app.release('slow', 'model');
    await app.settle();
  },

  // Work that hooks schedule on the run loop

  'work scheduled from hooks on the first visit': async (app) => {
    app.scheduleFromHooks();
    await app.bootAt('/a/b');
  },

  'work scheduled from hooks between nested routes': async (app) => {
    app.scheduleFromHooks();
    await app.startAt('/a/b');
    await app.navigate('x.y');
  },

  'work scheduled from hooks when a parent gets a new dynamic segment': async (app) => {
    app.scheduleFromHooks();
    await app.startAt('/p/1/m');
    await app.navigate('p.n', '2');
  },

  'work scheduled from hooks when a query param with refreshModel changes': async (app) => {
    app.scheduleFromHooks();
    await app.startAt('/q');
    await app.navigate('q', { queryParams: { page: '2' } });
  },

  'work scheduled from hooks through a loading substate': async (app) => {
    app.scheduleFromHooks();
    await app.startAt('/a/b');
    app.hold('slow', 'model');
    app.begin('slow');
    await app.settle();
    app.release('slow', 'model');
    await app.settle();
  },

  'work scheduled from hooks through a loading substate for a native promise': async (app) => {
    app.scheduleFromHooks();
    await app.startAt('/a/b');
    app.holdNative('slow', 'model');
    app.begin('slow');
    await app.settle();
    app.release('slow', 'model');
    await app.settle();
  },

  'work scheduled from hooks on the way into an error substate': async (app) => {
    app.scheduleFromHooks();
    await app.startAt('/a/b');
    app.when('broken', 'model', rejectWith('broken'));
    await app.navigate('broken');
  },

  // Links that take a dynamic segment from the current route

  'links without a model on the first visit': async (app) => {
    app.withLinks();
    await app.bootAt('/p/1/m');
  },

  'click a link without a model': async (app) => {
    app.withLinks();
    await app.startAt('/p/1/m');
    app.click('p.n');
    await app.settle();
  },

  "links without a model when the parent's dynamic segment changes": async (app) => {
    app.withLinks();
    await app.startAt('/p/1/m');
    await app.navigate('p.m', '2');
  },

  'links without a model while a child loads': async (app) => {
    app.withLinks();
    app.define('p.loading');
    await app.startAt('/a/b');
    app.hold('p.n', 'model');
    app.begin('p.n', '1');
    await app.settle();
    app.release('p.n', 'model');
    await app.settle();
  },

  "links without a model while a child loads and the parent's dynamic segment changes": async (
    app
  ) => {
    app.withLinks();
    app.define('p.loading');
    await app.startAt('/p/1/m');
    app.hold('p.n', 'model');
    app.begin('p.n', '2');
    await app.settle();
    app.release('p.n', 'model');
    await app.settle();
  },

  // A transition that is kept and retried after the app has gone elsewhere,
  // as an app does when it sends the user to log in first

  'retry after going elsewhere': async (app) => {
    await app.startAt('/a/b');
    app.when('x.y', 'beforeModel', abort, 1);
    let transition = app.begin('x.y');
    await app.settle();
    await app.navigate('a.c');
    app.retry(transition);
    await app.settle();
  },

  'retry of a redirected transition after the redirect has completed': async (app) => {
    await app.startAt('/a/b');
    app.when('x.y', 'beforeModel', redirectTo('a.c'), 1);
    let transition = app.begin('x.y');
    await app.settle();
    app.retry(transition);
    await app.settle();
  },

  'retry with a dynamic segment and a query param after going elsewhere': async (app) => {
    await app.startAt('/a/b');
    app.when('p.n', 'beforeModel', abort, 1);
    let transition = app.begin('p.n', '2', { queryParams: { filter: 'new' } });
    await app.settle();
    await app.navigate('x.y');
    app.retry(transition);
    await app.settle();
  },

  'retry with method replace after going elsewhere': async (app) => {
    await app.startAt('/a/b');
    app.when('x.y', 'beforeModel', abort, 1);
    let transition = app.step('transitionTo x.y with method replace', () =>
      app.routerService.transitionTo('x.y').method('replace')
    );
    await app.settle();
    await app.navigate('a.c');
    app.retry(transition);
    await app.settle();
  },

  'retry of a transition that completed, after going elsewhere': async (app) => {
    await app.startAt('/a/b');
    let transition = app.begin('x.y');
    await app.settle();
    await app.navigate('a.c');
    app.retry(transition);
    await app.settle();
  },
};

// `Route#send`, `templateName` and `controllerName` do not exist in a build
// with UNSTABLE_EMBER_DROP_CLASSIC_FEATURES, so these scenarios do not run
// there.
const CLASSIC_FEATURE_SCENARIOS = {
  'send an action from the leaf route': async (app) => {
    await app.startAt('/a/b');
    app.send('a.b');
    await app.settle();
  },

  'send an action from a parent route': async (app) => {
    await app.startAt('/a/b');
    app.send('a');
    await app.settle();
  },

  'send an action that a parent route handles': async (app) => {
    await app.startAt('/a/b');
    app.when('a', 'ping', doNotBubble);
    app.send('a.b');
    await app.settle();
  },

  'send an action that no route handles': async (app) => {
    await app.startAt('/a/b');
    app.send('a.b', 'unhandled');
    await app.settle();
  },

  'send an action from a route that was left': async (app) => {
    await app.startAt('/a/b');
    await app.navigate('x.y');
    app.send('a.b');
    await app.settle();
  },

  'send an action in a loading substate': async (app) => {
    await app.startAt('/a/b');
    app.hold('slow', 'model');
    app.begin('slow');
    await app.settle();
    app.send('application');
    app.release('slow', 'model');
    await app.settle();
  },

  'send an action from beforeModel': async (app) => {
    await app.startAt('/a/b');
    app.when('x.y', 'beforeModel', ({ route }) => {
      route.send('ping', 'x.y');
    });
    await app.navigate('x.y');
  },

  "send an action from a parent's setupController": async (app) => {
    await app.startAt('/a/b');
    app.when('x', 'setupController', ({ route }) => {
      route.send('ping', 'x');
    });
    await app.navigate('x.y');
  },

  'send an action from deactivate': async (app) => {
    await app.startAt('/a/b');
    app.when('a.b', 'deactivate', ({ route }) => {
      route.send('ping', 'a.b');
    });
    await app.navigate('x.y');
  },

  'two routes that share a template and a controller': async (app) => {
    await app.startAt('/s1');
    await app.navigate('s2');
    await app.navigate('s1');
  },

  'first visit to a route with templateName and controllerName': async (app) => {
    await app.bootAt('/s1');
  },

  'from a route with templateName and controllerName to another route': async (app) => {
    await app.startAt('/s1');
    await app.navigate('a.b');
  },
};

const ALL_SCENARIOS = { ...SCENARIOS, ...CLASSIC_FEATURE_SCENARIOS };

// Where main differs from v7.4.2 today. A scenario listed here is a todo test:
// it is expected to fail, and it fails the run once it matches v7.4.2, so a
// fix cannot land while its scenarios are still listed. The other scenarios
// hold main to v7.4.2 in the meantime. A scenario with more than one
// difference is listed under each of them. When a difference is fixed, its
// list is deleted.
const DIFFERENT_ON_MAIN = {
  // On a first visit v7.4.2 fires `routeDidChange`, and `replaceURL` after a
  // redirect, before the first render. Main renders first.
  firstRender: [
    'first visit',
    'first visit to the index route',
    "first visit to a parent's index route",
    'first visit with dynamic segments at three levels',
    'first visit with a query param in the URL',
    'first visit redirected from beforeModel',
    'first visit redirected from the redirect hook',
    'first visit redirected from afterModel',
    'first visit with a slow application model',
    'wildcard route on the first visit',
    'links on the first visit',
    'first visit to a route of an engine',
    'route info metadata on the first visit',
    'what routes can read on the first visit',
    'first visit with async model hooks',
    'work scheduled from hooks on the first visit',
    'links without a model on the first visit',
    'first visit to a route with templateName and controllerName',
  ],

  // A template that reads `currentRouteName` or `currentURL` from the router
  // service renders again on main after a transition that changed neither. On
  // v7.4.2 it does not.
  routerServiceRerender: [
    'first visit redirected from beforeModel',
    'first visit redirected from the redirect hook',
    'first visit redirected from afterModel',
    'refresh from the application route',
    'refresh from a parent route',
    'refresh of the leaf route',
    'refresh of a route with a dynamic segment',
    'redirect back to the route the transition left',
    'same error substate entered again with a new error',
    'transitionTo with the model object the route already has',
    'Route#refresh on the leaf route',
    'Route#refresh on a parent route',
    'what routes can read on a refresh',
  ],

  // The promise of a transition that is redirected rejects one hook of the new
  // transition later on v7.4.2 than on main.
  rejectionTiming: [
    'redirect from beforeModel',
    'redirect from model',
    'redirect from beforeModel with replaceWith',
    'redirect from replaceWith with transitionTo',
    'redirect back to the route the transition left',
    'parent redirects into its child from beforeModel',
    'redirect out of an engine from beforeModel',
    'transition with method replace that is redirected',
    'retry of a redirected transition after the redirect has completed',
  ],

  // v7.4.2 still runs a route's `redirect` hook after its `afterModel` redirects
  // or aborts. Main does not.
  redirectAfterAfterModel: [
    'first visit redirected from afterModel',
    'redirect from afterModel',
    'parent redirects into its child from afterModel',
    'redirect to the same route with another dynamic segment',
    'abort from afterModel',
    "abort from a parent's afterModel",
    'slow model, then afterModel redirects',
    'slow model, then afterModel aborts',
    'catch, finally and promise of a transition that is redirected',
    'followRedirects of a transition that is aborted',
    'what routes can read when afterModel redirects',
  ],

  // A redirect from `activate` or `setupController`. v7.4.2 stops setting up
  // routes, exits the routes that were left a second time, and never exits the
  // route that redirected. Main goes on to set up the routes below the one that
  // redirected, and then exits them.
  redirectWhileSettingUp: [
    'redirect from activate',
    'redirect from setupController',
    'slow model, then setupController redirects',
    "redirect from a parent's setupController",
    "redirect from setupController for a parent's new model",
    'redirect from setupController on the first visit',
  ],

  // A redirect from `resetController` or `deactivate`. v7.4.2 goes on to enter
  // the routes of the first transition, and exits the routes that were left a
  // second time. Main resolves the first transition and exits routes that were
  // never entered.
  redirectWhileExiting: ['redirect from resetController', 'redirect from deactivate'],

  // The `loading` action aborts the transition. v7.4.2 enters the loading
  // substate anyway and stays in it. Main stays on the route.
  loadingActionAborts: ['abort from the loading action'],

  // The `loading` action redirects. v7.4.2 enters the loading substate before
  // the new transition runs. Main does not enter it.
  loadingActionRedirects: ['redirect from the loading action'],

  // `activate` or `setupController` throws as a transition settles. v7.4.2 exits
  // the routes that were left a second time and never exits the route that
  // threw. Main exits the route that threw. The router service events name
  // different routes.
  setupThrows: [
    'activate throws on a route that is entered',
    'setupController throws on a route that is entered',
    'setupController throws on a parent that is entered',
    'setupController throws once, then the route is entered again',
    "setupController throws for a parent's new model with a different child",
    "setupController throws for a parent's new model with the same child",
    'setupController throws on the first visit',
  ],

  // A parent's `setupController` throws while its child loads. v7.4.2 removes the
  // template of the child that was left. Main keeps it on screen.
  setupThrowsWhileChildLoads: [
    "setupController throws for a parent's new model while a different child loads",
    "setupController throws once for a parent's new model while a different child loads",
    "setupController throws once for a parent's new model while the same child loads",
  ],

  // A substate's `setupController` throws. v7.4.2 removes the templates of the
  // routes that were left. Main keeps them on screen.
  substateSetupThrows: [
    "the error substate's setupController throws",
    "the loading substate's setupController throws",
  ],

  // `resetController` or `deactivate` throws. v7.4.2 stays on the route and
  // reports the error. Main enters the loading substate and stays in it.
  exitThrows: [
    'resetController throws on a route that is left',
    'deactivate throws on a route that is left',
  ],

  // The `didTransition` action throws. v7.4.2 enters the error substate. Main
  // renders the new route while the router service reports the old one.
  didTransitionThrows: ['the didTransition action throws'],

  // On main a route has its `controller` from the moment it starts to enter, so
  // the model hooks, `activate` and the `loading` and `error` actions can read
  // it. On v7.4.2 it is `undefined` until `setupController`.
  controllerBeforeSetup: [
    'what routes can read on the first visit',
    'what routes can read between nested routes',
    'what routes can read when a parent gets a new dynamic segment and a different child',
    'what routes can read through a loading substate under a parent',
    'what routes can read on the way into an error substate',
    'what routes can read when afterModel redirects',
    'what routes can read on the way into an engine',
  ],

  // While `resetController` and `deactivate` run on a route that is left, the
  // router service's `isActive` still answers true for it on v7.4.2. On main it
  // answers false.
  isActiveWhileExiting: [
    'what routes can read between nested routes',
    'what routes can read when a parent gets a new dynamic segment and a different child',
    'what routes can read through a loading substate under a parent',
    'what routes can read on the way into an error substate',
    'what routes can read when afterModel redirects',
    'what routes can read on the way into an engine',
  ],

  // Two routes share a template through `templateName`. Going from one to the
  // other, v7.4.2 keeps the template's elements and renders them again. Main
  // removes them and inserts new ones.
  sharedTemplateRebuilt: ['two routes that share a template and a controller'],

  // `recognizeAndLoad` runs the model hooks of the routes for a URL without
  // going there. On main it also fires the `loading` action, and the app enters
  // the loading substate and stays in it.
  recognizeAndLoadEntersLoading: [
    'recognizeAndLoad',
    'recognizeAndLoad for a route with a slow model',
  ],

  // A route redirects while `recognizeAndLoad` is loading it. The hooks of the
  // new transition and the rest of the load run in a different order.
  recognizeAndLoadInterleaving: ['recognizeAndLoad for a route that redirects'],
};

const EXPECTED_TO_DIFFER = new Set(Object.values(DIFFERENT_ON_MAIN).flat());

for (let name of EXPECTED_TO_DIFFER) {
  if (ALL_SCENARIOS[name] === undefined) {
    throw new Error(`DIFFERENT_ON_MAIN lists "${name}", which is not a scenario`);
  }
}

class LifecycleTest extends LifecycleApp {}

let scenariosOfThisBuild = import.meta.env?.UNSTABLE_EMBER_DROP_CLASSIC_FEATURES
  ? SCENARIOS
  : ALL_SCENARIOS;

for (let [name, run] of Object.entries(scenariosOfThisBuild)) {
  let kind = EXPECTED_TO_DIFFER.has(name) ? '@todo' : '@test';

  LifecycleTest.prototype[`${kind} ${name}`] = async function (assert) {
    await run(this);
    this.check(assert, name);
  };
}

moduleFor('Classic route lifecycle - the same as v7.4.2', LifecycleTest);

// The scenarios above log that a transition's promise resolves. These tests
// check what it resolves with, which is the one place where the classic
// lifecycle is different from v7.4.2 on purpose.
moduleFor(
  'Classic route lifecycle - what a transition resolves with',
  class extends LifecycleApp {
    // v7.4.2 resolved the promise of a completed transition with the `Route`
    // instance of the leaf route. That value was never documented. A route is
    // now whatever its route manager makes of it, so the router has no value
    // that would mean the same for every route, and the promise resolves with
    // `undefined`.
    async ['@test a completed transition resolves with undefined, intentionally unlike v7.4.2'](
      assert
    ) {
      await this.startAt('/a/b');
      let service = this.routerService;

      assert.strictEqual(await service.transitionTo('x.y'), undefined, 'transitionTo');
      assert.strictEqual(await service.transitionTo('/q'), undefined, 'transitionTo with a URL');
      assert.strictEqual(
        await service.transitionTo({ queryParams: { page: '2' } }),
        undefined,
        'a query param with refreshModel'
      );
      assert.strictEqual(await service.refresh(), undefined, 'refresh');
      assert.strictEqual(await service.replaceWith('a.b'), undefined, 'replaceWith');

      this.when('redirector', 'beforeModel', redirectTo('x.y'));
      assert.strictEqual(
        await service.transitionTo('redirector').followRedirects(),
        undefined,
        'followRedirects after a redirect'
      );

      let aborted = service.transitionTo('a.b');
      aborted.abort();
      await aborted.catch(() => {});
      assert.strictEqual(await aborted.retry(), undefined, 'retry of an aborted transition');

      await this.idle();
    }

    // A transition that has no route to resolve never reaches the code that
    // picks the value above. It resolves with the router's own state object, on
    // v7.4.2 and now.
    async ['@test a transition that changes no route resolves with the transition state, as in v7.4.2'](
      assert
    ) {
      await this.startAt('/q');
      let service = this.routerService;

      let sameRoute = await service.transitionTo('q');
      assert.true(Array.isArray(sameRoute.routeInfos), 'to the route that is already current');

      let queryParamOnly = await service.transitionTo({ queryParams: { sort: 'desc' } });
      assert.true(Array.isArray(queryParamOnly.routeInfos), 'a query param without refreshModel');

      await this.idle();
    }
  }
);
