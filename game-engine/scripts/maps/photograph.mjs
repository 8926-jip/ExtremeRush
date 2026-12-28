import {bundle,root} from './bundle.mjs'
import {chromium} from 'playwright-core'
import {source,folder,store} from './browser.mjs'
import {strict as assert} from 'node:assert'
import {join} from 'node:path'
import {mkdirSync} from 'node:fs'

const publish=process.argv.includes('--save')
const out=publish?join(root,'static/er011'):folder('host','photo')
mkdirSync(out,{recursive:true})
const scripts=await bundle('../photography.ts',true)
const scenes=[
  ['sky-ring',[[4778,1.4,28,11.5,2.4,45,0,1.6,-.05],[4925,-1,-24,10,1.9,46,0,1.6,-.034],[9802,0,29,10,2.5,42,0,1.1,-.04],[196,0,139,9.7,1.1,44,0,1,-.036],[5512,0,23,11,2.9,47,0,1.3,-.028],[2174,0,-142,9.9,1.42,42,0,1.2,-.04]]],
  ['iron-inferno',[[4051,1,25,10,1.45,43,0,1.2,-.04],[4200,-1,-26,10.2,1.9,42,0,1.3,-.04],[5983,1,-22,10.2,1.7,46,0,1.32,-.04],[7266,0,143,9.7,1.31,43,0,1.1,-.04],[2099,1,34,9.8,1.41,43,0,1.31,-.04],[6660,0,27,10,1.55,44,0,1.32,-.04]]],
  ['coast-rush',[[5944,-3,18,11,2.4,48,0,1.85,-.05],[1700,0,33,10.2,1.54,43,0,1.1,-.04],[14245,-2,35,10.3,1.61,45,0,1.2,-.04],[9994,0,153,10,1.58,42,0,1.4,-.04],[5774,-1,20,9.8,1.16,43,0,1.47,-.04],[4080,0,154,10,1.46,44,0,1.5,-.04]]]
]
const choices=[4,1,0]
const browser=await chromium.launch({channel:'chrome',args:['--enable-gpu']})
const meta={source:'Three.js RacingScene, production World and ER-008 GT with a stationary photo camera. No overlays.',scenes:{}}
try{
  for(const [i,[id,poses]] of scenes.entries()){
    const p=await browser.newPage({viewport:{width:1600,height:900}})
    p.on('pageerror',console.error)
    await p.goto('about:blank')
    await p.addScriptTag({path:join(source,'assets/carconcept-data.js')})
    await p.addScriptTag({content:scripts})
    for(const [j,a] of poses.entries()){
      if(publish&&j!==choices[i])continue
      const pose=[i+6,...a]
      const photo=await p.evaluate(pose=>window.frameEvent(pose),pose)
      assert.equal(photo.model.source,'ER-008 GT')
      assert(photo.v.grounded&&photo.triangles>200000)
      const name=publish?id:id+'-'+j
      const image=await p.screenshot({path:join(out,name+'.jpg'),quality:93})
      meta.scenes[name]={pose,...photo,bytes:image.length}
      console.log(name,image.length)
    }
    await p.close()
  }
  store(folder('host','previews'),meta)
}finally{await browser.close()}
