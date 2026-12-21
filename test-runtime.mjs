// Both evaluators plus compiled graphics with a synthetic canvas/keyboard; no OS audio.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { writeTestArtifact } from './tools/write-test-artifact.mjs';
import { compiledKernel, typeLines } from '../wdos/tools/cog-transcripts.mjs';
import { APP_CONFIG } from '../wdos/tools/app-config.mjs';
import { createRoot } from '../wdos/src/fs/root.js';
import { seedRoot } from '../wdos/src/fs/seed.js';
import { COG_LIBRARY, createCogKernel } from '../wdos/src/cog/kernel.js';
import { SEED_FILES } from '../wdos/src/cog/programs.js';
import { DisplayManager } from '../wdos/src/display/manager.js';
import { TextDisplay } from '../wdos/src/display/text.js';
import { SolidColorDisplay } from '../wdos/src/display/solid-color.js';
import { PixelDisplay } from '../wdos/src/display/pixel.js';
import { Sprite, SpriteDisplay } from '../wdos/src/display/sprite.js';
import { TileDisplay } from '../wdos/src/display/tile.js';
import { encodePng } from '../wdos/src/os/png.js';
import { Machine, SYSCALL } from '../wdos/src/os/index.js';
import { ATLAS, makeKeyboard, makeCanvas, pageOf } from '../wdos/tools/paces-fixtures.mjs';

const root = fileURLToPath(new URL('.', import.meta.url));
const files = {};
function seed(relative = '') {
  for (const entry of readdirSync(join(root, relative), { withFileTypes: true })) {
    const path = join(relative, entry.name);
    if (entry.isDirectory() && entry.name === 'assets') seed(path);
    else if (entry.isDirectory() && relative.startsWith('assets')) seed(path);
    else if (entry.isDirectory() && entry.name === 'vendor') seed(path);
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
function projectVfs() {
  const vfs = createRoot();
  const seeded = seedRoot(vfs, [
    ...SEED_FILES,
    ...COG_LIBRARY.map(path => [`/${path}`, readFileSync(new URL(`../wdos/${path}`, import.meta.url), 'utf8')]),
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
    readLib:path => readFileSync(new URL(`../wdos/${path}`, import.meta.url), 'utf8'),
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
const machine = new Machine({ terminal, kernel: compiledKernel(false, ports), vfs: projectVfs() });
const codec = machine.host.bitmapFiles.codec;
let pngWrites = 0, pngReads = 0;
const cachedPixels = [];
machine.host.bitmapFiles.codec = {
  encode(image) {
    pngWrites++;
    if (pngWrites <= 64) cachedPixels.push(image.data.slice());
    return codec.encode(image);
  },
  async decode(bytes, live) {
    const index = pngReads++;
    const image = await codec.decode(bytes, live);
    if (index < 64) assert.deepEqual(image.data, cachedPixels[index],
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
const key = name => { keyboard.key(name); keyboard.release(name); };
async function until(predicate, label, timeout = 60000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    machine.tick();
    await new Promise(resolve => setTimeout(resolve, 2));
    if (predicate()) return;
  }
  throw new Error(`${label}: ${textOf(terminal)}\n${manager.display(0) instanceof TextDisplay
    ? textOf(manager.display(0)) : ''}\nimages=${machine.host._graphics.bitmaps.entries.size}`);
}
try {
  machine.boot();
  await until(() => terminal.consoleInput.line !== null, 'boot');
  for (let repeat = 0; repeat < 2; repeat++) {
    const initialFullMaps = fullMaps, initialPatches = patches;
    const initialWrites = pngWrites, initialReads = pngReads;
    const loadingStarted = performance.now();
    for (const character of '(run-file "/home")') key(character);
    key('Enter');
    await until(() => manager.display(0) instanceof TextDisplay &&
      textOf(manager.display(0)).includes('Pos: 9,15') &&
      // Cold artwork generation can exceed a minute on a busy machine. This
      // test-only allowance does not extend VS Code's interactive boot deadline.
      manager.display(1).sprites?.length === 7, 'Tiled scene', repeat === 0 ? 180000 : 60000);
    const ground = manager.display(2);
    const population = manager.display(1).sprites.slice(3);
    assert.equal(population.length, 4);
    assert.equal(machine.host._graphics.bitmaps.entries.size, 64, 'scene fits the 64-image budget');
    assert.ok(manager.display(1).sortByY);
    assert.equal(fullMaps, initialFullMaps + 1);
    assert.equal(pngWrites - initialWrites, repeat === 0 ? 64 : 0,
      'cold run saves all artwork; warm run generates/saves no artwork');
    assert.equal(pngReads - initialReads, repeat === 0 ? 0 : 64,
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
  key('ArrowDown');
  await until(() => textOf(manager.display(0)).includes('Pos: 9,16'), 'approach villager from the side');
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
  key('ArrowUp');
  await until(() => textOf(manager.display(0)).includes('Inn | Pos: 10,14') &&
    encounterGround._cells.size === 320, 'enter second Tiled map');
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
    writeTestArtifact(root, name, encodePng({width, height, data}));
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
  await walkTo('ArrowLeft', 2, 5);
  await walkTo('ArrowUp', 2, 4);
  key('ArrowUp');
  await until(() => textOf(manager.display(0)).includes('Blocked by guest'), 'guest blocks player');
  key(' ');
  await until(() => textOf(manager.display(0)).includes('Mara, guest') &&
    textOf(manager.display(0)).includes('My child and I'), 'guest speaks');
  const speechDecor = decorState();
  let decorSpeechTicks = 0;
  await until(() => ++decorSpeechTicks > 80, 'speech over animated scenery');
  assert.deepEqual(decorState(), speechDecor, 'speech freezes decorative animation');
  key('Escape');
  await until(() => !textOf(manager.display(0)).includes('My child and I'), 'close guest speech');
  await walkTo('ArrowRight', 3, 4);
  await walkTo('ArrowRight', 4, 4);
  key(' ');
  await until(() => textOf(manager.display(0)).includes('Pip, child') &&
    textOf(manager.display(0)).includes('I counted all the ponds'), 'child speaks');
  key('Escape');
  await until(() => !textOf(manager.display(0)).includes('I counted all the ponds'), 'close child speech');
  // Enter the unoccupied bed from the side: the same depth ordering applies to
  // the player and residents, independent of frame/facing.
  await walkTo('ArrowRight', 5, 4);
  await walkTo('ArrowUp', 5, 3);
  const blanket = blankets.find(sprite => sprite.x - encounterGround.originX === 5 * 64 + 32);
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
  key('ArrowDown');
  await until(() => textOf(manager.display(0)).includes('Pos: 14,14') &&
    encounterGround._cells.size === 1024, 'leave inn to original doorstep');
  assert.equal(encounterGround.image, gridImage, 'grid setting survives map transition');
  assert.equal(machine.host._graphics.bitmaps.entries.size, 64);
  assert.equal(manager.display(1).sprites.length, 7, 'outgoing scenery detached and released');
  assert.equal(manager.display(1).sprites[2].visible, true, 'outdoor sign restored');
  assert.equal(encounterGround.cell(14, 13), 16, 'grid retains door tile');
  assert.equal(encounterGround.cell(12, 10), 6, 'grid retains roof tile');
  key('ArrowUp');
  await until(() => textOf(manager.display(0)).includes('Inn | Pos: 10,14'), 'reenter inn from warm actor cache');
  assert.equal(machine.host._graphics.bitmaps.entries.size, 64);
  key('F2');
  await until(() => textOf(manager.display(0)).includes('Pos: 9,15') &&
    encounterGround._cells.size === 1024, 'restart indoors returns to outdoor spawn');
  assert.equal(encounterGround.cell(14, 13), 16, 'restart retains town hall');
  key('Escape');
  await until(() => terminal.consoleInput.line !== null && manager.display(0).mode === 0, 'exit encounter');
  assert.equal(machine.host._graphics.bitmaps.bytes, 0);
  assert.equal(machine.host._graphics.sprites.entries.size, 0);
  console.log('compiled interactions: NPC collision, sign tie, canned speech, modal freeze, vacated-cell entry and restart passed');
  console.log('compiled inn: entry/exit/reentry, two bedrooms/reception/office/dining, actors/speech/collision/pause, grid, quota and indoor restart passed');
  console.log('compiled decorations: pendulum swing, staggered lantern flicker, fixed walls, pause/help/speech freeze and image reuse passed');
  for (const character of '(run-file "/home/transition-fixture.lisp")') key(character);
  key('Enter');
  await until(() => manager.display(0) instanceof TextDisplay &&
    textOf(manager.display(0)).includes('Pos: 14,14') &&
    manager.display(1).sprites?.length === 7, 'prepare cancellable transition');
  key('ArrowUp');
  await until(() => textOf(manager.display(0)).includes('Loading guest frame 4/12'), 'partial incoming actor allocation');
  key('Escape');
  await until(() => terminal.consoleInput.line !== null && manager.display(0).mode === 0, 'cancel transition safely');
  assert.equal(machine.host._graphics.bitmaps.bytes, 0);
  assert.equal(machine.host._graphics.sprites.entries.size, 0);
  assert.equal(machine.host._graphics.tiles.entries.size, 0);
  assert.equal(machine.host._graphics.displays.entries.size, 0);
  console.log('compiled transitions: cancellation during incoming actor loading releases both populations and all owned layers');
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
  const caller = Array.from({length:12}, () => bitmaps.add({
    width:1, height:1, data:new Uint8ClampedArray([1,2,3,255]),
  }));
  for (const character of '(guard (e (else (display "\\nquota-refused\\n"))) (jrpg-run!))') key(character);
  key('Enter');
  await until(() => terminal.consoleInput.line !== null &&
    textOf(terminal).split('\n').some(line => line.trim() === 'quota-refused'), 'partial villager quota refusal');
  assert.equal(bitmaps.entries.size, 12);
  assert.equal(machine.host._graphics.sprites.entries.size, 0);
  assert.equal(machine.host._graphics.tiles.entries.size, 0);
  assert.equal(machine.host._graphics.displays.entries.size, 0);
  for (const slot of [0,1,2]) assert.equal(manager.display(slot).mode, 0);
  for (const id of caller) bitmaps.release(id);
  console.log('compiled graphics: four villagers/patrols/pause, foot sorting, restart, repeat/cancel/quota cleanup passed');
} finally {
  Object.defineProperty(Sprite.prototype, 'x', oldX);
  Object.defineProperty(Sprite.prototype, 'y', oldY);
  if (!machine.host.halted) machine.host.syscall(SYSCALL.exit, 0);
  for (const port of ports) port.terminate();
}
