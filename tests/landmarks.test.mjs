import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const asset = name => readFileSync(new URL('../assets/'+name, import.meta.url),'utf8');

test('the two authored maps carry the named standing cells',()=>{
  const tileset = asset('tilesets/terrain.tsx');
  for (const [scene,count,name,x,y,kind] of [
    ['inn',11,'bedroom-door',3,6,'interior-door'], ['mosswater',4,'inn-steps',14,14,'doorstep']]) {
    const xml=asset(`maps/${scene}.tmx`);
    assert.equal(xml.match(/class="landmark"/g)?.length ?? 0,count,scene);
    const row=xml.split('\n').find(line=>line.includes(`name="${name}"`));
    assert.ok(row?.includes(`x="${x*64}"`) && row.includes(`y="${y*64}"`),name);
    const width=Number(xml.match(/<map [^>]*?\bwidth="(\d+)"/)[1]);
    const gid=Number(xml.match(/<data encoding="csv">([^<]+)</)[1].split(',')[width*y+x]);
    assert.ok(tileset.includes(`id="${(gid & 0x0fffffff)-1}" class="${kind}"`),kind);
  }
});

test('relocating a TMX standing cell changes the plan without Lisp edits', async () => {
  const {loadLocations} = await import('./host/landmark-index.mjs');
  const {readPlan} = await import('./host/scenario.mjs');
  const read = path => readFileSync(new URL('../'+path,import.meta.url),'utf8');
  const expression = '(walk-from pond-turn (walk-to pond-bank))';
  const commands = {down:true};
  const moveBank = edit => loadLocations(path => path==='assets/maps/mosswater.tmx'
    ? read(path).replace(/<object [^>]*name="pond-bank"[^>]*\/>/,edit) : read(path));
  const moved = await moveBank(tag=>tag.replace('y="1216"','y="1152"'));
  assert.deepEqual(readPlan(expression,commands,moved),[['down',17,18,8]]);
  assert.deepEqual(readPlan(expression,commands),[['down',17,19,8]]);
  const missing = await moveBank('');
  assert.throws(()=>readPlan(expression,commands,missing),/missing landmark/);
  await assert.rejects(moveBank(tag=>tag.replace('pond-bank','not a name')),/invalid landmark name/);
});
