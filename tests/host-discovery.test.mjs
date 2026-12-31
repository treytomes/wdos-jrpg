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
