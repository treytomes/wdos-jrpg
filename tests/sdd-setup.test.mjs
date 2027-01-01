import assert from 'node:assert/strict';
import { test } from 'node:test';
import { existsSync, readFileSync, statSync, mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const root = fileURLToPath(new URL('../', import.meta.url));
const temporaryRoot = existsSync('/tmp/opencode') ? '/tmp/opencode' : tmpdir();
const read = path => readFileSync(join(root, path), 'utf8');
const required = path => assert.ok(existsSync(join(root, path)), `setup must provide ${path}`);

test('agent instructions identify the repository and owner-controlled contract gate', () => {
  required('AGENTS.md');
  const instructions = read('AGENTS.md');
  for (const phrase of ['treytomes/wdos-jrpg', 'accepted spec', 'Trey Tomes',
    'node tools/test-all.mjs', 'SDD_REQUIRED_WORKFLOWS=ci', 'Refs #1', 'UNVERIFIED'])
    assert.ok(instructions.includes(phrase), `missing instruction: ${phrase}`);
});

test('project permissions ask for shared writes without blanket approvals', () => {
  required('opencode.jsonc');
  const config = JSON.parse(read('opencode.jsonc'));
  const effect = command => config.permissions.filter(rule => rule.action === 'shell' &&
    new RegExp('^' + rule.resource.replace(/[.+^${}()|[\]\\]/g, '\\$&').replaceAll('*', '.*') + '$')
      .test(command)).at(-1)?.effect;
  for (const command of ['git commit -m "#1 setup"', 'git push origin main',
    'git -C . push origin main', 'gh issue close 1', 'gh -R treytomes/wdos-jrpg issue close 1',
    'gh api -X PATCH repos/treytomes/wdos-jrpg', 'gh pr merge 2', 'gh repo edit --visibility public'])
    assert.equal(effect(command), 'ask', command);
  assert.equal(effect('gh issue view 1 --repo treytomes/wdos-jrpg'), 'allow');
});

test('vendored skill matches its recorded source hashes and excludes generated files', () => {
  required('.opencode/sdd-provenance.json');
  const provenance = JSON.parse(read('.opencode/sdd-provenance.json'));
  assert.match(provenance.commit, /^[a-f0-9]{40}$/);
  assert.ok(Object.keys(provenance.files).length >= 16);
  for (const [path, hash] of Object.entries(provenance.files)) {
    assert.ok(!path.includes('__pycache__'));
    assert.equal(createHash('sha256').update(readFileSync(join(root, '.opencode', path))).digest('hex'), hash, path);
  }
});

test('real executable commit hook rejects keyless subjects and accepts issue references', () => {
  required('.githooks/commit-msg');
  assert.ok(statSync(join(root, '.githooks/commit-msg')).mode & 0o111);
  const directory = mkdtempSync(join(temporaryRoot, 'jrpg-hook-'));
  try {
    const message = join(directory, 'message');
    for (const [subject, expected] of [
      ['setup tooling', 1], ['#0 setup', 1], ['abc#1 setup', 1],
      ['#1: setup tooling', 0], ['treytomes/wdos-jrpg#1: setup', 0],
      ['Merge pull request #2 from owner/branch', 0], ['Revert "old change"', 0],
    ]) {
      writeFileSync(message, subject + '\n');
      const result = spawnSync('sh', [join(root, '.githooks/commit-msg'), message]);
      assert.equal(result.status, expected, subject);
    }
  } finally { rmSync(directory, {recursive:true, force:true}); }
});

test('upstream PR reference checker validates positive and negative controls', () => {
  const source = join(root, '.opencode/skills/sdd/scripts/check_issue_refs.py');
  const result = spawnSync('python3', ['-c',
    `import importlib.util; s=importlib.util.spec_from_file_location('refs', ${JSON.stringify(source)}); m=importlib.util.module_from_spec(s); s.loader.exec_module(m); assert m.references('#1 setup'); assert m.references('treytomes/wdos-jrpg#1 setup'); assert not m.references('keyless setup'); assert not m.references('#0 setup'); assert not m.references('word#1 setup')`],
    {encoding:'utf8', env:{...process.env, PYTHONDONTWRITEBYTECODE:'1'}});
  assert.equal(result.status, 0, result.stderr);
});

test('PR policy rejects automatic issue closure in title, body and commits', async () => {
  required('tools/check-pr-policy.mjs');
  const { closingReferences } = await import('../tools/check-pr-policy.mjs');
  for (const text of ['Closes #1', 'fixes treytomes/wdos-jrpg#1',
    'Resolves https://github.com/treytomes/wdos-jrpg/issues/1'])
    assert.equal(closingReferences(text).length, 1, text);
  for (const text of ['Refs #1', '#1: fix rendering', 'The issue remains open.'])
    assert.deepEqual(closingReferences(text), []);
});

test('real PR validation CLIs accept references and reject keyless titles/closing bodies', () => {
  required('tools/check-pr-policy.mjs');
  const sha = spawnSync('git', ['rev-parse', 'HEAD'], {cwd:root, encoding:'utf8'}).stdout.trim();
  const checker = '.opencode/skills/sdd/scripts/check_issue_refs.py';
  for (const [title, expected] of [['#1: setup tooling', 0], ['setup tooling', 1]]) {
    const result = spawnSync('python3', [checker, '--title', title, '--base', sha, '--head', sha],
      {cwd:root, encoding:'utf8', env:{...process.env, PYTHONDONTWRITEBYTECODE:'1'}});
    assert.equal(result.status, expected, result.stdout + result.stderr);
  }
  for (const [body, expected] of [['Refs #1', 0], ['Closes #1', 1]]) {
    const result = spawnSync(process.execPath, ['tools/check-pr-policy.mjs'], {cwd:root, encoding:'utf8',
      env:{...process.env, BASE_SHA:sha, HEAD_SHA:sha, PR_TITLE:'#1: setup', PR_BODY:body}});
    assert.equal(result.status, expected, result.stdout + result.stderr);
  }
});

test('test runner discovers new suites and propagates a real failing exit', async () => {
  required('tools/test-all.mjs');
  const { discoverSuites, runSuites } = await import('../tools/test-all.mjs');
  const directory = mkdtempSync(join(temporaryRoot, 'jrpg-suites-'));
  try {
    mkdirSync(join(directory, 'tools'));
    mkdirSync(join(directory, 'tests'));
    writeFileSync(join(directory, 'test-new.mjs'), 'process.exit(7);\n');
    writeFileSync(join(directory, 'tools/test-all.mjs'), 'throw Error("must not recurse");\n');
    writeFileSync(join(directory, 'tools/test-extra.mjs'), 'process.exit(0);\n');
    writeFileSync(join(directory, 'tests/new.test.mjs'), 'import {test} from "node:test"; test("new", () => {});\n');
    const suites = discoverSuites(directory);
    assert.equal(suites.length, 3);
    assert.ok(!suites.some(suite => suite.args.includes('tools/test-all.mjs')));
    const result = await runSuites(directory, suites, {stdio:'pipe'});
    assert.equal(result.status, 7);
    assert.equal(result.results.at(-1).status, 7);
  } finally { rmSync(directory, {recursive:true, force:true}); }
});

test('CI runs read-only PR/main checks with a pinned public runtime and no secret interpolation', () => {
  required('.github/workflows/ci.yml');
  const workflow = read('.github/workflows/ci.yml');
  assert.match(workflow, /^name: ci/m);
  assert.match(workflow, /pull_request:/);
  assert.match(workflow, /branches: \[main\]/);
  assert.ok(!workflow.includes('pull_request_target'));
  assert.match(workflow, /contents: read/);
  assert.match(workflow, /persist-credentials: false/);
  assert.match(workflow, /timeout-minutes: 45/);
  assert.match(workflow, /repository: treytomes\/wdos/);
  assert.match(workflow, /ref: f439868bef8624e8cf8c3de54224ea4e8be33f80/);
  assert.match(workflow, /node tools\/test-all.mjs/);
  assert.match(workflow, /check-pr-policy.mjs/);
  assert.ok(!workflow.includes('secrets.'));
  assert.match(workflow, /Line coverage: UNVERIFIED/);
});

test('test artifacts create their own project-local directory on a fresh host', async () => {
  required('tools/write-test-artifact.mjs');
  const { writeTestArtifact } = await import('../tools/write-test-artifact.mjs');
  const directory = mkdtempSync(join(temporaryRoot, 'jrpg-artifacts-'));
  try {
    const pixels = Buffer.from([137, 80, 78, 71]);
    const path = writeTestArtifact(directory, 'preview.png', pixels);
    assert.equal(path, join(directory, '.test-artifacts', 'preview.png'));
    assert.deepEqual(readFileSync(path), pixels);
    assert.throws(() => writeTestArtifact(directory, '../outside.png', pixels), /filename/);
  } finally { rmSync(directory, {recursive:true, force:true}); }
});
