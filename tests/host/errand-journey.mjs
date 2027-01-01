// Start by Pip after returning the keepsake. Keyboard input only; the standalone
// walk meets the generated patrol, the text encounter uses its existing route.
import {runPlan, walking} from './scenario.mjs';
import assert from 'node:assert/strict';
export async function errandJourney({move, key, until, text, settle, mark, cross, standalone, seed = 2026}) {
  const has = s => text().includes(s);
  const wait = s => until(()=>has(s),s,12000);
  async function talk(line) {
    key(' '); await wait(line); await settle();
    await mark(false);
    key('Escape'); await until(()=>!has(line),'close '+line,8000);
  }
  async function journal(objective) {
    key('q'); await wait('Quest Journal'); await settle();
    const view = text();
    const heading = 'The Long Way Home - '+(objective?'Active':'Completed.');
    assert.ok(view.includes(heading) && view.indexOf(heading)<view.indexOf("Pip's keepsake - Completed."),view);
    if(objective)assert.ok(view.slice(view.indexOf(heading)).includes(objective));
    else assert.ok(!view.includes(' - Active'));
    key('Escape'); await until(()=>!has('Quest Journal'),'journal closed',8000);
  }
  async function inspectOffer(){
    await settle(); await mark(true);
    key('p');await wait('Paused');await settle();await mark(false);
    key('p');await until(()=>!has('Paused'),'resume at Orin');await settle();await mark(true);
  }
  const commands = {
    ...walking(move), wait, talk, journal, cross, settle,
    'check-offer': inspectOffer,
    'check-text-clue': async () => {
      await until(()=>has('?') && !has('Space: touch Rowan'),'outdoor clue before reach',8000);
      key('p');await wait('Paused');await settle();await mark(false);
      key('p');await until(()=>!has('Paused') && has('?'),'outdoor clue restored',8000);
    },
    find: name => until(()=>has('Space: touch '+name),'select '+name+' on the moving patrol',45000),
    hidden: () => mark(false),
    shown: line => assert.ok(has(line),line),
    absent: line => assert.ok(!has(line),line),
  };
  assert.ok(seed===2026 || seed===2027);
  await runPlan('the-long-way-home', `(long-way-home ${standalone?'#t':'#f'} ${seed})`, commands);
  console.log('Orin → Rowan → Orin: two quest entries, repeats, markers and ending passed');
}
