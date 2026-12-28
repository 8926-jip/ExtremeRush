// Rebuild a fully offline evidence viewer from actual sessions; no network or synthesized images.
import {strict as assert} from 'node:assert'
import {join} from 'node:path'
import {readFileSync,writeFileSync,existsSync} from 'node:fs'
import {root} from './bundle.mjs'
const docs=join(root,'docs')
const dir='evidence/er011/'
const data=f=>JSON.parse(readFileSync(join(docs,dir,f),'utf8'))
const time=seconds=>String(Math.floor(seconds/60)).padStart(2,'0')+':'+(seconds%60).toFixed(2).padStart(5,'0')
const details={
  'sky-ring':['views/city','views/islands','views/ring','views/canyon','views/ramp','views/stadium'],
  'iron-inferno':['pickups/s165','views/rotor','views/line','views/forge','views/rail','views/arena'],
  'coast-rush':['views/city','views/express','views/cliffs','views/bridge','views/deep','views/quay','views/climb','views/square']
}
const specials={
  'sky-ring':[['views/apex','环轨高段'],['views/bridge','云层吊桥'],['flow/short-jump','低速坠落'],['flow/recovered','检查点恢复'],['alternate/air-10981','支线飞跃']],
  'iron-inferno':[['mechanisms/hammer-across','巨锤横扫'],['mechanisms/hammer-window','侧向窗口'],['mechanisms/slider-hit','挡板接触'],['mechanisms/piston-hit','伸缩臂'],['mechanisms/lift-up','随桥升起'],['mechanisms/lift-down','随桥下降'],['mechanisms/gate-through','穿闸'],['mechanisms/shuttle-a','横移起点'],['mechanisms/shuttle-b','横移终点'],['mechanisms/neck-fall','窄道坠落']],
  'coast-rush':[['traffic/closing','追近车流'],['traffic/bumper','接触限速'],['traffic/pass','变道超车'],['views/spire','桥塔'],['traffic/tube-7510','入隧'],['traffic/tube-8444','海底'],['traffic/tube-9148','出隧'],['views/crane','港口起重机']]
}
const courses=Object.keys(details).map(id=>{
  const r=data(id+'/route.json')
  const main=r.main
  const runs=[]
  const shot=(path,label,sub='')=>{
    const src=dir+id+'/'+path+'.jpg'
    assert(existsSync(join(docs,src)),src)
    return [src,label,sub]
  }
  for(const kind of ['drive','alternate','compact']){
    const d=data(id+'/'+kind+'/results.json')
    assert.equal(d.tests.completeRun,'PASS')
    const shots=Object.entries(d.shots).sort((a,b)=>a[1].time-b[1].time).map(([key,v])=>shot(kind+'/'+key,
      v.zone+(key.startsWith('air-')?' · 腾空':key.startsWith('branch-')?' · 分岔':''),time(v.time)+'　'+v.kmh+' km/h　s = '+v.s.toFixed(1)+' m'))
    const choices=d.final.track.world.passages.map(p=>p.lane?p.fork:'主线')
    const summary=time(d.final.racing.raceTime)+'　'+choices.join(' → ')
    runs.push({name:({drive:'主线',alternate:'双捷径',compact:'混合路线'})[kind],note:summary,
      photos:[shot(kind+'/start','发车',summary),...shots,shot(kind+'/finish','结算',summary)]})
  }
  runs.push({name:'区域',note:'定点镜头 · 按行车顺序',photos:details[id].map((f,i)=>shot(f,r.zones[i].title,'铺装 '+main.legs[i].paved.toFixed(1)+' m'))})
  runs.push({name:'专项',note:'定点与交互测试 · 含调试定位',photos:specials[id].map(([f,label])=>shot(f,label))})
  const host=['choose','grid','finish','saved'].map((f,i)=>[dir+'host/final-drive/'+f+'-'+id+'.jpg',['赛事选择','倒计时','完赛','存档'][i],'最终包解包后在桌面运行'])
  for(const [file] of host)assert(existsSync(join(docs,file)),file)
  runs.push({name:'选图与成绩',note:'从主菜单进入，按键驾驶完成比赛',photos:host})
  return {id,name:r.name,length:(main.paved/1000).toFixed(2),zone:r.zones.length,cp:r.checkpoints.length,
    map:dir+id+'/flow/map.png',runs}
})
const template=readFileSync(join(root,'game-engine/scripts/maps/gallery.template.html'),'utf8')
writeFileSync(join(docs,'ER011_GALLERY.html'),template.replace('/*COURSES*/[]',JSON.stringify(courses)))
console.log('Gallery images',courses.map(c=>c.runs.reduce((n,r)=>n+r.photos.length,0)))
