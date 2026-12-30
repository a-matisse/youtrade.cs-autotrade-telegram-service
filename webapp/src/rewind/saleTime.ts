// Local projection boundary. No trade history or internal cycle identifiers in the reader.
export type Holding={
  skin?:import('./model').Skin
  name?:string;acquired:string;sold:string;days:number;included:number;total?:number;render:string
  tied:boolean;matchesBuy:boolean;matchesSale:boolean;verified:boolean
}
export type Pace={included:number;total:number;fastest?:number;median?:number;tied?:boolean}
const day=86400000
const midnight=(t:number)=>Math.floor(t/day)*day
function plusMonths(t:number,n:number){
  const date=new Date(t)
  const y=date.getUTCFullYear(),m=date.getUTCMonth()+n
  return Date.UTC(y,m,Math.min(date.getUTCDate(),new Date(Date.UTC(y,m+1,0)).getUTCDate()))
}
export function season(t:number){
  return Math.floor((new Date(t).getUTCMonth()+1)%12/3)
}
export function heading(start:number,end:number,days:number,precise=true){
  const neutral='Этот скин задержался у вас чуть дольше'
  if(!precise)return neutral
  const january=Date.UTC(new Date(end).getUTCFullYear(),0,1)
  if(start<january&&end>january)return 'Вы встретили этот год вместе'
  const remaining=(plusMonths(start,3)-midnight(end))/day
  if(remaining>=1&&remaining<=5)return 'Почти три месяца вместе'
  if(days<14)return neutral
  if(days<30)return 'Несколько недель вместе'
  if(days<60)return midnight(end)>=plusMonths(start,1)?'Целый месяц вместе':'Почти месяц вместе'
  if(days>=180)return 'Кажется, он стал частью инвентаря'
  if(days>=90&&season(start)!==season(end))return 'За это время сменился сезон'
  return 'Вы уже почти сроднились'
}
export function utcDate(s:string){
  if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}(?:T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,9})?Z)?$/.test(s))return NaN
  const t=Date.parse(s)
  return Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===s.slice(0,10)?t:NaN
}
export function presentHolding(h:Holding,allowed:boolean){
  const {acquired,sold,days,included,total}=h
  const start=utcDate(acquired),end=utcDate(sold)
  if(start<0||!(start<end)||!Number.isSafeInteger(days)||days<7||(acquired.length===10)!==(sold.length===10))return
  // Date-only projections hide both UTC times. Either adjacent day count is possible.
  if(acquired.length===10){
    const span=(end-start)/day
    if(days!==span&&days!==span-1)return
  }else{
    const ns=(stamp:string,ms:number)=>BigInt(ms)*1000000n+
      BigInt(((stamp.match(/\.(\d+)/)?.[1]??'')+'000000000').slice(3,9))
    if((ns(sold,end)-ns(acquired,start))/86400000000000n!==BigInt(days))return
  }
  if(!allowed||h.verified!==true||!h.render||!Number.isSafeInteger(included)||included<2||
    total!==undefined&&(!Number.isSafeInteger(total)||included>total))return
  return {...h,start,end,title:heading(start,end,days),partial:included!==total}
}
export function holdingSample(mode:string,allowed:boolean,buy?:string,sale?:string){
  // Explicit fixture links are assertions about the selected cycle, not inferences from artwork.
  const both=mode==='both'&&buy==='lore'&&sale==='lore'
  const matchesBuy=both||mode==='purchase'&&buy==='lore'
  const matchesSale=both||mode==='sale'&&sale==='talon'
  const [a,b,d]=both?['2026-08-08','2026-10-19',72] as const:
    matchesBuy?['2026-08-08','2026-11-03',87] as const:
    matchesSale?['2026-07-24','2026-10-19',87] as const:
    mode==='year'?['2025-12-27','2026-01-05',9] as const:
    mode==='week'?['2026-09-07','2026-09-14',7] as const:
    ['2026-09-07','2026-12-03',87] as const
  return presentHolding({
    acquired:a+'T12:00:00Z',sold:b+'T12:00:00Z',days:d,
    included:mode==='one'?1:mode==='full'?1197:1104,total:mode==='unknown'?undefined:1197,
    verified:!['denied','pending','none','short'].includes(mode),
    tied:mode==='tie',matchesBuy,matchesSale,render:matchesBuy?'lore':matchesSale?'talon':mode==='missing'?'':'kill',
  },allowed)
}

export function paceSample(mode:string,allowed:boolean):Pace|undefined{
  if(!allowed||['none','biased','invalid','unknown'].includes(mode))return
  const n=mode==='one'?1:mode==='two'?2:mode==='three'?3:mode==='four'||mode==='fraction'?4:mode==='partial'?24:1197
  const fastest=mode==='partial'?undefined:mode==='fraction'?1:mode==='long'?94200:mode==='hour'?4210:
    mode==='fast'?.35:mode==='two'||mode==='four'?60:mode==='tie'?340:43
  const median=n<3?undefined:mode==='fraction'?2.5:mode==='four'?210:mode==='long'?184200:mode==='tie'?340:15420
  return {included:n,total:mode==='partial'?50:n,fastest,median,tied:mode==='tie'}
}
