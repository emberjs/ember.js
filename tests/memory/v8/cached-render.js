/**
 * A first render of rows that are class components with a `@cached` getter,
 * then its destruction.
 *
 * The rows use a small custom component manager, so that the script needs
 * nothing outside the chosen ember-source build.
 *
 * Run: node cached-render.js
 */
import {
  cached,
  capabilities,
  makeElement,
  renderComponent,
  run,
  setComponentManager,
  template,
} from './lib/setup.js';
import { measure, runBenches } from './lib/bench.js';

const ROWS = 100;

const rows = Array.from({ length: ROWS }, (_, i) => ({ id: i, label: `row ${i}` }));

class Row {
  constructor(args) {
    this.args = args;
  }

  get title() {
    return `${this.args.row.label} (${this.args.row.id})`;
  }
}

// `@cached` as a legacy decorator, without a build step.
let titleDescriptor = Object.getOwnPropertyDescriptor(Row.prototype, 'title');
cached(Row.prototype, 'title', titleDescriptor);
Object.defineProperty(Row.prototype, 'title', titleDescriptor);

setComponentManager(
  () => ({
    capabilities: capabilities('3.13'),
    createComponent: (Class, args) => new Class(args.named),
    getContext: (component) => component,
  }),
  Row
);

template(`<tr><td>{{@row.id}}</td><td>{{this.title}}</td></tr>`, { component: Row });

const App = template(
  `<table><tbody>{{#each rows key="id" as |row|}}<Row @row={{row}} />{{/each}}</tbody></table>`,
  { scope: () => ({ rows, Row }) }
);

const element = makeElement();
const owner = {};

measure(`render ${ROWS} class component rows with a @cached getter, then destroy them`, () => {
  let result = renderComponent(App, { into: element, owner });

  run(() => result.destroy());
});

await runBenches();
