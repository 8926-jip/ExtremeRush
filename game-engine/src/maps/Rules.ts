import type { Course } from './Course'
import type { CoursePath } from './CoursePath'

/** No checkpoint is on a diverged route or an animated floor. Re-entry is unambiguous. */
export function recovery(c:Course,passed:number){
  return c.spec.checkpointsS[passed-1]??c.spec.spawnS
}
export function crossed(prev:number,s:number,target:number,ground:boolean){
  return ground && prev<target && s>=target
}
export function fell(path:CoursePath,s:number,y:number){
  return y<path.section(s,path.lane).y-13 || y<path.spec.fallY
}
export function mayFinish(c:Course,passed:number){
  return passed===c.spec.checkpointsS.length
}
