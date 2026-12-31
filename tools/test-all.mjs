// One serial, discoverable entry point. Importing it never runs suites.
import { readdirSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

// A *.test.mjs is always a unit inside tests/. Only host entry points
// run in separate processes. Keep legacy root and tools entries discoverable.
function inventory(root) {
  const units = [], legacy = [], hosts = [], tools = [], syntax = [];
  function scan(dir, group) {
    for (const entry of readdirSync(join(root,dir), {withFileTypes:true})) {
      const path = dir ? `${dir}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        if (path === 'tools') scan(path, tools);
        else if (path === 'tests' || dir.startsWith('tests'))
          scan(path, path === 'tests/host' ? hosts : group === hosts ? hosts : null);
        continue;
      }
      if (!entry.isFile() || !entry.name.endsWith('.mjs')) continue;
      syntax.push(path);
      if (dir.startsWith('tests') && entry.name.endsWith('.test.mjs')) units.push(path);
      else if (group && entry.name.startsWith('test-') && entry.name !== 'test-all.mjs') group.push(path);
    }
  }
  scan('', legacy);
  const suites = units.length ? [{name:'unit/guardrail tests', args:['--test', ...units.sort()]}] : [];
  for (const group of [legacy, hosts, tools]) {
    for (const path of group.sort((a,b)=>a.localeCompare(b))) suites.push({name:path, args:[path]});
  }
  return {suites, syntax};
}

export function discoverSuites(root) { return inventory(root).suites; }

export async function runSuites(root, suites, {stdio = 'inherit'} = {}) {
  const results = [];
  for (const suite of suites) {
    if (stdio === 'inherit') console.log(`\nRunning ${suite.name}`);
    const started = performance.now();
    const result = spawnSync(process.execPath, suite.args, {
      cwd:root, stdio, encoding:'utf8', timeout:15 * 60 * 1000,
      env:{...process.env, PYTHONDONTWRITEBYTECODE:'1'},
    });
    const status = result.status ?? 1;
    results.push({name:suite.name, status, elapsedMs:Math.round(performance.now() - started)});
    if (result.error && stdio === 'inherit') console.error(result.error.message);
    if (status) return {status, results};
  }
  return {status:0, results};
}

async function main() {
  const root = fileURLToPath(new URL('../', import.meta.url));
  const {suites, syntax} = inventory(root);
  if (process.argv.slice(2).length && process.argv.slice(2).join(' ') !== '--list')
    throw new Error('Usage: node tools/test-all.mjs [--list]');
  if (process.argv.includes('--list')) { console.log(JSON.stringify(suites, null, 2)); return; }
  if (!suites.length) throw new Error('No test suites discovered');
  for (const path of new Set(['tools/check-pr-policy.mjs', ...syntax])) {
    const result = spawnSync(process.execPath, ['--check', path], {cwd:root, stdio:'inherit'});
    if (result.status !== 0) throw new Error(`JavaScript syntax check failed: ${path}`);
  }
  const report = await runSuites(root, suites);
  report.coverage = {status:'UNVERIFIED', targetPercent:80,
    reason:'No compiled Lisp VM to game-source line mapping; no percentage claimed.'};
  mkdirSync(join(root, '.test-artifacts'), {recursive:true});
  writeFileSync(join(root, '.test-artifacts/results.json'), JSON.stringify(report, null, 2) + '\n');
  console.log(`\n${report.results.filter(result => !result.status).length}/${suites.length} discovered suites passed`);
  console.log('Line coverage: UNVERIFIED; 80% target is reported, not gated.');
  process.exitCode = report.status;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  await main();
