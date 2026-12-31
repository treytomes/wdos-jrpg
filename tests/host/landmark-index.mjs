// Parse once per map snapshot, not once per action. Read the same TMX and TSX
// with the game's own WDOS loader; no native XML parser or generated Lisp code.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {typeLines} from '../../../wdos/tools/cog-transcripts.mjs';
import {COG_LIBRARY} from '../../../wdos/src/cog/kernel.js';
import {createRoot} from '../../../wdos/src/fs/root.js';
import {seedRoot} from '../../../wdos/src/fs/seed.js';
import {list, MString, sym} from '../../../wdos/src/cog/values.js';

const read = path => readFileSync(new URL('../../'+path,import.meta.url),'utf8');
const inputs = JSON.parse(read('v5.app.json')).files.filter(p=>/\.(lisp|tmx|tsx)$/.test(p));
export async function loadLocations(readInput = read) {
  const vfs = createRoot();
  const seeded = seedRoot(vfs, [
    ...COG_LIBRARY.map(path=>['/'+path,read('../wdos/'+path)]),
    ...inputs.map(path=>['/home/'+path,readInput(path)]),
    ['/home/landmark-index.lisp', read('tests/fixtures/landmark-index.lisp')],
  ]);
  assert.equal(seeded.failed,0);
  const output = await typeLines(['(run-file "/home/landmark-index.lisp")'],{compiled:false,vfs});
  const match = output.match(/LANDMARKS:(\[.*\]):END-LANDMARKS/);
  assert.ok(match && !output.includes('error:'),output.slice(-500));
  const locations = JSON.parse(match[1]);
  assert.equal(locations.length,2);
  return locations;
}

// Recreate values for every interpreter. Never expose the snapshot for mutation.
export function bindLocations(vm, locations) {
  vm.defineGlobal(sym('scenario-locations'),list(['inn','mosswater'].map((scene,i)=>
    list([sym(scene),...locations[i].map(([name,x,y])=>{
      assert.ok(typeof name==='string' && Number.isSafeInteger(x) && Number.isSafeInteger(y));
      return list([new MString(name),BigInt(x),BigInt(y)]);
    })]))));
}
