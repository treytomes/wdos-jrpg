import { Machine } from '../../../wdos/src/os/index.js';
import { Bitmaps } from '../../../wdos/src/os/bitmap.js';
// Probe the real game policy at a pre-allocation seam in fresh hosts.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { compiledKernel } from '../../../wdos/tools/cog-transcripts.mjs';
import { APP_CONFIG } from '../../../wdos/tools/app-config.mjs';
import { createRoot } from '../../../wdos/src/fs/root.js';
import { seedRoot } from '../../../wdos/src/fs/seed.js';
import { COG_LIBRARY, createCogKernel } from '../../../wdos/src/cog/kernel.js';
import { SEED_FILES } from '../../../wdos/src/cog/programs.js';

const root = fileURLToPath(new URL('../../', import.meta.url));
const files = {};
function seed(relative = '') {
  for (const entry of readdirSync(join(root, relative), { withFileTypes: true })) {
    const path = join(relative, entry.name);
    if (entry.isDirectory() && entry.name === 'assets') seed(path);
    else if (entry.isDirectory() && relative.startsWith('assets')) seed(path);
    else if (entry.isDirectory() && (entry.name === 'vendor' || path === 'game' || path === 'game/agents')) seed(path);
    else if (/\.(lisp|tmx|tsx|svg|sfx)$/.test(path)) {
      files[`/home/${path}`] = readFileSync(join(root, path), 'utf8');
    }
  }
}
seed();
function projectVfs() {
  const vfs = createRoot();
  const seeded = seedRoot(vfs, [
    ...SEED_FILES,
    ...COG_LIBRARY.map(path => [`/${path}`, readFileSync(new URL(`../../../wdos/${path}`, import.meta.url), 'utf8')]),
    ...Object.entries(files),
  ]);
  assert.equal(seeded.failed, 0);
  return vfs;
}
async function modelLines(lines, compiled, maxBitmapEntries = 256) {
  const ports=[];
  // Test-only budget: reference SVG validation of the larger sheet exceeds
  // its default five-second datum deadline. No runtime/production limit changes.
  const queue = lines.slice();
  let printed = '', drained = false;
  const terminal = {
    canInput:true, column:0, row:0, clear() {},
    print(text) { printed += text; },
    input() {
      if (queue.length) return Promise.resolve(queue.shift());
      drained = true;
      return new Promise(() => {});
    },
  };
  const kernel = compiled ? compiledKernel(false,ports) : createCogKernel({
    init:null,
    config:APP_CONFIG,
    timeBudgetMs:20000,
    readLib:path => readFileSync(new URL(`../../../wdos/${path}`, import.meta.url), 'utf8'),
  });
  const machine = new Machine({terminal, kernel, maxBitmapEntries, vfs:projectVfs()});
  try {
    machine.boot();
    if(compiled) {
      for(const start=Date.now(); !drained && machine.status==='running' && Date.now()-start<60000;) {
        machine.tick(); await new Promise(resolve=>setTimeout(resolve,1));
      }
    } else for (let round = 0; !drained && round < lines.length * 4 + 64 && machine.status === 'running'; round++) {
      machine.tick();
      await Promise.resolve();
      await Promise.resolve();
    }
    assert.ok(drained, printed.slice(-600));
    return printed;
  } finally {
    for(const port of ports) port.terminate();
    machine.host.closeFiles();
  }
}

// Stop at the first preflight inside the real policy, not a copy of it.
// Seed no implicit initializer: the direct path must work on its own.
files['/home/policy-cases.lisp'] = readFileSync(join(root,'tests/bitmap-policy.lisp'),'utf8');
const seam = `(define (display-slot-unused? slot) (write (list 'observed (hash-table-ref *env* 'bitmap-limit) (bitmap-limit))) (newline) (raise 'probed))`;
const stop = expr => `(guard (e ((eq? e 'probed) 'stopped) (else (raise e))) ${expr})`;
const after = `(list 'after (bitmap-limit) (hash-table-ref/default *env* 'jrpg-expanded-bitmaps? 'absent))`;
for (const compiled of [false,true]) for (const cap of [64,256]) {
  for (const expanded of [false,true]) for (const path of ['direct','directory','explicit']) {
    const lines=["(require 'console-ui)",seam];
    if (expanded) lines.push(`(hash-table-set! *env* 'jrpg-expanded-bitmaps? #t)`);
    if (path === 'explicit') lines.push('(load "/home/jrpg.lisp")');
    lines.push(stop(path==='direct' ? '(run-file "/home/jrpg.lisp")' : path==='directory' ? '(run-file "/home")' : '(jrpg-run!)'),after);
    const observations=[`(observed ${expanded?256:64} ${expanded?cap:64})`];
    const restored=[`(after 64 ${expanded?'#t':'absent'})`];
    if (expanded && path==='explicit') {
      lines.push(`(hash-table-delete! *env* 'jrpg-expanded-bitmaps?)`,stop('(jrpg-run!)'),after,
        '(load "/home/policy-cases.lisp")');
      observations.push('(observed 64 64)');restored.push('(after 64 absent)');
    }
    const out=await modelLines(lines,compiled,cap);
    assert.doesNotMatch(out,/error:|break>/,out.slice(-1200));
    assert.deepEqual(out.match(/\(observed [^)]+\)/g),observations,out.slice(-1200));
    assert.deepEqual(out.match(/\(after [^)]+\)/g),restored);
    if (expanded && path==='explicit') assert.match(out,/1171 policy checks passed/);
  }
  console.log(compiled?'compiled':'reference',cap,'7 entry checks and 1171 finite policy checks passed');
}
const plane=(width=1,height=1)=>({width,height,data:new Uint8ClampedArray(width*height*4)});
for (const [cap,request] of [[256,64],[64,256],[256,256]]) {
  const bank=new Bitmaps(cap), ids=Array.from({length:64},()=>bank.add(plane(),request));
  if (request===256 && cap===256) {
    ids.push(bank.add(plane(24,30),request),bank.add(plane(24,30),request));
    assert.equal(bank.entries.size,66);
  } else {
    assert.throws(()=>bank.add(plane(),request),/quota/);
    const last=ids.pop();bank.retain(last);bank.release(last);assert.throws(()=>bank.add(plane(),request),/quota/);bank.drop(last);
    const pending=bank.begin(1,1,request);assert.throws(()=>bank.add(plane(),request),/quota/);bank.finish(pending,false);
    assert.equal(bank.reservedEntries+bank.reservedBytes,0);
  }
  for(const id of ids)bank.release(id);
  assert.equal(bank.bytes+bank.reservedBytes,0);
  const large=[bank.add(plane(2048,2048),request),bank.add(plane(2048,2048),request)];
  assert.equal(bank.bytes,33554432);assert.throws(()=>bank.add(plane(),request),/quota/);
  large.forEach(id=>bank.release(id));assert.equal(bank.bytes,0);
}
console.log('independent 64/65, clamp, retained, reservation, 66-image and byte-cap controls passed');
