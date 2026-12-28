import { strict as assert } from 'node:assert'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import validator from 'gltf-validator'

const src = s => new URL(s,import.meta.url)
const candidate = process.argv.includes('--candidate')
const bin = readFileSync(src(candidate?'../dist/workshop/GT-candidate.glb':'../assets/car/ER008-GT.glb'))
const out = fileURLToPath(src('../../docs/evidence/er008_codex/'+(bin.includes('SteeringRim')?'interior-review':'review')))
mkdirSync(out,{recursive:true})
const checksum = data => createHash('sha256').update(data).digest('hex')
const {issues} = await validator.validateBytes(new Uint8Array(bin))
assert.equal(issues.numErrors+issues.numWarnings,0,JSON.stringify(issues.messages.slice(0,3)))
const report = {glb:checksum(bin), issues, tests:{}, cameras:{}, android:'NOT TESTED'}
const doc = JSON.parse(bin.subarray(20,20+bin.readUInt32LE(12)))
const node = name => doc.nodes.find(n => n.name===name)
const column = node('Column')
if (column) {
  const children=column.children.map(i=>doc.nodes[i].name)
  assert(children.includes('SteeringRim')&&children.includes('Paddles_Weave'))
  assert(node('SteeringRim').children.every(i=>doc.nodes[i].name.startsWith('Handwheel_')))
  assert(node('Console_Dash')&&node('DriverEye'))
  report.steering={column:column.translation,eye:node('DriverEye').translation,children}
  report.tests.steeringRig='PASS'
}
assert.ok(doc.images.every(t=>!t.uri))
assert.ok(!doc.buffers[0].uri)
const axis=[]
for (const s of ['FrontL','FrontR','RearL','RearR']) {
  const stem=node('Steer'+s)
  const kids=stem.children.map(i=>doc.nodes[i].name)
  assert(kids.includes('Fixed'+s+'_Caliper') && kids.includes('Spin'+s))
  assert(!node('Spin'+s).children.some(i=>doc.nodes[i].name.startsWith('Fixed')))
  const tread=doc.meshes[node('Roll'+s+'_Tread').mesh].primitives[0]
  const {min,max}=doc.accessors[tread.attributes.POSITION]
  const [x,y,z]=stem.translation
  assert(s.endsWith('L')?x<0:x>0)
  assert(s.startsWith('Front')?z<0:z>0)
  assert(Math.abs(y+min[1])<.0001 && Math.abs(y-max[1])<.0001)
  assert(Math.abs(max[2]+min[2])<.0001)
  axis.push({id:s,pivot:stem.translation,ground:y+min[1]})
}
report.axis=axis
report.tests.glb='PASS'
const browser = await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',headless:true,args:['--enable-gpu']})
const errors=[]
try {
  report.browser=browser.version()
  const p=await browser.newPage({viewport:{width:1600,height:900},hasTouch:true})
  p.on('pageerror',e=>errors.push(e.message))
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,350))})
  const url=src(candidate?'../dist/candidate/index.html':'../dist/review/index.html')
  const packed=readFileSync(new URL('assets/gt-data.js',url),'utf8')
  assert(Buffer.from(packed.split('window.__ER_GT__="')[1].split('"')[0],'base64').equals(bin))
  const started=Date.now()
  await p.goto(url.href)
  await p.waitForFunction(()=>window.__CARVIEW_DEBUG__?.info().frames>0)
  report.bootMs=Date.now()-started
  const snap=()=>p.evaluate(()=>window.__CARVIEW_DEBUG__.info())
  report.webgl=await p.evaluate(()=>{
    const gl=document.querySelector('canvas').getContext('webgl2')
    return {version:gl.getParameter(gl.VERSION),renderer:gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)}
  })
  assert(report.webgl.version.includes('WebGL 2'))
  const shot=async id=>{
    await p.waitForTimeout(140)
    const image=await p.screenshot({path:join(out,id+'.jpg'),quality:94})
    assert(image.length>15000,'empty '+id)
    return checksum(image)
  }
  await shot('studio')
  const hashes=new Set()
  const ids=await p.locator('nav button').evaluateAll(nodes=>nodes.map(n=>n.id))
  if(column)assert(ids.includes('driver')&&ids.includes('rim'))
  for(const id of ids) {
    await p.evaluate(id=>{window.__CARVIEW_DEBUG__.setView(id); window.__CARVIEW_DEBUG__.clean(true)},id)
    const hash=await shot(id)
    assert(!hashes.has(hash),'duplicate '+id)
    hashes.add(hash)
    const s=await snap()
    assert.equal(s.view,id)
    assert(s.calls>0 && s.triangles>0)
    report.cameras[id]=s
  }
  report.tests.presets='PASS'
  await p.keyboard.press('Escape')
  await p.click('#hero')
  await p.click('#frost')
  await shot('silver')
  assert.equal((await snap()).paint,'frost')
  await p.click('#ember')
  const distance=(await snap()).distance
  await p.click('#plus')
  assert((await snap()).distance<distance)
  await p.click('#minus')
  await p.mouse.move(680,417)
  await p.mouse.wheel(0,250)
  await p.waitForTimeout(150)
  assert((await snap()).distance>distance)
  const before=await snap()
  await p.mouse.down()
  await p.mouse.move(1030,540,{steps:18})
  await p.mouse.up()
  await p.waitForTimeout(650)
  assert(Math.abs((await snap()).azimuth-before.azimuth)>.5)
  report.tests.dragAndZoom='PASS'
  await p.click('#hero')
  await p.click('#spin')
  const loop=await p.evaluate(async()=>{
    let travel=0, prev=window.__CARVIEW_DEBUG__.info()
    const t0=performance.now()
    // OrbitControls speed 1.6 = 60 / 1.6 seconds per revolution.
    while(Math.abs(travel)<Math.PI*2 && performance.now()-t0<49000){
      await new Promise(r=>setTimeout(r,130))
      const cur=window.__CARVIEW_DEBUG__.info()
      const d=cur.azimuth-prev.azimuth
      travel+=Math.atan2(Math.sin(d),Math.cos(d))
      prev=cur
    }
    return {radians:travel,ms:Math.round(performance.now()-t0),fps:prev.fps}
  })
  assert(Math.abs(loop.radians)>=2*Math.PI)
  report.orbit=loop
  report.tests.orbit='PASS'
  await p.click('#side')
  await p.waitForTimeout(550)
  const idle=await snap()
  await p.waitForTimeout(500)
  assert.equal((await snap()).frames,idle.frames)
  report.tests.staticRenderStops='PASS'
  await p.setViewportSize({width:844,height:390})
  await p.click('#hero')
  await shot('compact')
  assert(await p.evaluate(()=>document.documentElement.scrollWidth===innerWidth))
  const cdp=await p.context().newCDPSession(p)
  const pinch=async(type,r)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:r?[{x:422-r,y:195,id:1},{x:422+r,y:195,id:2}]:[]})
  const d0=(await snap()).distance
  await pinch('touchStart',55)
  for(let r=62;r<=105;r+=7) await pinch('touchMove',r)
  await pinch('touchEnd')
  await p.waitForTimeout(300)
  const d1=(await snap()).distance
  assert(d1<d0*.9)
  report.pinchDistance=[d0,d1]
  report.tests.desktopTouchEmulation='PASS'
  assert.deepEqual(errors,[])
  report.tests.console='PASS'
  console.log(report.tests, report.orbit)
} catch(e) {
  report.tests.suite='FAIL'
  report.errors=[...errors,e.message]
  throw e
} finally {
  await browser.close()
  writeFileSync(join(out,'measurements.json'), JSON.stringify(report,null,2)+'\n')
}
