// #24 Cast study 01: render actual roster recipes in a clean compiled VM.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {typeLines} from '../../../wdos/tools/cog-transcripts.mjs';
import {createRoot} from '../../../wdos/src/fs/root.js';
import {seedRoot} from '../../../wdos/src/fs/seed.js';
import {COG_LIBRARY} from '../../../wdos/src/cog/kernel.js';
import {SEED_FILES} from '../../../wdos/src/cog/programs.js';
import {decodePng} from '../../../wdos/src/os/png.js';

const expected = {
  'villager-1': '25b4fe7a09498f3ee7ebdcde06753aed4400f98c53beb5bd96b2dae0387a052d',
  'villager-2': '44ac40d2a345a84a0c81ad0ac77df0877752d0653901705415cf501f5d1c80bb',
  'villager-3': 'e68a26c1dfe82ebdd0b44f9b4df6f3c473ec03d0c6ac0f3ec968f5cde49950bd',
  'villager-4': '9df924fbe00101f0b75c60cbb810460e4c64c18ee01a616d21f55cb17466cde4',
  'guest': 'b98f4c6123b2eaa5db5e2850e6a45771ba46a94e59f49e0e3c4603fa258b53ea',
  'child': 'c0518e81bffa5e4f45592c3b5f0bcb536ebbc3e0225485e7fb74ecd3e76422c6',
  'cleaner': '9c6c1b2e9265b5044914f8c8d2879394aae25272044850243a88aa0940cbd466',
  'manager': '217733e8c121d0f1c9f8696e963b49c7de05ec4c2148ca96621feb7ad855723e',
 };
const source = JSON.parse(readFileSync(new URL('../../v5.app.json',import.meta.url))).files;
assert.equal(source.filter(p=>p.startsWith('game/agents/')).length,8);
const probe=`(require 'svg) (require 'display) (require 'raster)
(load "villagers.lisp")
(define (render-cast binding)
  (let* ((recipe (%jrpg-appearance (%jrpg-person binding)))
         (img (svg->image (villager-document recipe 'south 0) 64 96)))
    (save-image img (string-append "/home/" (symbol->string binding) ".png"))
    (release-image! img)))
(for-each render-cast '(${Object.keys(expected).join(' ')}))
(display "cast rendered")`;
const vfs=createRoot();
const seeded=seedRoot(vfs,[...SEED_FILES,
  ...COG_LIBRARY.map(path=>['/'+path,readFileSync(new URL('../../../wdos/'+path,import.meta.url),'utf8')]),
  ...source.map(path=>['/home/'+path,readFileSync(new URL('../../'+path,import.meta.url),'utf8')]),
  ['/home/cast-test.lisp',probe]]);
assert.equal(seeded.failed,0);
const out=await typeLines(['(run-file "/home/cast-test.lisp")'],{compiled:true,boot:true,vfs});
assert.match(out,/cast rendered/);assert.doesNotMatch(out,/error:|break>/i);
assert.equal(new Set(Object.values(expected)).size,8);
for(const [binding,digest] of Object.entries(expected)){
  const fd=vfs.open(`/home/${binding}.png`,1);assert.ok(fd>=0,binding);
  const data=new Uint8Array(65536);let used=0;
  try {while(used<data.length){const n=vfs.read(fd,data.subarray(used));assert.ok(n>=0);if(!n)break;used+=n;}}
  finally {vfs.close(fd);}
  const image=await decodePng(data.slice(0,used));
  assert.deepEqual([image.width,image.height],[64,96]);
  assert.equal(createHash('sha256').update(image.data).digest('hex'),digest,binding);
}
console.log('Cast 01: 8/8 idle images match, 49152 RGBA pixels');
