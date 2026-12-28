// Exercise the bytes extracted from the signed APK. This suite runs on desktop Chrome only.
import {chromium} from 'playwright-core'
import {strict as assert} from 'node:assert'
import {resolve,join,sep,extname} from 'node:path'
import {existsSync,readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {folder,store} from '../browser.mjs'

const work=resolve(process.argv[2])
const name='ExtremeRush-ER011-WebView-test.apk'
const apk=JSON.parse(readFileSync(join(work,'build.json'),'utf8'))
const bytes=f=>createHash('sha256').update(readFileSync(f)).digest('hex')
assert.equal(bytes(join(work,name)),apk.artifacts[name].sha256)
const dist=join(work,name+'-check','assets')
assert.equal(bytes(join(dist,'hybrid/html/game/assets/game.js')),apk.game)
const out=folder('android','desktop-touch')
const origin='https://appassets.androidplatform.net/'
const mime={'.js':'application/javascript','.css':'text/css','.html':'text/html; charset=utf-8','.jpg':'image/jpeg',
  '.webp':'image/webp','.woff2':'font/woff2','.svg':'image/svg+xml','.json':'application/json','.png':'image/png'}
const browser=await chromium.launch({channel:'chrome',args:['--enable-gpu']})
const p=await browser.newPage({viewport:{width:844,height:390},hasTouch:true,isMobile:true,deviceScaleFactor:2.625})
const input=await p.context().newCDPSession(p)
const result={method:'Desktop Chrome, intercepted local URL backed by extracted APK files, synthetic touch points. No Android runtime.',
  apk:bytes(join(work,name)),browser:browser.version(),tests:{},runs:[],errors:[],android:'NOT TESTED',started:new Date().toISOString()}
const save=()=>store(out,result)
p.setDefaultTimeout(20000)
p.on('pageerror',e=>result.errors.push(e.message))
p.on('console',m=>{if(m.type()==='error')result.errors.push(m.text().slice(0,160))})
await p.route('**/*',async route=>{
  const url=route.request().url()
  const path=resolve(dist,decodeURIComponent(new URL(url).pathname).slice(1))
  if(!url.startsWith(origin)||!path.startsWith(dist+sep)||!existsSync(path)){
    result.errors.push(url.slice(0,120))
    return route.abort()
  }
  await route.fulfill({path,contentType:mime[extname(path)]||'application/octet-stream'})
})
const wait=t=>p.waitForTimeout(t)
const shot=async tag=>p.screenshot({path:join(out,tag+'.jpg'),quality:90,scale:'css'})
async function scene(part){
  const frame=await (await p.waitForSelector('iframe[src*="'+part+'"]')).contentFrame()
  if(part==='mode=menu')await frame.waitForFunction(()=>window.__SHOWROOM_DEBUG__?.info()?.stats.frames>0)
  return frame
}
const read=f=>f.evaluate(()=>JSON.parse(document.getElementById('diag-json').textContent))
const touch=points=>input.send('Input.dispatchTouchEvent',{type:points.length?'touchStart':'touchEnd',touchPoints:points})
const center=async(f,key,id)=>{
  const box=await f.locator('[data-hold='+key+']').boundingBox()
  assert(box && box.x>=0 && box.y>=0 && box.x+box.width<=845 && box.y+box.height<=391,key)
  return {id,x:box.x+box.width/2,y:box.y+box.height/2}
}
try{
  await p.goto(origin+'index.html')
  result.viewport=await p.evaluate(()=>[innerWidth,innerHeight,devicePixelRatio])
  for(const id of ['sky-ring','iron-inferno','coast-rush']){
    const m=await scene('mode=menu')
    await m.tap('#btn-start')
    const sel='.lv-tab[data-id="'+id+'"]'
    await p.tap(sel)
    await p.waitForSelector(sel+'.active')
    await p.waitForFunction(id=>document.querySelector('.lv-bg img')?.src.includes(id)
      &&document.querySelector('.lv-bg img')?.naturalWidth>0,id)
    await wait(350)
    await shot(id+'-choose')
    const started=Date.now()
    await p.tap('#btn-start-level')
    const f=await scene('game/index.html')
    await f.waitForFunction(()=>window.__ER_BOOT__?.ready && JSON.parse(document.getElementById('diag-json').textContent).racing)
    const entry=await read(f)
    const record={id,entryMs:Date.now()-started,webgl2:entry.webgl.webgl2,gpu:entry.glRenderer,runtime:entry.runtime}
    result.runs.push(record)
    assert.equal(entry.track.world.id,id)
    assert.equal(record.webgl2,true)
    await f.waitForFunction(()=>JSON.parse(document.getElementById('diag-json').textContent).race.phase==='racing')
    const gas=await center(f,'throttle',1),left=await center(f,'left',2),brake=await center(f,'brake',1)
    await center(f,'right',3)
    await touch([gas])
    await wait(1250)
    await touch([gas,left])
    await wait(380)
    record.turn=(await read(f)).racing.vehicle
    await touch([])
    assert(record.turn.speedKmh>10&&Math.abs(record.turn.steerAngle)>.005,JSON.stringify(record.turn))
    await shot(id+'-turn')
    await touch([brake])
    await wait(540)
    record.brake=(await read(f)).racing.vehicle
    await touch([])
    assert(record.brake.braking && record.brake.speedKmh<record.turn.speedKmh)
    await f.tap('[data-edge=camera]')
    await wait(420)
    record.camera=(await read(f)).racing.camera
    assert.notEqual(record.camera,entry.racing.camera)
    await shot(id+'-cockpit')
    await f.tap('[data-edge=camera]')
    await f.tap('[data-edge=reset]')
    await f.waitForFunction(()=>JSON.parse(document.getElementById('diag-json').textContent).racing.resets===1)
    record.restored=(await read(f)).racing.vehicle
    assert(Math.abs(record.restored.s-entry.track.spawnS)<.1)
    await f.tap('[data-edge=pause]')
    await f.waitForSelector('#btn-resume')
    await wait(300)
    await shot(id+'-pause')
    await f.getByText('返回主菜单',{exact:true}).first().tap()
    await scene('mode=menu')
    result.tests[id]='PASS'
    save()
    console.log(id,record.entryMs,record.turn.speedKmh,record.brake.speedKmh)
  }
  assert.deepEqual(result.errors,[])
  result.tests.console='PASS'
}catch(e){
  result.tests.suite='FAIL'
  result.errors.push(e.message)
  await shot('failure').catch(()=>{})
  throw e
}finally{
  result.ended=new Date().toISOString()
  save()
  console.log(result.tests)
  await browser.close()
}
