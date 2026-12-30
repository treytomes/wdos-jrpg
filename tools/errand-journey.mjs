// Start by Pip after returning the keepsake. Keyboard input only; the standalone
// walk meets the generated patrol, the text encounter uses its existing route.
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
  const right = async (from,to,y)=>{for(let x=from;x<=to;x++)await move('Right',x,y)};
  const left = async (from,to,y)=>{for(let x=from;x>=to;x--)await move('Left',x,y)};
  const down = async (from,to,x)=>{for(let y=from;y<=to;y++)await move('Down',x,y)};
  const up = async (from,to,x)=>{for(let y=from;y>=to;y--)await move('Up',x,y)};
  async function inspectOffer(){
    await settle(); await mark(true);
    key('p');await wait('Paused');await settle();await mark(false);
    key('p');await until(()=>!has('Paused'),'resume at Orin');await settle();await mark(true);
    await down(10,11,3);await right(4,5,11);await wait('Space: touch manager');
  }
  await move('Left',3,4); await down(5,9,3);await inspectOffer();
  await talk('Pip asked me to thank Rowan'); await wait('Quest started: The Long Way Home');
  await talk('Look for Rowan');await journal('Thank Rowan on the village trails.');
  const meetingX = !standalone ? 10 : seed===2026 ? 9 : 7;
  async function meet(name) {
    await down(15,16,14);await left(13,12,16);
    if(!standalone){
      await until(()=>has('?') && !has('Space: touch Rowan'),'outdoor clue before reach',8000);
      key('p');await wait('Paused');await settle();await mark(false);
      key('p');await until(()=>!has('Paused') && has('?'),'outdoor clue restored',8000);
    }
    await left(11,meetingX,16);
    if(standalone && seed===2026)await move('Down',9,17);
    await until(()=>has('Space: touch '+name),'select '+name+' on the moving patrol',45000);
  }
  const find = ()=>until(()=>has('Space: touch Rowan'),'select the moving walker',45000);
  await down(12,14,5);await right(6,10,14);await cross(false,true);
  await meet('Rowan');
  await find();await talk('Pip thinks I walked him');
  await wait('Journal updated: Return to Orin');await mark(false);await find();await talk('Tell Orin we helped each other.');
  await journal('Tell Orin at the inn how Pip helped.');
  if(standalone && seed===2026)await move('Up',9,16);
  await right(meetingX+1,14,16);
  if(await move('Up',14,15)!=='side-door')await move('Up',14,14);
  await cross(true);await left(9,3,14);await up(13,9,3);await inspectOffer();
  await talk("So that's why Pip's been drawing");await wait('Quest complete: The Long Way Home');
  await journal(null);await talk('Welcome to Mosswater Inn!');
  await left(4,3,11);await up(10,9,3);await settle();await mark(false);
  assert.ok(has('Quest: The Long Way Home completed.'));
  if(standalone){
    await down(10,14,3);await right(4,10,14);await cross(false);await meet('Rowan');
    await talk('I still count the turns');
    assert.ok(!has('Quest complete: The Long Way Home'));
  }
  console.log('Orin → Rowan → Orin: two quest entries, repeats, markers and ending passed');
}
