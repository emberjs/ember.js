'use strict';

if (typeof module !== 'undefined') {
  module.exports = {
    test_page: 'tests/index.html?hidepassed',
    cwd: 'dist',
    disable_watching: true,
    launch_in_ci: ['Chrome'],
    launch_in_dev: ['Chrome'],
    browser_start_timeout: 120,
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
        ].filter(Boolean),
      },
    },
  };
}
