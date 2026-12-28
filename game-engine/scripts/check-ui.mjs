import { chromium } from 'playwright-core'
import { createServer } from 'node:http'
import { strict as assert } from 'node:assert'
import { extname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { mkdirSync, readFile, writeFileSync, existsSync } from 'node:fs'

const root = fileURLToPath(new URL('../../',import.meta.url))
const dist = resolve(process.argv[2] || join(root,'.tmp-verify/er008/h5'))
assert(existsSync(join(dist,'index.html')) && existsSync(join(dist,'hybrid/html/game/index.html')),
  'Pass the HBuilderX H5 build directory containing index.html and hybrid/html/game.')
const stage = process.argv.find(arg=>arg.startsWith('--name='))?.slice(7) || 'ui'
assert(/^[a-zA-Z0-9_-]+$/.test(stage))
const out = join(root, process.argv.includes('--save') ? 'docs/evidence/er011/host/'+stage : '.tmp-verify/scene')
mkdirSync(out,{recursive:true})
const types={'.js':'application/javascript','.css':'text/css','.html':'text/html; charset=utf-8','.jpg':'image/jpeg','.webp':'image/webp','.woff2':'font/woff2','.svg':'image/svg+xml','.json':'application/json','.png':'image/png'}
const server = createServer((req,res)=>{
  const path = new URL(req.url,'http://localhost').pathname
  if (path==='/favicon.ico') return res.writeHead(204).end()
  const file = resolve(dist, path==='/'?'index.html':path.slice(1))
  if (!file.startsWith(dist + sep)) return res.writeHead(403).end()
  readFile(file,(err,data)=>{
    if(err) return res.writeHead(404).end()
    res.writeHead(200,{'Content-Type':types[extname(file)]||'application/octet-stream'})
    res.end(data)
  })
})
await new Promise(done=>server.listen(0,'127.0.0.1',done))
const base='http://127.0.0.1:'+server.address().port
const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',args:['--enable-gpu']})
const context=await browser.newContext({viewport:{width:1440,height:810},hasTouch:true})
const p=await context.newPage()
p.setDefaultTimeout(13000)
const results={browser:browser.version(),tests:{},errors:[],android:'NOT TESTED',images:{}}
p.on('console',m=>{if(m.type()==='error') results.errors.push(m.text().slice(0,250))})
p.on('pageerror',e=>results.errors.push(e.message))
const wait=ms=>p.waitForTimeout(ms)
const size=async(width,height)=>{await p.setViewportSize({width,height});await wait(270)}
const shot=async(id,delay=190)=>{
  await wait(delay)
  const bytes=await p.screenshot({path:join(out,id+'.jpg'),quality:94})
  assert(bytes.length>6500,id)
  results.images[id]=p.viewportSize()
  console.log('Captured',id)
}
const host=async mode=>{
  const sel=mode==='race'?'iframe[src*="game/index.html"]':'iframe[src*="mode='+mode+'"]'
  const handle=await p.waitForSelector(sel)
  const f=await handle.contentFrame()
  await f.waitForFunction(m=>m==='race'?window.__ER_BOOT__?.ready:window.__SHOWROOM_DEBUG__?.info().stats.frames>0,mode)
  await f.evaluate(()=>document.fonts.ready)
  await wait(350)
  return f
}

const progress=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('er_progress'))?.data)
const showroom=f=>f.evaluate(()=>window.__SHOWROOM_DEBUG__.info())
const race=f=>f.evaluate(()=>JSON.parse(document.querySelector('#diag-json').textContent))
const device=await context.newCDPSession(p)
const safe={left:45,right:26,top:9,bottom:18}
const insets=async values=>{
  await device.send('Emulation.setSafeAreaInsetsOverride',{insets:values})
  await wait(150)
}
async function bounds(frame,id,selectors,expectSafe=false) {
  const issues=await frame.evaluate(({selectors,expectSafe})=>{
    const safe=document.createElement('div')
    safe.style.cssText='position:fixed;pointer-events:none;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)'
    document.body.appendChild(safe)
    const css=getComputedStyle(safe)
    const [top,right,bottom,left]=[css.paddingTop,css.paddingRight,css.paddingBottom,css.paddingLeft].map(n=>parseInt(n)||0)
    safe.remove()
    const errors=[]
    if(expectSafe && (left!==45 || bottom!==18)) errors.push('Insets not applied '+[top,right,bottom,left])
    const boxes=[]
    for(const selector of selectors) {
      const list=document.querySelectorAll(selector)
      if(!list.length)errors.push(selector+' missing')
      for(const e of list){
        const r=e.getBoundingClientRect()
        const a=[r.x,r.y,r.width,r.height].map(n=>Math.round(n))
        if(!r.width || !r.height || r.left<left-1 || r.right>innerWidth-right+1 || r.top<top-1 || r.bottom>innerHeight-bottom+1) errors.push([selector,a,'off-screen'])
        if(e.scrollWidth>e.clientWidth+1||e.scrollHeight>e.clientHeight+1)errors.push([selector,a,'overflow',e.scrollWidth,e.scrollHeight])
        for (const b of boxes) if(Math.min(b.r.right,r.right)-Math.max(b.r.left,r.left)>2 && Math.min(b.r.bottom,r.bottom)-Math.max(b.r.top,r.top)>2)errors.push([selector,a,b.selector,'overlap'])
        boxes.push({r,selector})
      }
    }
    return errors
  },{selectors,expectSafe})
  if(issues.length){
    results.layoutIssues??={}
    results.layoutIssues[id]=issues
    console.log(id,issues)
  }
}
const layouts=async(f,name,selectors)=>{
  for(const [w,h] of [[1440,810],[640,320],[844,390]]){
    await size(w,h)
    const id=name+(w===1440?'':w===640?'-compact':'-safe')
    if(w===844)await insets(safe)
    await shot(id)
    await bounds(f,id,selectors,w===844 && f===p)
    if(w===844)await insets({})
  }
  await size(1440,810)
}
try {
  // Set up an isolated H5 test profile. The machine's game saves are never opened.
  await p.goto(base)
  await p.evaluate(()=>localStorage.setItem('er_progress',JSON.stringify({
    type:'object',data:{coins:380,cars:['starter'],car:'starter',upg:{starter:[0,0,0,0]},cleared:{}}
  })))
  await p.reload()
  let f=await host('menu')
  assert.equal((await showroom(f)).coins,380)
  const stats0=(await showroom(f)).stats
  await wait(580)
  const stats1=(await showroom(f)).stats
  assert.equal(stats0.frames,stats1.frames)
  await f.tap('#spin')
  await wait(690)
  const stats2=(await showroom(f)).stats
  assert(stats2.spinning && stats2.yaw!==stats1.yaw && stats2.frames>stats1.frames)
  await p.mouse.move(950,400)
  await p.mouse.down()
  await p.mouse.move(700,400,{steps:9})
  await p.mouse.up()
  await wait(320)
  const stats3=(await showroom(f)).stats
  assert(!stats3.spinning && Math.abs(stats3.yaw-stats2.yaw)>1.5)
  results.menuFrames=[stats0,stats1,stats2,stats3]
  results.tests.idleSpinDrag='PASS'
  await p.reload()
  f=await host('menu')
  await layouts(f,'menu',['.brand','.wallet','.settings','#btn-start','#btn-garage','.best','.car-plate','#spin'])
  await f.tap('#btn-garage')
  f=await host('garage')
  await layouts(f,'garage',['#btn-back','.garage-title h1','.wallet','#spin','.car-card','.t-title','#spec-strip','.upg-row','#g-tip'])
  await size(640,320)
  await f.tap('[data-car=speedster] .cc-name')
  await shot('purchase',450)
  await bounds(f,'purchase',['.car-card','#btn-buy','.upg-row'])
  await f.tap('#btn-buy')
  await wait(450)
  assert.equal((await progress()).car,'speedster')
  assert.equal((await progress()).coins,80)
  const upgrade='button.upg-btn[data-upg=engine]'
  await f.tap(upgrade)
  await wait(350)
  const paid=await progress()
  assert.equal(paid.coins,20)
  assert.deepEqual(paid.upg.speedster,[1,0,0,0])
  await f.tap(upgrade)
  await wait(170)
  assert.deepEqual(await progress(),paid)
  assert((await f.innerText('#toast')).includes('金币不足'))
  await shot('upgrade')
  await f.tap('[data-car=grip] .cc-name')
  await wait(360)
  assert(await f.locator('#btn-buy').isDisabled())
  assert.deepEqual(await progress(),paid)
  results.tests.garageEconomy='PASS'
  await f.tap('#btn-back')
  f=await host('menu')
  assert.equal((await showroom(f)).equipped,'speedster')
  await shot('owned')
  await bounds(f,'owned',['.best','.car-plate','#spin'])
  await f.tap('#btn-prev-car')
  await wait(300)
  assert.equal((await progress()).car,'starter')
  await f.tap('#btn-next-car')
  await wait(350)
  assert.equal((await progress()).car,'speedster')
  results.tests.equip='PASS'
  await f.tap('#btn-settings')
  await p.waitForSelector('#credits')
  await layouts(p,'settings',['.er-back','.er-title','.row','.tip'])
  await p.tap('#credits')
  await p.waitForSelector('.credit')
  await shot('credits')
  assert((await p.innerText('.credits')).includes('Eric Chadwick'))
  for(let i=0;i<4;i++){
    await p.locator('.expand').nth(i).tap()
    assert((await p.locator('.legal').innerText()).length>900)
  }
  await p.tap('.back')
  await p.tap('#sound-off')
  await p.tap('#quality-low')
  await p.tap('#quality-medium')
  const settings=await p.evaluate(()=>JSON.parse(localStorage.getItem('er_settings')).data)
  assert.deepEqual(settings,{quality:'medium',sound:false})
  await p.tap('.back')
  await p.waitForSelector('iframe[src*="quality=medium"]')
  f=await host('menu')
  await f.tap('#btn-settings')
  await p.waitForSelector('#quality-medium.on')
  await p.waitForSelector('#sound-off.on')
  await p.tap('.back')
  f=await host('menu')
  results.tests.settingsAndCredits='PASS'
  await f.tap('#btn-start')
  await p.waitForSelector('#btn-start-level')
  await p.evaluate(()=>document.fonts.ready)
  results.fonts=await p.evaluate(()=>[...document.fonts].map(f=>[f.family,f.status]))
  assert(results.fonts.filter(([name,s])=>name.startsWith('ER')&&s==='loaded').length===2)
  await layouts(p,'large',['.lv-back','.er-title','.lv-wallet','.series','.lv-hero','.lv-tab'])
  assert.equal(await p.locator('.lv-tab:not(.locked)').count(),3)
  await p.tap('#classic-series')
  await p.waitForSelector('.lv-tab[data-id=coast-straight]')
  await layouts(p,'events',['.lv-back','.er-title','.lv-wallet','.lv-hero','.lv-tab'])
  assert.equal(await p.locator('.lv-tab.locked').count(),4)
  for(let i=1;i<=4;i++){
    await p.locator('.lv-tab').nth(i).tap()
    await p.waitForSelector('#btn-locked-level')
    await p.waitForFunction(n=>document.querySelector('.lv-bg img')?.src.includes('/events/'+n+'.jpg') && document.querySelector('.lv-bg img').naturalWidth>0,i+1)
    await shot('event-'+(i+1))
  }
  await p.tap('#btn-locked-level')
  await wait(420)
  assert.equal(await p.locator('iframe[src*="game/index.html"]').count(),0)
  await p.locator('.lv-tab').first().tap()
  await p.waitForSelector('#btn-start-level')
  await wait(1150)
  results.tests.unlockGuardAndPreviews='PASS'
  await size(844,390)
  await p.tap('#btn-start-level')
  f=await host('race')
  await f.waitForFunction(()=>JSON.parse(document.getElementById('diag-json').textContent).runtime)
  const start=await race(f)
  assert.equal(start.vehicle.carId,'speedster')
  assert.deepEqual(start.vehicle.upgrades,[1,0,0,0])
  assert.deepEqual(start.settings,{quality:'medium',sound:false})
  assert(start.host.hosted && start.runtime.shadows && start.webgl.webgl2)
  results.race={settings:start.settings,vehicle:start.vehicle,model:start.carModel}
  await insets(safe)
  await shot('grid-safe')
  const hud=['#hud-chip','.progress-wrap','#pad-menu','#pad-steer','#pad-pedals','#speedo']
  await bounds(f,'grid-safe',hud,true)
  await f.tap('[data-edge=pause]')
  await f.waitForSelector('#btn-resume')
  await shot('pause-safe')
  await bounds(f,'pause-safe',['.pause-view'])
  await insets({})
  await size(640,320)
  await shot('pause-compact')
  await bounds(f,'pause-compact',['.pause-view'])
  await f.tap('#btn-restart')
  await f.waitForSelector('#hud-chip')
  await shot('grid-compact')
  await bounds(f,'grid-compact',hud)
  await f.waitForFunction(()=>JSON.parse(document.getElementById('diag-json').textContent).race?.phase==='racing')
  await f.tap('[data-edge=camera]')
  await shot('cockpit-compact',340)
  await f.tap('[data-edge=camera]')
  await f.tap('[data-edge=reset]')
  await f.waitForFunction(()=>JSON.parse(document.getElementById('diag-json').textContent).racing?.resets>0)
  results.tests.raceSettingsAndControls='PASS'
  // Hold only the accelerator until a real finish in the compiled uni-app frame.
  const button=await f.locator('[data-hold=throttle]').boundingBox()
  await device.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:button.x+button.width/2,y:button.y+button.height/2,id:0}]})
  await f.waitForFunction(()=>JSON.parse(document.getElementById('diag-json').textContent).racing?.checkpointPassed>=2,null,{timeout:26000})
  await shot('race-compact')
  await f.waitForSelector('#btn-result-exit',{timeout:26000})
  await device.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
  await shot('finish-compact',500)
  await bounds(f,'finish-compact',['.result-view'])
  const end=await race(f)
  assert.equal(end.race.phase,'finished')
  assert.equal(end.racing.checkpointPassed,4)
  const saved=await progress()
  const rec=saved.cleared['coast-straight']
  assert.equal(rec.clears,1)
  assert.equal(saved.coins,20+end.race.coins+({S:150,A:90,B:50,C:20})[rec.rank])
  assert.equal(await f.innerText('#result-badge'),rec.rank)
  const formatted='00:'+rec.time.toFixed(2)
  assert.equal(await f.innerText('#result-time'),formatted)
  results.race.record=rec
  results.race.coins={before:20,earnedOnTrack:end.race.coins,saved:saved.coins}
  await f.tap('#btn-result-exit')
  f=await host('menu')
  assert.equal(await f.innerText('#clear-count'),'1 / 8')
  assert.equal(await f.innerText('#best-time'),formatted)
  await shot('progress')
  await f.tap('#btn-start')
  await p.tap('#classic-series')
  await p.waitForSelector('.lv-tab[data-id=stunt-skyway]:not(.locked)')
  assert.equal(await p.innerText('.hero-best .record'),formatted)
  await p.tap('.lv-tab[data-id=stunt-skyway]')
  await p.waitForSelector('#btn-start-level')
  await shot('unlocked')
  assert.deepEqual(await progress(),saved)
  results.tests.finishPersistUnlock='PASS'
  // Deliberately shorten the clock to exercise timeout and retry independently.
  await p.goto(base+'/hybrid/html/game/index.html?level=1&debug=1&sound=0&music=0&timeLimit=1&quality=low')
  await p.waitForSelector('#result-overlay.failed:not(.hidden)')
  await shot('timeout')
  assert.equal(await p.innerText('#result-title'),'挑战超时')
  await p.tap('#btn-retry')
  await p.waitForFunction(()=>window.__ER_DEBUG__.snapshot().racing.phase==='countdown')
  await shot('retry')
  assert.deepEqual(await progress(),saved)
  results.tests.timeoutRetry='PASS'
  assert.deepEqual(results.errors,[])
  assert(!results.layoutIssues,JSON.stringify(results.layoutIssues))
  results.tests.layoutAndConsole='PASS'
  console.log(results.tests)
} catch(e) {
  console.log(results.tests,results.errors)
  await p.screenshot({path:join(out,'debug-failure.jpg'),quality:94}).catch(()=>{})
  results.tests.suite='FAIL'
  results.errors.push(e.message)
  throw e
} finally {
  writeFileSync(join(out,'results.json'),JSON.stringify(results,null,2)+'\n')
  await browser.close()
  server.close()
}
