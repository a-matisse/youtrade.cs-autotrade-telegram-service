import {useRef,type RefObject} from 'react'
import type {DayValue} from './daily'
import {ramp,smooth} from './sequence'
import {useMotion} from './motion'

export function calendarProgress(ms:number,start:number,length:number){
  const t=ramp(ms,start,length)
  return smooth(t**.72)
}

export function useCalendarFill(grid:RefObject<HTMLDivElement>,values:DayValue[],active:boolean,start:number,length:number,report:(count:number)=>void,seed?:number){
  const painted=useRef({index:0,count:0})
  const cells=useRef<NodeListOf<HTMLElement>>()
  useMotion(start+length,now=>{
    if(!active||now<start)return
    const limit=Math.floor(calendarProgress(now,start,length)*values.length)
    const state=painted.current
    if(limit===state.index)return
    cells.current??=grid.current!.querySelectorAll<HTMLElement>('[data-day]')
    for(let i=state.index;i<limit;i++){
      const cell=cells.current[i]
      if(cell.dataset.level!==cell.dataset.tone)cell.dataset.level=cell.dataset.tone
      if(values[i]&&i!==seed)state.count++
    }
    state.index=limit
    report(state.count+Number(seed!==undefined&&!!values[seed]))
  })
}
