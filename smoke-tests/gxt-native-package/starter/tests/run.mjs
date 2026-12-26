// `npm test`: serves the app with Vite, opens tests/index.html in headless
// Chromium and reports the QUnit run. Exits 1 when a test fails or none ran.
import { chromium } from 'playwright';
import { createServer } from 'vite';

const server = await createServer();
await server.listen();
const url = new URL('tests/index.html', server.resolvedUrls.local[0]).href;
const browser = await chromium.launch();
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
console.log(`${url}: ${passed} passed, ${failed} failed, ${total} total`);
process.exit(run.status === 'passed' && total > 0 ? 0 : 1);
