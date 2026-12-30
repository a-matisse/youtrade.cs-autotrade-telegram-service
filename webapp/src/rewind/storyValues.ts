import type {JourneyData} from './projection'
import {money} from './model'
export const signed=(cents:number,fixed=false)=>(cents<0?'−':cents>0?'+':'')+money(Math.abs(cents)/100,fixed)
export function timing(path:JourneyData){
  const count=path.events.length+2
  const step=count===2?1500:1700
  const finish=count*step,end=finish+1050
  return {step,end,cues:[...Array.from({length:count},(_,i)=>step*(i+1)),end]}
}
