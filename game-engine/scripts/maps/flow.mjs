import {folder,session,arg} from './browser.mjs'
import {strict as assert} from 'node:assert'
const id=process.argv[2]
const dir=folder(id,'flow')
await session(id,dir,async({p,read,shot,warp,test,url})=>{
  test.method='Separate positioning tests. Only the dedicated continuous drives establish route completion.'
  const running=()=>p.waitForFunction(()=>window.__ER_DEBUG__?.snapshot().racing.phase==='racing')
  const tap=s=>p.tap(s)
  const wait=n=>p.waitForTimeout(n)
  const cp=test.initial.track.checkpointsS[0]
  await running()
  await warp(cp-7,0,84)
  await p.waitForFunction(()=>window.__ER_DEBUG__.snapshot().racing.checkpointPassed===1)
  await shot('checkpoint')
  await warp(test.initial.track.finishS+8)
  await wait(350)
  assert(!(await read()).racing.finished)
  test.tests.noCheckpointSkip='PASS'
  await tap('[data-edge=reset]')
  await wait(530)
  const v=await read()
  assert(Math.abs(cp-v.racing.vehicle.s)<.02&&v.racing.vehicle.speedKmh===0)
  assert.equal(v.track.world.stream.index,Math.floor(cp/200))
  test.reset=v
  await shot('reset')
  test.tests.resetAcrossRegions='PASS'
  await tap('[data-edge=pause]')
  await wait(460)
  assert((await read()).paused)
  assert(await p.locator('#route-atlas').isVisible())
  await shot('atlas')
  const pixels=await p.locator('#route-atlas').evaluate(canvas=>canvas.toDataURL('image/png'))
  const fs=await import('node:fs')
  fs.writeFileSync(dir+'/map.png',Buffer.from(pixels.split(',')[1],'base64'))
  await p.setViewportSize({width:740,height:334})
  await wait(310)
  const rect=await p.evaluate(()=>{
    const [a,b]=['.pause-view','#route-atlas'].map(s=>document.querySelector(s).getBoundingClientRect())
    return {width:innerWidth,height:innerHeight,left:a.left,gap:b.left-a.right,right:b.right,minY:Math.min(a.y,b.y),maxY:Math.max(a.bottom,b.bottom)}
  })
  test.compact=rect
  await shot('compact')
  assert(rect.gap>=0&&rect.right<=rect.width+1&&rect.minY>=-1&&rect.maxY<=rect.height+1,JSON.stringify(rect))
  await tap('#btn-resume')
  await wait(300)
  assert(!(await read()).paused)
  test.tests.pauseAtlasCompactResume='PASS'
  await p.setViewportSize({width:1366,height:768})
  if(id==='sky-ring'){
    await warp(9811,0,8)
    await p.keyboard.down('w')
    await p.waitForFunction(()=>!window.__ER_DEBUG__.snapshot().racing.vehicle.grounded)
    await wait(450)
    await shot('short-jump')
    await p.keyboard.up('w')
    await p.waitForFunction(()=>window.__ER_DEBUG__.snapshot().racing.falls>0)
    await wait(650)
    const r=await read()
    assert.equal(r.racing.falls,1)
    assert.equal(r.racing.vehicle.s,cp)
    assert(r.racing.vehicle.grounded)
    test.afterFall=r.racing
    await shot('recovered')
    test.tests.shortJumpRecover='PASS'
  }
  await tap('[data-edge=pause]')
  await tap('#btn-restart')
  await wait(570)
  const st=await read()
  assert.equal(st.racing.phase,'countdown')
  assert.equal(st.racing.falls+st.racing.checkpointPassed+st.racing.resets,0)
  assert.equal(st.racing.vehicle.s,st.track.spawnS)
  assert.equal(st.track.world.passages.length,0)
  await shot('restart')
  test.tests.restart='PASS'
  url.searchParams.set('timeLimit','1')
  await p.goto(url.href)
  await p.waitForFunction(()=>window.__ER_DEBUG__?.snapshot().racing.failReason==='timeout')
  await wait(550)
  test.timeout=(await read()).racing
  await shot('timeout')
  await tap('#btn-retry')
  await wait(470)
  assert.equal((await read()).racing.phase,'countdown')
  await shot('retry')
  test.tests.timeoutAndRetry='PASS'
},arg('quality','medium'))
