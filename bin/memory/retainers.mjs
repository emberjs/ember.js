/* eslint-disable no-console */
/**
 * Reads the two snapshots from `snapshot-tests.mjs` and prints what keeps
 * the objects that the tests created alive.
 *
 * Usage:
 *
 *   node --max-old-space-size=12000 bin/memory/retainers.mjs <dir> [Class,Class]
 *
 * Output:
 *
 * - new objects, grouped by the first object from `before` that holds
 *   them, with the last property names on the path
 * - for each named class: how many instances live,
 *   and the path from a GC root to the first few new ones
 *
 * The paths skip weak edges and WeakMap entries, because those do not keep
 * an object alive.
 *
 * The paths also skip the console. Chrome keeps each value that a test
 * logs, and that is not a leak in the code under test.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const DEFAULT_CLASSES =
  'Application,ApplicationInstance,BaseRenderer,RendererState,Container,Registry';

/**
 * QUnit keeps a report for each test until the run ends.
 */
const QUNIT_REPORT = /^(Object \.runEnd|TestReport|SuiteReport)/;

const [dir, classList = DEFAULT_CLASSES] = process.argv.slice(2);

if (!dir) {
  throw new Error('Usage: node bin/memory/retainers.mjs <dir> [Class,Class]');
}

const before = parse(join(dir, 'before.heapsnapshot'));
const fields = before.meta.node_fields;
const NODE_WIDTH = fields.length;
const ID = fields.indexOf('id');
const TYPE = fields.indexOf('type');
const NAME = fields.indexOf('name');
const SELF_SIZE = fields.indexOf('self_size');
const EDGE_COUNT = fields.indexOf('edge_count');

const oldIds = new Set();
for (let i = 0; i < before.nodes.length; i += NODE_WIDTH) {
  oldIds.add(before.nodes[i + ID]);
}

const { meta, nodes, edges, strings } = parse(join(dir, 'after.heapsnapshot'));
const EDGE_WIDTH = meta.edge_fields.length;
const EDGE_TYPE = meta.edge_fields.indexOf('type');
const EDGE_NAME = meta.edge_fields.indexOf('name_or_index');
const EDGE_TO = meta.edge_fields.indexOf('to_node');
const nodeTypes = meta.node_types[0];
const edgeTypes = meta.edge_types[0];
const count = nodes.length / NODE_WIDTH;

const { retainer, retainerEdge } = shortestRetainers();

printGroups();

for (let name of classList.split(',')) {
  printClass(name);
}

/**
 * Parses only the sections this script needs. The full file is often
 * larger than the longest string V8 allows, so `JSON.parse` on all of it
 * fails.
 */
function parse(file) {
  let buffer = readFileSync(file);

  let section = (key, next) => {
    let start = buffer.indexOf(`"${key}":`) + key.length + 3;
    let end = buffer.indexOf(`"${next}":`, start);
    return buffer.subarray(start, buffer.lastIndexOf(',', end));
  };

  let head = JSON.parse(section('snapshot', 'nodes').toString());
  let stringStart = buffer.indexOf('"strings":') + '"strings":'.length;
  let stringEnd = buffer.lastIndexOf(']') + 1;

  return {
    meta: head.meta,
    nodes: integers(section('nodes', 'edges')),
    edges: integers(section('edges', 'trace_function_infos')),
    strings: JSON.parse(buffer.subarray(stringStart, stringEnd).toString()),
  };
}

function integers(bytes) {
  let values = [];
  let value = 0;
  let inNumber = false;

  for (let i = 0; i < bytes.length; i++) {
    let byte = bytes[i];

    if (byte >= 48 && byte <= 57) {
      value = value * 10 + (byte - 48);
      inNumber = true;
    } else if (inNumber) {
      values.push(value);
      value = 0;
      inNumber = false;
    }
  }

  if (inNumber) {
    values.push(value);
  }

  return Uint32Array.from(values);
}

/**
 * A breadth-first walk from the root, so that each node gets the shortest
 * path that keeps it alive.
 */
function shortestRetainers() {
  let firstEdge = new Uint32Array(count + 1);
  for (let n = 0, offset = 0; n < count; n++) {
    firstEdge[n] = offset;
    offset += nodes[n * NODE_WIDTH + EDGE_COUNT] * EDGE_WIDTH;
    firstEdge[n + 1] = offset;
  }

  let retainer = new Int32Array(count).fill(-1);
  let retainerEdge = new Int32Array(count).fill(-1);
  let queue = new Int32Array(count);
  let head = 0;
  let tail = 0;

  queue[tail++] = 0;
  retainer[0] = 0;

  while (head < tail) {
    let n = queue[head++];

    for (let e = firstEdge[n]; e < firstEdge[n + 1]; e += EDGE_WIDTH) {
      if (!isStrong(e)) continue;

      let to = edges[e + EDGE_TO] / NODE_WIDTH;

      if (retainer[to] === -1) {
        retainer[to] = n;
        retainerEdge[to] = e;
        queue[tail++] = to;
      }
    }
  }

  retainer[0] = -1;

  return { retainer, retainerEdge };
}

function isStrong(edge) {
  let type = edgeTypes[edges[edge + EDGE_TYPE]];

  if (type === 'weak' || type === 'shortcut') return false;
  if (type === 'element' || type === 'hidden') return true;

  let name = String(strings[edges[edge + EDGE_NAME]]);

  return !name.includes('part of key') && !name.includes('DevTools console');
}

function isNew(n) {
  return !oldIds.has(nodes[n * NODE_WIDTH + ID]);
}

function label(n) {
  let type = nodeTypes[nodes[n * NODE_WIDTH + TYPE]];
  let name = String(strings[nodes[n * NODE_WIDTH + NAME]]).slice(0, 60);

  if (type.endsWith('string')) return '(string)';
  if (type === 'object') return name;

  return `${type}:${name}`;
}

function edgeLabel(edge) {
  let type = edgeTypes[edges[edge + EDGE_TYPE]];

  if (type === 'element' || type === 'hidden') return `[${type}]`;

  return `.${strings[edges[edge + EDGE_NAME]]}`;
}

function kilobytes(bytes) {
  return `${(bytes / 1024).toFixed(0)} KB`.padStart(9);
}

function printGroups() {
  let groups = new Map();
  let total = 0;

  for (let n = 0; n < count; n++) {
    let type = nodeTypes[nodes[n * NODE_WIDTH + TYPE]];

    if (!isNew(n) || type === 'code' || type === 'native' || retainer[n] === -1) continue;

    /** The path from the first old object down to this new object. */
    let names = [];
    let current = n;

    while (retainer[current] !== -1) {
      names.push(edgeLabel(retainerEdge[current]));
      current = retainer[current];

      if (!isNew(current)) break;
    }

    let key = `${label(current)} ${names.slice(-4).reverse().join(' ')}`;
    let group = groups.get(key) ?? { count: 0, size: 0 };
    let size = nodes[n * NODE_WIDTH + SELF_SIZE];

    group.count++;
    group.size += size;
    total += size;
    groups.set(key, group);
  }

  let rows = Array.from(groups).sort((a, b) => b[1].size - a[1].size);
  let qunit = 0;

  for (let [key, group] of rows) {
    if (QUNIT_REPORT.test(key)) qunit += group.size;
  }

  console.log(`New JS objects: ${kilobytes(total)}`);
  console.log(`  QUnit reports: ${kilobytes(qunit)}`);
  console.log('\nLargest groups outside the QUnit reports:');

  for (let [key, group] of rows.filter(([key]) => !QUNIT_REPORT.test(key)).slice(0, 30)) {
    console.log(`${kilobytes(group.size)} ${String(group.count).padStart(7)}  ${key}`);
  }
}

function printClass(name) {
  let fresh = [];
  let alive = 0;

  for (let n = 0; n < count; n++) {
    if (nodeTypes[nodes[n * NODE_WIDTH + TYPE]] !== 'object') continue;
    if (strings[nodes[n * NODE_WIDTH + NAME]] !== name) continue;
    if (retainer[n] === -1) continue;

    alive++;

    if (isNew(n)) fresh.push(n);
  }

  console.log(`\n${name}: ${alive} alive, ${fresh.length} created by the tests`);

  for (let n of fresh.slice(0, 3)) {
    let path = [];

    for (let current = n; retainer[current] !== -1; current = retainer[current]) {
      path.push(`${label(retainer[current])}${edgeLabel(retainerEdge[current])}`);
    }

    console.log(`  ${path.reverse().join('\n    -> ')}`);
  }
}
