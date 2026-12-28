import type { CoursePath } from './CoursePath'
import { regionAt } from './Course'
import { survey, neutral } from './Survey'

/** The pause diagram samples the same centre lines as the rendered road. Draw only on pause. */
export function drawAtlas(canvas:HTMLCanvasElement,path:CoursePath,s:number){
  const ctx=canvas.getContext('2d')
  if(!ctx)return
  const c=path.course
  const from=c.spec.spawnS,to=c.spec.finishS
  const g=ctx
  const profile=survey(path)
  const pts=(a:number,b:number,lane:0|1)=>{
    const list=[]
    for(let m=a;m<b;m+=6)list.push({...neutral(path,m,lane),s:m})
    list.push({...neutral(path,b,lane),s:b})
    return list
  }
  type Point=ReturnType<typeof pts>[number]
  const main=pts(from,to,0)
  const forks=c.forks.map(f=>pts(f.start-64,f.end+64,1))
  const all=main.concat(...forks)
  const u=all.map(p=>-p.z),v=all.map(p=>p.x)
  const x0=Math.min(...u),x1=Math.max(...u),y0=Math.min(...v),y1=Math.max(...v)
  const k=Math.min(920/(x1-x0),188/(y1-y0))
  const xy=(p:Point)=>[512+(-p.z-(x0+x1)/2)*k,239+(p.x-(y0+y1)/2)*k] as const
  const warm='#ff6a38',ink='#eef6ff',aqua='#42f4d0',muted='#9eb3c8'
  const accent=(i:number)=>['#fff','#8bb7dd'][i%2]
  const line=(x:number,y:number,u:number,v:number,color:string,w=1)=>{
    g.beginPath();g.strokeStyle=color;g.lineWidth=w;g.moveTo(x,y);g.lineTo(u,v);g.stroke()
  }
  const dot=(x:number,y:number,r:number,color:string)=>{
    g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fillStyle=color;g.fill()
  }
  const label=(s:string,x:number,y:number,size:number,color:string,align:CanvasTextAlign='left')=>{
    g.textAlign=align;g.fillStyle=color
    g.font='bold '+size+'px "Microsoft YaHei", sans-serif';g.fillText(s,x,y)
  }
  const stroke=(points:Point[],color:string,width:number)=>{
    g.lineJoin='round';g.lineCap='round';g.strokeStyle=color;g.lineWidth=width
    g.beginPath()
    points.forEach((p,i)=>{const [x,y]=xy(p);if(i)g.lineTo(x,y);else g.moveTo(x,y)})
    g.stroke()
  }
  canvas.width=1024
  canvas.height=764
  g.fillStyle='#06101eef';g.fillRect(0,0,1024,764)
  g.fillStyle='#fc632f';g.fillRect(0,0,9,94)
  label(c.level.name,40,61,40,ink)
  label('主线  '+(profile.paved/1000).toFixed(2)+' km',984,59,30,ink,'right')
  for(let i=0;i<6;i++)line(42,103+48*i,982,103+48*i,'#243345')
  for(let x=42;x<990;x+=48)line(x,103,x,343,'#172739')
  stroke(main,'#020915',15);stroke(main,ink,7)
  for(const f of forks){stroke(f,'#081623',11);stroke(f,aqua,6)}
  // Mark travelled stations on the lane actually chosen.
  const visited=main.filter(p=>p.s<=s).map(p=>{
    const f=path.fork(p.s)
    if(!f)return p
    const choice=path.passages.slice().reverse().find(v=>v.fork===f.label)
    return choice?.lane?{...neutral(path,p.s,1),s:p.s}:p
  })
  stroke(visited,warm,4)
  for(const cp of c.spec.checkpointsS){
    const [x,y]=xy({...path.guide(cp),s:cp})
    dot(x,y,6,'#0d1c2b');dot(x,y,3,cp<=s?warm:ink)
  }
  for(const [i,p] of [main[0],main[main.length-1]].entries()){
    const [x,y]=xy(p)
    dot(x,y,10,ink)
    label(i?'终':'起',x,y-21,23,ink,'center')
  }
  const [cx,cy]=xy({...neutral(path,s,path.lane),s})
  dot(cx,cy,19,'#ff6a3850');dot(cx,cy,12,ink);dot(cx,cy,8,warm)
  for(let i=0;i<forks.length;i++){
    const f=forks[i],m=f[Math.floor(f.length/2)], [x,y]=xy(m)
    const caption=String.fromCharCode(65+i)+'  '+c.forks[i].label
    const radius=caption.length*12+9
    // Search surrounding clear space so the text never obscures a sharp turn around a split.
    let best=Infinity,tx=x,ty=y
    for(const dy of [67,-67,94,-94,116,-116])for(const dx of [0,55,-55,97,-97]){
      const xx=Math.max(34+radius,Math.min(990-radius,x+dx))
      const yy=Math.max(123,Math.min(326,y+dy))
      let score=Math.abs(dy)+Math.abs(dx)*.23
      if(xx-radius<144&&yy>291)score+=300
      for(const point of all){
        const [a,b]=xy(point)
        if(Math.abs(a-xx)<radius&&Math.abs(b-yy)<26)score+=1000
      }
      if(score<best){best=score;tx=xx;ty=yy}
    }
    line(x,y,tx,ty-16*Math.sign(ty-y),aqua,2)
    label(caption,tx,ty+9,25,aqua,'center')
  }
  const scale=1000*k
  line(44,331,44+scale,331,muted,3)
  label('1 km',44,323,19,muted)
  const span=Math.max(1,profile.maxY-profile.minY)
  const h=(y:number)=>467-70*(y-profile.minY)/span
  for(let i=0;i<c.zones.length;i++){
    const z=c.zones[i]
    const x=42+788*(Math.max(from,z.start)-from)/(to-from)
    const end=42+788*(Math.min(to,z.end)-from)/(to-from)
    g.fillStyle='#9dc5f6'+(i%2?'0b':'1b');g.fillRect(x,376,end-x,115)
    g.lineWidth=3;g.strokeStyle=accent(i);g.beginPath()
    for(const p of main)if(p.s>=z.start&&p.s<=z.end)g.lineTo(42+788*(p.s-from)/(to-from),h(p.y))
    g.stroke()
    label(String(i+1),x+6,484,18,accent(i))
  }
  const x=42+788*(s-from)/(to-from)
  line(x,376,x,491,warm,3)
  label(Math.round(profile.maxY)+' m',978,409,24,muted,'right')
  label(Math.round(profile.minY)+' m',978,473,24,muted,'right')
  for(let i=0;i<c.zones.length;i++){
    const z=c.zones[i],tint=regionAt(c,s)===z?warm:ink
    const x=i<Math.ceil(c.zones.length/2)?43:539,y=550+(i%Math.ceil(c.zones.length/2))*56
    label('0'+(i+1),x,y,24,tint)
    label(z.title,x+60,y,28,tint)
    label((profile.legs[i].paved/1000).toFixed(2)+' km',x+425,y,23,muted,'right')
    line(x,y+18,x+425,y+18,'#344356')
  }
  canvas.classList.remove('hidden')
}
