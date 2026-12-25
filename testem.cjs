const FailureOnlyReporter = require('testem-failure-only-reporter');
const TapReporter = require('testem/lib/reporters/tap_reporter');

/**
 * Also prints the passing memory test, because its log holds the heap
 * numbers from setup-memory-check.ts.
 */
class Reporter extends FailureOnlyReporter {
  display(prefix, result) {
    if (result.passed && result.name.startsWith('Memory:')) {
      TapReporter.prototype.display.call(this, prefix, result);
    }

    super.display(prefix, result);
  }
}

const variants = [
  // When true, even deprecations that are not yet at the "enabled" version will
  // be enabled, so we can ensure that they and their tests will continue to
  // function correctly when we hit the enabled version.
  'ALL_DEPRECATIONS_ENABLED',

  // This overrides the current version of ember for purposes of seeing how
  // deprecations behave. We use it in CI to prove that after a deprecation has
  // hit its "until" version, the tests for it will behave correctly.
  'OVERRIDE_DEPRECATION_VERSION',

  // This enables all canary feature flags for unreleased feature within Ember
  // itself.
  'ENABLE_OPTIONAL_FEATURES',

  // Throw on unexpected deprecations. Defaults to true if not set explicitly.
  'RAISE_ON_DEPRECATION',
];

let queryString = '';
for (let variant of variants) {
  if (process.env[variant]) {
    // eslint-disable-next-line no-console
    console.log(`Applying variant ${variant}=${process.env[variant]}`);
    queryString = `${queryString}&${variant}=${process.env[variant]}`;
  }
}

module.exports = {
  test_page: `index.html/?${queryString}`,
  cwd: 'dist',
  timeout: 540,
  parallel: 1,
  reporter: Reporter,
  disable_watching: true,
  launch_in_ci: ['Chrome'],
  launch_in_dev: ['Chrome'],
  browser_start_timeout: 120,
  browser_disconnect_timeout: 1200,
  browser_args: {
    Chrome: {
      ci: [
        // --no-sandbox is needed when running Chrome inside a container
        process.env.CI ? '--no-sandbox' : null,
        '--headless',
        '--disable-dev-shm-usage',
        '--disable-software-rasterizer',
        '--mute-audio',
        '--remote-debugging-port=0',
        '--window-size=1440,900',
        /**
         * Stop background work at startup. On CI it slowed the launch until the
         * network service crashed before the test page loaded.
         */
        '--no-first-run',
        '--disable-background-networking',
        '--disable-component-update',
        '--disable-features=OptimizationHints',
        '--enable-features=NetworkServiceInProcess2',
        /** For the heap check in setup-memory-check.ts. */
        '--js-flags=--expose-gc',
        '--enable-precise-memory-info',
      ].filter(Boolean),
    },
  },
};
