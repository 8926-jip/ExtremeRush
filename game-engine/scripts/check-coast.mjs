// Static inspection from real follow cameras at surveyed track coordinates.
// The separate check-runtime test drives the full level without teleportation.
import { chromium } from 'playwright-core'
import { strict as assert } from 'node:assert'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const out = fileURLToPath(new URL(process.argv.includes('--save') ?
  '../../docs/evidence/er008_codex/coast/views/' : '../../.tmp-verify/coast/views/', import.meta.url))
mkdirSync(out, { recursive:true })
const b = await chromium.launch({ channel:process.env.CHROME_CHANNEL || 'chrome', args:['--enable-gpu'] })
const data = { errors:[], views:{}, tests:{}, device:'desktop Chrome', android:'NOT TESTED' }
try {
  const p = await b.newPage({ viewport: {width:1440, height:810} })
  p.on('pageerror', e => data.errors.push(e.message))
  p.on('console', m => {
    if (m.type()==='error') {
      data.errors.push(m.text().slice(0,1000))
      console.log(m.text().slice(0,1000))
    }
  })
  const url = new URL('../../hybrid/html/game/index.html?level=1&debug=1&sound=0&music=0', import.meta.url)
  for (const quality of ['high','low']) {
    url.searchParams.set('quality',quality)
    await p.goto(url.href)
    await p.waitForFunction(()=>window.__ER_DEBUG__?.snapshot().racing.phase==='racing' || document.body.innerText.includes('加载失败'),null,{timeout:18000})
    const error=await p.evaluate(()=>window.__ER_DEBUG__ ? null : document.body.innerText)
    if (error) throw new Error(error)
    await p.waitForTimeout(810)
    for (const [s,d] of (quality==='high' ? [[40,0],[83,-2],[123,1],[216,0],[312,-4],[430,-3],[530,1],[680,0],[805,-1],[866,0]] : [[83,-2],[530,1]])) {
      await p.evaluate(([s,d])=>window.__ER_DEBUG__.teleport(s,d),[s,d])
      await p.waitForTimeout(280)
      const state=await p.evaluate(()=>window.__ER_DEBUG__.snapshot())
      assert.equal(state.racing.kind,'coast')
      assert(Math.abs(state.racing.vehicle.s-s)<.1)
      const id=quality+'-'+s
      const raw=await p.screenshot({ path:join(out,id+'.jpg'), quality:94 })
      assert(raw.length>14000)
      data.views[id]={ s,d,display:state.display,resources:state.resources }
      console.log(id,state.display.fps,state.display.triangles,state.display.drawCalls)
    }
    data[quality]=await p.evaluate(()=>JSON.parse(document.querySelector('#diag-json')?.textContent || '{}').coastMaps)
  }
  assert.deepEqual(data.errors,[])
  data.tests.coordinates='PASS'
  data.tests.console='PASS'
} catch(e) {
  data.tests.suite='FAIL'
  data.errors.push(e.message)
  throw e
} finally {
  writeFileSync(join(out,'views.json'),JSON.stringify(data,null,2)+'\n')
  await b.close()
}
