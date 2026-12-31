// Evaluate trusted test source in a separate reference interpreter. No VM state
// or host operations are exported to the plan. Only validated data crosses back.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {createCog, evaluate} from '../../../wdos/src/cog/index.js';
import {listItems, MString, Sym} from '../../../wdos/src/cog/values.js';

const library = new URL('../../../wdos/lib/', import.meta.url);
function readLibrary(path) {
  const url = new URL(path.replace(/^\/?lib\//, ''), library);
  if (!url.href.startsWith(library.href)) throw Error('Not a WDOS library');
  return readFileSync(url, 'utf8');
}
function argument(value) {
  if (value instanceof MString) return value.text;
  if (typeof value === 'boolean') return value;
  if (typeof value === 'bigint' && Number.isSafeInteger(Number(value))) return Number(value);
  throw Error('Invalid scenario argument');
}
export function readPlan(source, commands) {
  const vm = createCog({libRoot:'lib', readFile:readLibrary});
  const result = evaluate(vm, source);
  assert.equal(result.error, null);
  assert.equal(result.exit, null);
  const rows = listItems(result.value);
  assert.ok(rows?.length, 'Missing scenario steps');
  return rows.map(row => {
    const args = listItems(row);
    assert.ok(args?.[0] instanceof Sym, 'Expected a command');
    const name = args[0].name;
    assert.ok(Object.hasOwn(commands, name), `Unknown scenario command: ${name}`);
    return [name, ...args.slice(1).map(argument)];
  });
}
