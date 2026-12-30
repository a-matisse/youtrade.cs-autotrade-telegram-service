import type {PeakHour} from './common'
import {ramp,smooth} from './sequence.ts'

export const runStart=3200
export const runLength=5100
export const runEnd=runStart+runLength

export function peakMotion(data:PeakHour,until:number){
  const hour=new Date(data.start).getUTCHours()
  const totals=[0]
  for(const amount of data.minutes??[])totals.push(totals[totals.length-1]+amount)
  return (ms:number)=>{
    const rewind=smooth(ramp(ms,380,2530))
    const fraction=ramp(ms,runStart,runLength)
    const elapsed=Math.floor(fraction*60)
    const total=data.minutes?totals[elapsed]:undefined
    const pulse=data.minutes&&elapsed>0&&data.minutes[elapsed-1]>0?
      (1-ramp(fraction*60-elapsed,0,1))*Math.min(1,data.minutes[elapsed-1]/4):0
    const day=Math.floor(data.start/86400000)
    const days=Math.max(0,Math.floor((until-1)/86400000)-day)
    return {fraction,total,pulse,rewind,hour,stamp:(day+Math.round(days*(1-rewind)))*86400000,
      settle:smooth(ramp(ms,runEnd+190,940)),
      flash:Math.sin(Math.PI*ramp(ms,runEnd,700))}
  }
}

export type PeakFrame=ReturnType<ReturnType<typeof peakMotion>>
