// Explicit opt-in only. No generated files, runtime pin change or CI dependency.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {registerHooks} from 'node:module';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const root = process.env.WDOS_COMPILER_ROOT;
if (!root) throw Error('Set WDOS_COMPILER_ROOT to the approved host compiler checkout');
const git = (...args) => execFileSync('git',['-C',root,...args],{encoding:'utf8'}).trim();
assert.equal(git('rev-parse','HEAD'),'8e711b52593ef5f6bc19a79c2cdad6dc010c9e63');
assert.equal(git('status','--porcelain','--untracked-files=no'),'');
const {compileHost} = await import(pathToFileURL(resolve(root,'tools/host-compile.mjs')));
const source = readFileSync(new URL('../fixtures/peak-slots.lisp',import.meta.url),'utf8');
const code = compileHost(source, {exports:{'peak-slots':'peakSlots'}, hostArity:{'peak-slots':4}});
// The emitted module imports its compiler's matching runtime by relative URL.
const url = pathToFileURL(resolve(root,'src/host/jrpg-virtual-probe.js')).href;
const hooks = registerHooks({
  resolve(spec,ctx,next) {return spec===url ? {url,shortCircuit:true} : next(spec,ctx);},
  load(u,ctx,next) {return u===url ? {format:'module',source:code,shortCircuit:true} : next(u,ctx);},
});
try {
  const {peakSlots} = await import(url);
  let checks=0;
  for(const previous of [0,56,57,64,66]) for(const live of [0,55,56,63,64,65,66])
    for(const retained of [0,1,2]) for(const reserved of [0,1,2]) {
      assert.equal(peakSlots(...[previous,live,retained,reserved].map(BigInt)),
        BigInt(Math.max(previous,live+retained+reserved)));
      checks++;
    }
  console.log(`Generated host policy matched ${checks} independent slot calculations`);
} finally { hooks.deregister(); }
