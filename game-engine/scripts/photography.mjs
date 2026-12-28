import { chromium } from 'playwright-core'
import { build } from 'vite'
import { fileURLToPath } from 'node:url'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { strict as assert } from 'node:assert'

const dir = fileURLToPath(new URL('../',import.meta.url))
const publish = process.argv.includes('--save')
const output = fileURLToPath(new URL(publish ? '../../static/er008/events/' : '../../.tmp-verify/photos/',import.meta.url))
mkdirSync(output,{recursive:true})
const result=await build({root:dir,publicDir:false,configFile:false,build:{write:false,lib:{
  entry:join(dir,'scripts/photography.ts'),formats:['iife'],name:'PhotoRig'
}}})
const script=(Array.isArray(result)?result[0]:result).output[0].code
// Track coordinate, lane, angle backward, distance, height, lens FOV, look X, look Y, horizontal shift.
const poses=[
  [[320,0,42,9.2,1.54,39,0,.95,-.023],[255,0,118,10,1.1,38,0,.9,-.027],[340,-.8,32,9.5,2.45,42,0,.77,-.035],[465,-.6,61,10,1.5,38,0,.91,-.04]],
  [[312,0,28,9.7,2.1,40,0,1,-.04],[851,0,132,9,1.72,43,0,.91,-.04],[388,0,-31,10,2.3,40,0,.98,-.04],[998,0,47,9.8,1.7,39,0,.69,-.03]],
  [[82,-.5,34,9.3,2,40,0,1,-.035],[132,0,136,10,1.7,39,0,1,-.045],[185,1.7,-38,9.7,2,42,0,.9,-.04],[46,0,-29,10,1.1,40,0,.93,-.03]],
  [[333,0,31,9.5,1.8,39,0,.87,-.04],[1319,-1,42,10.2,1.45,39,0,.89,-.04],[59,1,138,9.4,1,40,0,1,-.04],[635,0,-32,9.8,2.45,40,0,.81,-.03]],
  [[387,0,31,9.9,2.34,40,0,.86,-.045],[345,0,16,10.5,2.4,40,0,.83,-.035],[482,0,-142,9.5,2.3,42,0,1,-.035],[213,0,-34,9.5,1.21,41,0,.9,-.04]]
]
const pick=[0,3,1,1,2]
const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',args:['--enable-gpu']})
const meta={}
try{
  for (const [index,views] of poses.entries()){
    const page=await browser.newPage({viewport:{width:1600,height:900}})
    page.on('pageerror',e=>console.error(e))
    await page.goto('about:blank')
    await page.addScriptTag({path:join(dir,'../hybrid/html/game/assets/carconcept-data.js')})
    await page.addScriptTag({content:script})
    for(const [i,a] of views.entries()){
      if(publish && i!==pick[index])continue
      const input=[index+1,...a]
      const info=await page.evaluate(args=>window.frameEvent(args),input)
      const name=publish ? String(index+1) : (index+1)+'-'+i
      meta[name]={input,...info}
      assert(info.model.source==='ER-008 GT')
      assert(info.v.grounded)
      const shot=await page.screenshot({path:join(output,name+'.jpg'),quality:89})
      assert(shot.length>10000)
      console.log(name,shot.length)
    }
    await page.close()
  }
  const log=publish ? fileURLToPath(new URL('../../docs/evidence/er008_codex/runtime/events.json',import.meta.url)) : join(output,'views.json')
  writeFileSync(log,JSON.stringify(meta,null,2)+'\n')
}finally{await browser.close()}
