import assert from 'node:assert/strict';
import {mkdir,writeFile,readFile} from 'node:fs/promises';
import {build,preview} from 'vite';
import {fileURLToPath} from 'node:url';
import {setupFixture,waitForScene,clickCanvasText} from './helpers.mjs';
import {freshFixture,SAVE} from './fixtures.mjs';
const root=fileURLToPath(new URL('../../',import.meta.url));
const out=process.env.SHADOW_REPORT_DIR||'D:/shadow-beneath-work/reports/evidence-board';await mkdir(out,{recursive:true});
const {chromium}=await import('../../outputs/browser-deps/node_modules/playwright/index.mjs');
await build({root,configFile:false,base:'/',logLevel:'warn',build:{target:'esnext',outDir:out+'/site',emptyOutDir:false,rollupOptions:{input:[root+'/tests/browser/index.html',root+'/tests/browser/evidence-board.html']}}});
const server=await preview({root,configFile:false,base:'/',build:{outDir:out+'/site'},preview:{host:'127.0.0.1',port:21946}});
console.log('Compiled sandbox',server.resolvedUrls.local[0]);
const health=await fetch(server.resolvedUrls.local[0]+'tests/browser/evidence-board.html',{signal:AbortSignal.timeout(15000)});console.log('Server health',health.status);
const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-proxy-server']});
const report={cases:[],errors:[],requests:[],startedAt:new Date().toISOString()};
const definitions={};
let diagnosticPage;
try{
 for(const viewport of [{width:1440,height:900},{width:844,height:390},{width:390,height:844}]){
  const ctx=await browser.newContext({viewport,hasTouch:viewport.width<1000});const page=await ctx.newPage();diagnosticPage=page;page.on('console',m=>{if(m.type()==='error')report.errors.push(m.text());});page.on('pageerror',e=>report.errors.push(String(e)));page.on('requestfailed',r=>report.errors.push(r.url()+': '+r.failure()?.errorText));page.on('response',r=>report.requests.push({url:r.url(),status:r.status()}));
  for(let chapter=1;chapter<=6;chapter++){
   await page.goto(server.resolvedUrls.local[0]+'tests/browser/evidence-board.html?chapter='+chapter,{waitUntil:'domcontentloaded',timeout:90000});await page.waitForFunction(()=>document.body.dataset.ready==='true');
   const definition=await page.evaluate(()=>window.evidenceDefinition);definitions[chapter]=definition;
   await page.locator('#open-empty').click();await page.locator('#evidence-board-overlay').waitFor();
   assert.equal(await page.locator('[data-card-id][data-locked="true"]').count(),6);
   assert.equal(await page.locator('#evidence-board-overlay').innerText().then(t=>t.includes(definition.cards[0].detail)),false,'Locked descriptions must not leak');
   await page.keyboard.press('Escape');assert.equal(await page.locator('#evidence-board-overlay').count(),0);
   await page.locator('#open-earned').click();
   const card=id=>page.locator('[data-card-id="'+id+'"]');
   const first=definition.cards[0].id;
   const unrelated=definition.cards.find(c=>c.id!==first&&!definition.links.some(l=>(l.from===first&&l.to===c.id)||(l.to===first&&l.from===c.id))).id;
   await card(first).click();await card(unrelated).click();
   assert.equal(await page.locator('[role="progressbar"]').getAttribute('aria-valuenow'),'0');
   for(const link of definition.links){await card(link.from).click();await card(link.to).click();}
   assert.equal(await page.locator('[role="progressbar"]').getAttribute('aria-valuenow'),'3');
   await page.keyboard.press('Tab');assert.equal(await page.evaluate(()=>!!document.activeElement.closest('#evidence-board-overlay')),true);
   const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1);assert.equal(overflow,false);
   await page.screenshot({path:out+'/'+viewport.width+'-act-'+chapter+'.png'});
   await page.getByRole('button',{name:'關閉推理板',exact:true}).click();
   await page.reload();await page.locator('#open-earned').click();assert.equal(await page.locator('[role="progressbar"]').getAttribute('aria-valuenow'),'3');
   await page.keyboard.press('Escape');
   report.cases.push({viewport,chapter,status:'passed'});console.log('PASS',viewport.width,'act',chapter,'lock/match/save/keyboard');
  }
  await page.locator('#new-game').click();assert.equal(await page.evaluate(()=>localStorage.getItem('under-shadow-evidence-board-v1')),null);
  await ctx.close();
 }
 // Actual WorldScene notebook integration, with a legal checkpoint fixture only.
 const context=await browser.newContext({viewport:{width:1600,height:1000}});await setupFixture(context,freshFixture());const page=await context.newPage();page.on('pageerror',e=>report.errors.push(String(e)));
 await page.goto(server.resolvedUrls.local[0]+'tests/browser/index.html');await page.locator('#sandbox-resume').click();await waitForScene(page,'world');
 await page.keyboard.press('l',{delay:80});await page.waitForFunction(()=>document.body.dataset.gameUi==='notebook');await clickCanvasText(page,'推理板');
 await page.locator('#evidence-board-overlay').waitFor();await page.waitForFunction(()=>document.body.dataset.gameUi==='evidence');
 const before=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)).position,SAVE.checkpoint);await page.keyboard.press('d',{delay:250});
 assert.deepEqual(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)).position,SAVE.checkpoint),before);
 await page.keyboard.press('Escape');await page.waitForFunction(()=>document.body.dataset.gameUi==='notebook');await page.keyboard.press('Escape');await page.waitForFunction(()=>document.body.dataset.gameUi==='world');
 report.cases.push({name:'real-notebook-entry-and-input-isolation',status:'passed'});await context.close();assert.deepEqual(report.errors,[]);report.status='passed';
 // Earned fixture comes from the successful full campaign, not fabricated ownership.
 const campaign=JSON.parse(await readFile(out+'/../campaign-sandbox/report.json','utf8'));
 assert.equal(campaign.status,'passed');assert.equal(campaign.startAct,'1');
 for(const viewport of [{width:1440,height:900},{width:844,height:390},{width:390,height:844}]){
  const context=await browser.newContext({viewport,hasTouch:viewport.width<1000});await setupFixture(context,campaign.storage);
  const page=await context.newPage();diagnosticPage=page;page.on('pageerror',e=>report.errors.push(String(e)));
  await page.goto(server.resolvedUrls.local[0]+'tests/browser/index.html');await page.locator('#sandbox-resume').click();await waitForScene(page,'world');
  if(await page.evaluate(()=>Boolean(window.sandboxGame.scene.keys.world.chapterLayer))){await clickCanvasText(page,'六靈集結 · 開啟終局檔案');await clickCanvasText(page,'回到街區 · 繼續培育六靈');}
  await page.keyboard.press('l',{delay:80});await page.waitForFunction(()=>document.body.dataset.gameUi==='notebook');await clickCanvasText(page,'推理板');
  for(const chapter of [1,2,3,4,5,6]){
   await page.getByRole('navigation',{name:'回顧調查檔案'}).getByRole('button',{name:`第${['','一','二','三','四','五','六'][chapter]}幕`,exact:true}).click();
   await page.waitForFunction(c=>document.querySelector('#evidence-board-overlay')?.dataset.chapter===String(c),chapter);
   assert.equal(await page.locator('[data-card-id][data-locked="true"]').count(),0,'Completed prior investigations must unlock their own evidence');
   for(const link of definitions[chapter].links){await page.locator(`[data-card-id="${link.from}"]`).click();await page.locator(`[data-card-id="${link.to}"]`).click();}
   assert.equal(await page.locator('[role="progressbar"]').getAttribute('aria-valuenow'),'3');
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
  }
  await page.getByRole('navigation',{name:'回顧調查檔案'}).getByRole('button',{name:'第一幕',exact:true}).click();
  assert.equal(await page.locator('[role="progressbar"]').getAttribute('aria-valuenow'),'3','Switching acts preserves solved relationships');
  await page.waitForFunction(()=>Number(getComputedStyle(document.querySelector('#evidence-board-overlay')).opacity)>.99);
  await page.screenshot({path:out+'/'+viewport.width+'-history.png'});
  const before=await page.evaluate(()=>{const s=window.sandboxGame.scene.keys.world;return {x:s.player.x,y:s.player.y};});
  await page.keyboard.down('d');await page.keyboard.press('Escape');await page.keyboard.up('d');
  await page.waitForFunction(()=>document.body.dataset.gameUi==='notebook');await page.keyboard.press('Escape');await page.waitForFunction(()=>document.body.dataset.gameUi==='world');
  await page.evaluate(()=>new Promise(resolve=>{let count=0;const tick=()=>++count===12?resolve():requestAnimationFrame(tick);requestAnimationFrame(tick);}));
  assert.deepEqual(await page.evaluate(()=>{const s=window.sandboxGame.scene.keys.world;return {x:s.player.x,y:s.player.y};}),before,'Closing board must clear held gameplay input');
  const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('under-shadow-evidence-board-v1')));assert.equal(Object.values(saved).flat().length,18);
  report.cases.push({name:'six-act-history-and-held-input',viewport,status:'passed'});console.log('PASS',viewport.width,'all6 prior boards,18 saved links and input cleanup');
  await context.close();
 }
 assert.deepEqual(report.errors,[]);
}catch(e){report.status='failed';report.failure=String(e.stack||e);console.error(e);process.exitCode=1;if(diagnosticPage&&!diagnosticPage.isClosed()){report.page=await diagnosticPage.evaluate(()=>({url:location.href,ready:document.body.dataset.ready,body:document.body.innerText,html:document.documentElement.outerHTML.slice(-3500)})).catch(()=>null);await diagnosticPage.screenshot({path:out+'/failure.png'}).catch(()=>{});}}
finally{report.finishedAt=new Date().toISOString();await writeFile(out+'/report.json',JSON.stringify(report,null,2));await browser.close();await new Promise(resolve=>server.httpServer.close(resolve));}
