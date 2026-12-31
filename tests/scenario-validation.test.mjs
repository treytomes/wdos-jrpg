import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readPlan} from './host/scenario.mjs';

test('malformed scenario data fails before any input is dispatched', () => {
  const commands = {left:true, up:true, talk:true, pickup:true, cross:true, hidden:true};
  for (const bad of ['(left 3 7 4)', '(up 4 8 3)', '(left 8 4)', '(up 2 1 -1)',
    '(talk "")', '(talk #f)', '(pickup "hint")', '(cross "inn")', '(hidden 1)']) {
    assert.throws(()=>readPlan(`'((talk "first") ${bad})`,commands), /Invalid step/, bad);
  }
});

function steps(name, actions) {
  const file = new URL(`./scenarios/${name}.lisp`, import.meta.url);
  const commands = Object.fromEntries(['up','down','left','right',...actions].map(k=>[k,true]));
  return readPlan(`${readFileSync(file,'utf8')}\n(${name})`, commands);
}

test('the keepsake returns to Pip before the errand starts', () => {
  const plan = steps('pips-keepsake', ['talk','leave-searching','pickup','doorway','enter-inn']);
  const approach = [['up',13,7,10],['left',9,3,7],['up',6,4,3],['right',4,4,4]];
  assert.deepEqual(plan.slice(0,4), approach);
  assert.deepEqual(plan.slice(-5,-1), approach);
  assert.deepEqual(plan.filter(row=>typeof row[1]!=='number'), [
    ['talk','I lost my wooden keepsake'], ['leave-searching'],
    ['pickup','Space: pick up','Inventory: Wooden keepsake'],
    ['doorway'], ['enter-inn'], ['talk','You found it!'],
  ]);
});

test('three strangers introduce themselves before travel; F2 hides names again', () => {
  const plan = steps('introductions', ['stranger','introduce','wait','visit-inn','restart']);
  for (const [i,name] of ['Lark','Bram','Tessa'].entries()) {
    const index = plan.findIndex(([op,who])=>op==='introduce' && who===name);
    assert.deepEqual(plan[index-1], ['stranger',`villager-${i+2}`,name]);
    assert.ok(index < plan.findIndex(([op])=>op==='visit-inn'));
  }
  const reset = plan.findIndex(([op])=>op==='restart');
  assert.deepEqual(plan[reset-1], ['wait','Space: touch Lark']);
  assert.deepEqual(plan.slice(reset+1).filter(([op])=>op==='wait').map(([,line])=>line),
    ['sign','villager-2','villager-3','villager-4'].map(n=>'Space: touch '+n));
});

test('named walks cross the actual bedroom threshold and never bypass a portal', () => {
  const moves = {left:true, right:true, up:true, down:true};
  assert.deepEqual(readPlan('(walk-from bedroom-hall (walk-to bedroom-door))', moves),
    [['up',6,6,3]]);
  assert.deepEqual(readPlan('(walk-from bedside (walk-to bedroom-door) (walk-to bedroom-hall))', moves),
    [['down',5,7,3]]);
  assert.deepEqual(readPlan('(walk-from bedroom-hall (walk-to bedroom-door) (walk-to bedroom-hall))', moves),
    [['up',6,6,3],['down',7,7,3]]);
  for (const [step,reason] of [
    ['(walk-to inn-steps)', /cross scenes/],
    ['(walk-to beside-pip)', /diagonal walk/],
    ['(walk-to bedroom-hall)', /duplicate waypoint/],
    ["(walk-to '(inn 20 7))", /invalid landmark/],
    ['(walk-to missing-door)', /missing-door/],
    ['bedroom-door', /expected walk-to/],
    ['', /missing destination/],
  ]) assert.throws(()=>readPlan(`(walk-from bedroom-hall ${step})`, moves),reason);
});
