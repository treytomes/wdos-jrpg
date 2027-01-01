import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdirSync, mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {discoverSuites, runSuites} from '../tools/test-all.mjs';

test('nested host suites are isolated, counted once and fail the runner', async t => {
  const root = mkdtempSync(join(tmpdir(), 'jrpg-host-'));
  t.after(() => rmSync(root, {recursive:true, force:true}));
  const host = join(root, 'tests/host/more');
  mkdirSync(host, {recursive:true});
  writeFileSync(join(host, 'test-case.test.mjs'), '');
  writeFileSync(join(host, 'test-worker.mjs'), 'process.exit(17)');
  writeFileSync(join(host, 'helper.mjs'), 'throw Error("not an entry point")');
  const suites = discoverSuites(root);
  assert.deepEqual(suites.map(s=>s.args), [['--test', 'tests/host/more/test-case.test.mjs'], ['tests/host/more/test-worker.mjs']]);
  assert.equal((await runSuites(root, suites, {stdio:'pipe'})).status, 17);
});

test('Lisp scenario selects the correct patrol and rejects unsupported host operations', async () => {
  const {readPlan} = await import('./host/scenario.mjs');
  const {readFileSync} = await import('node:fs');
  const source = readFileSync(new URL('./scenarios/the-long-way-home.lisp', import.meta.url),'utf8');
  const names = 'left right up down check-offer wait talk journal cross find hidden doorway settle shown absent check-text-clue';
  const commands = Object.fromEntries(names.split(' ').map(name=>[name,true]));
  for (const [player,seed,column] of [['#f',2026,10],['#t',2026,9],['#t',2027,7]]) {
    const steps = readPlan(`${source}\n(long-way-home ${player} ${seed})`, commands);
    assert.deepEqual(steps.find(([op,x])=>op==='left' && x===11), ['left',11,column,16]);
    assert.equal(steps.some(([op])=>op==='check-text-clue'),player==='#f');
    assert.deepEqual(steps.filter(([op])=>op==='cross'),player==='#f'
      ? [['cross',false,true],['cross',true]] : [['cross',false,true],['cross',true],['cross',false]]);
    assert.equal(steps.filter(([op])=>op==='journal').length,3);
    assert.ok(steps.some(([op,line])=>op==='shown' && line==='Quest: The Long Way Home completed.'));
  }
  assert.throws(()=>readPlan("'((grant-credit))",commands),/Unknown scenario command/);
  assert.throws(()=>readPlan("'((move . 1))",commands),/Expected a command/);
});
