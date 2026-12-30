// JRPG-only post-package adapter. Never edit a shared WDOS checkout.
import {readFileSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {resolve,join} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const site=resolve(process.argv[2]);
assert.equal(execFileSync('git',['-C','../wdos','rev-parse','HEAD'],{encoding:'utf8'}).trim(),'f439868bef8624e8cf8c3de54224ea4e8be33f80');
const hash=b=>createHash('sha256').update(b).digest('hex');
const read=f=>readFileSync(join(site,f),'utf8');
const files={'page':'c963a566112bb23adb4a8066c95bc8d0da120911cfa38107bffff34c1d742ab8','machine':'73c83f6e83f3566b7df4629c8dc170ecc7137c0430c623d6d2c7033dbb090c1c','boot-log':'ed44ca79e111e0fa4dafd78da13d9b5544f77aadc4b30c173e3e8f7f98da8da2'};
for(const [name,expected] of Object.entries(files))assert.equal(hash(read(`src/app/${name}.js`)),expected,name);
const replace=(s,a,b)=>{assert.equal(s.split(a).length,2,a);return s.replace(a,()=>b)};
let page=read('src/app/page.js'), machine=read('src/app/machine.js');
const boot=replace(read('src/app/boot-log.js'),'applicationPresented(screen) {\n  const text = screen.text;','applicationPresented(screen, text = screen.text) {');
machine=replace(machine,'const files = createRoot({ seed:', 'const files = createRoot({ audio:options.audio, seed:');
// The package uses only this dedicated application host. Choose the pinned
// portable decoder before the host is constructed, never via browser flags.
let bitmap=read('src/os/bitmap-files.js');
assert.equal(bitmap,readFileSync('../wdos/src/os/bitmap-files.js','utf8'));
bitmap=replace(bitmap,'codec = createPngCodec()', 'codec = createPngCodec({bitmap:null})');
page="import { PageAudio } from '../os/audio-backend.js';\n"+page;
page=replace(page,'  const boot = createBootLog(document);',`  const boot = createBootLog(document);
  const audio = new PageAudio(globalThis.AudioContext);
  const button=document.createElement('button'); button.id='audio-enable';
  button.style.cssText='position:fixed;right:4px;top:13px;z-index:12;padding:1px 5px;color:white;background:#162638;border:1px solid #8ed8eb;border-radius:4px;font:12px system-ui';
  document.body.prepend(button);
  let ended=false,refused=false,pending=false;
  const update=()=>{
    if(ended)return;
    const state=audio.state(), ready=state==='ready';
    button.textContent=pending?'Audio: enabling…':ready?'Device ready · M: game sound':state==='unavailable'?'Audio unavailable':refused?'Audio refused · Retry':state==='suspended'?'Audio suspended · Retry':'Enable sound';
    button.disabled=pending||ready||state==='unavailable';
    button.title='Browser device only. M or View controls game mute.';
    button.style.opacity=ready?'0.8':'1';
  };
  const visibility=()=>{audio.setHidden(document.hidden);update()};
  audio.listeners.add(update);document.addEventListener('visibilitychange',visibility);visibility();
  button.addEventListener('click',()=>{
    if(ended||pending)return;
    refused=false;pending=true;const activation=audio.enable();update();
    activation.catch(()=>{refused=true}).finally(()=>{pending=false;update();if(!ended)document.querySelector('canvas')?.focus()});
  });
  for(const event of ['keydown','keyup'])button.addEventListener(event,e=>e.stopPropagation());
  // Let the browser navigate to the control before WDOS consumes Tab.
  const reachButton=e=>{if(e.key==='Tab'&&!button.disabled)e.stopImmediatePropagation()};
  window.addEventListener('keydown',reachButton,true);
  const closeSound=()=>{window.removeEventListener('keydown',reachButton,true);if(ended)return;ended=true;button.remove();audio.listeners.delete(update);
    document.removeEventListener('visibilitychange',visibility);audio.setHidden(true);
    if(audio.context && audio.context.state!=='closed')void audio.context.close().catch(()=>{});
  };`);
page=replace(page,'    boot.dispose();','    closeSound(); boot.dispose();');
page=replace(page,'    if (!screen.text)', '    screen.page.canvas.tabIndex=-1;\n    const terminal=screen.text;\n    if (!terminal)');
page=page.replaceAll('screen.text.consoleInput','terminal.consoleInput').replaceAll('screen.text?.','terminal?.').replace('text: screen.text,','text: terminal, audio:()=>audio.backend(),').replace('screen.text && (screen.text.cursorVisible = false);','terminal.cursorVisible = false;').replace('applicationPresented(screen)','applicationPresented(screen, terminal)').replace('        app.dispose(); hostKey','        closeSound(); app.dispose(); hostKey');
assert.ok(page.includes('audio:()=>audio.backend()') && page.includes('closeSound(); app.dispose()'));
for(const [f,s] of Object.entries({'src/app/page.js':page,'src/app/boot-log.js':boot,'src/app/machine.js':machine,'src/os/bitmap-files.js':bitmap})) writeFileSync(join(site,f),s);
const sw=read('sw.js'),inventory=JSON.parse(sw.split('FILES=',2)[1].split(';\n',1)[0]);
const version=hash(inventory.map(f=>f+':'+hash(readFileSync(join(site,f)))).join('\n')).slice(0,16);
writeFileSync(join(site,'sw.js'),replace(sw,sw.split('"')[1],version));console.log(version);
