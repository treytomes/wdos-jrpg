// Evaluate trusted test source in a separate reference interpreter. No VM state
// or host operations are exported to the plan. Only validated data crosses back.
import {loadLocations, bindLocations} from './landmark-index.mjs';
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
const landmarks = readFileSync(new URL('../scenarios/landmarks.lisp', import.meta.url), 'utf8');
const snapshot = await loadLocations();
export function readPlan(source, commands, locations = snapshot) {
  const vm = createCog({libRoot:'lib', readFile:readLibrary});
  bindLocations(vm, locations);
  const result = evaluate(vm, `${landmarks}\n${source}`);
  assert.equal(result.error, null);
  assert.equal(result.exit, null);
  const rows = listItems(result.value);
  assert.ok(rows?.length, 'Missing scenario steps');
  return rows.map(row => {
    const args = listItems(row);
    assert.ok(args?.[0] instanceof Sym, 'Expected a command');
    const name = args[0].name;
    assert.ok(Object.hasOwn(commands, name), `Unknown scenario command: ${name}`);
    const values = args.slice(1).map(argument);
    assert.ok(validStep(name, values), `Invalid step: ${name}`);
    return [name, ...values];
  });
}

// Validate the complete plan before executing even the first keyboard event.
function validStep(name, args) {
  const strings = count => args.length === count && args.every(x=>typeof x==='string' && x.trim());
  switch (name) {
    case 'up': case 'down': case 'left': case 'right':
      return args.length === 3 && args.every(x=>Number.isInteger(x) && x>=0 && x<32) &&
        (name==='left' || name==='up' ? args[0]>=args[1] : args[0]<=args[1]);
    case 'wait': case 'talk': case 'find': case 'shown': case 'absent': return strings(1);
    case 'pickup': case 'stranger': return strings(2);
    case 'introduce': return strings(3);
    case 'journal': return strings(1) || (args.length===1 && args[0]===false);
    case 'cross': return (args.length===1 || args.length===2) && args.every(x=>typeof x==='boolean');
    case 'hidden': case 'settle': case 'doorway': case 'check-offer': case 'check-text-clue':
    case 'leave-searching': case 'enter-inn': case 'restart': case 'visit-inn': return args.length===0;
    default: return false;
  }
}

export function walking(move) {
  return {
    async right(from,to,y) {for(let x=from;x<=to;x++) await move('Right',x,y);},
    async left(from,to,y) {for(let x=from;x>=to;x--) await move('Left',x,y);},
    async down(from,to,x) {for(let y=from;y<=to;y++) await move('Down',x,y);},
    async up(from,to,x) {for(let y=from;y>=to;y--) await move('Up',x,y);},
    async doorway() {
      if(await move('Up',14,15)!=='side-door') await move('Up',14,14);
    },
  };
}

export async function runPlan(file, expression, commands) {
  const source = readFileSync(new URL(`../scenarios/${file}.lisp`,import.meta.url),'utf8');
  const plan = readPlan(`${source}\n${expression}`, commands);
  for (const [name, ...args] of plan) await commands[name](...args);
}
