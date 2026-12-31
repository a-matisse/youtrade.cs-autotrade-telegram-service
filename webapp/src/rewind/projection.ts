import {presentHolding,utcDate} from './saleTime.ts'
import {monthly,type Inventory} from './highlights.ts'
import type {MonthData,PeakData,TradeRow} from './TradingCards'
import type {Negotiation} from './sequence'
import type {Side} from './model'
import {summary,type Day,type Trading} from './daily.ts'

export type Dict=Record<string,unknown>
const object=(value:unknown):value is Dict=>!!value&&typeof value==='object'&&!Array.isArray(value)
const count=(n:unknown):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>0
const date=(v:unknown):v is string=>typeof v==='string'&&v.length===10&&Number.isFinite(utcDate(v))
const day=86400000
import {cent,exact,familyFor,podiumFor,type FamilyData,type PodiumData} from './outcomes.ts'
import {asset,pictureFor,storyPortrait,type Pictures,type PortraitRef} from './catalog.ts'
export {asset}
export function holdingProjection(s:Dict,allowed:boolean,pictures?:Pictures){
  const image=pictureFor(s,pictures),render=image?.key
  if(typeof s.name!=='string'||!s.name.trim()||s.name.length>200||s.type!=='L17'||!date(s.acquiredDate)||!date(s.soldDate)||!count(s.fullDays)||!render||
    !count(s.pairs)||s.total!=null&&!count(s.total)||typeof s.tied!=='boolean')return
  return presentHolding({name:s.name,acquired:s.acquiredDate,sold:s.soldDate,days:s.fullDays,render,skin:image?.skin,
    included:s.pairs,total:s.total??undefined,tied:s.tied,verified:true,
    matchesBuy:s.sameAsL12===true,matchesSale:s.sameAsL16===true},allowed)
}

type Scene=
  |{id:'L08e';path:JourneyData}
  |{id:'L05'|'L06';loss:FamilyData}
  |{id:'L07';podium:PodiumData}
  |{id:'L01';neutral:boolean;observedOnly?:boolean}
  |{id:'L09';days:number;support?:boolean;supportDates?:string[];buy?:number;sell?:number}
  |{id:'L08g';accounts:number;paid?:number;trade:boolean;avatarUrls?:string[]}
  |{id:'L12'|'L16';award:ProjectedAward;sameInstance:boolean}
  |{id:'L02';dates:string[];days:number;calendar?:{trading:Trading;sides:Side[]};streak?:number;buyDates?:string[];sellDates?:string[]}
  |{id:'L08';data:PeakData}
  |{id:'L13';data:MonthData}
  |{id:'L14';collection:Inventory;items:PortraitRef[]}
  |{id:'L08b';night:number;auto?:number;all?:boolean}
  |{id:'L08d';deal:Negotiation}
  |{id:'L08c'|'L18';seconds:number;skin?:{key:string;name:string;skin?:import('./model').Skin};record:boolean;tied:boolean}
  |{id:'L03';rows:TradeRow[]}
  |{id:'L17';held:NonNullable<ReturnType<typeof holdingProjection>>}
  |{id:'L04'|'L08f';quiz:boolean;images?:Dict;imageAlternatives?:Dict;slots:(PortraitRef&{render:string})[]}

const markets:Record<string,string>={CSFLOAT:'CSFloat',MARKET_CSGO:'Market.CS'}
const market=(v:unknown)=>typeof v==='string'&&Object.hasOwn(markets,v)?markets[v]:undefined
export type JourneyData=NonNullable<ReturnType<typeof journeyFor>>
export function journeyFor(s:Dict,start:number,end:number,pictures?:Pictures){
  const image=pictureFor(s,pictures),key=image?.key,buy=s.boughtOn==='LIS_SKINS'?'LIS-SKINS':market(s.boughtOn),sell=market(s.soldOn)
  const purchase=displayCents(s.purchaseUsd),sold=displayCents(s.soldForUsd),profit=cents(s.profitUsd)
  const days=s.fullDays
  if(!key||!buy||!sell||!purchase||purchase<0||!sold||sold<0||!profit||profit<0||
    typeof s.name!=='string'||!date(s.acquiredDate)||!date(s.soldDate)||typeof days!=='number'||!Number.isSafeInteger(days)||days<0)return
  const from=utcDate(s.acquiredDate),until=utcDate(s.soldDate)
  const span=(until-from)/day
  if(until<start||until>=end||span<days||span>days+1)return
  const events:{date:string;listed:boolean;market:string;price:number;service:boolean}[]=[]
  const steps=s.events??[]
  if(!Array.isArray(steps))return
  for(const event of steps){
    if(!object(event)||!date(event.date)||(event.type!=='LISTED'&&event.type!=='REPRICED'))return
    const place=market(event.market),price=displayCents(event.priceUsd)
    if(!place||!price||price<0||typeof event.byService!=='boolean'||
      event.date<(events.at(-1)?.date??s.acquiredDate)||event.date>s.soldDate)return
    events.push({date:event.date,listed:event.type==='LISTED',market:place,price,service:event.byService})
  }
  // Keep the first listing and the last confirmed update in the short player.
  return {...image,key,name:s.name,buy,sell,purchase,sold,profit,days,from:s.acquiredDate,until:s.soldDate,
    sameAsL17:s.sameAsL17===true,linked:s.sameAsBargain===true,events:events.length>2?[events[0],events.at(-1)!]:events}
}

export const lossFor=familyFor

export function illustrations(v:Dict,max:number,pictures?:Pictures){
  if(!Array.isArray(v.items)||v.items.length>max)return []
  return v.items.flatMap(item=>{
    if(!object(item)||typeof item.name!=='string')return []
    const ref=storyPortrait(item.render,item.name,pictures)
    return ref?[ref]:[]
  })
}

function calendarFor(raw:unknown,dates:string[],start:number,end:number){
  const january=Date.UTC(2026,0,1)
  if(!object(raw)||start<january||end>january+365*day||Object.keys(raw).length!==dates.length)return
  const days:Day[]=Array.from({length:(end-january)/day},(_,i)=>i*day+january<start?{buy:null,sell:null}:{buy:0,sell:0})
  for(const stamp of dates){
    const v=raw[stamp]
    if(!object(v)||!(v.buy===0||count(v.buy))||!(v.sell===0||count(v.sell))||!count(v.buy+v.sell))return
    days[(utcDate(stamp)-january)/day]={buy:v.buy,sell:v.sell}
  }
  const all=summary(days,'all'),buy=summary(days,'buy'),sell=summary(days,'sell')
  if(!count(all.total))return
  const seed=(utcDate(dates[0])-january)/day
  const first={day:seed,side:days[seed].buy?'buy' as const:'sell' as const,fromStart:start===january}
  const trading={days,all,buy,sell,first}
  return {trading,sides:sides.filter(side=>trading[side].total>0)}
}

function row(side:Side,v:unknown,pictures?:Pictures):TradeRow[]{
  if(!object(v)||!count(v.units))return []
  const amount=(value:unknown)=>{
    const n=typeof value==='string'&&/^\d+(\.\d{1,15})?$/.test(value)?Number(value):value
    return typeof n==='number'&&n>=0&&n*100<=Number.MAX_SAFE_INTEGER?n:undefined
  }
  const result:TradeRow={side,units:v.units,price:amount(v.totalUsd)}
  const items=illustrations(v,3,pictures)
  if(items.length)result.items=items
  if(v.totalUsd===null&&count(v.priced)&&v.priced<v.units&&typeof v.knownUsd==='string'){
    const usd=amount(v.knownUsd)
    if(usd!==undefined)result.subtotal={units:v.priced,usd}
  }
  return [result]
}

export type ProjectedAward=NonNullable<import('./access').Edition['award']>&{skin?:import('./model').Skin}
function award(s:Dict,start:number,end:number,pictures?:Pictures):ProjectedAward|undefined{
  const image=pictureFor(s,pictures),render=image?.key
  const price=row('buy',{units:1,totalUsd:s.priceUsd})[0]?.price
  if(!render||price===undefined||s.currency!=='USD'||!date(s.date)||typeof s.name!=='string'||!s.name.trim()||
    s.name.length>200||!count(s.tied)||utcDate(s.date)<start||utcDate(s.date)>=end)return
  const side=s.type==='L12'?'buy':'sell'
  const dateLabel=new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}).format(utcDate(s.date))
  if(s.observedOnly!==undefined&&typeof s.observedOnly!=='boolean')return
  const title=s.observedOnly?(side==='buy'?'Самая дорогая покупка':'Самая крупная продажа'):(side==='buy'?'Покупка года':'Продажа года')
  return {side,render,skin:image?.skin,price,day:0,dateLabel,name:s.name,tied:s.tied>1,title,
    range:s.observedOnly?'Среди сделок с известной ценой':undefined}
}

export function answerCounts(body:unknown,kind:string,choice:number|null,slots:{name:string;render:string}[]){
  if(!object(body)||body.type!==kind||body.choice!==choice||!Array.isArray(body.options)||body.options.length!==slots.length)return
  const options=body.options
  if(!options.every((v,i)=>object(v)&&(!Object.hasOwn(v,'slot')||v.slot===i)&&v.name===slots[i].name&&v.render===slots[i].render&&
    count(v.units)&&typeof v.leader==='boolean'))return
  const counts:number[]=options.map(v=>v.units)
  const max=Math.max(...counts)
  if(!options.every((v,i)=>v.leader===(counts[i]===max))||
    choice!==null&&(!Number.isInteger(choice)||choice<0||choice>=counts.length||body.correct!=null&&body.correct!==(counts[choice]===max)))return
  return counts
}

const sides:Side[]=['buy','sell']
function decimal(value:unknown){
  if(typeof value==='string'&&/^-?\d{1,13}(?:\.\d{1,15})?$/.test(value))return Number(value)
}
function displayCents(value:unknown){
  const amount=exact(value)
  if(amount===undefined)return
  const rounded=Number(((amount<0n?-amount:amount)+cent/2n)/cent)
  if(Number.isSafeInteger(rounded))return amount<0n?-rounded:rounded
}
function cents(value:unknown){
  const n=decimal(value)
  if(n!==undefined&&Number.isSafeInteger(Math.round(n*100))&&Math.round(n*100)/100===n)return Math.round(n*100)
}
export function modelFor(v:unknown):Inventory{
  if(!object(v)||!count(v.units)||!count(v.weaponUnits)||v.weaponUnits<v.units||
    !Array.isArray(v.names)||!v.names.length||!v.names.every(x=>typeof x==='string'&&x.trim()))return {}
  const units=v.units
  return {weapons:v.weaponUnits,leaders:v.names.map(name=>({name,count:units,finishes:[]}))}
}
function chartFor(value:unknown,side:Side,year:number){
  if(!object(value)||!object(value.months)||!Array.isArray(value.leaders))return
  const months=value.months
  const keys=Array.from({length:12},(_,i)=>year+'-'+String(i+1).padStart(2,'0'))
  const rows=keys.map(key=>{
    const v=months[key]
    const usd=object(v)?decimal(v.usd):undefined
    return {countKnown:usd!==undefined,usd:usd??null}
  })
  return monthly(rows,side,false,value.leaders.map(m=>keys.indexOf(m)))
}

// The server selects the scenes. Only explicitly supported fields may reach the reader.
function postcard(s:Dict,start:number,end:number):Extract<Scene,{id:'L09'}>|undefined{
  const limit=(end-start)/day
  const modern=['togetherDays','supportDays','sharedDays','supportDates'].some(key=>Object.hasOwn(s,key))
  const days=modern?s.togetherDays:s.activeDays
  if(!count(days)||days>limit)return
  const trades=s.activeDays===undefined?0:s.activeDays
  const support=s.supportDays===undefined?0:s.supportDays
  const shared=s.sharedDays===undefined?0:s.sharedDays
  if(typeof trades!=='number'||typeof support!=='number'||typeof shared!=='number'||
    ![trades,support,shared].every(n=>Number.isSafeInteger(n)&&n>=0&&n<=days)||
    shared>Math.min(trades,support)||days!==trades+support-shared)return
  // Dates may be withheld on open. If supplied, they must corroborate the projection.
  function valid(list:unknown,n:number){
    return list===undefined||Array.isArray(list)&&list.length===n&&new Set(list).size===n&&
      list.every(d=>date(d)&&utcDate(d)>=start&&utcDate(d)<end)
  }
  if(!valid(s.tradeDates,trades)||!valid(s.supportDates,support))return
  if(Array.isArray(s.tradeDates)&&Array.isArray(s.supportDates)&&new Set([...s.tradeDates,...s.supportDates]).size!==days)return
  return {id:'L09',days,...(support?{support:true}:{}),
    ...(Array.isArray(s.supportDates)?{supportDates:s.supportDates}:{}),
    ...(count(s.buyUnits)?{buy:s.buyUnits}:{}),...(count(s.sellUnits)?{sell:s.sellUnits}:{})}
}

export function project(value:unknown,edition:string,allowed:boolean,pictures?:Pictures){
  if(!allowed||!object(value)||value.edition!==edition||value.state!=='READY'||!Array.isArray(value.scenes)||value.scenes.length>64||
    !object(value.period)||value.period.zone!=='UTC')return
  const {from,until}=value.period
  if(typeof from!=='string'||typeof until!=='string'||![from,until].every(v=>/T00:00:00(?:\.0{1,9})?Z$/.test(v)))return
  const start=utcDate(from),end=utcDate(until)
  if(!(end>start&&end-start<=366*day))return
  const scenes:Scene[]=[]
  for(const s of value.scenes){
    if(!object(s)||scenes.some(x=>x.id===s.type))continue
    switch(s.type){
      case 'L01':
        if(typeof s.neutral==='boolean')scenes.push({id:s.type,neutral:s.neutral,observedOnly:s.observedOnly===true})
        break
      case 'L08g':
        if(count(s.accounts)&&(s.basis==='SERVICE'||s.basis==='TRADE'&&s.accounts>=2))scenes.push({
          id:s.type,accounts:s.accounts,trade:s.basis==='TRADE',
          ...(Array.isArray(s.avatarUrls)?{avatarUrls:s.avatarUrls.slice(0,Math.min(48,s.accounts)).map(url=>
            typeof url==='string'&&/^https:\/\/avatars\.steamstatic\.com\/[a-f0-9]{40}_full\.jpg$/.test(url)?url:'')}:{}),
          paid:s.basis==='SERVICE'&&count(s.longestFullDays)&&s.longestFullDays<=(end-start)/day?s.longestFullDays:undefined})
        break
      case 'L09':{
        const card=postcard(s,start,end)
        if(card)scenes.push(card)
        break
      }
      case 'L12':case 'L16':{
        const a=award(s,start,end,pictures)
        if(a)scenes.push({id:s.type,award:a,sameInstance:s.sameInstance===true})
        break
      }
      case 'L02':
        if(count(s.activeDays)&&Array.isArray(s.dates)&&s.activeDays===s.dates.length&&
          new Set(s.dates).size===s.activeDays&&s.dates.every((d,i,a)=>date(d)&&utcDate(d)>=start&&utcDate(d)<end&&(!i||d>a[i-1])))
        {
          const {buyDates,sellDates}=s
          const days=new Set(s.dates)
          const valid=(a:unknown):a is string[]=>Array.isArray(a)&&a.length<=days.size&&new Set(a).size===a.length&&a.every(d=>days.has(d))
          const split=valid(buyDates)&&valid(sellDates)&&new Set([...buyDates,...sellDates]).size===days.size?{buyDates,sellDates}:{}
          scenes.push({id:s.type,dates:[...s.dates],days:s.activeDays,...split,calendar:calendarFor(s.days,s.dates,start,end),streak:count(s.streak)&&s.streak<=s.activeDays?s.streak:undefined})
        }
        break
      case 'L03':{
        const rows=[...row('buy',s.buy,pictures),...row('sell',s.sell,pictures)]
        if(rows.length)scenes.push({id:s.type,rows})
        break
      }
      case 'L08':{
        const data:PeakData={peaks:{buy:undefined,sell:undefined},peakSides:[],peakItems:{buy:[],sell:[]},labels:{}}
        for(const side of sides){
          const p=s[side]
          if(!object(p)||!count(p.units)||!Array.isArray(p.dates)||!p.dates.length||
            !p.dates.every(d=>date(d)&&utcDate(d)>=start&&utcDate(d)<end))continue
          data.labels![side]=new Intl.DateTimeFormat('ru-RU',{timeZone:'UTC',month:'long',day:'numeric'}).format(utcDate(p.dates[0]))
          const ratio=Array.isArray(p.comparison)&&p.comparison.length===2&&p.comparison.every(count)?p.comparison[0]/p.comparison[1]:0
          data.peaks[side]={day:0,count:p.units,tied:p.dates.length>1,comparison:ratio>=2?Math.round(ratio):undefined}
          data.peakItems[side]=illustrations(p,8,pictures)
          data.peakSides.push(side)
        }
        if(data.peakSides.length)scenes.push({id:s.type,data})
        break
      }
      case 'L13':{
        const series=(side:Side)=>({total:undefined,chart:chartFor(s[side],side,new Date(start).getUTCFullYear())})
        const money={buy:series('buy'),sell:series('sell')}
        const months=sides.filter(side=>money[side].chart)
        if(months.length)scenes.push({id:s.type,data:{months,money}})
        break
      }
      case 'L14':
        if(count(s.familyCount))scenes.push({id:s.type,items:illustrations(s,8,pictures),collection:{families:s.familyCount,...modelFor(s.model)}})
        break
      case 'L08b':
        if(count(s.night)&&(s.automatic==null||count(s.automatic)&&s.night<=s.automatic))
          scenes.push({id:s.type,night:s.night,...(s.basis==='ALL'?{all:true}:{auto:s.automatic??undefined})})
        break
      case 'L08e':{
        const path=journeyFor(s,start,end,pictures)
        const held=scenes.find(x=>x.id==='L17')?.held
        if(!path||(!path.events.length&&held&&path.sameAsL17))break
        scenes.push({id:s.type,path})
        break
      }
      case 'L05':case 'L06':{
        const loss=familyFor(s,s.type==='L06',pictures)
        if(loss)scenes.push({id:s.type,loss})
        break
      }
      case 'L07':{
        const podium=podiumFor(s,pictures)
        const family=scenes.find(x=>x.id==='L06')
        if(!podium||family?.id==='L06'&&family.loss.units===1&&podium.rows.length===1&&
          podium.rows[0].fromFamily&&podium.rows[0].key===family.loss.key&&podium.total===family.loss.total)break
        scenes.push({id:s.type,podium})
        break
      }
      case 'L08a':{
        const v=s.example
        if(!count(s.count)||scenes.some(x=>x.id==='L08d'))break
        const sum=s.fullSaving===true?displayCents(s.signedUsd):undefined
        const image=object(v)?pictureFor(v,pictures):undefined,render=image?.key
        if(!render||!object(v)){
          if(s.showAggregate===true)scenes.push({id:'L08d',deal:{count:s.count,sum,known:sum===undefined?0:s.count,others:[],example:undefined}})
          break
        }
        const ask=displayCents(v.ask),paid=displayCents(v.paid),delta=displayCents(v.signedUsd)
        // Compare original values before rounding the individual labels.
        if(!v.name||typeof v.name!=='string'||ask===undefined||paid===undefined||delta===undefined||
          ask<=0||paid<=0||exact(v.signedUsd)!==exact(v.ask)!-exact(v.paid)!)break
        const initial=cents(v.initialOfferUsd)
        const offer=initial&&initial>0&&(v.counter===true?initial<paid:initial===paid)?initial:undefined
        const example={offer,id:'example',kind:'bargain' as const,render,skin:image?.skin,name:v.name,ask,paid,delta,counter:v.counter===true?paid:undefined}
        scenes.push({id:'L08d',deal:{count:s.count,sum,known:sum===undefined?1:s.count,others:[],example,aggregate:s.showAggregate===true}})
        break
      }
      case 'L08c':case 'L18':{
        const seconds=decimal(s.seconds),image=pictureFor(s,pictures),key=image?.key
        if(seconds===undefined||seconds<0||!count(s.precisionNs))break
        const skin=key&&typeof s.name==='string'&&s.name?{...image,name:s.name,key}:undefined
        if(s.type==='L18'||skin)scenes.push({id:s.type,seconds,skin,record:s.recordWording===true,tied:s.uniqueFastest===false})
        break
      }
      case 'L17':{
        const held=holdingProjection(s,allowed,pictures)
        if(held&&held.end>=start&&held.end<end)scenes.push({id:s.type,held})
        break
      }
      case 'L04':case 'L08f':{
        if(!Array.isArray(s.options)||s.options.length<1||s.options.length>500||typeof s.quiz!=='boolean')break
        const n=s.options.length
        const valid=s.quiz?s.mode==='QUIZ'&&n===3:s.mode==='TIE'?n>=2:s.mode==='PAIR'?n===2:s.mode==='SINGLE'&&n===1
        if(!valid)break
        const slots=s.options.flatMap((x,i)=>{
          if(!object(x)||(Object.hasOwn(x,'slot')&&x.slot!==i)||typeof x.render!=='string'||typeof x.name!=='string'||!x.name.trim()||x.name.length>200)return []
          const ref=n>3&&x.render!=='neutral'&&/^[a-zA-Z0-9_-]{1,128}$/.test(x.render)?{id:x.render+'-'+x.name,name:x.name}:storyPortrait(x.render,x.name,pictures)
          return ref?[{...ref,render:x.render}]:[]
        })
        if(slots.length===s.options.length&&new Set(slots.map(s=>s.name)).size===slots.length&&new Set(slots.map(s=>s.id)).size===slots.length)scenes.push({id:s.type,slots,quiz:s.quiz===true,
          ...(n>3?{images:object(value.images)?value.images:undefined,imageAlternatives:object(value.imageAlternatives)?value.imageAlternatives:undefined}:{})})
      }
    }
  }
  if(!scenes.length)return
  const format=new Intl.DateTimeFormat('ru-RU',{timeZone:'UTC',day:'numeric',month:'long',year:'numeric'})
  return {year:new Date(start).getUTCFullYear(),period:(format.formatRange?.(start,end-day)??format.format(start)+' – '+format.format(end-day))+' · UTC',scenes,start,end}
}
export type Projection=NonNullable<ReturnType<typeof project>>

// Questionnaire results can release whole scenes or add detail to a published
// ranking. Reuse the same parsers and never replace an existing trade by name.
export function revealOutcomes(initial:Scene[],raw:unknown,pictures?:Pictures){
  if(!Array.isArray(raw)||raw.length>3)return initial
  const order=['L05','L06','L07']
  const result=[...initial]
  const seen=new Set<string>()
  for(const value of raw){
    if(!object(value)||typeof value.type!=='string'||!order.includes(value.type)||seen.has(value.type))return initial
    const id=value.type
    seen.add(id)
    const prior=result.find(s=>s.id===id)
    if(id==='L07'){
      const podium=podiumFor(value,pictures)
      if(!podium)return initial
      if(prior?.id==='L07'){
        if(prior.podium.rows.length!==podium.rows.length)return initial
        for(const row of podium.rows){
          const old=prior.podium.rows[row.slot]
          for(const k of Object.keys(old) as (keyof typeof row)[]){
            if(k==='skin'?old.skin?.url!==row.skin?.url:old[k]!==undefined&&old[k]!==row[k])return initial
          }
        }
        result[result.indexOf(prior)]={id,podium}
      }else result.push({id,podium})
    }else if(id==='L05'||id==='L06'){
      const loss=familyFor(value,id==='L06',pictures)
      if(!loss)return initial
      if(prior&&'loss' in prior){
        for(const k of Object.keys(prior.loss) as (keyof FamilyData)[]){
          if(prior.loss[k]!==undefined&&String(loss[k])!==String(prior.loss[k]))return initial
        }
        result[result.indexOf(prior)]={id,loss}
      }else result.push({id,loss})
    }
  }
  const gain=result.find(x=>x.id==='L06')
  const outcomes=order.flatMap(id=>result.filter(s=>s.id===id)).filter(s=>{
    if(s.id!=='L07'||gain?.id!=='L06'||gain.loss.units!==1||s.podium.rows.length!==1)return true
    return !(s.podium.rows[0].fromFamily&&s.podium.rows[0].key===gain.loss.key&&s.podium.total===gain.loss.total)
  })
  const list=result.filter(s=>!order.includes(s.id))
  const end=list.findIndex(x=>x.id==='L08g'||x.id==='L09')
  list.splice(end<0?list.length:end,0,...outcomes)
  return list
}
