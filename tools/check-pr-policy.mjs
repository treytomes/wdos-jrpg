// Additional owner-completion safeguard; upstream Python checks references.
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export function closingReferences(text) {
  return [...text.matchAll(/\b(?:close[sd]?|fix(?:es|ed)?|resolve[sd]?)\s+(?:(?:[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+)?#[1-9]\d*|https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/issues\/[1-9]\d*)\b/gi)]
    .map(match => match[0]);
}

function main() {
  const {BASE_SHA:base, HEAD_SHA:head, PR_TITLE:title = '', PR_BODY:body = ''} = process.env;
  if (![base, head].every(sha => /^[a-fA-F0-9]{40,64}$/.test(sha || '')))
    throw new Error('BASE_SHA and HEAD_SHA must be full commit SHAs');
  const commits = spawnSync('git', ['log', '--no-merges', '--format=%B', `${base}..${head}`], {encoding:'utf8'});
  if (commits.status !== 0) throw new Error('Could not read PR commit messages');
  const found = closingReferences([title, body, commits.stdout].join('\n'));
  if (found.length) {
    console.error(`Automatic issue closure is forbidden; use Refs instead: ${found.join(', ')}`);
    process.exitCode = 1;
  } else console.log('PASS PR/commit text preserves owner-controlled issue completion');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
