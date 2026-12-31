import {errandJourney} from './errand-journey.mjs';
// Both evaluators plus compiled graphics with a synthetic canvas/keyboard; no OS audio.
import { RecordingAudioBackend } from '../../../wdos/src/os/audio-backend.js';
import nativeAssert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { writeTestArtifact } from '../../tools/write-test-artifact.mjs';
import { compiledKernel, typeLines } from '../../../wdos/tools/cog-transcripts.mjs';
import { APP_CONFIG } from '../../../wdos/tools/app-config.mjs';
import { createRoot } from '../../../wdos/src/fs/root.js';
import { seedRoot } from '../../../wdos/src/fs/seed.js';
import { COG_LIBRARY, createCogKernel } from '../../../wdos/src/cog/kernel.js';
import { SEED_FILES } from '../../../wdos/src/cog/programs.js';
import { DisplayManager } from '../../../wdos/src/display/manager.js';
import { TextDisplay } from '../../../wdos/src/display/text.js';
import { SolidColorDisplay } from '../../../wdos/src/display/solid-color.js';
import { PixelDisplay } from '../../../wdos/src/display/pixel.js';
import { Sprite, SpriteDisplay } from '../../../wdos/src/display/sprite.js';
import { TileDisplay } from '../../../wdos/src/display/tile.js';
import { encodePng } from '../../../wdos/src/os/png.js';
import { Machine, SYSCALL } from '../../../wdos/src/os/index.js';
import { ATLAS, makeKeyboard, makeCanvas, pageOf } from '../../../wdos/tools/paces-fixtures.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
export async function runProfile(profile) {
if (!['default','expanded'].includes(profile)) throw new Error('unknown runtime profile');
const expanded = profile === 'expanded', requested = expanded ? 256 : 64;
console.log('runtime profile:',profile);
let assertions = 0;
const assert = new Proxy(nativeAssert, {
  apply(target, receiver, args) { assertions++; return Reflect.apply(target, receiver, args); },
  get(target, name) {
    const value = Reflect.get(target, name);
    return typeof value === 'function' ? (...args) => { assertions++; return value(...args); } : value;
  },
});
const files = {};
function seed(relative = '') {
  for (const entry of readdirSync(join(root, relative), { withFileTypes: true })) {
    const path = join(relative, entry.name);
    if (entry.isDirectory() && entry.name === 'assets') seed(path);
    else if (entry.isDirectory() && relative.startsWith('assets')) seed(path);
    else if (entry.isDirectory() && (entry.name === 'vendor' || path === 'game' || path === 'game/agents')) seed(path);
    else if (/\.(lisp|tmx|tsx|svg|sfx)$/.test(path)) {
      files[`/home/${path}`] = readFileSync(join(root, path), 'utf8');
    }
  }
}
seed();
// Independent, hand-authored symmetry table for the four wall shapes.
const canonicalWalls = {
  20: [0,1,0,1,0,1,0,1],
  30: [0,1,2,1,0,5,2,5],
  31: [0,0,0,0,0,0,0,0],
  32: [0,1,2,3,3,2,1,0],
};
const tileIndices = [], uniqueTiles = new Map();
for (let flags = 0; flags < 8; flags++) {
  for (let tile = 0; tile < 33; tile++) {
    const key = `${tile}:${canonicalWalls[tile]?.[flags] ?? flags}`;
    if (!uniqueTiles.has(key)) uniqueTiles.set(key, uniqueTiles.size);
    tileIndices[flags * 33 + tile] = uniqueTiles.get(key);
  }
}
assert.equal(uniqueTiles.size, 243);
const tileIndex = (tile, flags = 0, phase = 0) =>
  tile === 1 && phase === 1 ? 243 + flags : tileIndices[flags * 33 + tile];
// Fix the population seed for repeatable graphics/cancellation tests. Normal
// game entry still seeds from its clock.
files['/home/jrpg.lisp'] = files['/home/jrpg.lisp']
  .replace('(%jrpg-make-villagers (or (jrpg-villager-seed) (get-internal-real-time)))', '(%jrpg-make-villagers 2026)');
// Controlled positions in memory-VFS only: exercise actual gameplay collision
// and touch dispatch without waiting for a randomly timed NPC encounter.
files['/home/interaction-fixture.lisp'] = `
(load "jrpg.lisp")
(define %fixture-alert ui-alert-dialog)
(define %fixture-drive ui-drive!)
(define %fixture-ui %jrpg-ui)
(define %fixture-quest #f)
(define %fixture-rowan #f)
(define %fixture-return #f)
(define %fixture-mara #f)
(define %fixture-replayed #f)
(define (%jrpg-ui . args)
  ;; Observe the actual run-owned quest vector; leave all UI arguments intact.
  (set! %fixture-quest (list-ref args 15))
  (apply %fixture-ui args))
(define (ui-alert-dialog title message completion)
  (when (equal? title "Rowan") (set! %fixture-rowan completion))
  (when (equal? message "Try the east bank of the pond southwest of the crossroads.")
    (set! %fixture-mara completion))
  (when (equal? message "You found it! Thank you for bringing it back.")
    (set! %fixture-return completion))
  (%fixture-alert title message completion))
(define (ui-drive! app driver)
  (let ((wait (vector-ref driver 3)))
    (vector-set! driver 3 (lambda ()
      (when (and %fixture-return (not %fixture-replayed)
                 (eq? (vector-ref %fixture-quest 0) 'not-started)
                 (eq? jrpg-scene-id 'mosswater))
        (set! %fixture-replayed #t)
        (for-each (lambda (result)
          (%fixture-rowan app result)
          (unless (eq? (vector-ref %fixture-quest 2) 'locked) (error "stale errand"))
          (%fixture-return app result)
          (%fixture-mara app result)
          (when (vector-ref %fixture-quest 1) (error "stale clue after reset"))
          (unless (and (eq? (vector-ref %fixture-quest 0) 'not-started)
                       (null? (%jrpg-quest-inventory (vector-ref %fixture-quest 0)))
                       (not (ui-modal app)))
            (error "stale return callback changed reset quest"))) '(#t #f))
        (display "\\nstale-return-replayed\\n"))
      (wait)))
    (%fixture-drive app driver)))
(define %jrpg-fixture-make-villagers %jrpg-make-villagers)
(define (%jrpg-make-villagers seed)
  (let* ((all (%jrpg-fixture-make-villagers seed)) (npc (car all))
         (route '#((10 15) (11 15))))
    (vector-set! npc 16 route) (%jrpg-npc-reset! npc)
    (vector-set! npc 9 1200)
    (for-each (lambda (other) (vector-set! other 9 100000)) (cdr all))
    all))
(jrpg-run!)
`;
files['/home/transition-fixture.lisp'] = `
(load "jrpg.lisp")
(define %jrpg-fixture-load-world %jrpg-load-world!)
(define (%jrpg-load-world!)
  (%jrpg-fixture-load-world)
  (set! jrpg-scene-spawn '(14 14)))
(jrpg-run!)
`;
// Direct data fixture: shorten only the approach, not quest/resource code.
files['/home/keepsake-fixture.lisp'] = `
(load "jrpg.lisp")
(define %jrpg-fixture-load-world %jrpg-load-world!)
(define (%jrpg-load-world!)
  (%jrpg-fixture-load-world) (set! jrpg-scene-spawn '(14 14)))
(define %jrpg-fixture-residents %jrpg-make-residents)
(define (%jrpg-make-residents tags)
  (let ((all (%jrpg-fixture-residents tags)))
    (for-each (lambda (npc)
      (when (eq? (vector-ref npc 0) 'child)
        (vector-set! npc 16 '#((10 13))) (%jrpg-npc-reset! npc))) all)
    all))
(guard (e (else (display "\\nkeepsake-fixture-refused\\n"))) (jrpg-run!))
`;
function projectVfs(audio) {
  const vfs = createRoot(audio ? {audio:()=>audio} : {});
  const seeded = seedRoot(vfs, [
    ...SEED_FILES,
    ...COG_LIBRARY.map(path => [`/${path}`, readFileSync(new URL(`../../../wdos/${path}`, import.meta.url), 'utf8')]),
    ...Object.entries(files),
  ]);
  assert.equal(seeded.failed, 0);
  return vfs;
}
async function modelLines(lines, compiled) {
  if (compiled) return typeLines(lines, {compiled, boot:true, vfs:projectVfs()});
  // Test-only budget: reference SVG validation of the larger sheet exceeds
  // its default five-second datum deadline. No runtime/production limit changes.
  const queue = lines.slice();
  let printed = '', drained = false;
  const terminal = {
    canInput:true, column:0, row:0, clear() {},
    print(text) { printed += text; },
    input() {
      if (queue.length) return Promise.resolve(queue.shift());
      drained = true;
      return new Promise(() => {});
    },
  };
  const kernel = createCogKernel({
    config:APP_CONFIG,
    timeBudgetMs:20000,
    readLib:path => readFileSync(new URL(`../../../wdos/${path}`, import.meta.url), 'utf8'),
  });
  const machine = new Machine({terminal, kernel, vfs:projectVfs()});
  try {
    machine.boot();
    for (let round = 0; !drained && round < lines.length * 4 + 64 && machine.status === 'running'; round++) {
      machine.tick();
      await Promise.resolve();
      await Promise.resolve();
    }
    return printed;
  } finally {
    machine.host.closeFiles();
  }
}
for (const compiled of [false, true]) {
  // Bound each reference datum's I/O replay journal as the Tiled data grows.
  // Compiled acceptance still runs the entire public suite in one invocation.
  const checks = compiled ? ['(run-file "/home/tests.lisp")'] : [
    '(load "/home/tests.lisp")',
    ...[...files['/home/tests.lisp'].matchAll(/\(define-test ([\w-]+)/g)].map(([, name]) =>
      `(let ((saved %tests)) (set! %pass 0) (set! %total 0) (set! %tests (filter (lambda (entry) (eq? (car entry) '${name})) saved)) (run-tests/report) (set! %tests saved))`),
  ];
  const output = await modelLines(checks, compiled);
  const results = [...output.matchAll(/== RESULT: (\d+)\/(\d+) checks passed ==/g)];
  assert.ok(results.length, output.slice(-8000));
  assert.equal(results.length, compiled ? 1 : checks.length - 1, output);
  const result = results.reduce((sum, match) => [sum[0] + Number(match[1]), sum[1] + Number(match[2])], [0, 0]);
  assert.equal(result[0], result[1], output);
  assert.doesNotMatch(output, /FAIL|error:|break>/, output);
  console.log(`${compiled ? 'compiled' : 'reference'}: ${result[0]}/${result[1]} model, assets and Tiled checks passed`);
  if (!compiled) continue; // Multi-step PNG transactions exceed reference datum replay limits.
  const cacheOutput = await typeLines(['(run-file "/home/tests-cache.lisp")'], {
    compiled, boot: true, vfs: projectVfs(),
  });
  const cacheResult = cacheOutput.match(/== RESULT: (\d+)\/(\d+) checks passed ==/);
  assert.ok(cacheResult, cacheOutput.slice(-8000));
  assert.equal(cacheResult[1], cacheResult[2], cacheOutput);
  console.log(`${compiled ? 'compiled' : 'reference'}: ${cacheResult[1]}/${cacheResult[2]} PNG cache checks passed`);
}

// Real compiled worker, native display objects and synthetic keyboard; not OS acceptance.
const keyboard = makeKeyboard();
const manager = new DisplayManager();
manager.registerType(1, options => new SolidColorDisplay(options));
manager.registerType(2, options => new TextDisplay({ ...options, atlas: ATLAS, window: keyboard.window }));
manager.registerType(3, options => new PixelDisplay(options));
manager.registerType(4, options => new TileDisplay({ ...options, createCanvas: () => makeCanvas() }));
manager.registerType(5, options => new SpriteDisplay({ ...options, createCanvas: () => makeCanvas() }));
manager.reset({ 3: 2, 7: 1 });
manager.layout(pageOf(640, 480));
const terminal = manager.display(3), ports = [];
const audio = expanded ? null : new RecordingAudioBackend();
const questNotes = [];
if (audio) {
  const start = audio.start.bind(audio);
  audio.start = (clip,gain,done) => {
    const voice=start(clip,gain,done);
    if (gain>0.05) questNotes.push(Math.round(1000*clip.samples.length/clip.rate));
    return voice;
  };
}
const machine = new Machine({ terminal, kernel: compiledKernel(false, ports), vfs: projectVfs(audio) });
const codec = machine.host.bitmapFiles.codec;
const bitmapBank = machine.host._graphics.bitmaps;
const room = bitmapBank.room.bind(bitmapBank);
const commit = bitmapBank.commit.bind(bitmapBank);
let bitmapPeak = 0, retainedPeak = 0, acceptedImages = 0;
// A destination starts charging at its first allocation, not at the keypress:
// the outgoing bank still owns its images during teardown. Caller pressure is
// deliberately separate from normal game peaks. Assert outside host callbacks
// so a VM error handler cannot turn a failed measurement into a cache miss.
const gameplayRequests = new Set();
const peaks = {outdoor:0, searching:0, inn:0, caller:0};
const bytePeaks = {...peaks};
const handoffs = [];
let phase = 'outdoor', destination = null;
function sampleCharges() {
  const slots = bitmapBank.entries.size + bitmapBank.retained.size + bitmapBank.reservedEntries;
  peaks[phase] = Math.max(peaks[phase], slots);
  bytePeaks[phase] = Math.max(bytePeaks[phase], bitmapBank.bytes + bitmapBank.reservedBytes);
}
for (const field of ['reservedEntries', 'reservedBytes']) {
  let current = bitmapBank[field];
  Object.defineProperty(bitmapBank, field, {configurable:true, enumerable:true,
    get() { return current; }, set(value) { current = value; sampleCharges(); }});
}
function nextBank(scene) {
  assert.equal(destination, null);
  destination = scene;
}
bitmapBank.room = (width, height, limit = 64) => {
  const total = bitmapBank.entries.size + bitmapBank.retained.size + bitmapBank.reservedEntries;
  if (destination) {
    handoffs.push([bitmapBank.entries.size, bitmapBank.retained.size, bitmapBank.reservedEntries]);
    phase = destination;
    destination = null;
  }
  if (phase !== 'caller') gameplayRequests.add(limit);
  const result = room(width, height, limit);
  assert.ok(total < (phase === 'caller' ? requested : 64), 'every actual allocation preflight includes retained backing and reservations');
  return result;
};
bitmapBank.commit = (image, id, limit = 64) => {
  const result = commit(image, id, limit);
  acceptedImages++;
  sampleCharges();
  if (phase !== 'caller') bitmapPeak = Math.max(bitmapPeak, bitmapBank.entries.size + bitmapBank.retained.size + bitmapBank.reservedEntries);
  retainedPeak = Math.max(retainedPeak, bitmapBank.retained.size);
  assert.ok(bitmapPeak <= 64, 'no transient 65th image');
  return result;
};
let pngWrites = 0, pngReads = 0;
const cachedPixels = [];
machine.host.bitmapFiles.codec = {
  encode(image) {
    pngWrites++;
    if (pngWrites <= 56) cachedPixels.push(image.data.slice());
    return codec.encode(image);
  },
  async decode(bytes, live) {
    const index = pngReads++;
    const image = await codec.decode(bytes, live);
    if (index < 56) assert.deepEqual(image.data, cachedPixels[index],
      'warm PNG artwork exactly matches generated RGBA, including transparency');
    return image;
  },
};
const oldTilePrepare = machine.host._graphics.tiles.prepare.bind(machine.host._graphics.tiles);
let fullMaps = 0, patches = 0;
machine.host._graphics.tiles.prepare = (target, op, bytes, display) => {
  if (op === 420) fullMaps++;
  if (op === 432) patches++;
  return oldTilePrepare(target, op, bytes, display);
};
let positionWrites = 0;
const oldX = Object.getOwnPropertyDescriptor(Sprite.prototype, 'x');
const oldY = Object.getOwnPropertyDescriptor(Sprite.prototype, 'y');
for (const [name, descriptor] of [['x', oldX], ['y', oldY]]) {
  Object.defineProperty(Sprite.prototype, name, {...descriptor, set(value) {
    if (this._display === manager.display(1)) positionWrites++;
    descriptor.set.call(this, value);
  }});
}
const textOf = plane => Array.from({ length: plane.rows }, (_, y) =>
  Array.from({ length: plane.cols }, (_, x) => plane.cell(x, y)).join('')).join('\n');
function questMarks() {
  const plane = manager.display(0), found = [];
  if (!(plane instanceof TextDisplay)) return found;
  for (let y=0; y<plane.rows; y++) for (let x=0; x<plane.cols; x++) {
    const glyph = plane.cell(x,y);
    if (glyph !== '!' && glyph !== '?') continue;
    const {fg,bg} = plane.getCellColor(x,y);
    if (bg?.r===20 && bg.g===28 && bg.b===40 && bg.a===255 && fg.a===255 &&
        (glyph==='!' ? fg.r===255 && fg.g===215 && fg.b===0 : fg.r===0 && fg.g===255 && fg.b===255))
      found.push([x,y,glyph]);
  }
  return found;
}
const key = name => { keyboard.key(name); keyboard.release(name); };
const shown = text => textOf(manager.display(0)).includes(text);
const settlePanel = async () => { let ticks = 0; await until(() => ++ticks >= 25, 'settle input'); };
async function panel(shortcut, expected, clue = false) {
  const count = acceptedImages, owner = terminal.consoleInput;
  key(shortcut);
  await until(() => shown(expected), `panel ${shortcut}: ${expected}`, 8000);
  await settlePanel();
  const screen = textOf(manager.display(0));
  assert.ok(screen.includes(shortcut === 'i' ? 'Inventory' : 'Quest Journal'));
  assert.equal((screen.match(/Mara: Try the east bank/g) || []).length, clue ? 1 : 0);
  key('Escape');
  await until(() => !shown(expected), `dismiss ${shortcut}`, 8000);
  assert.equal(terminal.consoleInput, owner);
  assert.equal(acceptedImages, count, 'panels allocate no images');
}
async function until(predicate, label, timeout = 60000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    machine.tick();
    audio?.advance(0.002);
    await new Promise(resolve => setTimeout(resolve, 2));
    if (predicate()) return;
  }
  throw new Error(`${label}: ${textOf(terminal)}\n${manager.display(0) instanceof TextDisplay
    ? textOf(manager.display(0)) : ''}\nimages=${machine.host._graphics.bitmaps.entries.size}`);
}
try {
  machine.boot();
  await until(() => terminal.consoleInput.line !== null, 'boot');
  async function command(form,expected) {
    for (const character of form) key(character);
    key('Enter');
    await until(() => terminal.consoleInput.line !== null && textOf(terminal).split('\n').some(line => line.trim()===expected), expected, 10000);
  }
  if (expanded) await command("(begin (hash-table-set! *env* 'jrpg-expanded-bitmaps? #t) 'opted-in)",'opted-in');
  const checkRestore = label => command(`(list '${label} (bitmap-limit) (hash-table-ref/default *env* 'jrpg-expanded-bitmaps? #f))`,
    `(${label} 64 ${expanded?'#t':'#f'})`);
  for (let repeat = 0; repeat < 2; repeat++) {
    const initialFullMaps = fullMaps, initialPatches = patches;
    const initialWrites = pngWrites, initialReads = pngReads;
    const loadingStarted = performance.now();
    for (const character of (repeat === 0 ? '(run-file "/home/jrpg.lisp")' : '(run-file "/home")')) key(character);
    key('Enter');
    await until(() => manager.display(0) instanceof TextDisplay &&
      textOf(manager.display(0)).includes('Pos: 9,15') &&
      // Cold artwork generation can exceed a minute on a busy machine. This
      // test-only allowance does not extend VS Code's interactive boot deadline.
      manager.display(1).sprites?.length === 7, 'Tiled scene', repeat === 0 ? 180000 : 60000);
    if (repeat === 0) {
      key('i');
      await until(() => textOf(manager.display(0)).includes('Inventory is empty.'), 'I opens empty inventory', 8000);
      key('Escape');
      await until(() => !textOf(manager.display(0)).includes('Inventory is empty.'), 'Escape returns to gameplay');
      await settlePanel();
      for (const k of ['i','q']) {
        keyboard.key(k,{shiftKey:true}); keyboard.release(k,{shiftKey:true});
        keyboard.key(k,{repeat:true}); keyboard.release(k);
      }
      await settlePanel();
      assert.ok(!shown('Inventory is empty.') && !shown('No quests yet.'), 'modified/repeat ignored');
      key('F10'); await until(() => shown('Restart (F2)'), 'open File');
      key('i'); key('q'); await settlePanel(); assert.ok(shown('Restart (F2)'));
      key('Escape'); await until(() => !shown('Restart (F2)'), 'close menu');
      key('q'); await until(() => shown('No quests yet.'), 'journal before quest');
      await settlePanel();
      const frozen = manager.display(1).sprites.map(s => [s.x,s.y]);
      keyboard.key('ArrowDown'); key('i'); key('F2'); await settlePanel();
      assert.ok(shown('No quests yet.') && !shown('Inventory is empty.'));
      assert.deepEqual(manager.display(1).sprites.map(s => [s.x,s.y]), frozen);
      // WDOS arms OK on key-down and acknowledges only on matching key-up.
      keyboard.key(' '); await settlePanel();
      assert.ok(shown('No quests yet.'), 'holding Space does not acknowledge early');
      keyboard.release(' ');
      await until(() => !shown('No quests yet.'), 'Space release acknowledges panel');
      keyboard.release('ArrowDown'); await settlePanel();
      assert.ok(shown('Pos: 9,15') && !shown('Welcome to Mosswater Valley!'), 'acknowledgment is not an interaction');
      key('q'); await until(() => shown('No quests yet.'), 'reopen for held-input dismissal');
      keyboard.key('ArrowDown'); keyboard.key(' '); await settlePanel();
      key('Escape'); await until(() => !shown('No quests yet.'), 'Escape dismisses with keys held');
      keyboard.key('ArrowDown',{repeat:true}); keyboard.key(' ',{repeat:true});
      await settlePanel(); keyboard.release('ArrowDown'); keyboard.release(' ');
      assert.ok(shown('Pos: 9,15') && !shown('Welcome to Mosswater Valley!'), 'held inputs consumed');
    }
    const ground = manager.display(2);
    const population = manager.display(1).sprites.slice(3);
    assert.equal(population.length, 4);
    assert.deepEqual([...gameplayRequests],[requested], 'actual game allocation limit');
    assert.equal(machine.host._graphics.bitmaps.entries.size, 56, 'outdoor baseline excludes eight inn-only images');
    assert.ok(manager.display(1).sortByY);
    assert.equal(fullMaps, initialFullMaps + 1);
    assert.equal(pngWrites - initialWrites, repeat === 0 ? 56 : 0,
      'cold run saves all artwork; warm run generates/saves no artwork');
    assert.equal(pngReads - initialReads, repeat === 0 ? 0 : 56,
      'warm run loads terrain, slime, shadow, sign and all seeded villager frames');
    console.log(`compiled ${repeat === 0 ? 'cold' : 'warm'} asset load: ${
      Math.round(performance.now() - loadingStarted)} ms, ${
      pngReads - initialReads} PNG loads, ${pngWrites - initialWrites} PNG saves`);
    for (const sprite of manager.display(1).sprites) {
      assert.equal(sprite.image.width, 64);
      assert.equal(sprite.image.height, 96, 'all actors share the foot-aligned canvas');
    }
    const initialVillagers = population.map(sprite => [sprite.x, sprite.y]);
    const sceneImages = [...machine.host._graphics.bitmaps.entries.keys()];
    await until(() => population.some((sprite, i) =>
      sprite.x !== initialVillagers[i][0] || sprite.y !== initialVillagers[i][1]), 'villagers patrol');
    await until(() => patches > initialPatches, 'water patches include off-screen world cells');
    assert.equal(fullMaps, initialFullMaps + 1, 'water never resubmits the whole map');
    assert.deepEqual([...machine.host._graphics.bitmaps.entries.keys()], sceneImages, 'movement only uses cached frames');
    key('p');
    await until(() => textOf(manager.display(0)).includes('Paused'), 'pause villagers');
    const pausedVillagers = population.map(sprite => [sprite.x, sprite.y, sprite.image]);
    const pausedWrites = positionWrites;
    let pausedTicks = 0;
    await until(() => ++pausedTicks > 120, 'paused scene ticks');
    assert.deepEqual(population.map(sprite => [sprite.x, sprite.y, sprite.image]), pausedVillagers);
    assert.equal(positionWrites, pausedWrites, 'paused actors emit no redundant position mutations');
    key('p');
    await until(() => !textOf(manager.display(0)).includes('Paused'), 'resume villagers');
    assert.equal(ground._cells.size, 1024);
    assert.equal(ground.cellWidth, 64);
    assert.equal(ground.cell(31, 31), 0);
    assert.equal(ground.cell(10, 3), tileIndex(2, 5), 'north-south path uses a 90-degree variant');
    assert.equal(ground.cell(10, 15), 4, 'four-way crossing');
    assert.equal(ground.cell(10, 2), tileIndex(5, 6), 'three-way junction rotated 180 degrees');
    assert.equal(ground.cell(12, 10), 6, 'town hall roof placed northeast of spawn');
    assert.equal(ground.cell(14, 13), 16, 'closed south-facing door');
    assert.equal(ground.cell(14, 14), 17, 'walkable stone doorstep');
    assert.equal(ground.cell(14, 15), 5, 'approach joins main trail');
    assert.equal(ground.image.width, 512);
    assert.equal(ground.image.height, 2048);
    const pixel = (tile, x, y) => {
      const at = ((Math.floor(tile / 8) * 64 + y) * 512 + (tile % 8) * 64 + x) * 4;
      return Array.from(ground.image.data.slice(at, at + 3));
    };
    const sand = [194, 154, 91], grass = [68, 170, 34];
    assert.deepEqual(pixel(2, 0, 32), sand);
    assert.deepEqual(pixel(2, 32, 0), grass);
    assert.deepEqual(pixel(tileIndex(2, 5), 32, 0), sand);
    assert.deepEqual(pixel(tileIndex(2, 5), 0, 32), grass);
    for (const [x, y] of [[32, 0], [32, 63], [0, 32], [63, 32]]) {
      assert.deepEqual(pixel(4, x, y), sand, 'four-way edges join adjacent paths');
    }
    assert.deepEqual(pixel(5, 32, 0), sand);
    assert.deepEqual(pixel(5, 32, 63), grass);
    assert.deepEqual(pixel(tileIndex(5, 6), 32, 0), grass);
    assert.deepEqual(pixel(tileIndex(5, 6), 32, 63), sand);
    assert.deepEqual(pixel(7, 32, 24), [153, 62, 54], 'red roof tiles rendered');
    assert.deepEqual(pixel(15, 40, 24), [94, 139, 150], 'blue window glazing rendered');
    assert.deepEqual(pixel(16, 20, 32), [153, 101, 64], 'wooden door rendered');
    assert.deepEqual(pixel(17, 32, 20), [129, 126, 121], 'stone step rendered');
    assert.deepEqual(pixel(18, 32, 10), [184, 138, 89], 'interior wood floor rendered');
    assert.deepEqual(pixel(20, 32, 32), [234, 213, 162], 'interior wall rendered');
    assert.deepEqual(pixel(22, 32, 24), [244, 231, 200], 'bed pillow rendered');
    assert.deepEqual(pixel(26, 20, 28), [244, 231, 200], 'dining plates rendered');
    assert.deepEqual(pixel(29, 32, 40), [237, 207, 116], 'exit arrow rendered');
    const sources = [[10, 20], [20, 10], [10, 43], [43, 10],
      [53, 20], [20, 53], [53, 43], [43, 53]];
    for (let flags = 0; flags < 8; flags++) {
      const [sx, sy] = sources[flags];
      for (let tile = 0; tile < 33; tile++) {
        assert.deepEqual(pixel(tileIndex(tile, flags), 10, 20), pixel(tile, sx, sy),
          'all H/V/D orientations use the same inverse transform');
      }
      assert.deepEqual(pixel(tileIndex(1, flags, 1), 10, 20), pixel(1, 63 - sx, sy),
        'animated water reflection happens before the map transform');
    }
    const wallMasks = {
      20: [10,5,10,5,10,5,10,5],
      30: [11,13,14,13,11,7,14,7],
      31: [15,15,15,15,15,15,15,15],
      32: [3,12,6,9,9,6,12,3],
    };
    for (const [source, masks] of Object.entries(wallMasks)) {
      for (let flags = 0; flags < 8; flags++) {
        for (const [bit, x, y] of [[1,32,0], [2,63,32], [4,32,63], [8,0,32]]) {
          assert.deepEqual(pixel(tileIndex(Number(source), flags), x, y),
            masks[flags] & bit ? [234,213,162] : [184,138,89],
            'straight/T/cross/corner wall edges connect in every orientation');
        }
      }
    }
    key(' ');
    await until(() => textOf(manager.display(0)).includes('Mosswater Trail') &&
      textOf(manager.display(0)).includes('Welcome to Mosswater Valley!'), 'tagged sign dialog');
    key('Escape');
    await until(() => !textOf(manager.display(0)).includes('Welcome to Mosswater Valley!'), 'close sign');
    key('ArrowRight');
    const originBeforeWalk = ground.originX;
    let translatedFrames = 0;
    await until(() => {
      assert.ok(Number.isInteger(ground.originX) && Number.isInteger(ground.originY),
        'moving terrain stays on whole game pixels, including zoom-sized viewports');
      if (ground.originX !== originBeforeWalk) translatedFrames++;
      return textOf(manager.display(0)).includes('Pos: 10,15');
    }, 'walk along trail');
    assert.ok(translatedFrames > 0, 'camera translation was observed during movement');
    key('F2');
    await until(() => textOf(manager.display(0)).includes('Pos: 9,15'), 'restart spawn');
    await until(() => population.every((sprite, i) => !sprite.visible ||
      (sprite.x === initialVillagers[i][0] && sprite.y === initialVillagers[i][1])),
      'restart resets visible patrols without updating hidden presentation');
    assert.equal(fullMaps, initialFullMaps + 2, 'restart uses one complete map reset');
    assert.deepEqual([...machine.host._graphics.bitmaps.entries.keys()], sceneImages);
    key('Escape');
    await until(() => terminal.consoleInput.line !== null && manager.display(0).mode === 0, 'exit');
    await checkRestore(repeat ? 'directory-done' : 'direct-done');
    for (const slot of [0, 1, 2]) assert.equal(manager.display(slot).mode, 0);
    assert.equal(machine.host._graphics.bitmaps.bytes, 0);
    assert.equal(machine.host._graphics.tiles.entries.size, 0);
    assert.equal(machine.host._graphics.sprites.entries.size, 0);
  }
  for (const character of '(run-file "/home/interaction-fixture.lisp")') key(character);
  key('Enter');
  await until(() => manager.display(0) instanceof TextDisplay &&
    textOf(manager.display(0)).includes('Pos: 9,15') &&
    manager.display(1).sprites?.length === 7, 'controlled NPC encounter');
  const encounterActors = manager.display(1).sprites;
  const encounterGround = manager.display(2);
  const speaker = encounterActors[3];
  key('ArrowRight');
  await until(() => textOf(manager.display(0)).includes('Blocked by villager-1'), 'player blocked by villager');
  assert.ok(textOf(manager.display(0)).includes('Pos: 9,15'), 'blocked player never starts a step');
  key(' ');
  await until(() => textOf(manager.display(0)).includes('Welcome to Mosswater Valley!'), 'sign wins touch-distance tie');
  key('Escape');
  await until(() => !textOf(manager.display(0)).includes('Welcome to Mosswater Valley!'), 'close sign during encounter');
  key('ArrowDown'); key('i'); key('q');
  await until(() => textOf(manager.display(0)).includes('Pos: 9,16'), 'approach villager from the side');
  assert.ok(!shown('Inventory is empty.') && !shown('No quests yet.'));
  key('ArrowRight');
  await until(() => textOf(manager.display(0)).includes('Pos: 10,16') &&
    textOf(manager.display(0)).includes('Space: touch villager-1'), 'nearby villager touch hint');
  key(' ');
  await until(() => textOf(manager.display(0)).includes('Villager 1') &&
    textOf(manager.display(0)).includes('Good day! I walk these trails'), 'canned villager speech');
  const speakingPositions = encounterActors.map(sprite => [sprite.x, sprite.y]);
  const speakingWrites = positionWrites;
  key('ArrowUp');
  let speechTicks = 0;
  await until(() => ++speechTicks > 100, 'villager dialog freezes player and patrols');
  assert.deepEqual(encounterActors.map(sprite => [sprite.x, sprite.y]), speakingPositions);
  assert.equal(positionWrites, speakingWrites, 'dialog emits no redundant position changes');
  key('Escape');
  await until(() => !textOf(manager.display(0)).includes('Good day! I walk these trails'), 'close speech, not the game');
  assert.equal(terminal.consoleInput.line, null);
  await until(() => speaker.x - encounterGround.originX >= 11 * 64 + 32, 'villager resumes and vacates its cell');
  key('ArrowUp');
  await until(() => textOf(manager.display(0)).includes('Pos: 10,15'), 'player enters vacated cell');
  const body = encounterActors[1];
  assert.ok(Math.abs(body.x - speaker.x) >= 20 || Math.abs(body.y - speaker.y) >= 12,
    'player/villager ground footprints remain separate');
  key('F2');
  await until(() => textOf(manager.display(0)).includes('Pos: 9,15') &&
    speaker.x - encounterGround.originX === 10 * 64 + 32, 'restart restores encounter actor');
  key('ArrowDown');
  await until(() => textOf(manager.display(0)).includes('Pos: 9,16'), 'walk around encounter to town hall');
  for (let column = 10; column <= 14; column++) {
    key('ArrowRight');
    await until(() => textOf(manager.display(0)).includes(`Pos: ${column},16`), 'town hall approach');
  }
  key('ArrowUp');
  await until(() => textOf(manager.display(0)).includes('Pos: 14,15'), 'town hall trail junction');
  key('ArrowUp');
  await until(() => textOf(manager.display(0)).includes('Pos: 14,14'), 'walkable town hall steps');
  // Observe real attachment effects, not just the settled map: loading can
  // present any intermediate sprite while the next artwork is prepared.
  const layer = manager.display(1), addIncoming = layer.add;
  const incomingSprites = [];
  layer.add = function(sprite) {
    const result = addIncoming.call(this, sprite);
    incomingSprites.push({height:sprite.image.height, x:sprite.x, y:sprite.y, visible:sprite.visible});
    return result;
  };
  function checkArrival(label) {
    const added = incomingSprites.splice(0);
    assert.equal(added.filter(s => s.height === 96).length, 4, `${label}: resident attachments observed`);
    if (label === 'inn') assert.ok(added.some(s => s.height === 128), 'furnishings observed');
    assert.deepEqual(added.filter(s => s.visible && s.x === 0 && s.y === 0), [],
      `${label}: incoming sprites must not flash at the display origin`);
  }
  nextBank('inn');
  key('ArrowUp');
  await until(() => textOf(manager.display(0)).includes('Inn | Pos: 10,14') &&
    encounterGround._cells.size === 320, 'enter second Tiled map');
  checkArrival('inn');
  assert.equal(machine.host._graphics.bitmaps.entries.size, 64, 'transition swaps actor banks within image quota');
  assert.equal(encounterActors[2].visible, false, 'outdoor sign hidden indoors');
  assert.equal(encounterGround.cell(10, 15), 29, 'interior exit threshold');
  assert.equal(encounterGround.cell(5, 2), 22, 'first bedroom bed');
  assert.equal(encounterGround.cell(10, 2), 22, 'second bedroom bed');
  assert.equal(encounterGround.cell(5, 10), 24, 'front desk');
  assert.equal(encounterGround.cell(16, 3), 25, 'office desk');
  assert.equal(encounterGround.cell(15, 11), 26, 'dining tables');
  assert.equal(encounterGround.cell(7, 3), tileIndex(20, 5), 'north-south bedroom partition');
  assert.equal(encounterGround.cell(7, 6), tileIndex(30), 'three-way partition junction');
  assert.equal(encounterGround.cell(0, 0), tileIndex(32, 5), 'corner joins both boundary walls');
  const residents = manager.display(1).sprites.slice(3, 7);
  const raisedScenery = manager.display(1).sprites.slice(7);
  const blankets = raisedScenery.filter(sprite => sprite.image.height === 160);
  assert.equal(blankets.length, 2, 'two separately rendered blankets');
  assert.ok(raisedScenery.length > 30, 'east-west walls have raised faces');
  assert.ok(raisedScenery.length + 7 < 256, 'scenery fits sprite quota');
  const animatedDecor = raisedScenery.filter(sprite => sprite.image.height === 128 &&
    sprite.image.data.filter((value, index) => index % 4 === 3 && value > 0).length < 800);
  const pendulum = animatedDecor.find(sprite =>
    Math.abs(sprite.x - encounterGround.originX - 352) <= 2 &&
    sprite.y - encounterGround.originY === 384);
  const flames = animatedDecor.filter(sprite => sprite !== pendulum);
  assert.ok(pendulum, 'clock has a separate pendulum');
  assert.ok(flames.length >= 4, 'lanterns share separate flame sprites');
  const decorState = () => animatedDecor.map(sprite => [sprite.x, sprite.y, sprite.tint]);
  const originalDecor = decorState();
  const stationaryWalls = raisedScenery.filter(sprite => !animatedDecor.includes(sprite));
  const wallsBefore = stationaryWalls.map(sprite => [sprite.x, sprite.y, sprite.tint]);
  const animationImages = [...machine.host._graphics.bitmaps.entries.keys()];
  await until(() => pendulum.x !== originalDecor[animatedDecor.indexOf(pendulum)][0] &&
    flames.some(sprite => JSON.stringify(sprite.tint) !==
      JSON.stringify(originalDecor[animatedDecor.indexOf(sprite)][2])), 'pendulum swings and lanterns flicker');
  assert.deepEqual(stationaryWalls.map(sprite => [sprite.x, sprite.y, sprite.tint]), wallsBefore,
    'decorations animate without moving/tinting wall faces or blankets');
  assert.deepEqual([...machine.host._graphics.bitmaps.entries.keys()], animationImages,
    'decorative animation never allocates/rasterizes images');
  // Portable half-size CPU preview of the native bitmap planes and depth order.
  // This is not a screenshot/acceptance claim for the physical app.
  function innPreview(name) {
    const width = 640, height = 512, data = new Uint8ClampedArray(width * height * 4);
    const atlas = encounterGround.image;
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      const tile = encounterGround.cell(Math.floor(x / 32), Math.floor(y / 32));
      const sx = (tile % 8) * 64 + (x % 32) * 2;
      const sy = Math.floor(tile / 8) * 64 + (y % 32) * 2;
      data.set(atlas.data.subarray((sy * atlas.width + sx) * 4,
        (sy * atlas.width + sx) * 4 + 4), (y * width + x) * 4);
    }
    for (const sprite of [...manager.display(1).sprites].sort((a, b) => a.y - b.y)) {
      if (!sprite.visible) continue;
      const image = sprite.image;
      const left = Math.round((sprite.x - encounterGround.originX - image.width / 2) / 2);
      const top = Math.round((sprite.y - encounterGround.originY - image.height / 2) / 2);
      for (let y = 0; y < image.height / 2; y++) for (let x = 0; x < image.width / 2; x++) {
        const dx = left + x, dy = top + y;
        if (dx < 0 || dx >= width || dy < 0 || dy >= height) continue;
        const source = (y * 2 * image.width + x * 2) * 4, target = (dy * width + dx) * 4;
        const tint = sprite.tint || {r:255, g:255, b:255, a:255};
        const alpha = Math.round(image.data[source + 3] * tint.a / 255) / 255;
        const channels = [tint.r, tint.g, tint.b];
        for (let c = 0; c < 3; c++) data[target + c] =
          Math.round(Math.round(image.data[source + c] * channels[c] / 255) * alpha +
            data[target + c] * (1 - alpha));
        data[target + 3] = 255;
      }
    }
    writeTestArtifact(root, `${profile}-${name}`, encodePng({width, height, data}));
  }
  function assertOpaqueOverlap(actor, blanket, winner) {
    const a = actor.image, b = blanket.image;
    const ax = actor.x - a.width / 2, ay = actor.y - a.height / 2;
    const bx = blanket.x - b.width / 2, by = blanket.y - b.height / 2;
    let overlap = false;
    for (let y = 0; y < a.height && !overlap; y++) for (let x = 0; x < a.width; x++) {
      const u = Math.floor(ax + x - bx), v = Math.floor(ay + y - by);
      if (u < 0 || u >= b.width || v < 0 || v >= b.height) continue;
      if (a.data[(y * a.width + x) * 4 + 3] === 255 &&
          b.data[(v * b.width + u) * 4 + 3] === 255) { overlap = true; break; }
    }
    assert.ok(overlap, 'opaque actor pixels actually overlap blanket fabric');
    assert.equal(actor.y > blanket.y ? actor : blanket, winner,
      'the intended opaque pixels win the native ascending-y draw order');
  }
  assert.equal(residents.length, 4);
  const cleaner = residents[2], cleanerStart = [cleaner.x, cleaner.y];
  await until(() => cleaner.x !== cleanerStart[0] || cleaner.y !== cleanerStart[1], 'cleaner patrol indoors');
  key('p');
  await until(() => textOf(manager.display(0)).includes('Paused'), 'pause indoors');
  const pausedInn = residents.map(sprite => [sprite.x, sprite.y, sprite.image]);
  const pausedDecor = decorState(), pausedDecorWrites = positionWrites;
  let innTicks = 0;
  await until(() => ++innTicks > 80, 'paused inn ticks');
  assert.deepEqual(residents.map(sprite => [sprite.x, sprite.y, sprite.image]), pausedInn);
  assert.deepEqual(decorState(), pausedDecor, 'pause freezes pendulum and flames');
  assert.equal(positionWrites, pausedDecorWrites, 'paused scenery emits no position writes');
  key('p');
  await until(() => !textOf(manager.display(0)).includes('Paused'), 'resume inn');
  await until(() => JSON.stringify(decorState()) !== JSON.stringify(pausedDecor),
    'decorations resume after pause');
  key('F1');
  await until(() => textOf(manager.display(0)).includes('Controls'), 'open help over animated scenery');
  const helpDecor = decorState();
  let helpTicks = 0;
  await until(() => ++helpTicks > 80, 'help modal ticks');
  assert.deepEqual(decorState(), helpDecor, 'help freezes decorative animation');
  key('Escape');
  await until(() => !textOf(manager.display(0)).includes('Controls'), 'close help');
  async function walkTo(keyName, column, row) {
    key(keyName);
    await until(() => textOf(manager.display(0)).includes(`Pos: ${column},${row} `), `inn walk to ${column},${row}`);
  }
  for (let row = 13; row >= 7; row--) await walkTo('ArrowUp', 10, row);
  for (let column = 9; column >= 3; column--) await walkTo('ArrowLeft', column, 7);
  await walkTo('ArrowUp', 3, 6);
  await walkTo('ArrowUp', 3, 5);
  await settlePanel();
  assert.deepEqual(questMarks(), [], 'HUD excludes cells above the visible playfield');
  await walkTo('ArrowLeft', 2, 5);
  await walkTo('ArrowUp', 2, 4);
  await settlePanel();
  assert.deepEqual(residents.slice(0,2).map(s => [s.x,s.y,s.visible]), [[160,132,true],[288,132,true]], 'visible resident anchors');
  assert.deepEqual(questMarks(), [[20,5,'?'],[36,5,'!']], 'unheard clue and quest offer above Mara and Pip');
  const bothMarks = [[20,5,'?'],[36,5,'!']];
  const expectMarks = async (marks, reason) => {
    await settlePanel();
    assert.deepEqual(questMarks(), marks, reason);
  };
  key('p'); await until(() => shown('Paused'), 'pause with indicators');
  await expectMarks([], 'pause hides marks'); key('p'); await expectMarks(bothMarks, 'unpause restores');
  key('F10'); await until(() => shown('Restart (F2)'), 'quest marker menu');
  await expectMarks([], 'menu hides marks'); key('Escape'); await expectMarks(bothMarks, 'menu restores');
  key('q'); await until(() => shown('No quests yet.'), 'quest marker modal');
  await expectMarks([], 'dialog hides marks'); key('Escape'); await expectMarks(bothMarks, 'dialog restores');
  manager.layout(pageOf(640,600));
  await until(() => encounterGround.originY === 0, 'camera moves with larger viewport');
  await expectMarks([[20,9,'?'],[36,9,'!']], 'old cells cleared after projection changes');
  manager.layout(pageOf(320,240));
  await until(() => manager.display(0).cols === 40 && encounterGround.originY < -150, 'clip both residents');
  await expectMarks([], 'shrink removes clipped glyphs');
  manager.layout(pageOf(640,480));
  await until(() => manager.display(0).cols === 80 && encounterGround.originY === -42, 'restore viewport');
  await expectMarks(bothMarks, 'regrow restores marks');
  key('ArrowUp');
  await until(() => textOf(manager.display(0)).includes('Blocked by guest'), 'guest blocks player');
  key(' ');
  await until(() => textOf(manager.display(0)).includes('Mara, guest') &&
    textOf(manager.display(0)).includes('Try the east bank'), 'guest gives repeatable clue');
  const speechDecor = decorState();
  let decorSpeechTicks = 0;
  await until(() => ++decorSpeechTicks > 80, 'speech over animated scenery');
  assert.deepEqual(decorState(), speechDecor, 'speech freezes decorative animation');
  key('Escape');
  await until(() => !textOf(manager.display(0)).includes('Try the east bank'), 'close guest speech');
  await expectMarks([[36,5,'!']], 'Mara heard before Pip');
  assert.deepEqual(questNotes,[]);assert.ok(!shown('Journal updated: New clue'));
  await panel('q', 'No quests yet.');
  await walkTo('ArrowRight', 3, 4);
  await walkTo('ArrowRight', 4, 4);
  key(' ');
  await until(() => textOf(manager.display(0)).includes('Pip, child') &&
    textOf(manager.display(0)).includes('I lost my wooden keepsake'), 'child starts quest');
  key('Escape');
  await until(() => !textOf(manager.display(0)).includes('I lost my wooden keepsake'), 'close child speech');
  await expectMarks([], 'no offer after starting');
  await until(()=>shown("Quest started: Pip's keepsake"),'quest notice after speech',8000);
  assert.deepEqual(questNotes,audio?[240]:[]);
  key('p'); await until(()=>shown('Paused: P to resume'),'pause notice');
  await settlePanel(); assert.ok(!shown('Quest started:'));
  key('p'); await until(()=>shown('Quest started:'),'restore notice');
  manager.layout(pageOf(800,480));await settlePanel();
  await until(()=>shown('Quest started:'),'notice reflows on resize');
  manager.layout(pageOf(640,480));await settlePanel();
  await until(()=>shown('Quest started:'),'notice returns at 80 columns');
  await panel('q', 'Find the wooden keepsake', true);
  await panel('i', 'Inventory is empty.');
  // Enter the unoccupied bed from the side: the same depth ordering applies to
  // the player and residents, independent of frame/facing.
  await walkTo('ArrowRight', 5, 4);
  await walkTo('ArrowUp', 5, 3);
  const blanket = blankets.find(sprite => sprite.x - encounterGround.originX === 5 * 64 + 32);
  await until(()=>!shown('Quest started:'),'notice expires without blocking movement',8000);
  assert.ok(blanket, 'blanket follows camera over first bed');
  assert.ok(blanket.y > body.y, 'blanket draws after an occupant in its foot cell');
  assertOpaqueOverlap(body, blanket, blanket);
  // A resident uses exactly the same layer and anchor convention as the player.
  const guestPosition = [residents[0].x, residents[0].y];
  residents[0].x = body.x; residents[0].y = body.y;
  assertOpaqueOverlap(residents[0], blanket, blanket);
  [residents[0].x, residents[0].y] = guestPosition;
  assert.ok(blanket.image.data.some((value, index) => index % 4 === 3 && value === 0),
    'blanket keeps transparent padding around frame/pillow');
  innPreview('jrpg-inn-in-bed.png');
  key('p');
  await until(() => textOf(manager.display(0)).includes('Paused'), 'pause while in bed');
  const bedPositions = manager.display(1).sprites.map(sprite => [sprite.x, sprite.y]);
  let bedTicks = 0;
  await until(() => ++bedTicks > 80, 'paused bed ticks');
  assert.deepEqual(manager.display(1).sprites.map(sprite => [sprite.x, sprite.y]), bedPositions);
  key('p');
  await until(() => !textOf(manager.display(0)).includes('Paused'), 'resume in bed');
  await walkTo('ArrowUp', 5, 2);
  await walkTo('ArrowDown', 5, 3);
  await walkTo('ArrowDown', 5, 4);
  assert.ok(body.y > blanket.y, 'actor walking in front draws after blanket');
  assertOpaqueOverlap(body, blanket, body);
  innPreview('jrpg-inn-front-of-bed.png');
  await walkTo('ArrowLeft', 4, 4);
  await walkTo('ArrowLeft', 3, 4);
  for (let row = 5; row <= 7; row++) await walkTo('ArrowDown', 3, row);
  for (let row = 8; row <= 11; row++) await walkTo('ArrowDown', 3, row);
  await walkTo('ArrowRight', 4, 11);
  await walkTo('ArrowRight', 5, 11);
  key(' ');
  await until(() => textOf(manager.display(0)).includes('Orin, manager') &&
    textOf(manager.display(0)).includes('Welcome to Mosswater Inn!'), 'manager speaks at reception');
  key('Escape');
  await until(() => !textOf(manager.display(0)).includes('Welcome to Mosswater Inn!'), 'close manager speech');
  await walkTo('ArrowLeft', 4, 11);
  await walkTo('ArrowLeft', 3, 11);
  for (let row = 10; row >= 7; row--) await walkTo('ArrowUp', 3, row);
  for (let column = 4; column <= 10; column++) await walkTo('ArrowRight', column, 7);
  // Dining stools are legal standing/sitting cells; tables still block.
  for (let column = 11; column <= 16; column++) await walkTo('ArrowRight', column, 7);
  for (let row = 8; row <= 10; row++) await walkTo('ArrowDown', 16, row);
  await walkTo('ArrowLeft', 15, 10);
  key('ArrowDown');
  await until(() => textOf(manager.display(0)).includes('Blocked at 15,11'), 'table still blocks from stool');
  await walkTo('ArrowRight', 16, 10);
  await walkTo('ArrowRight', 17, 10);
  await walkTo('ArrowLeft', 16, 10);
  for (let row = 9; row >= 7; row--) await walkTo('ArrowUp', 16, row);
  for (let column = 15; column >= 10; column--) await walkTo('ArrowLeft', column, 7);
  for (let row = 8; row <= 14; row++) await walkTo('ArrowDown', 10, row);
  const ungriddedHall = encounterGround.image;
  key('g');
  await until(() => encounterGround.image !== ungriddedHall, 'building grid toggle');
  assert.equal(encounterGround.cell(7, 3), tileIndex(20, 5), 'grid preserves rotated wall');
  assert.equal(encounterGround.cell(7, 6), tileIndex(30), 'grid preserves wall junction');
  const gridImage = encounterGround.image;
  nextBank('searching');
  key('ArrowDown');
  await until(() => textOf(manager.display(0)).includes('Pos: 14,14') &&
    encounterGround._cells.size === 1024, 'leave inn to original doorstep');
  checkArrival('village');
  assert.equal(encounterGround.image, gridImage, 'grid setting survives map transition');
  assert.equal(machine.host._graphics.bitmaps.entries.size, 57);
  assert.equal(manager.display(1).sprites.length, 8, 'outgoing scenery released before searching marker');
  assert.equal(manager.display(1).sprites[2].visible, true, 'outdoor sign restored');
  assert.equal(encounterGround.cell(14, 13), 16, 'grid retains door tile');
  assert.equal(encounterGround.cell(12, 10), 6, 'grid retains roof tile');
  const keepsake = () => manager.display(1).sprites.find(sprite => sprite.image.width === 64 && sprite.image.height === 64);
  assert.ok(keepsake(), 'searching village has exactly one marker on the owned actor layer');
  const markerPixels = keepsake().image.data.slice();
  const markerPixel = (x, y) => Array.from(markerPixels.slice((y * 64 + x) * 4, (y * 64 + x) * 4 + 4));
  assert.deepEqual(markerPixel(0, 0), [0,0,0,0], 'transparent surround');
  assert.deepEqual(markerPixel(30, 32), [183,123,67,255], 'wood is visibly rasterized in compiled VM');
  assert.deepEqual(markerPixel(21, 32), [73,48,32,255], 'outline is distinct');
  assert.ok(markerPixel(40, 27)[0] > 230, 'small static pale glint');
  assert.equal(keepsake().x - encounterGround.originX, 544, 'marker follows terrain camera');
  assert.equal(keepsake().y - encounterGround.originY, 1312);
  await walkTo('ArrowDown', 14, 15);
  await walkTo('ArrowDown', 14, 16);
  for (let column = 13; column >= 8; column--) await walkTo('ArrowLeft', column, 16);
  await walkTo('ArrowDown', 8, 17);
  await walkTo('ArrowDown', 8, 18);
  assert.ok(!textOf(manager.display(0)).includes('Space: pick up wooden keepsake'), 'distance two has no pickup hint');
  key(' ');
  let refusedTicks = 0;
  await until(() => ++refusedTicks > 12, 'distance two pickup refusal');
  assert.ok(keepsake());
  await walkTo('ArrowDown', 8, 19);
  await until(() => textOf(manager.display(0)).includes('Space: pick up wooden keepsake'), 'cardinal pickup hint');
  const searchingImage = keepsake().image;
  await panel('q', 'Find the wooden keepsake', true);
  await until(() => shown('Space: pick up wooden keepsake'), 'journal restores pickup');
  key('i'); await until(() => shown('Inventory is empty.'), 'empty at pickup');
  // A worker can be halfway through staging a dialog after 25 host ticks.
  // The first wait returns before input dispatch; the next follows ui-render!
  // and console-flush. Sample at the barrier, never wait for a matching string.
  const beforeRecoveryCall = machine.host.syscall;
  const recovered = [];
  machine.host.syscall = function(number,...args) {
    const result = beforeRecoveryCall.call(this,number,...args);
    if (number === SYSCALL.wait_frame && result === 0)
      recovered.push([manager.display(0).cols, shown('Inventory is empty.'), shown('Space: pick up wooden keepsake')]);
    return result;
  };
  try {
    for (const width of [800,640]) {
      recovered.length = 0;
      manager.layout(pageOf(width,480)); keyboard.blur(); keyboard.focus();
      await until(() => recovered.length >= 3, 'inventory resize and recovery frame barriers');
      assert.deepEqual(recovered.slice(1,3), [[width/8,true,false],[width/8,true,false]], 'inventory restored on both frames');
      assert.ok(shown('Inventory is empty.') && !shown('Space: pick up wooden keepsake'));
      console.log(`inventory resize: ${width/8} columns, both post-dispatch frames verified`);
    }
  } finally { machine.host.syscall = beforeRecoveryCall; }
  key('Escape'); await until(() => shown('Space: pick up wooden keepsake'), 'resize recovery closes cleanly');
  key('g');
  await until(() => encounterGround.image !== gridImage, 'keepsake grid off');
  key('g');
  await until(() => encounterGround.image === gridImage, 'keepsake grid restored');
  assert.equal(keepsake().image, searchingImage, 'grid uses the same static marker image');
  for (const [width, height] of [[480,360], [960,720], [640,480]]) {
    manager.layout(pageOf(width, height));
    await until(() => keepsake().x - encounterGround.originX === 544 &&
      keepsake().y - encounterGround.originY === 1312 &&
      textOf(manager.display(0)).includes('Space: pick up wooden keepsake'), 'marker camera/resize/footer');
    assert.equal(keepsake().image, searchingImage, 'resize never rasterizes marker');
  }
  keyboard.blur(); keyboard.focus();
  await until(() => textOf(manager.display(0)).includes('Space: pick up wooden keepsake'), 'pickup recovery');
  assert.equal(keepsake().image, searchingImage);
  key('p');
  await until(() => textOf(manager.display(0)).includes('Paused: P to resume'), 'paused pickup footer');
  key('i'); key('q'); await settlePanel(); assert.ok(shown('Paused: P to resume') && !shown('Inventory is empty.') && !shown('Find the wooden keepsake'));
  key(' ');
  let pausePickupTicks = 0;
  await until(() => ++pausePickupTicks > 12, 'paused pickup refuses');
  assert.ok(keepsake());
  key('p');
  await until(() => textOf(manager.display(0)).includes('Space: pick up wooden keepsake'), 'unpaused pickup footer');
  key('F1');
  await until(() => textOf(manager.display(0)).includes('Controls'), 'help at keepsake');
  key('q'); key('i'); await until(() => shown('I: Inventory. Q: Quest Journal.'), 'discover shortcuts');
  assert.ok(!textOf(manager.display(0)).includes('Space: pick up wooden keepsake'), 'modal does not promise pickup');
  key('Escape');
  await until(() => textOf(manager.display(0)).includes('Space: pick up wooden keepsake'), 'modal close restores action');
  await walkTo('ArrowRight', 9, 19);
  assert.ok(!textOf(manager.display(0)).includes('Space: pick up wooden keepsake'), 'diagonal refuses');
  await walkTo('ArrowDown', 9, 20);
  await until(() => textOf(manager.display(0)).includes('Space: pick up wooden keepsake'), 'east-side adjacent pickup');
  await walkTo('ArrowLeft', 8, 20);
  await until(() => textOf(manager.display(0)).includes('Space: pick up wooden keepsake'), 'on-cell pickup');
  await walkTo('ArrowDown', 8, 21);
  assert.ok(body.y > keepsake().y, 'actor in front uses existing y depth, not marker foreground');
  await until(() => textOf(manager.display(0)).includes('Space: pick up wooden keepsake'), 'south-side pickup');
  key(' ');
  await until(() => textOf(manager.display(0)).includes('Inventory: Wooden keepsake'), 'atomic pickup');
  assert.equal(keepsake(), undefined, 'marker detached before pickup gameplay frame');
  await settlePanel(); assert.ok(shown('Item acquired: Wooden keepsake'), 'pickup has dedicated visible feedback');
  assert.deepEqual(questNotes,audio?[240,210]:[]);
  assert.equal(bitmapBank.entries.size + bitmapBank.retained.size, 56, 'picked-up marker backing truly freed');
  phase = 'outdoor';
  sampleCharges();
  for (let repeat = 0; repeat < 3; repeat++) key(' ');
  await panel('i', 'A little wooden treasure');
  await panel('q', 'Return the wooden keepsake');
  let repeatPickupTicks = 0;
  await until(() => ++repeatPickupTicks > 12, 'repeat pickup');
  assert.equal(textOf(manager.display(0)).match(/Inventory: Wooden keepsake/g)?.length, 1);
  for (let row = 20; row >= 16; row--) await walkTo('ArrowUp', 8, row);
  for (let column = 9; column <= 14; column++) await walkTo('ArrowRight', column, 16);
  await walkTo('ArrowUp', 14, 15);
  await walkTo('ArrowUp', 14, 14);
  nextBank('inn');
  key('ArrowUp');
  await until(() => textOf(manager.display(0)).includes('Inn | Pos: 10,14'), 'reenter inn from warm actor cache');
  assert.equal(machine.host._graphics.bitmaps.entries.size, 64);
  checkArrival('inn');
  assert.equal(keepsake(), undefined, 'carrying reentry never allocates marker');
  assert.ok(textOf(manager.display(0)).includes('Inventory: Wooden keepsake'));
  for (let row = 13; row >= 7; row--) await walkTo('ArrowUp', 10, row);
  for (let column = 9; column >= 3; column--) await walkTo('ArrowLeft', column, 7);
  for (let row = 6; row >= 4; row--) await walkTo('ArrowUp', 3, row);
  await walkTo('ArrowRight', 4, 4);
  await expectMarks([[36,5,'!']], 'turn-in on carrying reentry');
  key(' ');
  await until(() => textOf(manager.display(0)).includes('You found it! Thank you'), 'return acknowledges and consumes at opening');
  assert.ok(!textOf(manager.display(0)).includes('Inventory: Wooden keepsake'));
  key('Escape');
  await until(() => !textOf(manager.display(0)).includes('You found it! Thank you'), 'close return');
  await until(()=>shown('Quest complete:'),'completion notice');assert.deepEqual(questNotes,audio?[240,210,400]:[]);
  await expectMarks([], 'no remaining Pip or Mara marks; Orin is offscreen');
  key(' ');
  await until(() => textOf(manager.display(0)).includes('My wooden keepsake is home again'), 'completed speech remembers return');
  key('Escape');
  await until(() => !textOf(manager.display(0)).includes('My wooden keepsake is home again'), 'close completed speech');
  await panel('q', 'keepsake - Completed.');
  assert.deepEqual(questNotes,audio?[240,210,400]:[],'no duplicate reward');
  await panel('i', 'Inventory is empty.');
  console.log('compiled quest: Pip/Mara, searching across scenes, cardinal/on-cell/diagonal/distance-2, pause/modal, pickup/detach, inventory, return and repeat acknowledgment passed');
  await errandJourney({standalone:false,key,until,settle:settlePanel,text:()=>textOf(manager.display(0)),
    move:(dir,x,y)=>walkTo('Arrow'+dir,x,y),
    mark:visible=>expectMarks(visible?[[44,11,'!']]:[],'Orin reception marker'),
    cross:async inn=>{
      nextBank(inn?'inn':'outdoor');key(inn?'ArrowUp':'ArrowDown');
      await until(()=>shown(inn?'Inn | Pos: 10,14 ':'Pos: 14,14 '),'errand door');
      checkArrival(inn?'inn':'village');assert.equal(bitmapBank.entries.size,inn?64:56);
    }});
  assert.deepEqual(questNotes,audio?[240,210,400,240,180,400]:[],'three distinct errand cues, no duplicate');
  nextBank('outdoor');
  key('F2');
  await until(() => textOf(manager.display(0)).includes('Pos: 9,15') &&
    encounterGround._cells.size === 1024, 'restart indoors returns to outdoor spawn');
  await until(() => textOf(terminal).includes('stale-return-replayed'), 'replay actual return callback after F2');
  checkArrival('restart');
  layer.add = addIncoming;
  assert.equal(encounterGround.cell(14, 13), 16, 'restart retains town hall');
  assert.equal(keepsake(), undefined);
  assert.ok(!textOf(manager.display(0)).includes('Inventory: Wooden keepsake'));
  assert.ok(!textOf(manager.display(0)).includes('Quest: wooden keepsake returned'));
  assert.equal(bitmapBank.entries.size + bitmapBank.retained.size, 56, 'F2 clears completion and scene art');
  console.log('compiled stale callback: acknowledgment and cancellation replay after F2 preserved reset state');
  await panel('q', 'No quests yet.');
  await panel('i', 'Inventory is empty.');
  // Second journey in the same run: Pip before Mara after F2.
  await walkTo('ArrowDown', 9, 16);
  for (let x = 10; x <= 14; x++) await walkTo('ArrowRight', x, 16);
  await walkTo('ArrowUp', 14, 15); await walkTo('ArrowUp', 14, 14);
  nextBank('inn'); key('ArrowUp');
  await until(() => shown('Inn | Pos: 10,14'), 'journal second visit');
  for (let y = 13; y >= 7; y--) await walkTo('ArrowUp', 10, y);
  for (let x = 9; x >= 3; x--) await walkTo('ArrowLeft', x, 7);
  for (let y = 6; y >= 4; y--) await walkTo('ArrowUp', 3, y);
  await walkTo('ArrowRight', 4, 4);
  key(' '); await until(() => shown('I lost my wooden keepsake'), 'Pip first');
  key('i'); key('q'); await settlePanel(); assert.ok(shown('I lost my wooden keepsake'));
  key('Escape'); await until(() => !shown('I lost my wooden keepsake'), 'close Pip');
  await expectMarks([[20,5,'?']], 'Pip first leaves the clue');
  await panel('q', 'Find the wooden keepsake');
  await walkTo('ArrowLeft', 3, 4); await walkTo('ArrowLeft', 2, 4);
  for (let i = 0; i < 2; i++) {
    key(' '); await until(() => shown('Try the east bank'), 'Mara after Pip');
    key('Escape'); await until(() => !shown('Try the east bank'), 'close Mara');
    await expectMarks([], 'no repeat clue mark');
    assert.deepEqual(questNotes,audio?[240,210,400,240,180,400,240,180]:[]);
    if(i===0)await until(()=>shown('Journal updated: New clue')&&!shown('Quest started:'),'clue replaces start');
    await panel('q', 'Find the wooden keepsake', true);
  }
  console.log('compiled journal: both conversation orders, repeated clues, state views, F2 and stale Mara callback passed');
  console.log('quest cues in ms',questNotes,'notice lifecycle passed');
  key('Escape');
  await until(() => terminal.consoleInput.line !== null && manager.display(0).mode === 0, 'exit encounter');
  phase = 'outdoor';
  assert.equal(machine.host._graphics.bitmaps.bytes, 0);
  assert.equal(machine.host._graphics.sprites.entries.size, 0);
  console.log('compiled interactions: NPC collision, sign tie, canned speech, modal freeze, vacated-cell entry and restart passed');
  if(audio)assert.equal(audio.voices.size,0,'no owned voice after exit');
  console.log('compiled inn: entry/exit/reentry, two bedrooms/reception/office/dining, actors/speech/collision/pause, grid, quota and indoor restart passed');
  console.log('compiled decorations: pendulum swing, staggered lantern flicker, fixed walls, pause/help/speech freeze and image reuse passed');
  for (const character of '(run-file "/home/transition-fixture.lisp")') key(character);
  key('Enter');
  await until(() => manager.display(0) instanceof TextDisplay &&
    textOf(manager.display(0)).includes('Pos: 14,14') &&
    manager.display(1).sprites?.length === 7, 'prepare cancellable transition');
  nextBank('inn'); key('ArrowUp');
  await until(() => shown('Inn | Pos: 10,14'), 'prepare visible glyph reset');
  for (let y = 13; y >= 7; y--) await walkTo('ArrowUp', 10, y);
  for (let x = 9; x >= 3; x--) await walkTo('ArrowLeft', x, 7);
  await walkTo('ArrowUp',3,6); await walkTo('ArrowUp',3,5); await walkTo('ArrowUp',3,4);
  await expectMarks(bothMarks, 'fresh run restores eligibility before reset');
  const originalCall = machine.host.syscall;
  let loadingFrames = 0, leakedFrames = 0;
  machine.host.syscall = function(number,...args) {
    const result = originalCall.call(this,number,...args);
    if (number === SYSCALL.wait_frame && result === 0 && shown('Loading JRPG scene')) {
      loadingFrames++;
      if (questMarks().length) leakedFrames++;
    }
    return result;
  };
  nextBank('outdoor'); key('F2');
  // Only initial fixture entry is shortened. F2 reads the Tiled spawn.
  await until(() => shown('Pos: 9,15') && !shown('Loading JRPG scene') &&
    manager.display(2)._cells.size === 1024, 'F2 with markers');
  machine.host.syscall = originalCall;
  assert.ok(loadingFrames >= 48, 'actor loading presentations observed');
  assert.equal(leakedFrames, 0, 'no stale marker in any reset loading presentation');
  await expectMarks([], 'no indoor symbols after F2');
  assert.ok(!shown('Quest complete:'));
  assert.equal(bitmapBank.entries.size + bitmapBank.retained.size + bitmapBank.reservedEntries, 56);
  key('Escape');
  await until(() => terminal.consoleInput.line !== null && manager.display(0).mode === 0, 'exit marker reset run');
  assert.equal(bitmapBank.bytes + bitmapBank.reservedBytes, 0);
  // Restore the original cancellation scenario at its explicit shortcut start.
  for (const character of '(run-file "/home/transition-fixture.lisp")') key(character);
  key('Enter');
  await until(() => manager.display(0) instanceof TextDisplay && shown('Pos: 14,14') &&
    manager.display(1).sprites?.length === 7, 'fresh cancellation fixture');
  console.log(`compiled indicators: visibility, camera, resize, menus, clue order, turn-in and ${loadingFrames} reset loading frames passed`);
  nextBank('inn');
  key('ArrowUp');
  await until(() => textOf(manager.display(0)).includes('Loading guest frame 4/12'), 'partial incoming actor allocation');
  key('i'); key('q');
  key('Escape');
  await until(() => terminal.consoleInput.line !== null && manager.display(0).mode === 0, 'cancel transition safely');
  assert.equal(machine.host._graphics.bitmaps.bytes, 0);
  assert.equal(machine.host._graphics.sprites.entries.size, 0);
  assert.equal(machine.host._graphics.tiles.entries.size, 0);
  assert.equal(machine.host._graphics.displays.entries.size, 0);
  console.log('compiled transitions: cancellation during incoming actor loading releases both populations and all owned layers');
  phase = 'outdoor';
  const spriteBank = machine.host._graphics.sprites;
  const spritePrepare = spriteBank.prepare.bind(spriteBank);
  let fault = '', injected = 0, cacheWriteRefusals = 0, incoming = false;
  const isMarker = image => image?.width === 64 && image?.height === 64;
  const allocationTarget = (width, height) => width === 64 && (
    (fault === 'marker-allocation' && !incoming && height === 64) ||
    (fault === 'furnishing-allocation' && incoming && height === 128) ||
    (fault === 'actor-allocation' && incoming && height === 96));
  const countedRoom = bitmapBank.room;
  bitmapBank.room = (width, height, limit = 64) => {
    if (allocationTarget(width, height)) {
      injected++; throw new Error(`injected ${fault}`);
    }
    return countedRoom(width, height, limit);
  };
  const countedCommit = bitmapBank.commit;
  bitmapBank.commit = (image, id, limit = 64) => {
    const result = countedCommit(image, id, limit);
    if (fault === 'cancel-furnishing-after' && incoming && image.width === 64 && image.height === 128) {
      injected++; key('Escape');
    }
    return result;
  };
  spriteBank.prepare = (target, op, bytes, display) => {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const image = op === 300 ? bitmapBank.entries.get(view.getUint32(0, true)) :
      (op === 312 || op === 313 ? spriteBank.entries.get(view.getUint32(0, true))?.sprite.image :
        spriteBank.entries.get(target)?.sprite.image);
    if (fault === 'marker-attachment' && op === 312 && isMarker(image)) {
      injected++; throw new Error('injected marker attachment');
    }
    const effect = spritePrepare(target, op, bytes, display);
    return () => {
      effect();
      if (fault === 'cancel-marker-after' && op === 312 && isMarker(image)) {
        injected++; key('Escape');
      }
    };
  };
  const ordinaryCodec = machine.host.bitmapFiles.codec;
  machine.host.bitmapFiles.codec = {
    encode(image) {
      if (fault === 'marker-cache-write' && isMarker(image)) {
        injected++; cacheWriteRefusals++; throw new Error('injected marker cache write refusal');
      }
      return ordinaryCodec.encode(image);
    },
    async decode(bytes, live) {
      const image = await ordinaryCodec.decode(bytes, live);
      // PNG loads reserve via room(1, 1). Force only the targeted image down
      // the raster fallback; only a real size-specific room refusal counts.
      if (allocationTarget(image.width, image.height))
        throw new Error(`force raster fallback for ${fault}`);
      if ((fault === 'marker-decode' || fault === 'marker-cache-write') && isMarker(image)) {
        injected++; throw new Error('injected marker decode refusal');
      }
      return image;
    },
  };
  const releaseBitmap = bitmapBank.release.bind(bitmapBank);
  let refusedMarkerId = null;
  bitmapBank.release = id => {
    if (fault === 'marker-release' && isMarker(bitmapBank.entries.get(id))) {
      refusedMarkerId = id;
      injected++;
      throw new Error('persistent marker release refusal');
    }
    return releaseBitmap(id);
  };
  const cleanQuestRun = label => {
    assert.equal(bitmapBank.entries.size, 0, `${label}: no published image`);
    assert.equal(bitmapBank.reservedBytes, 0, `${label}: no pending bitmap bytes`);
    assert.equal(bitmapBank.bytes, 0, `${label}: owned and retained backing freed`);
    assert.equal(bitmapBank.retained.size, 0);
    assert.equal(bitmapBank.reservedEntries, 0);
    for (const bank of [spriteBank, machine.host._graphics.tiles, machine.host._graphics.displays])
      assert.equal(bank.entries.size, 0, `${label}: no orphan resource`);
    for (const slot of [0,1,2]) assert.equal(manager.display(slot).mode, 0);
  };
  // A successful cold marker establishes the real PNG for decode-fallback tests.
  // Each subsequent run starts fresh; no state/graphics handle is retained.
  for (const scenario of ['warm-marker', 'marker-decode', 'marker-allocation',
    'marker-attachment', 'actor-allocation', 'furnishing-allocation', 'cancel-furnishing-after',
    'cancel-marker-before', 'cancel-marker-after', 'marker-cache-write', 'marker-release', 'fresh-after-refusal']) {
    const refusedBefore = textOf(terminal).split('keepsake-fixture-refused').length;
    fault = ''; injected = 0; cacheWriteRefusals = 0; incoming = false;
    for (const character of '(run-file "/home/keepsake-fixture.lisp")') key(character);
    key('Enter');
    await until(() => manager.display(0) instanceof TextDisplay &&
      textOf(manager.display(0)).includes('Pos: 14,14') &&
      manager.display(1).sprites?.length === 7, `${scenario}: fresh outdoor start`);
    fault = scenario; incoming = true;
    nextBank('inn');
    key('ArrowUp');
    if (['actor-allocation', 'furnishing-allocation', 'cancel-furnishing-after'].includes(scenario)) {
      await until(() => terminal.consoleInput.line !== null && manager.display(0).mode === 0,
        `${scenario}: incoming failure unwinds`);
    } else {
      await until(() => textOf(manager.display(0)).includes('Inn | Pos: 10,14'), `${scenario}: enter inn`);
      key(' ');
      await until(() => textOf(manager.display(0)).includes('I lost my wooden keepsake'), `${scenario}: Pip starts search`);
      key('Escape');
      await until(() => !textOf(manager.display(0)).includes('I lost my wooden keepsake'), `${scenario}: close speech`);
      incoming = false;
      nextBank('searching');
      key('ArrowDown');
      if (scenario === 'cancel-marker-before') {
        await until(() => textOf(manager.display(0)).includes('Loading wooden keepsake'), 'marker preparation boundary');
        injected++; key('Escape');
      }
      if (['marker-allocation', 'marker-attachment', 'cancel-marker-before', 'cancel-marker-after'].includes(scenario)) {
        await until(() => terminal.consoleInput.line !== null && manager.display(0).mode === 0,
          `${scenario}: marker failure/cancel unwinds`);
      } else {
        await until(() => textOf(manager.display(0)).includes('Pos: 14,14') &&
          manager.display(1).sprites.some(sprite => isMarker(sprite.image)), `${scenario}: visible safe marker`);
        assert.equal(bitmapBank.entries.size + bitmapBank.retained.size, 57);
        if (scenario === 'marker-cache-write') assert.equal(cacheWriteRefusals, 1, 'optional cache write actually refused once');
        key('Escape');
        await until(() => terminal.consoleInput.line !== null && manager.display(0).mode === 0, `${scenario}: exit`);
      }
    }
    if (scenario === 'fresh-after-refusal') assert.equal(injected, 0);
    else if (scenario !== 'warm-marker') assert.ok(injected > 0, `${scenario}: injection reached actual boundary`);
    if (['marker-allocation', 'marker-attachment', 'actor-allocation', 'furnishing-allocation'].includes(scenario))
      assert.ok(textOf(terminal).split('keepsake-fixture-refused').length > refusedBefore,
        `${scenario}: failure reported rather than unwinnable gameplay`);
    if (scenario === 'marker-release') {
      assert.ok(textOf(terminal).split('keepsake-fixture-refused').length > refusedBefore,
        'persistent cleanup failure must be reported to the caller');
      assert.deepEqual([...bitmapBank.entries.keys()], [refusedMarkerId]);
      assert.equal(bitmapBank.bytes, 64 * 64 * 4);
      assert.equal(bitmapBank.retained.size + bitmapBank.reservedEntries + bitmapBank.references.size, 0);
      for (const bank of [spriteBank, machine.host._graphics.tiles, machine.host._graphics.displays])
        assert.equal(bank.entries.size, 0, 'cleanup continues past refused image');
      console.log('compiled refusal: error surfaced; only refused marker remains (16384 bytes); harness now releases it');
      // The application exited with the charge still present. Only the test host
      // may reclaim this intentionally stranded image before the next run.
      releaseBitmap(refusedMarkerId);
    }
    cleanQuestRun(scenario);
    if (scenario === 'marker-release') await checkRestore('release-done');
    assert.equal(destination, null, `${scenario}: destination allocated`);
    phase = 'outdoor';
  }
  fault = '';
  bitmapBank.release = releaseBitmap;
  bitmapBank.commit = countedCommit;
  spriteBank.prepare = spritePrepare;
  bitmapBank.room = countedRoom;
  machine.host.bitmapFiles.codec = ordinaryCodec;
  console.log('compiled keepsake faults: decode fallback, allocation/attachment unwind, cache-write fallback, incoming actor/furnishing failures, cancel before/after marker; fresh runs and retained backing clean');
  // Cancel after villager frames have begun allocating, not just before setup.
  for (const character of '(run-file "/home")') key(character);
  key('Enter');
  await until(() => manager.display(0) instanceof TextDisplay &&
    textOf(manager.display(0)).includes('Loading villager-1 frame'), 'villager loading');
  key('Escape');
  await until(() => terminal.consoleInput.line !== null && manager.display(0).mode === 0, 'cancel partial population');
  assert.equal(machine.host._graphics.bitmaps.bytes, 0);
  assert.equal(machine.host._graphics.sprites.entries.size, 0);
  assert.equal(machine.host._graphics.displays.entries.size, 0);
  // Leave too little image quota for the last villager; preserve caller images.
  const bitmaps = machine.host._graphics.bitmaps;
  phase = 'caller';
  await checkRestore('cancel-done');
  assert.deepEqual([...gameplayRequests],[requested]);
  const callerCount = requested - 52; // retain the original twelve at the default limit
  const caller = Array.from({length:callerCount}, () => bitmaps.add({
    width:1, height:1, data:new Uint8ClampedArray([1,2,3,255]),
  },requested));
  for (const character of '(guard (e (else (display "\\nquota-refused\\n"))) (jrpg-run!))') key(character);
  key('Enter');
  await until(() => terminal.consoleInput.line !== null &&
    textOf(terminal).split('\n').some(line => line.trim() === 'quota-refused'), 'partial villager quota refusal');
  assert.equal(bitmaps.entries.size, callerCount);
  assert.deepEqual([...bitmaps.entries.keys()],caller);
  await checkRestore('refusal-done');
  assert.equal(machine.host._graphics.sprites.entries.size, 0);
  assert.equal(machine.host._graphics.tiles.entries.size, 0);
  assert.equal(machine.host._graphics.displays.entries.size, 0);
  for (const slot of [0,1,2]) assert.equal(manager.display(slot).mode, 0);
  for (const id of caller) bitmaps.release(id);
  if (audio) {
    await command("(begin (define sound-check (%jrpg-make-sounds)) 'bank-ready)",'bank-ready');
    const starts=()=>audio.events.filter(event=>event.kind==='start').length;
    const originalStarts=starts();
    await command("(begin (vector-set! sound-check 2 #f) (%jrpg-play-sound! sound-check 'quest-start 1) 'muted-ok)",'muted-ok');
    assert.equal(starts(),originalStarts);
    audio.status='blocked';
    await command("(begin (vector-set! sound-check 2 #t) (%jrpg-play-sound! sound-check 'quest-start 2) 'blocked-ok)",'blocked-ok');
    assert.equal(starts(),originalStarts);
    audio.status='ready';
    await command("(begin (%jrpg-play-sound! sound-check 'quest-done 3) (%jrpg-play-sound! sound-check 'step 150) 'protected-ok)",'protected-ok');
    assert.equal(starts(),originalStarts+1);assert.equal(audio.voices.size,1);
    await command("(begin (%jrpg-stop-sounds! sound-check) 'stopped-ok)",'stopped-ok');
    assert.equal(audio.voices.size,0);
    let refusals=0;const ordinary=audio.start;
    audio.start=()=>{refusals++;throw Error('test audio refusal')};
    await command("(begin (%jrpg-play-sound! sound-check 'quest-pickup 200) (vector-ref sound-check 4))",'refused');
    audio.start=ordinary;assert.equal(refusals,1);assert.equal(audio.voices.size,0);
    console.log('recorded mute, blocked device, quest voice precedence, stop and refusal passed');
  }
  console.log('compiled graphics: four villagers/patrols/pause, foot sorting, restart, repeat/cancel/quota cleanup passed');
  console.log('compiled scene charges:', JSON.stringify({peaks, bytePeaks, handoffs:handoffs.length}));
  assert.equal(destination, null);
  assert.ok(handoffs.length >= 5);
  for (const counts of handoffs) assert.deepEqual(counts, [8, 0, 0], 'only shared images before incoming bank');
  assert.deepEqual(peaks, {outdoor:56, searching:57, inn:64, caller:requested});
  assert.equal(bitmapBank.bytes + bitmapBank.reservedBytes, 0);
  console.log(`compiled ownership: peak ${bitmapPeak}/64 images including retained backing, retained-at-allocation peak ${retainedPeak}, ${acceptedImages} accepted images`);
  console.log(`runtime harness: ${assertions} assertions passed; game-source line coverage UNVERIFIED`);
} finally {
  Object.defineProperty(Sprite.prototype, 'x', oldX);
  Object.defineProperty(Sprite.prototype, 'y', oldY);
  if (!machine.host.halted) machine.host.syscall(SYSCALL.exit, 0);
  for (const port of ports) port.terminate();
}

}
