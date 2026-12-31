import {errandJourney} from './errand-journey.mjs';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { decodeAppBundle } from '../../../wdos/src/app/bundle.js';
import { createApplication } from '../../../wdos/src/app/machine.js';
import { COG_LIBRARY } from '../../../wdos/src/cog/kernel.js';
import { COG_IMAGES, imagePath } from '../../../wdos/src/cog/images.js';
import { DisplayManager } from '../../../wdos/src/display/manager.js';
import { TextDisplay } from '../../../wdos/src/display/text.js';
import { SolidColorDisplay } from '../../../wdos/src/display/solid-color.js';
import { PixelDisplay } from '../../../wdos/src/display/pixel.js';
import { SpriteDisplay } from '../../../wdos/src/display/sprite.js';
import { TileDisplay } from '../../../wdos/src/display/tile.js';
import { ATLAS, pageOf, makeKeyboard, makeCanvas } from '../../../wdos/tools/paces-fixtures.mjs';
import { spawnNodeWorker } from '../../../wdos/tools/repl-worker-node.mjs';
function data(path, code) {
  const bytes = Buffer.from(code);
  return { path, size: bytes.length, base64: bytes.toString('base64'),
    sha256: createHash('sha256').update(bytes).digest('hex') };
}
/** @param {import('../../../wdos/src/app/bundle.js').DecodedApp} bundle */
function host(bundle) {
  const keyboard = makeKeyboard(), manager = new DisplayManager(), page = pageOf(640, 480);
  manager.registerType(1, options => new SolidColorDisplay(options));
  manager.registerType(2, options => new TextDisplay({ ...options, atlas: ATLAS, window: keyboard.window }));
  manager.registerType(3, options => new PixelDisplay(options));
  manager.registerType(5, options => new SpriteDisplay({...options,createCanvas:makeCanvas}));
  manager.registerType(4, options => new TileDisplay({...options,createCanvas:makeCanvas}));
  manager.reset({3:2,7:1}); manager.layout(page);
  const text = /** @type {TextDisplay} */ (manager.display(3));
  /** @type {string[]} */ const states = [];
  /** @type {string[]} */ const faults = [];
  /** @type {any[]} */ const posts = [];
  const application = createApplication({ app: bundle, text, page,
    runtime: new Uint8Array(readFileSync(new URL('../../../wdos/assets/wasm/wdos-runtime.wasm', import.meta.url))),
    compiler: new Uint8Array(readFileSync(new URL('../../../wdos/assets/wasm/wdos-compiler.wasm', import.meta.url))),
    library: [...COG_LIBRARY.map(path => /** @type {const} */ (['/'+path,readFileSync(new URL('../../../wdos/'+path,import.meta.url),'utf8')])),
      ...COG_IMAGES.map(path => /** @type {const} */ ([imagePath(path),readFileSync(new URL('../../../wdos/'+path,import.meta.url),'utf8')]))],
    onFault: message => faults.push(message),
    spawn: () => {
      const port = spawnNodeWorker();
      return { post: message => port.post(message), terminate: () => port.terminate(),
        listen: handler => port.listen(message => {

          if (message.type === 'repl-state') states.push(message.state);
          handler(message);
        }) };
    } });
  const rows = () => {
    let output = '';
    for(let y=0;y<text.rows;y++) {
      let row='';for(let x=0;x<text.cols;x++)row+=text.cell(x,y);
      output+=row.trimEnd()+'\n';
    }
    return output;
  };
  return { application, keyboard, manager, page, text, faults, rows };
}
import assert from 'node:assert/strict';
import { SYSCALL } from '../../../wdos/src/os/index.js';
import {encodePng} from '../../../wdos/src/os/png.js';
import {OPEN} from '../../../wdos/src/fs/status.js';
const manifest=JSON.parse(readFileSync('v5.app.json','utf8'));
const source = manifest.files.map(f => data(f,readFileSync(f)));
const hash = b => createHash('sha256').update(b).digest('hex');
assert.equal(hash(readFileSync('assets/images/offer.svg')),'8e454c124ac5caa6f827b9c4b69f437748f796f67fc717d28f36164c7efba795');
assert.equal(hash(readFileSync('assets/images/clue.svg')),'83e0d0e6faaab50d10db591ff4c3d937e9c8e2faca180702d653e4e7145ceeaa');
const entry = readFileSync(manifest.entry,'utf8');
const icon = b => b?.width===24 && b?.height===30;
function blockedStep(row,fromX,fromY,face,x,y) {
  const match=row.match(/Blocked by villager-\d+ at ([\d,]+)\s*$/);
  return !!match && row.startsWith(`Pos: ${fromX},${fromY} `) && row.includes(`Face:${face} `) &&
    (match[1]===`${x},${y}` || (!row.endsWith(' ') && `${x},${y}`.startsWith(match[1])));
}
const example='Pos: 14,16 | Camera: 608,810 | Face:U | Sound n/a | Blocked by villager-1 at 14,15';
assert.ok(blockedStep(example.slice(0,80),14,16,'U',14,15));
assert.ok(blockedStep(example,14,16,'U',14,15));
assert.ok(!blockedStep(example,14,16,'U',14,14));
assert.ok(!blockedStep(example.slice(0,80),14,14,'D',14,15));
assert.ok(!blockedStep(example.replace('villager-1','wall'),14,16,'U',14,15));
export async function scenario(mode, seed = 2026) {
  assert.ok(seed===2026 || seed===2027);
  // Fault fixtures use the same real entry and report the restored limit
  // only after game-owned graphics have unwound, before host shutdown.
  const outdoor = mode.startsWith('rowan-');
  const errand = mode==='errand';
  const introductions = mode==='introductions';
  const real = mode==='journey'||errand||introductions;
  const pre = (mode==='reserve'||mode==='rowan-text') ? "(require 'console-ui) (set-display-mode! 4 'sprite) (set-display-mode! 4 'off)" : '';
  const instrumented = `${pre}
    (define result (guard (e (else 'refused)) ${entry} 'returned))
    (write (list result (bitmap-limit))) (newline)`;
  // Separate #17 scenario fixes only the seed, never the route, timing or quest state.
  // Fault probes only: start at the outdoor delivery visit. The real journey
  // above and the standard entry never use this synthetic quest state.
  // Controlled geometry only: leave identities, input, dialogue and reset intact.
  const files=introductions ? source.map(f=>{
    if(f.path!=='villagers.lisp')return f;
    return data(f.path,readFileSync(f.path,'utf8')+`
(define original-patrols %jrpg-make-villagers)
(define (%jrpg-make-villagers seed)
  (let ((people (original-patrols seed)) (row 15))
    (for-each (lambda (npc)
      (vector-set! npc 16 (vector (list 10 row)))
      (%jrpg-npc-reset! npc) (set! row (+ row 1))) people)
    people))`);
  }) : outdoor ? source.map(f=>{
    if(f.path===manifest.entry)return data(f.path,instrumented);
    if(f.path!=='jrpg.lisp')return f;
    const raw=readFileSync(f.path,'utf8'), initial="(vector 'not-started #f 'locked)";
    assert.equal(raw.split(initial).length,2);
    return data(f.path,raw.replace(initial,"(vector 'completed #t 'delivering)")
      .replace('(or (jrpg-villager-seed) (get-internal-real-time))','2026'));
  }) : errand ? source.map(f=>{
    if(f.path!=='jrpg.lisp')return f;
    const raw=readFileSync(f.path,'utf8'), expr='(or (jrpg-villager-seed) (get-internal-real-time))';
    assert.equal(raw.split(expr).length,2);return data(f.path,raw.replace(expr,String(seed)));
  }) : real ? source : source.map(f=>f.path===manifest.entry?data(f.path,instrumented):f);
  const p=host(await decodeAppBundle({...manifest,files}));
  const machine=p.application.machine, h=machine.host, g=h._graphics, bank=g.bitmaps;
  const layer=i=>p.manager.display(i), key=k=>{p.keyboard.key(k);p.keyboard.release(k)};
  const text=()=>layer(0) instanceof TextDisplay ? Array.from({length:layer(0).rows},(_,y)=>Array.from({length:layer(0).cols},(_,x)=>layer(0).cell(x,y)).join('')).join('\n'):'';
  const icons=()=>layer(1).sprites?.filter(s=>icon(s.image))??[];
  const slots=()=>bank.entries.size+bank.retained.size+bank.reservedEntries;
  let phase='outdoor',next=null,beforeExit,frames=0,loading=0,leaks=0,ink=0,accepted=0,injected=0,attached=0,origin=0,refused=null;
  let polls=0, watching=false;
  const actorStages=[], paints=[], paths=new Set();
  const png=h.bitmapFiles, begin=png.begin.bind(png);
  let saves=0, pngBytes=0, writeRefusals=0, queuePoll=0, afterCancel=0;
  const encode=png.codec.encode.bind(png.codec);
  png.codec.encode=async image=>{const bytes=await encode(image);pngBytes+=bytes.byteLength;return bytes};
  png.begin=(op,target,path,...args)=>{
    if (op===208) {
      saves++; paths.add(path);
      if(mode==='cancel'){writeRefusals++;throw Error('optional PNG save refused')}
    }
    if (op===207 && phase==='delivery' && path.includes('v1-clue-')) clueReads++;
    if (watching && op===207 && path.includes('v1-villager-')) actorStages.push({path,polls});
    return begin(op,target,path,...args);
  };
  const balances=[],peaks={outdoor:0,inn:0},bytes={outdoor:0,inn:0};
  function note(){peaks[phase]=Math.max(peaks[phase],slots());bytes[phase]=Math.max(bytes[phase],bank.bytes+bank.reservedBytes)}
  for(const prop of ['reservedEntries','reservedBytes']){
    let value=bank[prop];Object.defineProperty(bank,prop,{configurable:true,get(){return value},set(v){value=v;note()}});
  }
  const room=bank.room.bind(bank),commit=bank.commit.bind(bank),release=bank.release.bind(bank);
  bank.room=(w,height,limit)=>{
    if(next){balances.push([bank.entries.size,bank.retained.size,bank.reservedEntries]);phase=next;next=null}
    if(mode==='rowan-allocation' && w===24 && height===30){injected++;throw Error('outdoor clue refused')}
    if(mode==='allocation' && w===24 && height===30 && attached===1){injected++;throw Error('second icon refused')}
    return room(w,height,limit);
  };
  bank.commit=(...args)=>{
    const id=commit(...args);accepted++;note();
    if(mode==='backlog' && phase==='inn'){
      if(injected)afterCancel++;
      if(!injected && slots()===10){
        for(let i=0;i<40;i++)key('q');
        queuePoll=polls; injected++; key('Escape');
      }
    }
    return id;
  };
  bank.release=id=>{
    if(mode==='wrong' && bank.entries.get(id)?.width===1){injected++;throw Error('wrong-size cleanup refused')}
    if((mode==='release'||mode==='rowan-release') && icon(bank.entries.get(id)) && (refused===null||refused===id)){
      refused=id;injected++;throw Error('persistent icon release refusal');
    }
    return release(id);
  };
  const prepare=g.sprites.prepare.bind(g.sprites);
  g.sprites.prepare=(target,op,buf,display)=>{
    if(op===312 && display===layer(1)){
      const s=g.sprites.entries.get(new DataView(buf.buffer,buf.byteOffset,buf.byteLength).getUint32(0,true))?.sprite;
      if(icon(s?.image)){
        if(s.visible)origin++;
        if(mode==='rowan-attachment'){injected++;throw Error('outdoor attachment refused')}
        if(mode==='rowan-cancel'){injected++;key('Escape')}
        if(mode==='attachment' && attached===1){injected++;throw Error('second attachment refused')}
        attached++;
        if(mode==='last' && attached===2){injected++;key('Escape')}
        if(mode==='cancel' && attached===1){injected++;key('Escape')}
      }
    }
    return prepare(target,op,buf,display);
  };
  const call=h.syscall.bind(h);
  let motion=null, rowanImage=null;
  const track = new Set();let distant=0;
  let clueReads=0;
  function audit(){
    if(motion) motion.push(icons().map(s=>[s.x,s.y,s.visible]));
    p.text.render({fillRect(){ink++},drawImage(){ink++}},p.page);
    if(p.text.cursorVisible)ink++;
    if(text().includes('Loading JRPG scene')){if(watching)paints.push(actorStages.length);loading++;if(icons().some(s=>s.visible))leaks++}
    if(phase==='delivery' && icons()[0]?.visible){
      const npc=layer(2).sprites[3], mark=icons()[0];
      assert.ok(npc.visible && Math.abs(mark.x-npc.x)<=0.501 && Math.abs(mark.y-npc.y+68)<=3.501,
        `moving clue anchor ${mark.x},${mark.y} vs ${npc.x},${npc.y}`);
      track.add(`${npc.x}:${npc.y}`);
      const player=layer(2).sprites[1];
      if(Math.abs(player.x-npc.x)+Math.abs(player.y-npc.y)>100)distant++;
    }
    frames++;
  }
  h.syscall=(n,...args)=>{
    if(n===SYSCALL.control && args[1]===30)polls++;
    if(n===SYSCALL.exit) beforeExit=[g.displays.entries.size,g.sprites.entries.size,g.tiles.entries.size,slots(),bank.bytes+bank.reservedBytes,bank.retained.size,bank.reservedEntries,bank.references.size];
    const result=call(n,...args);
    if(n===SYSCALL.wait_frame && result===0) audit();
    return result;
  };
  async function until(pred,label,ms=120000){
    for(const t=Date.now();Date.now()-t<ms;){p.application.tick();await new Promise(r=>setTimeout(r,3));if(pred())return;if(machine.status!=='running')break}
    throw Error(`${mode}: ${label} ${p.rows().trim()} ${p.faults} ${text().trim().slice(-420)}`);
  }
  const settle=async()=>{const start=frames;await until(()=>frames>=start+3,'settle',8000)};
  async function move(k,x,y){
    const target=`Pos: ${x},${y} `;
    // At 80 columns '... at 14,15' may stop at '... at 14,'. Check the
    // exact origin, direction and visible target prefix of this single step.
    const [dx,dy]={Up:[0,-1],Down:[0,1],Left:[-1,0],Right:[1,0]}[k];
    const blocked=()=>blockedStep(text().split('\n').at(-1),x-dx,y-dy,k[0],x,y);
    for(let attempt=0;attempt<12;attempt++) {
      key('Arrow'+k);
      await until(()=>text().includes(target)||blocked(),`${x},${y}`,8000);
      if(text().includes(target))return;
      await until(()=>!blocked(),'patrol feedback clears',2500);
      // A resident may keep the junction reserved. Follow the actual grass
      // path to the doorway instead of waiting in the resident's way.
      if(k==='Up' && x===14 && y===15 && attempt===2){
        assert.ok(text().includes('Pos: 14,16 '));
        await move('Left',13,16);await move('Up',13,15);await move('Up',13,14);
        await move('Right',14,14);return 'side-door';
      }
    }
    assert.fail(`patrol still obstructs ${x},${y}`);
  }
  async function approach(){await move('Down',9,16);for(let x=10;x<=14;x++)await move('Right',x,16);if(await move('Up',14,15)!=='side-door')await move('Up',14,14);assert.ok(text().includes('Pos: 14,14 '))}
  function enter(){next='inn';key('ArrowUp')}
  const arrived=()=>text().includes('Inn | Pos: 10,14') && icons().length===2;
  try {
    if(introductions){
      const show=label=>until(()=>text().includes(label),label,9000);
      await until(()=>text().includes('Pos: 9,15') && text().includes('Space: touch sign'),'sign wins tie',190000);
      const people=[['Lark','pond keeper','Yesterday it was a fence post.'],
        ['Bram','sign painter',"The inn's east."],['Tessa','courier','I take the long way home.']];
      for(const [i,[name,job,line]] of people.entries()){
        await move('Down',9,16+i);await show(`Space: touch villager-${i+2}`);
        assert.ok(!text().includes(name));key('ArrowRight');await show(`Blocked by villager-${i+2}`);
        await show(`Space: touch villager-${i+2}`);assert.ok(!text().includes(name));
        key(' ');await show(`${name}, ${job}`);await show(line);key('Escape');await show('Space: touch '+name);
      }
      for(let y=17;y>=16;y--)await move('Up',9,y);
      await show('Space: touch Lark');await move('Down',9,17);await move('Down',9,18);
      // Reach the door via row 16, avoiding the tree at (14,18).
      await move('Down',9,19);for(let x=10;x<=11;x++)await move('Right',x,19);
      for(let y=18;y>=16;y--)await move('Up',11,y);
      for(let x=12;x<=14;x++)await move('Right',x,16);
      for(let y=15;y>=14;y--)await move('Up',14,y);
      enter();await until(arrived,'inn after introductions');next='outdoor';key('ArrowDown');
      await until(()=>text().includes('Pos: 14,14 '),'return after introductions');
      await move('Down',14,15);await move('Down',14,16);
      for(let x=13;x>=11;x--)await move('Left',x,16);
      await show('Space: touch Lark');key('F2');await show('Space: touch sign');
      for(let y=16;y<=18;y++){await move('Down',9,y);await show(`Space: touch villager-${y-14}`);}
      key('Escape');console.log('All three introductions, sign tie, collision, travel and F2 passed');
    }else if(mode==='rowan-text'){
      const clue=()=>{
        const plane=layer(0);if(!(plane instanceof TextDisplay))return false;
        const lines=text().split('\n');
        return lines.some((row,y)=>{
          const x=row.indexOf('?');if(x<0)return false;
          const {fg,bg}=plane.getCellColor(x,y);
          return fg?.r===0 && fg.g===255 && fg.b===255 && fg.a===255 &&
            bg?.r===20 && bg.g===28 && bg.b===40 && bg.a===255;
        });
      };
      await until(()=>text().includes('Pos: 9,15') && clue(),'cyan outdoor text',190000);
      assert.deepEqual([0,1,2,3,4].map(i=>layer(i).mode),[2,5,4,2,0]);
      assert.ok(!text().includes('Space: touch Rowan'));assert.equal(slots(),56);
      key('p');await settle();assert.ok(!clue());key('p');await until(clue,'text restored',35000);
      key('F2');await until(()=>!clue()&&!text().includes('Thank Rowan'),'text reset');
      await settle();assert.ok(!clue());assert.equal(slots(),56);key('Escape');
    }else if(outdoor){
      if(mode==='rowan-reset'||mode==='rowan-release'){
        const visible=()=>icons().length===1 && icons()[0].visible;
        await until(()=>text().includes('Pos: 9,15') && visible(),'visible outdoor clue',190000);
        assert.equal(slots(),57);assert.equal(attached,1);
        assert.equal(bytes.outdoor,9718592);
        for(const [open,close] of [['p','p'],['q','Escape'],['F10','Escape']]){
          key(open);await settle();assert.ok(!visible(),open);
          key(close);await until(visible,'clue restored after '+open,35000);
        }
        assert.ok(visible());key('F2');
        if(mode==='rowan-reset'){
          await until(()=>icons().length===0 && slots()===56 && text().includes('Pos: 9,15'),'same-scene reset');
          await settle();assert.equal(icons().length,0);assert.equal(slots(),56);
          key('q');await until(()=>text().includes('No quests yet.'),'locked after visible F2');
          key('Escape');await until(()=>!text().includes('Quest Journal'),'dismiss');key('Escape');
        }
      }
    }else if(mode==='reserve'){
      await until(()=>text().includes('Preparing demo'),'reserved startup');
      assert.equal(layer(4).mode,0); assert.ok(p.manager._slots[4].reserve.has(5));
      await until(()=>text().includes('Pos: 9,15'),'text fallback',190000);
      assert.deepEqual([0,1,2,3,4].map(i=>layer(i).mode),[2,5,4,2,0]);key('Escape');
    }else{
      await until(()=>text().includes('Pos: 9,15'),'village',190000);
      assert.deepEqual([0,1,2,3,4].map(i=>layer(i).mode),[2,5,5,2,4],'standalone HUD/indicators/actors/console/terrain');
      await approach();
      enter();
      if(mode==='wrong'){
        await until(arrived,'wrong-size setup');await settle();
        const path=[...paths].find(path=>path.includes('villager-'));
        const bad=encodePng({width:1,height:1,data:new Uint8ClampedArray(4)});
        const fd=await p.application.files.open(path,OPEN.write|OPEN.truncate);assert.ok(fd>=0);
        assert.equal(await p.application.files.write(fd,bad),bad.length);await p.application.files.close(fd);
        next='outdoor';key('ArrowDown');
      }
      if(real||mode==='release'){
        await until(arrived,'inn');await settle();assert.equal(slots(),66);assert.equal(layer(2).sortByY,true);
        if(errand){
          const clueHash=hash(icons()[1].image.data);
          async function cross(inn,delivery=false){
            if(inn){enter();await until(arrived,'enter inn');}
            else {
              if(delivery){peaks.delivery=0;bytes.delivery=0;}
              next=delivery?'delivery':'outdoor';key('ArrowDown');
              await until(()=>text().includes('Pos: 14,14 ') && icons().length===(delivery?1:0),'leave inn');
            }
            await settle();assert.equal(slots(),inn?66:delivery?57:56);
            if(delivery){
              rowanImage=icons()[0].image;
              assert.equal(hash(rowanImage.data),clueHash);assert.equal(clueReads,1);
              assert.equal(bytes.delivery,9718592);
            }
          }
          async function pip(line){
            for(let y=13;y>=7;y--)await move('Up',10,y);
            for(let x=9;x>=3;x--)await move('Left',x,7);
            for(let y=6;y>=4;y--)await move('Up',3,y);
            await move('Right',4,4);key(' ');await until(()=>text().includes(line),line,8000);
            key('Escape');await until(()=>!text().includes(line),'close Pip',8000);
          }
          await pip('I lost my wooden keepsake');await move('Left',3,4);
          for(let y=5;y<=7;y++)await move('Down',3,y);
          for(let x=4;x<=10;x++)await move('Right',x,7);
          for(let y=8;y<=14;y++)await move('Down',10,y);
          peaks.searching=0;bytes.searching=0;next='searching';key('ArrowDown');
          await until(()=>text().includes('Pos: 14,14 '),'search');await settle();assert.equal(slots(),57);
          await move('Down',14,15);await move('Down',14,16);
          for(let x=13;x>=8;x--)await move('Left',x,16);
          for(let y=17;y<=19;y++)await move('Down',8,y);
          await until(()=>text().includes('Space: pick up'),'pickup');key(' ');
          await until(()=>text().includes('Inventory: Wooden keepsake'),'carrying');
          for(let y=18;y>=16;y--)await move('Up',8,y);
          for(let x=9;x<=14;x++)await move('Right',x,16);
          if(await move('Up',14,15)!=='side-door')await move('Up',14,14);
          await cross(true);await pip('You found it!');
          await errandJourney({standalone:true,seed,move,key,until,settle,text,cross,mark:async visible=>{
            if(phase==='delivery'){
              assert.equal(icons().length,1);assert.equal(icons()[0].image,rowanImage);
              assert.equal(slots(),57);
            }
            const active=icons().filter(s=>s.visible);assert.equal(active.length,visible?1:0,text());
            if(visible){assert.equal(active[0].x,352);assert.ok(Math.abs(active[0].y-138)<=3);}
          }});
          assert.deepEqual(peaks,{outdoor:56,inn:66,searching:57,delivery:57});assert.equal(paths.size,107);
          assert.equal(saves,107);assert.equal(pngBytes,2669448);
          console.log('Rowan frames before reach',distant,'distinct projected positions',track.size);
          assert.ok(distant>0 && track.size>1);
          next='outdoor';key('F2');await until(()=>text().includes('Pos: 9,15 '),'reset after errand');
          key('q');await until(()=>text().includes('No quests yet.'),'reset both quests');
          key('Escape');await until(()=>!text().includes('Quest Journal'),'close reset panel');
          assert.ok(!text().includes('Rowan') && !text().includes('Long Way Home'));
          await move('Down',9,16);
          if(seed===2026)await move('Down',9,17);
          else {await move('Left',8,16);await move('Left',7,16);}
          await until(()=>text().includes('Space: touch villager-1'),'ordinary identity restored',45000);
          key(' ');await until(()=>text().includes('Good day! I walk these trails'),'original dialogue',8000);
          assert.ok(!text().includes('Rowan'));key('Escape');await until(()=>!text().includes('Good day!'),'dismiss');
          console.log('seed',seed,'remembered ending and F2 identity passed');
        }else if(real){
          const digest=createHash('sha256');
          for(const s of icons()){const a=s.image.data;for(let i=0;i<a.length;i+=4)digest.update(`(${a[i]} ${a[i+1]} ${a[i+2]} ${a[i+3]})\n`)}
          assert.equal(digest.digest('hex'),'1926e99b94a5a9c7472f50e2eb77fc04f2ed99b8e5e79b224430aa1d864429f5');
          assert.ok(icons().every(s=>!s.visible),'clipped at entrance');
          const beforeReturn = h.bitmapFiles.decodes;
          next='outdoor';key('ArrowDown');await until(()=>text().includes('Pos: 14,14') && !icons().length,'exit inn');
          await settle();assert.equal(slots(),56);
          assert.equal(h.bitmapFiles.decodes-beforeReturn,48,'all returning village frames should hit PNGs');
          const beforeInn=png.decodes;
          enter();await until(arrived,'reentry');await settle();
          assert.equal(png.decodes-beforeInn,58,'all inn frames, decorations and icons reused');
          assert.equal(paths.size,106);assert.equal(saves,106);assert.equal(pngBytes,2652932);
          assert.ok([...paths].every(path=>path.startsWith('/tmp/mosswater-v6/v1-')));
          for(let y=13;y>=7;y--)await move('Up',10,y);for(let x=9;x>=3;x--)await move('Left',x,7);
          for(let y=6;y>=4;y--)await move('Up',3,y);
          await settle();const initial=accepted;
          motion=[];
          await until(()=>motion.some(([o])=>o[1]===86) && motion.some(([o])=>o[1]===92),'animation extrema',12000);
          for(const [offer,clue] of motion){
            assert.ok(offer[2]&&clue[2]);assert.equal(offer[0],289);assert.equal(clue[0],160);
            assert.equal(offer[1]-clue[1],15);assert.ok(offer[1]>=86 && offer[1]<=92);
          }
          motion=null;
          assert.equal(accepted,initial);
          for(const [open,close] of [['p','p'],['q','Escape'],['F10','Escape']]){
            key(open);await settle();assert.ok(icons().every(s=>!s.visible),open);key(close);await settle();assert.ok(icons().every(s=>s.visible),close);
          }
          for(const [w,height,visible] of [[320,240,false],[640,480,true]]){
            p.page.width=w; p.page.height=height; p.manager.layout(p.page);await settle();assert.ok(icons().every(s=>s.visible===visible),'resize');
          }
          watching=true;const count=loading;next='outdoor';key('F2');await until(()=>text().includes('Pos: 9,15') && icons().length===0,'F2');
          watching=false;
          assert.equal(actorStages.length,48);assert.equal(new Set(actorStages.map(x=>x.path)).size,48);
          assert.ok(actorStages[0].polls>0 && actorStages.every((v,i)=>!i || v.polls>actorStages[i-1].polls),'poll between each acquisition');
          assert.ok(loading-count>0 && loading-count<48,'coalesced loading');
          const boundaries=[0,...paints,48];
          const gap=Math.max(...boundaries.slice(1).map((n,i)=>n-boundaries[i]));
          assert.ok(gap<=8,'no gap above eight actor operations');
          assert.equal(saves,106,'no cache growth at F2');
          console.log('cache coverage',JSON.stringify({paths:paths.size,pngBytes,stages:actorStages.length,paints,gap}));
          assert.equal(slots(),56);assert.equal(attached,4);
          assert.deepEqual(peaks,{outdoor:56,inn:66});assert.equal(bytes.inn,9991808);assert.equal(balances.length,4);
          await settle();await approach();enter();await until(arrived,'return after reset');await settle();
          for(let y=13;y>=7;y--)await move('Up',10,y);for(let x=9;x>=3;x--)await move('Left',x,7);
          for(let y=6;y>=4;y--)await move('Up',3,y);await move('Right',4,4);
          key(' ');await until(()=>text().includes('I lost my wooden keepsake'),'Pip');
          key('Escape');await until(()=>!text().includes('I lost my wooden keepsake'),'close Pip');
          await move('Left',3,4);for(let y=5;y<=7;y++)await move('Down',3,y);
          for(let x=4;x<=10;x++)await move('Right',x,7);for(let y=8;y<=14;y++)await move('Down',10,y);
          peaks.searching=0;bytes.searching=0;next='searching';key('ArrowDown');
          await until(()=>text().includes('Pos: 14,14') && layer(2).sprites.some(s=>s.image?.height===64),'searching village');
          await settle();assert.equal(peaks.searching,57);assert.equal(slots(),57);
          assert.equal(paths.size,107);assert.equal(saves,107);assert.equal(pngBytes,2669448);
          console.log('session PNGs',paths.size,pngBytes);
        }
        key('Escape');
      }
    }
    await until(()=>machine.status==='halted','exit',outdoor?190000:120000);
    assert.deepEqual(p.faults,[]);assert.equal(machine.exitCode,0,p.rows());
    assert.ok(frames>0&&loading>0);assert.equal(ink,0);assert.equal(origin+leaks,0);
    for(const balance of balances)assert.deepEqual(balance,[8,0,0]);
    if(!real){
      const fault=['rowan-allocation','rowan-attachment','rowan-release','allocation','attachment','release','wrong'].includes(mode);
      assert.ok(p.rows().includes(`(${fault?'refused':'returned'} 64)`),p.rows());
      if(!['reserve','rowan-reset','rowan-text'].includes(mode))assert.ok(injected>0);
      if(outdoor){assert.equal(peaks.inn,0);assert.equal(attached,['rowan-allocation','rowan-attachment','rowan-text'].includes(mode)?0:1);}
      if(['allocation','attachment','cancel'].includes(mode))assert.equal(attached,1);
    }
    if(mode==='backlog'){assert.ok(polls-queuePoll>64);assert.equal(afterCancel,0)}
    if(mode==='cancel'){assert.equal(writeRefusals,1);assert.equal(saves,1)}
    if(mode==='last')assert.equal(attached,2);
    const stranded=(mode==='release'||mode==='rowan-release')?2880:mode==='wrong'?4:0;
    assert.deepEqual(beforeExit,[0,0,0,stranded?1:0,stranded,0,0,0]);
    assert.equal(bank.bytes,0);console.log(mode,JSON.stringify({peaks,bytes,frames,loading,leaks,ink,attached,injected,beforeExit}));
  } finally {p.application.dispose()}
}
if(import.meta.main)for(const mode of ['journey','backlog','wrong','last','reserve','allocation','attachment','cancel','release'])await scenario(mode);
