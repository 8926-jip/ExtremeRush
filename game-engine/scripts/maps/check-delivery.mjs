// Cross-check independent artifacts. Historical failures remain available alongside reruns.
import {strict as assert} from 'node:assert'
import {existsSync,readFileSync,readdirSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {join,resolve} from 'node:path'
import {root} from './bundle.mjs'
import {folder,store} from './browser.mjs'
const docs=join(root,'docs')
const base=join(docs,'evidence/er011')
const sha=bytes=>createHash('sha256').update(bytes).digest('hex')
const hash=file=>sha(readFileSync(file))
const read=p=>JSON.parse(readFileSync(join(base,p),'utf8'))
const checked=p=>{
  const d=read(p)
  assert(Object.keys(d.tests||{}).length>0,p)
  assert(Object.values(d.tests).every(t=>t==='PASS'),p)
  assert.deepEqual(d.errors||[],[],p)
  return d
}
const results=p=>checked(p+'/results.json')
const release=checked('android/build.json')
const app=checked('android/host-build.json')
const apk=release.artifacts['ExtremeRush-ER011-WebView-test.apk'].sha256
// Git for Windows may translate a text checkout to CRLF. Compare the repository form.
const game=readFileSync(join(root,'hybrid/html/game/assets/game.js'),'utf8')
const engine=sha(game.replaceAll('\r\n','\n'))
assert.equal(engine,release.game)
assert.equal(release.model,hash(join(root,'game-engine/assets/car/ER008-GT.glb')))
for(const client of Object.values(app.platforms))assert.equal(client.game,engine)
assert.equal(results('android/desktop-touch').apk,apk)
const gallery=results('host/gallery')
const totals={pavedMetres:0,zones:0,branches:0,checkpoints:0,simulated:0,drives:0,
  gallery:gallery.counts.flat().reduce((a,b)=>a+b,0),links:0}
checked('foundation.json')
for(const suite of ['classic','final-classic','navigation','final-nav','pickup-tests'])results('host/'+suite)
const routes={}
function validateFinish(state,cp){
  assert(state.finished&&!state.failReason)
  assert.equal(state.checkpointPassed,cp)
  assert.equal(state.checkpointTotal,cp)
  assert.equal(state.falls,0)
  assert.equal(state.resets,0)
  totals.drives++
}
for(const [id,min,max] of [['sky-ring',10,15],['iron-inferno',8,12],['coast-rush',12,15]]){
  const route=checked(id+'/route.json')
  routes[id]=route
  const metres=route.main.paved
  assert(metres>=1000*min && metres<=1000*max)
  assert(route.zones.length>=5&&route.zones.length<=8&&route.alternatives.length>=2)
  assert(route.alternatives.every(r=>r.delta<0))
  totals.zones+=route.zones.length
  totals.pavedMetres+=metres
  totals.checkpoints+=route.checkpoints.length
  totals.branches+=route.alternatives.length
  for(const s of ['flow','cycle','views','alignment'])results(id+'/'+s)
  for(const s of ['logic','mixed']){
    const list=read(id+'/'+s+'/results.json').runs
    assert.equal(list.length,24)
    for(const row of list){
      assert.equal(row.result,'PASS')
      assert.equal(row.cp,route.checkpoints.length)
      assert.equal(row.regions,route.zones.length)
      assert.equal(row.forks,row.lane+'/'+(s==='mixed'?1-row.lane:row.lane))
      totals.simulated++
    }
  }
  for(const s of ['drive','alternate','compact',...(id==='iron-inferno'?['compact-recheck']:[])]){
    const d=results(id+'/'+s)
    assert.equal(d.tests.completeRun,'PASS')
    assert.equal(d.tests.routeChoice,'PASS')
    assert.equal(d.changes.length,route.zones.length)
    validateFinish(d.final.racing,route.checkpoints.length)
    assert(d.timing.frames>0&&d.timing.averageFPS>0)
    assert(existsSync(join(base,id,s,'telemetry.json')))
    for(const key of ['start','finish',...Object.keys(d.shots)])assert(existsSync(join(base,id,s,key+'.jpg')))
    if(s==='compact-recheck')assert.equal(d.apk,apk)
  }
}
totals.pavedMetres=+totals.pavedMetres.toFixed(3)
for(const test of ['iron-inferno/mechanisms','iron-inferno/pickups','coast-rush/traffic'])results(test)
for(const name of ['results','final-drive']){
  const doc=results('host/'+name)
  if(name==='final-drive')assert.equal(doc.engine,engine)
  assert.equal(doc.tests.garageKeepsResults,'PASS')
  assert.equal(new Set(doc.runs.map(r=>r.id)).size,3)
  let balance=0
  for(const r of doc.runs){
    validateFinish(r.race,routes[r.id].checkpoints.length)
    assert.equal(r.saved.coins,balance+=r.race.coins+r.bonus)
    assert.equal(r.saved.cleared[r.id].rank,r.race.rank)
    assert(Math.abs(r.saved.cleared[r.id].time-r.race.raceTime)<.025)
  }
}
for(const name of readdirSync(docs).filter(f=>/^ER011.*\.md$/.test(f))){
  const text=readFileSync(join(docs,name),'utf8')
  for(const [,link] of text.matchAll(/\]\(([^)]+)\)/g)){
    if(/^https?:|^#/.test(link))continue
    assert(existsSync(resolve(docs,link.split('#')[0])),name+' → '+link)
    totals.links++
  }
}
const result={tests:{references:'PASS',courseAndRunRecords:'PASS',buildHashes:'PASS'},totals,engine,apk,
  android:'NOT TESTED',note:'Evidence validation only. This script does not operate an Android device.'}
console.log(result)
store(folder('host','delivery'),result)
