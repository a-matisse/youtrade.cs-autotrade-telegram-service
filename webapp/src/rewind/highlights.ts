import type {Side} from './model'
import type {Summary} from './daily'

export function peakFor(s:Summary){
  if(!s.complete||s.count<2||!s.peaks.length)return
  const day=s.peaks[0],count=s.values[day]!
  const ratio=count*s.count/s.total
  return {day,count,tied:s.peaks.length>1,comparison:s.count>=5&&ratio>=2?Math.round(ratio):undefined}
}

export const seasonal={
  winter:{buy:'Зимой пополнили коллекцию',sell:'Зимой у ваших скинов нашлись новые хозяева'},
  spring:{buy:'Весна принесла обновки',sell:'Весной в инвентаре стало просторнее'},
  summer:{buy:'Жаркое выдалось лето',sell:'Летом продажи набрали ход'},
  autumn:{buy:'Осенью обновили арсенал',sell:'Осенью пришло время собирать урожай'},
  neutral:{buy:'Рекордный месяц покупок',sell:'Рекордный месяц продаж'},
  tie:{buy:'Месяцы с равной суммой покупок',sell:'Месяцы с равной суммой продаж'},
}
const seasons=['winter','winter','spring','spring','spring','summer','summer','summer','autumn','autumn','autumn','winter'] as const
// A known amount within the UTC period can compete.
type Month={usd:number|null;countKnown:boolean;full?:boolean;range?:string}
export function monthly(rows:Month[],side:Side,neutral=false,leaders?:number[]){
  const values=rows.map(m=>m.countKnown&&m.usd!==null&&Number.isFinite(m.usd)&&m.usd>=0?m.usd:null)
  const full=values.filter((v):v is number=>v!==null)
  const max=Math.max(...full)
  if(full.length<2||max<=0)return
  const records=leaders??values.flatMap((v,i)=>v===max?[i]:[])
  if(!records.length||records.some(i=>values[i]!==max))return
  const season=records.length>1?'tie':neutral?'neutral':seasons[records[0]]
  return {rows,values,records,max,season,title:seasonal[season][side]}
}

// Synthetic USD amounts, expressed in cents. Permutations preserve the annual total.
const amounts={
  buy:[310000,464000,681000,365400,650000,489000,640400,1691040,732000,894000,740000,778400],
  sell:[310000,431000,513000,684000,461000,701000,505000,825000,710000,1746020,1034000,994840],
}
export function calendarMoney(side:Side,mode:string,dataset="full",priced=true){
  const values=amounts[side].slice()
  const index=values.indexOf(Math.max(...values))
  const target=seasons.findIndex(s=>s===mode)
  if(target>=0)[values[index],values[target]]=[values[target],values[index]]
  if(mode==='december')[values[index],values[11]]=[values[11],values[index]]
  if(mode==='tie'){
    const half=Math.floor((values[index]+values[10])/2)
    values[index]=values[10]=half
  }
  // The gap fixtures lack March pricing and a week of May executions.
  const gap=dataset==='gap'||dataset===(side==='buy'?'gapBuy':'gapSell')
  const covered=['full','second','unknown','gapBuy','gapSell','gap','zeroGap','missing'].includes(dataset)
  const rows=values.map((n,i):Month=>{
    const range=i===11?'1–27 декабря':undefined
    const countKnown=covered&&!(gap&&i===4)
    const missing=!priced||!countKnown||((gap||mode==='gap')&&i===2)||(mode==='one'&&i>0)
    return {countKnown,usd:missing?null:n/100,full:!range,range}
  })
  const total=rows.every(m=>m.usd!==null)?values.reduce((n,v)=>n+v,0)/100:undefined
  return {total,chart:monthly(rows,side,mode==='neutral')}
}

type Family={key:string;count:number}
type Model={name:string;count:number;finishes:string[]}
export type Inventory={families?:number;top?:Family[];weapons?:number;leaders?:Model[]}
export function share(count:number,weapons:number){
  if(count<=0||count>weapons||20*count<=weapons)return
  const value=100*count/weapons
  return value<5.01&&value.toFixed(2)==='5.00'?'> 5%':value.toLocaleString('ru-RU',{maximumFractionDigits:2})+'%'
}
export function ranking(top:Family[]){
  const max=Math.max(...top.map(f=>f.count))
  const winners=top.filter(f=>f.count===max)
  return {max,winners,playable:top.length>=3&&winners.length===1&&max>1}
}

// One synthetic catalogue revision. Counts are already grouped by stable family
// keys (wear merged, StatTrak, Souvenir and verified phases kept separate).
export function inventoryFor(mode:string):Inventory{
  const family=(key:string,count:number)=>({key,count})
  const model=(name:string,count:number,...finishes:string[])=>({name,count,finishes})
  const ak=model('AK-47',312,'blood')
  const awp=model('AWP',312,'asi','line')
  const common={families:438,weapons:1200,leaders:[ak]}
  const three=[family('asi',26),family('blood',37),family('kill',19)]
  switch(mode){
    case 'one':return {families:1,top:[family('kill',9)],weapons:9,leaders:[model('USP-S',9,'kill')]}
    case 'two':return {families:2,top:[family('blood',6),family('kill',3)],weapons:9,leaders:[model('AK-47',6,'blood')]}
    case 'once':return {families:9}
    case 'unclassified':return {}
    case 'families':return {families:common.families,top:three}
    case 'model':return {weapons:common.weapons,leaders:[ak]}
    case '499':case '500':case '501':return {weapons:10000,leaders:[model('AK-47',Number(mode),'blood')]}
    case 'first':return {...common,top:[family('asi',26),family('kill',37),family('blood',19)]}
    case 'outside':return {...common,top:[family('line',19),family('blood',37),family('asi',26)]}
    case 'tie':return {...common,top:[family('asi',37),...three.slice(1)]}
    case 'many':return {...common,top:three.map(f=>family(f.key,37))}
    case 'models':return {...common,leaders:[ak,awp],top:three}
    case 'awp':return {...common,leaders:[awp],top:three}
    default:return {...common,top:three}
  }
}


type SaleEvent={instance:number;key?:string;kind:'sale'|'cancel'|'relist'|'gone';table?:boolean}

export function soldFamilies(rows:SaleEvent[],complete:boolean){
  const confirmed=new Map<number,string>()
  for(const event of rows){
    if(event.kind!=='sale')continue
    if(!event.key||confirmed.has(event.instance)&&confirmed.get(event.instance)!==event.key)return []
    confirmed.set(event.instance,event.key)
  }
  const counts=new Map<string,number>()
  for(const key of confirmed.values())counts.set(key,(counts.get(key)??0)+1)
  return complete?Array.from(counts,([key,count])=>({key,count})).sort((a,b)=>b.count-a.count):[]
}

export function salesSample(mode:string,complete:boolean){
  const sizes:Record<string,number[]>={
    one:[42],two:[42,31],tie:[42,42,18],triple:[42,42,42],once:[1,1,1],single:[1],
  }
  const rows:SaleEvent[]=[]
  const counts=Object.hasOwn(sizes,mode)?sizes[mode]:[42,31,18]
  counts.forEach((count,i)=>{
    for(let j=0;j<count;j++)rows.push({instance:rows.length,key:['line','blood','kill'][i],kind:'sale',table:mode==='table'})
  })
  if(mode==='unclassified')rows[0].key=undefined
  const top=soldFamilies(rows,complete&&!['unknown','unknownBuy'].includes(mode))
  const first=mode==='none'?'red':mode==='unknownFirst'||!top.length?undefined:top.at(-1)?.key
  return {top,...ranking(top),first,
    range:mode==='short'?'18–24 октября 2026 · UTC':undefined}
}
