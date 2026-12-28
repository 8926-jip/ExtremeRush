import {courses} from '../../src/maps/Catalog'
import {CoursePath} from '../../src/maps/CoursePath'
import {survey,neutral} from '../../src/maps/Survey'
import type {Lane} from '../../src/maps/Course'

const display:Record<string,{tag:string,stars:number,english:string,tags:string[]}> = {
  sky:{tag:'高空特技',english:'SKY RING',stars:4,tags:['立体环轨','断桥飞跃','空中捷径']},
  mill:{tag:'机械挑战',english:'IRON INFERNO',stars:5,tags:['回旋巨锤','升降桥','伸缩窄道']},
  bay:{tag:'公路竞速',english:'COAST RUSH',stars:3,tags:['车流超越','跨海大桥','悬崖弯道']}
}
export function metadata(){
  return courses.map(c=>{
    const path=new CoursePath(c)
    const main=survey(path)
    const line=(s:number,end:number,lane:Lane)=>{
      const out=[]
      for(let i=s;i<=end;i+=12){const p=neutral(path,i,lane);out.push([-p.z,p.x])}
      return out
    }
    const lanes=[line(c.spec.spawnS,c.spec.finishS,0),...c.forks.map(f=>line(f.start-50,f.end+50,1))]
    const x=lanes.flat().map(a=>a[0]),y=lanes.flat().map(a=>a[1])
    const a=Math.min(...x),b=Math.min(...y),sx=456/(Math.max(...x)-a),sy=Math.min(sx*2.7,78/(Math.max(...y)-b))
    const height=(Math.max(...y)-b)*sy
    const pts=lanes.map(arr=>arr.map(([u,v])=>[Math.round(12+(u-a)*sx),Math.round(54-height*.5+(v-b)*sy)]))
    const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 108" width="480" height="108">'+
      pts.map((a,i)=>'<polyline stroke="'+(i?'#4cfddd':'#ffffff')+'" stroke-width="4.2" fill="none" stroke-linecap="round" stroke-linejoin="round" points="'+a.map(p=>p.join(',')).join(' ')+'"/>').join('')+
      [pts[0][0],pts[0][pts[0].length-1]].map(([u,v],i)=>'<circle cx="'+u+'" cy="'+v+'" r="6.5" fill="'+(i?'#ff662d':'#ffffff')+'"/>').join('')+'</svg>'
    const base='/static/er011/'+c.level.id
    return {svg,meta:{...c.level,...display[c.biome],km:(main.paved/1000).toFixed(2),checkpoints:c.spec.checkpointsS.length,
      zones:c.zones.length,forks:c.forks.length,coins:c.spec.coins?.length,preview:base+'.jpg',trace:base+'.svg'}}
  })
}
