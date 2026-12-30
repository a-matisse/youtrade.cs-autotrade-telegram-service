import {createContext,useContext,useEffect,useLayoutEffect,useState} from 'react'

export function useReduced(){
  const [media]=useState(()=>matchMedia('(prefers-reduced-motion: reduce)'))
  const [reduced,set]=useState(media.matches)
  useEffect(()=>{
    const update=()=>set(media.matches)
    media.addEventListener('change',update)
    return ()=>media.removeEventListener('change',update)
  },[media])
  return reduced
}

// One active-time clock per reader. A listener retires once its own animation ends.
export class Timeline{
  ms=0
  private listeners=new Set<(ms:number)=>void>()
  render(ms:number){
    this.ms=ms
    this.listeners.forEach(draw=>draw(ms))
  }
  subscribe(draw:(ms:number)=>void,end:number){
    const update=(ms:number)=>{
      draw(ms)
      if(ms>=end)this.listeners.delete(update)
    }
    this.listeners.add(update)
    update(this.ms)
    return ()=>{this.listeners.delete(update)}
  }
}
export const SceneTime=createContext<Timeline|null>(null)
export function useTimeline(){
  return useContext(SceneTime)!
}
export function useMotion(end:number,draw:(ms:number)=>void){
  const timeline=useTimeline()
  useLayoutEffect(()=>timeline.subscribe(draw,end),[timeline,draw,end])
}

export type Transfer={file:File;url:string;allowed:()=>boolean;period?:string}
export const ExportContext=createContext<(value?:Transfer)=>void>(()=>{})
