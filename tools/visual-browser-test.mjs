#!/usr/bin/env node
/**
 * Real Chrome UI tests, independent of production-mobile/campaign tests.
 * Run: node tools/visual-browser-test.mjs
 * Optional: --screenshots-only, --wait-ms=300000, --url=http://127.0.0.1:5188
 * Dependencies are read from D; every browser/test artifact goes to visual-research.
 * The application is not rewritten or supplied with replacement controls/handlers.
 */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { access, mkdir, readFile, writeFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const project = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const research = path.resolve(project, '..', 'visual-research');
const args = process.argv.slice(2);
const option = (name, fallback) => args.find(value => value.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback;
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const output = path.join(research, 'renders', 'visual-browser-tests', `${stamp}-${process.pid}`);
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const exists = async filename => access(filename).then(() => true, () => false);
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const viewports = [
  { label: 'desktop', width: 1440, height: 900, mobile: false },
  { label: '390x844', width: 390, height: 844, mobile: true },
  { label: '844x390', width: 844, height: 390, mobile: true },
  { label: '568x320', width: 568, height: 320, mobile: true },
];
const report = { startedAt: new Date().toISOString(), target: 'current source / actual entry controls', output, tests: [], firstLook: [] };

async function dependencies() {
  const candidates = [
    process.env.VISUAL_TEST_PLAYWRIGHT,
    path.join(project, 'outputs/browser-deps/node_modules/playwright/index.mjs'),
    path.join(project, 'outputs/browser-deps/node_modules/playwright-core/index.mjs'),
    path.resolve(project, '../outputs/browser-deps/node_modules/playwright/index.mjs'),
    path.join(project, 'node_modules/playwright/index.mjs'),
    path.join(project, 'node_modules/playwright-core/index.mjs'),
  ].filter(Boolean);
  for (const candidate of candidates) {
    if (await exists(candidate)) return { module: await import(pathToFileURL(candidate).href), filename: candidate };
  }
  throw new Error(`Playwright was not found. Set VISUAL_TEST_PLAYWRIGHT to its index.mjs. Checked: ${candidates.join(', ')}`);
}

async function waitForEntries() {
  const required = ['scene-study.html', 'src/scene-study.ts', 'src/visual-entry.ts', 'dist/scene-study.html'];
  const deadline = Date.now() + Number(option('wait-ms', '300000'));
  let nextLog = 0;
  while (Date.now() < deadline) {
    const missing = [];
    for (const filename of required) if (!await exists(path.join(project, filename))) missing.push(filename);
    if (!missing.length) {
      for (const filename of required) {
        const bytes = await readFile(path.join(project, filename));
        report[filename] = { sha256: hash(bytes), modifiedAt: (await stat(path.join(project, filename))).mtime.toISOString() };
      }
      return;
    }
    if (Date.now() >= nextLog) { console.log(`Waiting for entry/build files: ${missing.join(', ')}`); nextLog = Date.now() + 15000; }
    await sleep(500);
  }
  throw new Error('Required viewer/entry/build files did not appear; no substitute page was tested.');
}

/** Passive test-only browser probes: inspect WebGL uniforms and resource cleanup. */
function installProbe(settings) {
  const state = window.__visualBrowserTest = {
    contexts: [], blocked: 0, listeners: [], observers: [], rafs: new Map(), rafExecuted: 0,
  };
  const visualStack = () => /courtyard-scene|\/src\/visual\//.test(new Error().stack ?? '');
  const isVisual = canvas => canvas.classList.contains('courtyard-scene-canvas') || !!canvas.closest('#gate-scene,#study-scene');
  const nativeRequest = window.requestAnimationFrame.bind(window);
  const nativeCancel = window.cancelAnimationFrame.bind(window);
  window.requestAnimationFrame = callback => {
    const owned = visualStack();
    let id;
    id = nativeRequest(time => {
      state.rafs.delete(id);
      if (owned) state.rafExecuted++;
      callback(time);
    });
    if (owned) state.rafs.set(id, true);
    return id;
  };
  window.cancelAnimationFrame = id => { state.rafs.delete(id); nativeCancel(id); };
  const add = EventTarget.prototype.addEventListener;
  const remove = EventTarget.prototype.removeEventListener;
  EventTarget.prototype.addEventListener = function(type, listener, options) {
    const capture = typeof options === 'boolean' ? options : !!options?.capture;
    if (listener && visualStack() && !state.listeners.some(item => item.target === this && item.type === type && item.listener === listener && item.capture === capture)) {
      state.listeners.push({ target: this, type, listener, capture });
    }
    return add.call(this, type, listener, options);
  };
  EventTarget.prototype.removeEventListener = function(type, listener, options) {
    const capture = typeof options === 'boolean' ? options : !!options?.capture;
    state.listeners = state.listeners.filter(item => !(item.target === this && item.type === type && item.listener === listener && item.capture === capture));
    return remove.call(this, type, listener, options);
  };
  for (const name of ['ResizeObserver', 'IntersectionObserver']) {
    const Original = window[name];
    if (!Original) continue;
    window[name] = class extends Original {
      observe(target, options) {
        if (target?.id === 'gate-scene' || target?.id === 'study-scene') {
          if (!state.observers.some(item => item.observer === this)) state.observers.push({ observer: this, type: name });
        }
        return super.observe(target, options);
      }
      disconnect() { state.observers = state.observers.filter(item => item.observer !== this); return super.disconnect(); }
    };
  }
  const getContext = HTMLCanvasElement.prototype.getContext;
  const recorded = new WeakSet();
  HTMLCanvasElement.prototype.getContext = function(type, ...options) {
    if (settings.blockWebGL && String(type).startsWith('webgl')) { state.blocked++; return null; }
    const gl = getContext.call(this, type, ...options);
    if (!gl || !String(type).startsWith('webgl') || recorded.has(gl)) return gl;
    recorded.add(gl);
    const record = { canvas: this, gl, frames: 0, draws: 0, frameDraws: 0, sinceClear: 0, main: false,
      triangles: 0, mainTriangles: 0, projection: null, camera: null, translations: [], lastActivity: 0 };
    state.contexts.push(record);
    const uniforms = new WeakMap();
    const locate = gl.getUniformLocation.bind(gl);
    gl.getUniformLocation = (program, name) => { const location = locate(program, name); if (location) uniforms.set(location, name); return location; };
    const matrix = gl.uniformMatrix4fv.bind(gl);
    gl.uniformMatrix4fv = (location, transpose, values, ...tail) => {
      if (isVisual(this) && record.main) {
        const name = uniforms.get(location);
        if(name==='viewMatrix'){
 const m=values;
 record.camera=[0,4,8].map(i=>-(m[i]*m[12]+m[i+1]*m[13]+m[i+2]*m[14]));
 }
 if (name === 'projectionMatrix') record.projection = Array.from(values).slice(0, 16);
        if (name === 'modelMatrix') record.translations.push([values[12], values[13], values[14]]);
      }
      return matrix(location, transpose, values, ...tail);
    };
    const vector = gl.uniform3f.bind(gl);
    gl.uniform3f = (location, x, y, z) => {
      if (isVisual(this) && record.main && uniforms.get(location) === 'cameraPosition') record.camera = [x, y, z];
      return vector(location, x, y, z);
    };
    const clear = gl.clear.bind(gl);
    gl.clear = mask => {
      if (isVisual(this)) {
        record.main = gl.getParameter(gl.FRAMEBUFFER_BINDING) === null;
        if (record.main) {
          record.frames++; record.frameDraws = record.sinceClear; record.sinceClear = 0;
          record.triangles = record.mainTriangles; record.mainTriangles = 0; record.translations = [];
        }
      }
      return clear(mask);
    };
    for (const name of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced']) {
      if (typeof gl[name] !== 'function') continue;
      const draw = gl[name].bind(gl);
      gl[name] = (...values) => {
        if (isVisual(this)) {
          record.draws++; record.sinceClear++; record.lastActivity = performance.now();
          const count = name.includes('Elements') ? values[1] : values[2];
          const instances = name.includes('Instanced') ? values[name.includes('Elements') ? 4 : 3] : 1;
          if (record.main && values[0] === gl.TRIANGLES) record.mainTriangles += count * instances / 3;
        }
        return draw(...values);
      };
    }
    return gl;
  };
  state.snapshot = () => ({
    pendingRafs: state.rafs.size, rafExecuted: state.rafExecuted, listeners: state.listeners.length,
    observers: state.observers.length, blocked: state.blocked,
    contexts: state.contexts.filter(item => isVisual(item.canvas)).map(item => ({
      connected: item.canvas.isConnected, lost: item.gl.isContextLost(), frames: item.frames,
      draws: item.draws, frameDraws: item.frameDraws, triangles: item.mainTriangles || item.triangles,
      projection: item.projection, camera: item.camera, translations: item.translations,
      width: item.canvas.width, height: item.canvas.height,
    })),
  });
}

let browser, server, base;
const browserErrors = [];
const probeSnapshot = page => page.evaluate(() => window.__visualBrowserTest.snapshot());
const visual = async page => (await probeSnapshot(page)).contexts.at(-1);
const settle = async (page, ms = 180) => {
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  if (ms) await sleep(ms);
};

async function createPage({ viewport = viewports[0], reducedMotion = false, blockWebGL = false, seedSave = false } = {}) {
  const context = await browser.newContext({
    viewport: { width: viewport.width, height: viewport.height }, deviceScaleFactor: viewport.mobile ? 3 : 2,
    isMobile: viewport.mobile, hasTouch: viewport.mobile, reducedMotion: reducedMotion ? 'reduce' : 'no-preference',
    acceptDownloads: true,
  });
  await context.addInitScript(installProbe, { blockWebGL });
  if (seedSave) await context.addInitScript(() => localStorage.setItem('under-shadow-current-chapter', '1'));
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  page.testErrors = [];
  page.testConsole = [];
  page.on('pageerror', error => page.testErrors.push(String(error)));
  page.on('console', message => { if (['error', 'warning'].includes(message.type())) page.testConsole.push({ type: message.type(), text: message.text() }); });
  page.on('response', response => {
    if (response.status() >= 400) browserErrors.push({ url: response.url(), status: response.status() });
  });
  return page;
}

async function openViewer(page, ready = true) {
  await page.goto(`${base}/scene-study.html`, { waitUntil: 'domcontentloaded' });
  if (ready) await page.locator('#study-scene[data-ready=true]').waitFor({ timeout: 30000 });
  await settle(page);
}

async function openGate(page, { query = '', ready = true } = {}) {
  await page.goto(`${base}/${query}`, { waitUntil: 'domcontentloaded' });
  await page.locator('#start-game:not([disabled])').waitFor({ state: 'attached', timeout: 30000 });
  if (await page.locator('#continue-portrait').isVisible()) await page.locator('#continue-portrait').click();
  if (ready) {
    if(await page.locator('#gate-scene').isHidden()){ await page.click('.gate-extras summary'); await page.click('#turn-house'); }
    await page.locator('#gate-scene').scrollIntoViewIfNeeded();
    await page.locator('#gate-scene[data-ready=true]').waitFor({ timeout: 30000 });
  }
  if (await page.locator('#music-enabled').isChecked()) await page.locator('#music-enabled').uncheck();
  await settle(page);
}

async function screenshot(page, name, locator) {
  const filename = path.join(output, `${name}.png`);
  const bytes = locator ? await page.locator(locator).screenshot({ path: filename }) : await page.screenshot({ path: filename, animations: 'disabled' });
  return { filename, sha256: hash(bytes), bytes: bytes.length };
}

async function layout(page, host) {
  const result = await page.evaluate(id => {
    const node = document.querySelector(id), canvas = node?.querySelector('canvas');
    const rect = node?.getBoundingClientRect();
    const gate = document.getElementById('profile-gate')?.getBoundingClientRect();
    return { viewport: [innerWidth, innerHeight], documentWidth: document.documentElement.scrollWidth,
      host: rect ? { x: rect.x, y: rect.y, width: rect.width, height: rect.height } : null,
      canvas: canvas ? [canvas.width, canvas.height] : null, gateWidth: gate?.width ?? null };
  }, host);
  assert(result.documentWidth <= result.viewport[0] + 2, `Horizontal page overflow: ${JSON.stringify(result)}`);
  assert(result.host?.width > 50 && result.host?.height > 50, `Empty scene host: ${JSON.stringify(result)}`);
  if (result.gateWidth !== null) assert(result.gateWidth >= result.viewport[0] - 2, `Gate is still a narrow modal: ${JSON.stringify(result)}`);
  if (result.canvas) {
    const cap = result.viewport[0] < 720 || await page.evaluate(() => matchMedia('(pointer:coarse)').matches) ? 1.25 : 1.5;
    assert(result.canvas[0] <= result.host.width * cap + 3 && result.canvas[1] <= result.host.height * cap + 3, `DPR cap exceeded: ${JSON.stringify(result)}`);
  }
  return result;
}

async function runCase(name, settings, callback) {
  const started = Date.now();
  const page = await createPage(settings);
  const result = { name, status: 'passed' };
  try {
    result.details = await callback(page);
    assert.deepEqual(page.testErrors, [], `Uncaught browser errors: ${page.testErrors.join('; ')}`);
  } catch (error) {
    result.status = 'failed'; result.error = String(error.stack ?? error);
    try { result.failureScreenshot = await screenshot(page, `failure-${report.tests.length + 1}`); } catch { /* A crashed page may not be capturable. */ }
    try { result.dom = await page.evaluate(() => ({ url: location.href, status: document.getElementById('study-status')?.textContent, body: document.body.dataset, text: document.body.innerText.slice(0, 5000) })); } catch { /* Preserve the original assertion. */ }
  } finally {
    result.milliseconds = Date.now() - started;
    result.pageErrors = page.testErrors; result.console = page.testConsole;
    report.tests.push(result);
    await page.context().close();
    await writeReport();
    console.log(`[${result.status.toUpperCase()}] ${name} (${result.milliseconds}ms)${result.error ? `\n${result.error.split('\n')[0]}` : ''}`);
  }
}

async function writeReport() {
  report.httpErrors = browserErrors;
  report.passed = report.tests.filter(item => item.status === 'passed').length;
  report.failed = report.tests.filter(item => item.status === 'failed').length;
  await writeFile(path.join(output, 'report.json'), JSON.stringify(report, null, 2));
  await writeFile(path.join(output, 'report.md'), [
    '# Courtyard browser verification', '', `Target: ${report.target}`, `URL: ${base ?? 'not started'}`,
    `Chrome: ${report.browser ?? 'not started'}`, `Passed: ${report.passed}; failed: ${report.failed}`, '',
    ...report.tests.map(item => `- ${item.status === 'passed' ? 'PASS' : 'FAIL'} — ${item.name}${item.error ? `: ${item.error.split('\n')[0]}` : ''}`),
    '', 'Screenshots, actual downloads, and JSON evidence are beside this report.',
  ].join('\n'));
}

async function firstScreenshots() {
  for (const viewport of viewports) {
    const page = await createPage({ viewport });
    try {
      await openGate(page);
      const gate = await screenshot(page, `first-${viewport.label}-gate`);
      const gateLayout = await page.evaluate(() => ({ width: document.getElementById('profile-gate').getBoundingClientRect().width, viewport: innerWidth }));
      await page.locator('#start-game').scrollIntoViewIfNeeded();
      const controls = await screenshot(page, `first-${viewport.label}-gate-controls`);
      await openViewer(page);
      const viewer = await screenshot(page, `first-${viewport.label}-viewer`);
      report.firstLook.push({ viewport, gate, controls, viewer, gateLayout, errors: page.testErrors });
      console.log(`[SCREENSHOTS] ${viewport.label}: ${gate.filename}; ${viewer.filename}`);
      await writeReport();
    } catch (error) {
      const failure = { viewport, error: String(error), errors: page.testErrors, console: page.testConsole };
      try { failure.image = await screenshot(page, `first-${viewport.label}-error`); failure.probe = await probeSnapshot(page); failure.dom = await page.evaluate(() => ({ text: document.body.innerText, html: document.getElementById('gate-scene')?.outerHTML })); } catch { /* Keep diagnostics already collected. */ }
      report.firstLook.push(failure); await writeReport(); console.log(`[SCREENSHOT ERROR] ${viewport.label}: ${String(error).split('\n')[0]}`);
    } finally { await page.context().close(); }
  }
}

async function assertGateCleanup(page, action) {
  await action(); // Original app button or original input's Enter handler.
  await page.waitForFunction(() => !!document.body.dataset.bootStage && !!document.querySelector('#app canvas'), { timeout: 30000 });
  await page.waitForFunction(() => !document.querySelector('#gate-scene canvas'));
  await settle(page, 200);
  const before = await probeSnapshot(page);
  assert(before.contexts.length > 0, 'The gate visual was never mounted, so this cannot prove cleanup');
  assert(before.contexts.every(item => !item.connected && item.lost), `Gate context leaked: ${JSON.stringify(before)}`);
  assert.equal(before.pendingRafs, 0, 'Courtyard RAF remains queued after entry');
  assert.equal(before.listeners, 0, 'Courtyard listeners remain after entry');
  assert.equal(before.observers, 0, 'Gate/courtyard observer remains active after entry');
  await page.mouse.move(120, 120);
  await page.evaluate(() => window.dispatchEvent(new Event('resize')));
  await sleep(250);
  const after = await probeSnapshot(page);
  assert.deepEqual(after.contexts.map(item => item.frames), before.contexts.map(item => item.frames), 'Destroyed courtyard rendered again');
  return { cleanup: after, boot: await page.evaluate(() => ({ ...document.body.dataset })) };
}

async function fullSuite() {
  await runCase('four actual camera views and projection baselines', {}, async page => {
    await openViewer(page);
    const frames = [];
    for (const view of ['perspective', 'front', 'side', 'back']) {
      await page.locator(`[data-view=${view}]`).click(); await settle(page);
      assert.equal(await page.locator(`[data-view=${view}]`).getAttribute('aria-pressed'), 'true');
      assert.equal(await page.locator('[data-view][aria-pressed=true]').count(), 1);
      const state = await visual(page);
      assert(state?.projection, 'No real WebGL camera projection was uploaded');
      assert(Math.abs(state.projection[15] - (view === 'perspective' ? 0 : 1)) < 1e-5, `Wrong camera projection for ${view}`);
      assert(state.frameDraws > 0 && state.frameDraws < 150, `Draw-call target missed: ${state.frameDraws}`);
      assert(state.triangles > 10000, 'Expected a substantial geometric scene');
      frames.push({ view, state, image: await screenshot(page, `camera-${view}`, '#study-scene') });
    }
    assert.equal(new Set(frames.map(item => item.image.sha256)).size, 4, 'Camera buttons changed labels but not the actual scene');
    for (const item of frames.slice(2)) assert.deepEqual(item.state.projection, frames[1].state.projection, 'Orthographic scale changed between elevations');
    return frames;
  });

  await runCase('explode geometry, restore assembly, and help controls', {}, async page => {
    await openViewer(page);
    await page.locator("[data-view=front]").click(); await settle(page, 1200); const original = await screenshot(page, 'assembled', '#study-scene');
    await page.locator('#study-explode').click(); await settle(page, 4200);
    assert.equal(await page.locator('#study-explode').getAttribute('aria-pressed'), 'true');
    const exploded = await screenshot(page, 'exploded', '#study-scene');
    assert.notEqual(exploded.sha256, original.sha256, 'Explode did not alter rendered geometry');
    const moved = await visual(page);
    assert(moved.translations.some(value => Math.hypot(...value) > 0.1), 'Parts were not actually displaced');
    await page.locator('#study-explode').click(); await settle(page, 4200);
    const restored = await visual(page);
    assert.equal((await screenshot(page, 'restored', '#study-scene')).sha256, original.sha256, 'Restored front must match original pixels');
    await page.locator('#study-help').click(); assert.equal(await page.locator('#study-help').getAttribute('aria-expanded'), 'true');
    assert(await page.locator('#study-notes').isVisible());
    await page.locator('#study-help').click(); assert(!await page.locator('#study-notes').isVisible());
    return { original, exploded, moved, restored };
  });

  await runCase('real drag rotation and wheel zoom change the scene', {}, async page => {
    await openViewer(page);
    const box = await page.locator('#study-scene').boundingBox();
    const x = box.x + box.width * 0.48, y = box.y + box.height * 0.5;
    await page.mouse.move(x, y); await settle(page, 700);
    const before = await visual(page), image = await screenshot(page, 'drag-before', '#study-scene');
    await page.mouse.down(); await page.mouse.move(x + 130, y + 18, { steps: 12 }); await page.mouse.up(); await settle(page, 700);
    const after = await visual(page), dragged = await screenshot(page, 'drag-after', '#study-scene');
    assert.notEqual(image.sha256, dragged.sha256, 'Dragging did not change actual scene pixels');
    assert(before.camera && after.camera, 'Camera position uniform unavailable');
    const yaw = value => Math.atan2(value[0], value[2] - 0.3);
    assert(Math.abs(yaw(after.camera) - yaw(before.camera)) > 0.2, 'Only hover parallax occurred; actual drag controls are missing');
    const distance = value => Math.hypot(value[0], value[1] - 3.05, value[2] - 0.3);
    await page.mouse.wheel(0, 100); await settle(page, 200);
    const zoom = await visual(page);
    assert(Math.abs(distance(zoom.camera) - distance(after.camera)) > 0.3, 'Wheel zoom did not move the camera');
    return { before, after, zoom, image, dragged };
  });

  await runCase('actual PNG and GLB downloads, segmented GLB reload', {}, async page => {
    await openViewer(page);
    const before = await visual(page);
    const pngEvent = page.waitForEvent('download'); await page.locator('#study-png').click(); const png = await pngEvent;
    const pngPath = path.join(output, 'download-view.png'); await png.saveAs(pngPath);
    const pngBytes = await readFile(pngPath);
    assert.equal(pngBytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
    assert.equal(pngBytes.readUInt32BE(16), before.width); assert.equal(pngBytes.readUInt32BE(20), before.height);
    assert(pngBytes.length > 10000, 'PNG is empty or suspiciously small');
    await page.locator('#study-explode').click(); await settle(page, 4200);
    const glbEvent = page.waitForEvent('download'); await page.locator('#study-glb').click(); const glb = await glbEvent;
    const glbPath = path.join(output, 'download-courtyard.glb'); await glb.saveAs(glbPath);
    const bytes = await readFile(glbPath);
    assert.equal(bytes.readUInt32LE(0), 0x46546c67); assert.equal(bytes.readUInt32LE(4), 2); assert.equal(bytes.readUInt32LE(8), bytes.length);
    const json = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString('utf8'));
    const sections = json.nodes.filter(node => /^\d\d_[^]*$/.test(node.name ?? '') && node.children);
    assert(sections.length >= 8, 'GLB lost architectural segmentation');
    assert(sections.every(node => !node.translation || node.translation.every(value => Math.abs(value) < 0.002)), 'GLB incorrectly exported the exploded assembly');
    const roundtrip = await page.evaluate(async encoded => {
      const { GLTFLoader } = await import('/node_modules/three/examples/jsm/loaders/GLTFLoader.js');
      const { Box3, Vector3 } = await import('/node_modules/three/build/three.module.js');
      const data = Uint8Array.from(atob(encoded), character => character.charCodeAt(0));
      const gltf = await new GLTFLoader().parseAsync(data.buffer, '');
      let meshes = 0, triangles = 0;
      gltf.scene.traverse(node => { if (node.isMesh) { meshes++; triangles += (node.geometry.index?.count ?? node.geometry.attributes.position.count) / 3; } });
      return { meshes, triangles, size: new Box3().setFromObject(gltf.scene).getSize(new Vector3()).toArray() };
    }, bytes.toString('base64'));
    assert.equal(roundtrip.triangles, before.triangles, 'Reloaded export lost geometry');
    assert(roundtrip.meshes >= 20 && roundtrip.size.every(value => value > 1));
    assert.equal(await page.locator('#study-glb').isEnabled(), true);
    const reference = page.locator('.study-downloads a[download]');
    const referenceResponse = await page.request.get(await reference.evaluate(a=>a.href));
    assert.equal(referenceResponse.status(), 200, 'Reference download is missing');
    const referenceBytes = await referenceResponse.body();
    assert(referenceBytes.subarray(0, 4).toString() === 'RIFF' && referenceBytes.subarray(8, 12).toString() === 'WEBP', 'Expected the packaged lightweight WebP reference');
    return { pngPath, pngBytes: pngBytes.length, glbPath, glbBytes: bytes.length, sections: sections.map(node => node.name), roundtrip, referenceBytes: referenceBytes.length };
  });

  await runCase('reduced motion and hidden pause use actual rendered frames', { reducedMotion: true }, async page => {
    await openViewer(page);
    const before = await visual(page), box = await page.locator('#study-scene').boundingBox();
    await page.mouse.move(box.x + 30, box.y + 80); await settle(page, 250);
    const hovered = await visual(page);
    assert.deepEqual(hovered.camera, before.camera, 'Reduced motion still follows the pointer');
    await page.locator('#study-explode').click(); await settle(page, 100);
    assert((await visual(page)).translations.some(value => Math.hypot(...value) > 0.1));
    assert.equal((await probeSnapshot(page)).pendingRafs, 0, 'Reduced motion keeps an animation loop alive');
    await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
    const hidden = await visual(page);
    await page.locator('#study-explode').click(); await sleep(250);
    assert.equal((await visual(page)).frames, hidden.frames, 'Courtyard rendered while hidden');
    assert.equal((await probeSnapshot(page)).pendingRafs, 0);
    await page.evaluate(() => { delete document.hidden; document.dispatchEvent(new Event('visibilitychange')); }); await settle(page);
    assert((await visual(page)).frames > hidden.frames, 'Courtyard failed to resume');
    return { before, hovered, hidden, resumed: await visual(page) };
  });

  await runCase('viewer initial WebGL failure preserves usable fallback', { blockWebGL: true }, async page => {
    await openViewer(page, false);
    await page.waitForFunction(() => /無法|相容|unsupported/i.test(document.getElementById('study-status')?.textContent ?? ''));
    assert.equal(await page.locator('#study-scene canvas').count(), 0);
    for (const id of ['study-png', 'study-glb', 'study-explode']) assert(await page.locator(`#${id}`).isDisabled());
    assert(await page.locator('.study-downloads a[download]').isVisible());
    await page.locator('#study-help').click(); assert(await page.locator('#study-notes').isVisible());
    return { image: await screenshot(page, 'viewer-webgl-fallback'), probe: await probeSnapshot(page) };
  });

  for (const viewport of viewports.slice(1)) {
    await runCase(`viewer layout and reachable controls ${viewport.label}`, { viewport }, async page => {
      await openViewer(page); const geometry = await layout(page, '#study-scene');
      await page.locator('[data-view=side]').click(); await settle(page);
      assert.equal(await page.locator('[data-view=side]').getAttribute('aria-pressed'), 'true');
      await page.locator('#study-explode').click(); assert.equal(await page.locator('#study-explode').getAttribute('aria-pressed'), 'true');
      await page.locator('#study-help').click(); assert(await page.locator('#study-notes').isVisible());
      return { geometry, image: await screenshot(page, `viewer-controls-${viewport.label}`) };
    });
    await runCase(`gate original start cleanup ${viewport.label}`, { viewport }, async page => {
      await openGate(page); const geometry = await layout(page, '#gate-scene');
      const result = await assertGateCleanup(page, () => page.locator('#start-game').click());
      return { geometry, ...result, image: await screenshot(page, `game-after-start-${viewport.label}`) };
    });
  }
  await runCase('desktop original start cleanup', {}, async page => {
    await openGate(page); await layout(page, '#gate-scene');
    return assertGateCleanup(page, () => page.locator('#start-game').click());
  });
  await runCase('original name input Enter cleanup', {}, async page => {
    await openGate(page);
    return assertGateCleanup(page, () => page.locator('#player-name').press('Enter'));
  });
  for (const [label, selector] of [['gallery', '#view-character-gallery'], ['walk lab', '#start-walk-lab'], ['resume', '#continue-game']]) {
    await runCase(`${label} original entry cleanup`, { seedSave: label === 'resume' }, async page => {
      await openGate(page); return assertGateCleanup(page, () => page.locator(selector).click());
    });
  }
  await runCase('renderer=canvas skips 3D and original start still boots', {}, async page => {
    await openGate(page, { query: '?renderer=canvas', ready: false });
    assert.equal(await page.locator('#gate-scene canvas').count(), 0);
    assert.equal((await probeSnapshot(page)).contexts.length, 0);
    const fallback = page.locator('.gate-scene-fallback');
    assert(await fallback.evaluate(image => image.complete && image.naturalWidth > 0));
    await page.locator('#start-game').click();
    await page.waitForFunction(() => document.body.dataset.bootStage && document.body.dataset.renderer === 'canvas', { timeout: 30000 });
    return { boot: await page.evaluate(() => ({ ...document.body.dataset })), probe: await probeSnapshot(page) };
  });
  await runCase('WebGL-unavailable gate fallback does not block original start', { blockWebGL: true }, async page => {
    await openGate(page, { ready: false });
    if(await page.locator('#gate-scene').isHidden()){ await page.click('.gate-extras summary'); await page.click('#turn-house'); }
    await page.locator('#gate-scene').scrollIntoViewIfNeeded();
    await page.locator('#gate-scene[data-fallback=true]').waitFor({ timeout: 30000 });
    assert.equal(await page.locator('#gate-scene canvas').count(), 0);
    assert(await page.locator('.gate-scene-fallback').evaluate(image => image.complete && image.naturalWidth > 0));
    const image = await screenshot(page, 'gate-webgl-fallback');
    await page.locator('#start-game').click();
    await page.waitForFunction(() => !!document.body.dataset.bootStage && !!document.querySelector('#app canvas'), { timeout: 30000 });
    return { image, boot: await page.evaluate(() => ({ ...document.body.dataset })), probe: await probeSnapshot(page) };
  });
}

async function main() {
  await mkdir(output, { recursive: true }); await mkdir(path.join(output, 'tmp'), { recursive: true });
  process.env.TEMP = path.join(output, 'tmp'); process.env.TMP = path.join(output, 'tmp');
  console.log(`ARTIFACTS ${output}`);
  await waitForEntries();
  const dependency = await dependencies(); report.playwright = dependency.filename;
  const requestedURL = option('url', '');
  if (requestedURL) base = requestedURL.replace(/\/$/, '');
  else {
    const { createServer } = await import(pathToFileURL(path.join(project, 'node_modules/vite/dist/node/index.js')).href);
    server = await createServer({
      configFile: false, root: project, cacheDir: path.join(output, 'vite-cache'), logLevel: 'warn',
      server: { host: '127.0.0.1', port: 0 },
      optimizeDeps: { include: ['three', 'three/addons/loaders/GLTFLoader.js', 'three/addons/exporters/GLTFExporter.js', 'three/addons/utils/BufferGeometryUtils.js', 'phaser'] },
      plugins: [{ name: 'visual-browser-readonly-probe',
        resolveId(id) { if (id === '/__visual-browser-probe.js') return '\0visual-browser-probe'; },
        load(id) { if (id === '\0visual-browser-probe') return "export { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'; export { Box3, Vector3 } from 'three';"; },
      }],
    });
    await server.listen(); base = `http://127.0.0.1:${server.httpServer.address().port}`;
  }
  report.base = base;
  browser = await dependency.module.chromium.launch({
    executablePath: process.env.VISUAL_TEST_CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    headless: true, downloadsPath: path.join(output, 'browser-downloads'),
    args: ['--no-proxy-server', '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--mute-audio'],
  });
  report.browser = browser.version();
  await firstScreenshots();
  if (!args.includes('--screenshots-only')) await fullSuite();
  report.finishedAt = new Date().toISOString(); await writeReport();
  console.log(`RESULT ${report.passed} passed; ${report.failed} failed. ${path.join(output, 'report.json')}`);
  if (report.failed) process.exitCode = 1;
}

try { await main(); }
catch (error) { report.fatal = String(error.stack ?? error); process.exitCode = 1; console.error(report.fatal); try { await writeReport(); } catch { /* Initial filesystem errors are already reported. */ } }
finally { await browser?.close(); await server?.close(); }
