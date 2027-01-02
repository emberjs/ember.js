// The browser a GXT check drives: one of the three that Playwright bundles.
// Chromium unless the check's `--browser <name>` option or GXT_BROWSER names
// another. These are Playwright's own builds: its Firefox is a patched
// Firefox, and its WebKit is the engine of Safari, not Safari.
export const BROWSERS = ['chromium', 'firefox', 'webkit'];

export function browserName(option = null) {
  const name = option ?? process.env.GXT_BROWSER ?? 'chromium';
  if (!BROWSERS.includes(name)) {
    throw new Error(`unknown browser ${JSON.stringify(name)}; expected ${BROWSERS.join(' | ')}`);
  }
  return name;
}

// Playwright is imported when a browser is launched, so that a check that
// opens no page needs no Playwright.
export async function launchBrowser(name, options = {}) {
  const playwright = await import('playwright');
  return playwright[name].launch(options);
}
