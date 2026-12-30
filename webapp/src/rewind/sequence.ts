import type {Edition} from './access'

export type Negotiation=NonNullable<Edition['deals']>&{aggregate?:boolean}
export const ramp=(ms:number,start:number,length:number)=>Math.max(0,Math.min(1,(ms-start)/length))
export const smooth=(t:number)=>t*t*(3-2*t)
export const soften=(t:number)=>1-(1-t)**3
export const purchaseStage={
  intro:'И звание самой дорогой покупки года получает…',
  surface:'var(--rw-pine)',light:'var(--rw-gold)',direction:1,
  reveal:1950,caption:2200,price:2450,
}
export function bargainTiming(data:Negotiation){
  const d=data.example
  const counter=d?.offer!==undefined&&d.counter===d.paid
  const confirm=!d?0:counter?4650:d.offer!==undefined?3400:2200
  const aggregate=!!d&&data.count>1&&(data.aggregate??data.known>1)
  const countAt=d?confirm+2500:250
  const fadeAt=countAt-1000,moveAt=countAt-650
  const textAt=!d?1150:aggregate?countAt+1650:confirm+850
  const end=textAt+450
  const cues=[180,1220,1870,2530,3670,confirm,confirm+1100,countAt,textAt,end]
  return {confirm,counter,aggregate,fadeAt,moveAt,countAt,textAt,end,cues}
}
