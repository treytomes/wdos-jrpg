import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
const images = ['sign','wall','wall-clock','wall-bookshelf','wall-lantern-left','wall-lantern-right','blanket','pendulum','lantern-light'].map(name=>`assets/images/${name}.svg`);
test('sign and raised scenery are editable project files, not Lisp markup',()=>{
  for(const file of ['jrpg.lisp','furnishings.lisp'])
    assert.doesNotMatch(readFileSync(file,'utf8'), /<(?:svg|rect|circle|path|g)\b/i, file);
  for(const path of images) assert.match(readFileSync(path,'utf8'),/<svg\b/,path);
  if(existsSync('v5.app.json')) {
    const {files}=JSON.parse(readFileSync('v5.app.json','utf8'));
    for(const path of images) assert.equal(files.filter(f=>f===path).length,1,path);
  }
});
