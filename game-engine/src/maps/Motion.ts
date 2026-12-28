import { smooth, type Device } from './Course'

export const rigNames = {
  gate:'定时闸', hammer:'回旋锤', slider:'横移挡板', piston:'伸缩臂',
  shuttle:'横移桥', lift:'升降桥', neck:'窄轨'
}

export function isDeck(d:Device) {
  return d.kind==='lift'||d.kind==='shuttle'||d.kind==='neck'
}

// Both the render rig and support/collision queries use this clock, including during retries.
// phase is in revolutions. Smooth dwell at the open end allows stopping to wait for a window.
export function motion(d:Device,t:number) {
  const turn=t/d.period+d.phase
  const u=turn-Math.floor(turn)
  const angle=2*Math.PI*u
  const open=smooth((u-.12)/.18)*(1-smooth((u-.62)/.18))
  const wave=Math.sin(angle)
  const lateral=d.kind==='shuttle'?4.3:d.kind==='slider'?5.3:0
  return {
    angle:angle*d.side, x:wave*lateral, vx:Math.cos(angle)*lateral*2*Math.PI/d.period,
    y:d.kind==='lift'?-3.8*(1-open):d.kind==='gate'?6.1*open:0,
    extension:d.kind==='piston'? .25+10.7*(1-open):0,
    // Telescoping shoulders reduce the unguarded span from 9 m to 5.6 m.
    deckHalf:d.kind==='neck'?2.8+1.7*open:4.5,
    open, cycle:u
  }
}
