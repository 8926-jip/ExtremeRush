import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import {join} from 'node:path'
import {strict as assert} from 'node:assert'
import {root} from './bundle.mjs'
import {folder,store} from './browser.mjs'
const out=folder('host','gallery')
const browser=await chromium.launch({channel:'chrome'})
const p=await browser.newPage({viewport:{width:1440,height:890}})
const result={browser:browser.version(),tests:{},counts:[],errors:[]}
p.on('pageerror',e=>result.errors.push(e.message))
p.on('request',r=>{if(!r.url().startsWith('file:'))result.errors.push('external request')})
try{
  await p.goto(pathToFileURL(join(root,'docs/ER011_GALLERY.html')).href)
  for(let i=0;i<3;i++){
    await p.locator('#maps button').nth(i).click()
    const counts=[]
    for(let j=0;j<6;j++){
      await p.locator('#runs button').nth(j).click()
      const n=await p.locator('#thumbs img').count()
      counts.push(n)
      await p.evaluate(()=>Promise.all([...document.querySelectorAll('img')].map(el=>el.decode())))
      await p.locator('#next').click()
      assert.equal(await p.inputValue('#slider'),'1')
      await p.keyboard.press('ArrowLeft')
      assert.equal(await p.inputValue('#slider'),'0')
      await p.locator('#thumbs button').last().click()
      assert.equal(await p.inputValue('#slider'),String(n-1))
      assert(await p.locator('#next').isDisabled())
    }
    result.counts.push(counts)
  }
  result.tests.localImagesAndNavigation='PASS'
  await p.locator('#maps button').first().click()
  await p.locator('#runs button').first().click()
  await p.locator('#thumbs button').filter({has:p.getByAltText('空中断桥 · 腾空',{exact:true})}).nth(1).click()
  for(const [w,h] of [[1440,890],[844,390],[375,667]]){
    await p.setViewportSize({width:w,height:h})
    await p.evaluate(()=>document.querySelector('#photo').decode())
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Horizontal overflow at '+w)
    await p.evaluate(()=>scrollTo(0,0))
    await p.screenshot({path:join(out,w+'.jpg'),fullPage:true,quality:90})
  }
  assert.deepEqual(result.errors,[])
  result.tests.compact='PASS'
}catch(e){
  result.errors.push(e.message)
  result.tests.suite='FAIL'
  throw e
}finally{
  await browser.close()
  store(out,result)
  console.log(result)
}
