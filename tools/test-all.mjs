// One serial, discoverable entry point. Importing it never runs suites.
import { readdirSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

export function discoverSuites(root) {
  const units = [];
  function scan(directory) {
    for (const entry of readdirSync(directory, {withFileTypes:true})) {
      const path = join(directory, entry.name);
      if (entry.isDirectory()) scan(path);
      else if (entry.isFile() && entry.name.endsWith('.test.mjs')) units.push(relative(root, path));
    }
  }
  if (readdirSync(root).includes('tests')) scan(join(root, 'tests'));
  const suites = units.length ? [{name:'unit/guardrail tests', args:['--test', ...units.sort()]}] : [];
  for (const directory of ['', 'tools']) {
    if (directory && !readdirSync(root).includes(directory)) continue;
    for (const entry of readdirSync(join(root, directory), {withFileTypes:true}).sort((a,b) => a.name.localeCompare(b.name))) {
      if (!entry.isFile() || !/^test-.*\.mjs$/.test(entry.name) || entry.name === 'test-all.mjs') continue;
      const path = directory ? `${directory}/${entry.name}` : entry.name;
      suites.push({name:path, args:[path]});
    }
  }
  return suites;
}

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
  const suites = discoverSuites(root);
  if (process.argv.slice(2).length && process.argv.slice(2).join(' ') !== '--list')
    throw new Error('Usage: node tools/test-all.mjs [--list]');
  if (process.argv.includes('--list')) { console.log(JSON.stringify(suites, null, 2)); return; }
  if (!suites.length) throw new Error('No test suites discovered');
  const syntaxFiles = new Set(['tools/test-all.mjs', 'tools/check-pr-policy.mjs',
    ...suites.flatMap(suite => suite.args.filter(arg => arg.endsWith('.mjs')))]);
  for (const path of syntaxFiles) {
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
