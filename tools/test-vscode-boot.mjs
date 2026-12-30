// Reproduce the VS Code interactive host's real boot policy, without writes.
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { Runtime } from '../../wdos/src-vscode-ext/src/runtime.mjs';

const runtime = new Runtime({
  root: fileURLToPath(new URL('../../wdos/', import.meta.url)),
  workspace: fileURLToPath(new URL('../', import.meta.url)),
  interactive: true,
  writable: false,
});
const started = performance.now();
try {
  // Keep the extension's default 10-second deadline: do not hide slow init by
  // extending it. The game must remain unloaded until an explicit launch.
  await runtime.boot();
  const bootTime = Math.round(performance.now() - started);
  const result = await runtime.submit(
    '(list (procedure? jrpg) (guard (e (else #f)) (procedure? jrpg-run!)) (bitmap-limit) (hash-table-contains? *env* (quote jrpg-expanded-bitmaps?)))');
  assert.match(result.output, /\(#t #f 64 #f\)/);
  assert.equal(runtime.machine.host._graphics?.bitmaps.entries.size ?? 0, 0);
  console.log(`VS Code interactive boot: ${bootTime}ms; lazy launcher defined, game/assets not loaded`);
} finally {
  await runtime.close();
}
