/**
 * Each kind of update that renders a block again from its closure,
 * with text-only blocks, so that the VM's own allocations are most of the result.
 *
 * - a `{{#if}}` that changes branch
 * - a dynamic component that changes (`<state.Comp />`)
 * - content that changes type (text to `htmlSafe`)
 * - new `{{#each}}` items
 *
 * The control changes text in place, which renders no block again.
 *
 * Run: node block-rerender.js
 */
import {
  htmlSafe,
  makeElement,
  renderComponent,
  run,
  template,
  trackedObject,
} from './lib/setup.js';
import { measure, runBenches } from './lib/bench.js';

const BLOCKS = 1000;

const ns = Array.from({ length: BLOCKS }, (_, i) => i);
const owner = {};

function render(source, scope) {
  renderComponent(template(source, { scope: () => scope }), { into: makeElement(), owner });
}

const ifState = trackedObject({ on: false });

render(`{{#each ns as |n|}}{{#if state.on}}a{{else}}b{{/if}}{{/each}}`, { ns, state: ifState });

measure(`{{#if}}: ${BLOCKS} branch changes, twice`, () => {
  run(() => (ifState.on = true));
  run(() => (ifState.on = false));
});

const A = template(`a`);
const B = template(`b`);
const componentState = trackedObject({ Comp: A });

render(`{{#each ns as |n|}}<state.Comp />{{/each}}`, { ns, state: componentState });

measure(`dynamic component: ${BLOCKS} changes, twice`, () => {
  run(() => (componentState.Comp = B));
  run(() => (componentState.Comp = A));
});

const text = 'x';
const safe = htmlSafe('<b>x</b>');
const contentState = trackedObject({ value: text });

render(`{{#each ns as |n|}}{{state.value}}{{/each}}`, { ns, state: contentState });

measure(`content type: ${BLOCKS} changes, twice`, () => {
  run(() => (contentState.value = safe));
  run(() => (contentState.value = text));
});

const empty = [];
const listState = trackedObject({ items: empty });

render(`{{#each state.items key="@index" as |n|}}{{n}}{{/each}}`, { state: listState });

measure(`{{#each}}: add ${BLOCKS} items, then remove them`, () => {
  run(() => (listState.items = ns));
  run(() => (listState.items = empty));
});

const labelState = trackedObject({ label: 'a' });

render(`{{#each ns as |n|}}{{state.label}}{{/each}}`, { ns, state: labelState });

measure(`control: ${BLOCKS} text changes in place, twice`, () => {
  run(() => (labelState.label = 'b'));
  run(() => (labelState.label = 'a'));
});

await runBenches();
