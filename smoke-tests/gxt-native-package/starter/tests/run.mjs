// `npm test`: serves the app with Vite, opens tests/index.html in a headless
// browser of Playwright and reports the QUnit run. Exits 1 when a test fails
// or none ran. The browser is Chromium, or the one that TEST_BROWSER names.
import { chromium, firefox, webkit } from 'playwright';
import { createServer } from 'vite';

const browserName = process.env.TEST_BROWSER ?? 'chromium';
const browserType = { chromium, firefox, webkit }[browserName];
if (!browserType) {
  throw new Error(`TEST_BROWSER is "${browserName}": it must be chromium, firefox or webkit`);
}

const server = await createServer();
await server.listen();
const url = new URL('tests/index.html', server.resolvedUrls.local[0]).href;
const browser = await browserType.launch();
let run;
try {
  const page = await browser.newPage();
  const pageErrors = [];
  const consoleErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error));
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  await page.goto(url);
  const done = await page
    .waitForFunction(() => window.testRun, null, { timeout: 60_000 })
    .catch((error) => {
      // The run did not finish: report what the page said meanwhile.
      throw new Error([error.message, ...pageErrors, ...consoleErrors].join('\n'));
    });
  run = await done.jsonValue();
  if (pageErrors.length > 0) throw pageErrors[0];
} finally {
  await browser.close();
  await server.close();
}

for (const { name, status, errors } of run.tests) {
  if (status === 'failed') console.error(`not ok: ${name}\n  ${errors.join('\n  ')}`);
  else console.log(`${status === 'passed' ? 'ok' : status}: ${name}`);
}
const { passed, failed, total } = run.counts;
console.log(`${url} in ${browserName}: ${passed} passed, ${failed} failed, ${total} total`);
process.exit(run.status === 'passed' && total > 0 ? 0 : 1);
