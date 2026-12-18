/* eslint-disable no-console */

/* eslint-disable-next-line n/no-unsupported-features/node-builtins -- styleText exists on every Node in engines except the end-of-life 21.0 to 21.6 */
const { styleText } = require('node:util');

async function run(command, args = []) {
  const { execa } = await import('execa');
  console.log(styleText('dim', '$ ' + command + ' ' + args.join(' ')));

  return execa(command, args, { stdout: 'inherit', stderr: 'inherit' });
}

(async function () {
  await run('./node_modules/.bin/browserstack', ['connect']);

  try {
    try {
      // Calling testem directly here instead of `ember test` so that
      // we do not have to do a double build (by the time this is run
      // we have already ran `ember build`).
      const testemArgs = [
        'ci',
        '-f',
        'testem.browserstack.cjs',
        '--host',
        '127.0.0.1',
        '--port',
        '7774',
      ];

      // Absorb flaky single-launcher BrowserStack failures so they
      // don't fail otherwise-green CI.
      try {
        await run('testem', testemArgs);
      } catch (e) {
        console.log(styleText('yellow', `testem ci failed (${e.shortMessage}); retrying once.`));
        await run('testem', testemArgs);
      }

      console.log('success');
      process.exit(0); // eslint-disable-line n/no-process-exit
    } finally {
      if (process.env.GITHUB_RUN_ID) {
        await run('./node_modules/.bin/browserstack', ['results']);
      }
      await run('./node_modules/.bin/browserstack', ['disconnect']);
    }
  } catch (error) {
    console.log('error');
    console.log(error);
    process.exit(1); // eslint-disable-line n/no-process-exit
  }
})();
