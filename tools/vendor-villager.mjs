// Snapshot only the pure paper-doll modules; never import the workshop UI.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
const check = process.argv.includes('--check');
const update = process.argv.includes('--update');
if (process.argv.slice(2).some(arg => !['--check', '--update'].includes(arg))) throw new Error('unknown option');
for (const name of ['model', 'parts', 'render']) {
  const source = new URL(`../../lisp-wdos/games/villager/${name}.lisp`, import.meta.url);
  const destination = new URL(`../vendor/${name}.lisp`, import.meta.url);
  const text = `;;; Generated snapshot from games/villager/${name}.lisp; use tools/vendor-villager.mjs.\n` +
    await readFile(source, 'utf8');
  let existing;
  try { existing = await readFile(destination, 'utf8'); } catch (error) { if (error.code !== 'ENOENT') throw error; }
  if (existing === text) continue;
  if (check) throw new Error(`snapshot differs: ${fileURLToPath(destination)}`);
  if (existing !== undefined && !update) throw new Error('existing snapshot differs; review changes before --update');
  await mkdir(new URL('../vendor/', import.meta.url), {recursive:true});
  await writeFile(destination, text);
}
console.log(check ? 'villager snapshots match' : 'villager snapshots ready');
