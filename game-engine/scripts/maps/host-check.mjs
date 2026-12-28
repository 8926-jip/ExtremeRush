import {chromium} from 'playwright-core'
import {createServer} from 'node:http'
import {strict as assert} from 'node:assert'
import {extname,join,resolve,sep} from 'node:path'
import {readFile,readFileSync,existsSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {arg,folder,store} from './browser.mjs'
import {bundle} from './bundle.mjs'

const dist=resolve(process.argv[2])
assert(existsSync(join(dist,'index.html')))
const full=process.argv.includes('--drive')
const out=folder('host',arg('name',full?'results':'navigation'))
const types={'.js':'application/javascript','.css':'text/css','.html':'text/html; charset=utf-8','.jpg':'image/jpeg','.webp':'image/webp','.woff2':'font/woff2','.svg':'image/svg+xml','.json':'application/json','.png':'image/png'}
const server=createServer((req,res)=>{
  const path=new URL(req.url,'http://localhost').pathname
  if(path==='/favicon.ico')return res.writeHead(204).end()
  const file=resolve(dist,path==='/'?'index.html':path.slice(1))
  if(!file.startsWith(dist+sep))return res.writeHead(403).end()
  readFile(file,(err,data)=>{
    if(err)return res.writeHead(404).end()
    res.writeHead(200,{'Content-Type':types[extname(file)]||'application/octet-stream'})
    res.end(data)
  })
})
const driver=full?await bundle('driver.ts',true):''
await new Promise(done=>server.listen(0,'127.0.0.1',done))
const base='http://127.0.0.1:'+server.address().port
const browser=await chromium.launch({channel:'chrome',args:['--enable-gpu']})
const p=await browser.newPage({viewport:{width:1280,height:720},hasTouch:true})
const result={tests:{},started:new Date().toISOString(),browser:browser.version(),errors:[],android:'NOT TESTED',screens:[],runs:[],
  method:full?'Compiled H5, fresh browser storage, only diagnostic query flag and keyboard inputs. No teleport or game state writes.':'Compiled H5 navigation, views, pause, back, invalid id and classic entries.'}
result.engine=createHash('sha256').update(readFileSync(join(dist,'hybrid/html/game/assets/game.js'))).digest('hex')
const check=()=>store(out,result)
p.on('console',m=>{if(m.type()==='error')result.errors.push(m.text().slice(0,220))})
p.on('pageerror',e=>result.errors.push(e.message))
p.setDefaultTimeout(22000)
const wait=ms=>p.waitForTimeout(ms)
const shot=async(name)=>{
  await wait(175)
  await p.screenshot({path:join(out,name+'.jpg'),quality:92})
  result.screens.push(name)
  check()
}
const menu=async()=>{
  const el=await p.waitForSelector('iframe[src*="mode=menu"]')
  const f=await el.contentFrame()
  await f.waitForFunction(()=>window.__SHOWROOM_DEBUG__?.info()?.stats.frames>0)
  return f
}
const snap=f=>f.evaluate(()=>JSON.parse(document.getElementById('diag-json').textContent))
const progress=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('er_progress'))?.data)
const ids=['sky-ring','iron-inferno','coast-rush']
const classic=['coast-straight','stunt-skyway','obstacle-foundry','highway-riviera','physics-canyon']
const pick=async(id)=>{
  const f=await menu()
  await f.tap('#btn-start')
  await p.waitForSelector('#large-series')
  if(classic.includes(id))await p.tap('#classic-series')
  const sel='.lv-tab[data-id="'+id+'"]'
  await p.tap(sel)
  await p.waitForSelector(sel+'.active')
  if(ids.includes(id)){
    await p.waitForFunction(id=>['.lv-bg','.course-trace'].every(s=>{
      const img=document.querySelector(s+' img')
      return img&&img.src.includes(id)&&img.naturalWidth>0
    }),id)
    assert.equal(await p.locator('.lv-tab').count(),3)
  }
  await p.waitForSelector('#btn-start-level')
}
const run=async(id)=>{
  const start=Date.now()
  await p.tap('#btn-start-level')
  const node=await p.waitForSelector('iframe[src*="game/index.html"]')
  const f=await node.contentFrame()
  assert.equal(new URL(f.url()).searchParams.get('level'),id)
  await f.waitForFunction(()=>window.__ER_BOOT__?.ready&&JSON.parse(document.getElementById('diag-json').textContent).race)
  const q=await snap(f)
  assert.equal(q.race.levelId,id)
  if(ids.includes(id))assert.equal(q.track.world?.id,id)
  else assert.equal(q.track.world,undefined)
  const record={id,observedMs:Date.now()-start,loaded:q.level,checkpoints:q.racing.checkpointTotal,assets:q.carModel.source}
  result.runs.push(record)
  console.log('Entry',id,record.observedMs)
  return {f,record}
}
try{
  if(full)await p.addInitScript(()=>{
    if(location.pathname.endsWith('/game/index.html')){
      const u=new URL(location.href)
      u.searchParams.set('debug','1')
      history.replaceState(null,'',u)
    }
  })
  await p.goto(base)
  await menu()
  if(!full){
    // This isolated profile has the five original stages already completed.
    await p.evaluate(ids=>localStorage.setItem('er_progress',JSON.stringify({type:'object',data:{coins:50,cars:['starter'],car:'starter',
      upg:{starter:[0,0,0,0]},cleared:Object.fromEntries(ids.map(id=>[id,{rank:'B',time:32,clears:1}]))}})),classic)
    await p.reload()
    const f=await menu()
    assert.equal(await f.innerText('#clear-count'),'5 / 8')
    await f.tap('#btn-start')
    await p.tap('.lv-back')
    await menu()
    result.tests.returnFromSelection='PASS'
  }
  for(const id of full?ids:[...ids,...classic]){
    await pick(id)
    if(ids.includes(id)){
      await shot('choose-'+id)
      await p.setViewportSize({width:640,height:320})
      await shot('compact-'+id)
      const layout=await p.evaluate(()=>{
        const calc=s=>document.querySelector(s).getBoundingClientRect()
        const dist=calc('.distance'),data=calc('.tour-data'),start=calc('#btn-start-level'),features=calc('.features')
        return {w:dist.width,h:dist.height,metricHeight:data.height,buttonBottom:start.bottom,heroTop:features.top}
      })
      assert(layout.h<=44&&layout.metricHeight<=42&&layout.buttonBottom<=320&&layout.heroTop>40,JSON.stringify(layout))
      await p.setViewportSize({width:1280,height:720})
    }
    const {f,record}=await run(id)
    if(full){
      await f.addScriptTag({content:driver})
      await f.evaluate(id=>window.MapTest.start(id,0,false),id)
      await shot('grid-'+id)
      await f.waitForFunction(()=>window.driveLog.done,null,{timeout:1300000})
      await wait(620)
      const q=await snap(f)
      assert.equal(q.race.phase,'finished')
      assert.equal(q.racing.checkpointPassed,q.racing.checkpointTotal)
      const data=await progress()
      const rec=data.cleared[id]
      assert.equal(rec.clears,1)
      assert.equal(rec.rank,q.racing.rank)
      assert(Math.abs(rec.time-q.racing.raceTime)<.025)
      record.saved=data
      record.race=q.racing
      record.bonus={S:150,A:90,B:50,C:20}[rec.rank]
      record.log=await f.evaluate(()=>{
        const {changes,elapsed,dt}=window.driveLog
        const frames=dt.length
        const ordered=dt.slice().sort((a,b)=>a-b)
        return {zones:changes,seconds:elapsed,frames,averageFPS:+(frames*1000/dt.reduce((a,b)=>a+b,0)).toFixed(2),
          p95Ms:+ordered[Math.floor(.95*(frames-1))].toFixed(2),over50ms:dt.filter(d=>d>50).length}
      })
      record.world=q.track.world
      record.finalDisplay=q.runtime
      store(out,await f.evaluate(()=>window.driveLog.samples),id+'-telemetry.json')
      assert.equal(data.coins,result.runs.reduce((a,b)=>a+b.bonus+b.race.coins,0))
      const time=await f.innerText('#result-time')
      console.log('Finish',id,time,data.coins)
      await shot('finish-'+id)
      await f.tap('#btn-result-exit')
      const m=await menu()
      assert.equal(await m.innerText('#clear-count'),result.runs.length+' / 8')
      await pick(id)
      assert.equal(await p.innerText('.hero-best .record'),time)
      await shot('saved-'+id)
      await p.tap('.lv-back')
      await menu()
      result.tests[id]='PASS'
    }else{
      await shot('loaded-'+id)
      await f.tap('[data-edge=pause]')
      await f.waitForSelector('#btn-resume')
      await shot('pause-'+id)
      await f.getByText('返回主菜单',{exact:true}).first().tap()
      await menu()
      result.tests[id]='PASS'
    }
    check()
  }
  if(full){
    const saved=await progress()
    await p.reload()
    const m=await menu()
    assert.equal(await m.innerText('#clear-count'),'3 / 8')
    await shot('reloaded')
    await m.tap('#btn-garage')
    const g=await (await p.waitForSelector('iframe[src*="mode=garage"]')).contentFrame()
    await g.waitForSelector('.upg-row')
    await g.tap('button.upg-btn[data-upg=engine]')
    await wait(540)
    const upgraded=await progress()
    assert.equal(upgraded.coins,saved.coins-60)
    assert.deepEqual(upgraded.cleared,saved.cleared)
    result.tests.garageKeepsResults='PASS'
  }else{
    await p.goto(base+'/#/pages/game/game?level=unknown-test')
    await p.waitForSelector('#large-series')
    await wait(600)
    assert.equal(await p.locator('iframe[src*="game/index.html"]').count(),0)
    await shot('invalid-selection')
    result.tests.invalidLevel='PASS'
  }
  assert.deepEqual(result.errors,[])
  result.tests.console='PASS'
}catch(e){
  result.errors.push(e.message)
  result.tests.suite='FAIL'
  await shot('test-failure').catch(()=>{})
  throw e
}finally{
  console.log(result.tests)
  result.ended=new Date().toISOString()
  check()
  await browser.close()
  server.close()
}
