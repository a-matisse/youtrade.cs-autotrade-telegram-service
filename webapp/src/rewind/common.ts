import {storyPortrait,type Pictures,type PortraitRef} from './catalog.ts'
import type {DayValue,Range} from './daily'
import type {Side} from './model'

export type MapFacts={
  weeks?:boolean;values:DayValue[];first:number;streak:number;runs:Range[]
  peaks:number[];units:number;complete:boolean
}
export type NightFacts={night:number;basis:'ALL'|'AUTO';automatic?:number;ratio?:number}
export type Amounts=Partial<Record<Side,{units:number;usd?:number}>>
export type Candidate=PortraitRef&{count?:number;leader?:boolean}
export type Ranking={oneIn?:number;options:Candidate[];reach:Candidate[];quiz:boolean}
export const categories=['PISTOL','RIFLE','SNIPER','KNIFE','GLOVES'] as const
export type Category=typeof categories[number]
export const categoryLabels:Record<Category,string>={
  PISTOL:'Пистолет',RIFLE:'Штурмовая винтовка',SNIPER:'Снайперская винтовка',KNIFE:'Нож',GLOVES:'Перчатки',
}
export type Inventory={items:(PortraitRef&{category:Category})[];pricedOnly:boolean;classifiedOnly?:boolean}
export type TradersResult={resultUsd:string;matched:number;scope:'ALL'|'MATCHED'}
export type Common={
  inventory?:Inventory;result?:TradersResult
  window:WindowUTC;peak?:PeakHour;pictures?:Pictures;months?:MonthLead[];bargain?:Negotiation;holding?:Holding
  period:string;ranking?:Ranking;amounts?:Amounts;calendar?:MapFacts;night?:NightFacts
}

type Row=Record<string,unknown>
const row=(o:unknown):o is Row=>!!o&&typeof o==='object'&&!Array.isArray(o)
const positive=(n:unknown):n is number=>Number.isSafeInteger(n)&&Number(n)>0
const epoch=Date.UTC(2026,0,1)
const day=86400000
const index=(v:unknown)=>{
  if(typeof v!=='string'||!/^2026-\d\d-\d\d$/.test(v))return -1
  const t=Date.parse(v)
  return Number.isFinite(t)&&new Date(t).toISOString().startsWith(v)?(t-epoch)/day:-1
}

function calendar(s:Row,first:number,end:number):MapFacts|undefined{
  if(!row(s.days))return
  const values=Array<DayValue>(end).fill(null)
  for(const [stamp,n] of Object.entries(s.days)){
    const i=index(stamp)
    if(i>=first&&i<end&&positive(n))values[i]=n
  }
  const streak=positive(s.streak)&&s.streak>=2?s.streak:0
  const runs:Range[]=[]
  if(streak&&Array.isArray(s.ranges))for(const pair of s.ranges){
    if(!Array.isArray(pair))continue
    const from=index(pair[0]),to=index(pair[1])
    if(from>=first&&to<end&&to-from+1===streak&&values.slice(from,to+1).every(positive))runs.push({from,to})
  }
  const peak=row(s.peak)?s.peak:{}
  const units=positive(peak.units)?peak.units:0
  const peaks=units&&Array.isArray(peak.dates)?peak.dates.map(index).filter(i=>values[i]===units):[]
  if(!runs.length&&!peaks.length)return
  return {values,first,streak:runs.length?streak:0,runs,peaks,units,complete:peak.complete===true}
}

function items(input:unknown,pictures?:Pictures,result=false){
  if(!Array.isArray(input)||input.length>3)return []
  const list:Candidate[]=[]
  for(const item of input){
    if(!row(item)||typeof item.name!=='string')return []
    const ref=storyPortrait(item.render,item.name,pictures)
    if(!ref||list.some(r=>r.id===ref.id||r.name===item.name))return []
    if(result){
      if(!positive(item.units)||typeof item.leader!=='boolean')return []
      list.push({...ref,count:item.units,leader:item.leader})
    }else list.push(ref)
  }
  return list
}

function ranking(s:Row,pictures?:Pictures,answer=false):Ranking|undefined{
  const quiz=!answer&&s.mode==='QUIZ'&&s.quiz===true
  if(!quiz&&!answer&&(!['PAIR','TIE'].includes(String(s.mode))||s.quiz!==false))return
  const options=items(s.options,pictures,!quiz)
  if(options.length<2||quiz&&options.length!==3||!quiz&&!options.some(o=>o.leader))return
  const reach=quiz?[]:items(s.reach,pictures)
  const outside=reach.filter(o=>!options.some(item=>item.id===o.id))
  return {options,quiz,oneIn:reach.length===1&&positive(s.oneIn)?s.oneIn:undefined,reach:outside.length>1?[]:reach}
}

export function revealRanking(input:unknown,q:Ranking,choice:number|null,pictures?:Pictures){
  if(!row(input)||input.type!=='G01'||(input.choice??null)!==choice)return
  const result=ranking(input,pictures,true)
  if(!result||result.options.length!==q.options.length||
    !result.options.every((o,i)=>o.id===q.options[i].id&&o.name===q.options[i].name))return
  return result
}

function night(s:Row):NightFacts|undefined{
  if(!positive(s.night)||s.night<10)return
  if(s.basis==='ALL')return {night:s.night,basis:'ALL'}
  if(s.basis!=='AUTO')return
  const result:NightFacts={night:s.night,basis:'AUTO'}
  const ratio=Number(s.ratio)
  if(positive(s.automatic)&&s.automatic>=s.night&&typeof s.ratio==='string'&&ratio>=.1&&ratio<=1)
    return {...result,automatic:s.automatic,ratio}
  return result
}

export type MonthLead={month:number;items:Candidate[]}
export type Share={month:number;ratio:number}
export type Negotiation={purchases?:number;shares:Share[];comparable?:number;reductions?:number;saved?:string}
export type Holding={linked:number;totalNs:string;medianNs?:string}
type WindowUTC={start:number;stop:number}
function entries(value:unknown,{start,stop}:WindowUTC){
  if(!row(value))return []
  return Object.keys(value).sort().flatMap(key=>{
    if(!/^2026-(0[1-9]|1[012])$/.test(key))return []
    const month=Number(key.slice(-2))
    return Date.UTC(2026,month-1)<stop&&Date.UTC(2026,month)>start?[{month,v:value[key]}]:[]
  })
}

function leaders(s:Row,period:WindowUTC,pictures?:Pictures){
  const result:MonthLead[]=[]
  for(const {month,v} of entries(s.months,period)){
    if(!Array.isArray(v)||!v.length)continue
    const list:Candidate[]=[]
    for(const item of v){
      if(!row(item)||typeof item.name!=='string')break
      const ref=storyPortrait(item.render,item.name,pictures)
      if(!ref||list.some(o=>o.name===item.name))break
      list.push(ref)
    }
    // Never turn a missing co-winner into a sole win.
    if(list.length===v.length)result.push({month,items:list})
  }
  return result.length>=2?result:undefined
}

export function revealedMonths(answer:unknown,period:WindowUTC,pictures?:Pictures){
  if(!row(answer)||!Array.isArray(answer.outcomes))return
  const outcome=answer.outcomes.find(o=>row(o)&&o.type==='G05')
  if(outcome)return leaders(outcome,period,pictures)
}

const natural=(n:unknown):n is number=>n===0||positive(n)
export type PeakHour={observedOnly?:boolean;start:number;units:number;minutes?:number[]}

function peakHour(s:Row,{start,stop}:WindowUTC):PeakHour|undefined{
  if(typeof s.startUtc!=='string'||!/^2026-\d\d-\d\dT\d\d:00:00Z$/.test(s.startUtc)||!positive(s.units)||s.units<10)return
  const at=Date.parse(s.startUtc)
  if(!Number.isFinite(at)||at<start||at+3600000>stop||new Date(at).toISOString()!==s.startUtc.slice(0,-1)+'.000Z')return
  const peak:PeakHour={start:at,units:s.units}
  if(s.scope==='OBSERVED')peak.observedOnly=true
  const list=s.minutes
  if(Array.isArray(list)&&list.length===60&&list.every(natural)&&list.reduce((a,b)=>a+b,0)===s.units)
    peak.minutes=list
  return peak
}

const dateUTC=new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'long',timeZone:'UTC'})
const hourUTC=(at:number)=>new Date(at).toISOString().slice(11,16)

export function hourLabel(start:number){
  const end=start+3600000
  const from=dateUTC.format(start)
  const to=dateUTC.format(end)
  return from+' · '+hourUTC(start)+'–'+hourUTC(end)+(from===to?'':' · '+to)+' UTC'
}

function negotiation(s:Row,period:WindowUTC):Negotiation|undefined{
  const points:Share[]=[]
  for(const {month,v} of entries(s.months,period)){
    if(row(v)&&natural(v.bargain)&&positive(v.buys)&&v.bargain<=v.buys)
      points.push({month,ratio:v.bargain/v.buys})
  }
  const shares=points.length>=2&&points.some(p=>p.ratio>0)?points:[]
  if(!positive(s.purchases))return shares.length&&s.purchases===undefined?{shares}:undefined
  const result:Negotiation={purchases:s.purchases,shares}
  if(positive(s.comparable)&&s.comparable<=s.purchases&&natural(s.reductions)&&s.reductions<=s.comparable){
    result.comparable=s.comparable
    result.reductions=s.reductions
    if(s.reductions&&typeof s.signedUsd==='string'&&/^\d{1,13}(?:\.\d{1,15})?$/.test(s.signedUsd)&&/[1-9]/.test(s.signedUsd))
      result.saved=s.signedUsd
  }
  return result
}

function holding(s:Row):Holding|undefined{
  if(!positive(s.linked)||typeof s.totalNs!=='string'||!/^\d{1,40}$/.test(s.totalNs))return
  const result:Holding={linked:s.linked,totalNs:s.totalNs}
  if(typeof s.medianNs==='string'&&/^\d{1,40}(?:\.5)?$/.test(s.medianNs)&&ticks(s.medianNs)<=ticks(s.totalNs))
    result.medianNs=s.medianNs
  return result
}

const second=1000000000n
const utcDay=86400n*second
const scales=[
  [365n*utcDay,'год','года','лет'],[utcDay,'день','дня','дней'],[3600n*second,'час','часа','часов'],
  [60n*second,'минута','минуты','минут'],[second,'секунда','секунды','секунд'],
  [1000000n,'мс','мс','мс'],[1000n,'мкс','мкс','мкс'],[1n,'нс','нс','нс'],
] as const

// Use half-nanoseconds throughout, including the comparison against the total.
function ticks(ns:string){
  const [whole,half]=ns.split('.')
  return BigInt(whole)*2n+(half?1n:0n)
}

function quantity(n:bigint,[,one,few,many]:typeof scales[number]){
  const last=n%10n
  const word=n%100n>=11n&&n%100n<=14n?many:last===1n?one:last>=2n&&last<=4n?few:many
  return n.toLocaleString('ru-RU')+' '+word
}

export function durationLabel(ns:string,median=false){
  const value=ticks(ns)
  if(!value)return '0 секунд'
  const major=scales.find(([size])=>value>=2n*size)??scales[scales.length-1]
  const step=2n*major[0]
  if(!median)return quantity((value+step/2n)/step,major)
  if(step===2n)return (value/2n).toLocaleString('ru-RU')+(value%2n?',5':'')+' нс'
  const first=quantity(value/step,major)
  const rest=value%step
  if(!rest)return first
  const minor=scales.find(([size])=>rest>=2n*size)
  if(!minor)return '≈ '+first
  const unit=2n*minor[0]
  const rounded=(rest+unit/2n)/unit
  const prefix=rest%unit?'≈ ':''
  if(rounded*unit===step)return prefix+quantity(value/step+1n,major)
  return prefix+first+' '+quantity(rounded,minor)
}

export function saving(value:string){
  const [whole,fraction='']=value.split('.')
  return {rounded:Number(whole)+Number(fraction[0]>='5'),exact:'$'+BigInt(whole).toLocaleString('ru-RU')+','+fraction.padEnd(2,'0')}
}

// Only call for a verified private view. Never derive matches from guest art or the quiz.
export function privateMatches(body:unknown,edition:string){
  if(!row(body)||body.kind!=='private'||body.state!=='READY'||body.edition!==edition)return
  const a=body.matchedCategories
  if(!Array.isArray(a)||a.length>categories.length||a.some(v=>!categories.includes(v))||new Set(a).size!==a.length)return
  return categories.filter(c=>a.includes(c))
}

export function inventory(s:Row,pictures?:Pictures):Inventory|undefined{
  if(typeof s.pricedOnly!=='boolean'||!Array.isArray(s.items)||s.items.length>5)return
  const entries=s.items.filter(row)
  const items:Inventory['items']=[]
  for(const category of categories){
    const group=entries.filter(o=>o.category===category)
    if(group.length!==1)continue
    const {name,render}=group[0]
    if(render==='neutral'){
      const label=typeof name==='string'&&name.trim()?name:categoryLabels[category]
      const ref=storyPortrait(render,label)
      const id='category-'+category
      if(ref?.local)items.push({...ref,id,category})
      else if(ref?.skin)items.push({...ref,id,skin:{...ref.skin,id},category})
      continue
    }
    if(typeof name!=='string'||entries.some(o=>o!==group[0]&&(o.render===render||o.name===name)))continue
    const ref=storyPortrait(render,name,pictures)
    if(ref)items.push({...ref,category})
  }
  if(items.length>=3)return {items,pricedOnly:s.pricedOnly,...(s.classifiedOnly===true?{classifiedOnly:true}:{})}
}

// Compare the exact decimal before rounding for the display.
export function tradersResult({scope,matched,resultUsd}:Row):TradersResult|undefined{
  if(scope!=='ALL'&&scope!=='MATCHED'||!positive(matched)||typeof resultUsd!=='string'||
    !/^(?:0|[1-9]\d{0,11})(?:\.\d{1,32})?$/.test(resultUsd))return
  const [whole,part='']=resultUsd.split('.')
  if(BigInt(whole)>10000n||BigInt(whole)===10000n&&/[1-9]/.test(part))return {scope,matched,resultUsd}
}

export function commonProjection(body:unknown,pictures?:Pictures):Common|undefined{
  if(!row(body)||body.state!=='READY'||!Array.isArray(body.scenes)||!row(body.period)||body.period.zone!=='UTC')return
  const {from,until}=body.period
  if(typeof from!=='string'||typeof until!=='string'||![from,until].every(v=>/T00:00:00(?:\.0+)?Z$/.test(v)))return
  const start=Date.parse(from),stop=Date.parse(until)
  if(!(start>=epoch&&stop>start&&stop<=epoch+365*day))return
  const format=new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'})
  const data:Common={pictures,window:{start,stop},period:(format.formatRange?.(start,stop-day)??format.format(start)+' – '+format.format(stop-day))+' · UTC'}
  for(const s of body.scenes){
    if(!row(s))continue
    if(s.type==='G01')data.ranking=ranking(s,pictures)
    if(s.type==='G04'){
      const amounts:Amounts={}
      for(const side of ['buy','sell'] as const){
        const a=s[side]
        if(!row(a)||!positive(a.units))continue
        let usd:number|undefined
        if(typeof a.totalUsd==='string'&&/^\d{1,24}(?:\.\d{1,15})?$/.test(a.totalUsd)){
          const [whole,part='']=a.totalUsd.split('.')
          const rounded=Number(whole)+Number(part[0]>='5')
          if(Number.isSafeInteger(rounded))usd=rounded
        }
        amounts[side]={units:a.units,usd}
      }
      if(amounts.buy||amounts.sell)data.amounts=amounts
    }
    if(s.type==='G13')data.calendar=calendar(s,(start-epoch)/day,(stop-epoch)/day)
    if(s.type==='G07')data.night=night(s)
    if(s.type==='G05')data.months=leaders(s,data.window,pictures)
    if(s.type==='G08')data.bargain=negotiation(s,data.window)
    if(s.type==='G09')data.holding=holding(s)
    if(s.type==='G06')data.inventory=inventory(s,pictures)
    if(s.type==='G19')data.result=tradersResult(s)
    if(s.type==='G12')data.peak=peakHour(s,data.window)
  }
  if(data.ranking?.quiz)delete data.months
  return data.inventory||data.result||data.peak||data.months||data.bargain||data.holding||data.ranking||data.amounts||data.calendar||data.night?data:undefined
}
