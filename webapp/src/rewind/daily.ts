import type {Side} from './model'

export type Filter='all'|Side
export type DayValue=number|null
export type Day={buy:DayValue;sell:DayValue}
export type Range={from:number;to:number}
const formatter=new Intl.DateTimeFormat('ru-RU',{timeZone:'UTC',day:'numeric',month:'long'})
const dates=Array.from({length:365},(_,i)=>formatter.format(Date.UTC(2026,0,i+1)))
export const date=(day:number)=>dates[day]
const pluralRules=new Intl.PluralRules('ru')
export function unit(n:number,one:string,few:string,many:string){
  const rule=pluralRules.select(n)
  return rule==='one'?one:rule==='few'?few:many
}
export const dayWord=(n:number)=>unit(n,'день','дня','дней')
export const lookup=(day:Day,side:Filter)=>side==='all'?
  day.buy===null||day.sell===null?(day.buy??day.sell)||null:day.buy+day.sell:day[side]

// Demo only. These inputs are already deduplicated daily UTC buckets across
// profiles, never transactions. The integrated view will consume server facts.
export function summary(days:Day[],side:Filter){
  const values=days.map(d=>lookup(d,side))
  const known=values.filter((n):n is number=>n!==null)
  const complete=known.length===days.length&&(side!=='all'||days.every(d=>d.buy!==null&&d.sell!==null))
  const count=known.filter(Boolean).length
  const peak=Math.max(0,...known)
  const peaks=complete&&peak?values.flatMap((v,i)=>v===peak?[i]:[]):[]
  let longest=0,start=0
  const runs:Range[]=[]
  for(let i=0;i<=values.length;i++){
    if(values[i])continue
    const length=i-start
    if(length>1&&length>=longest){
      if(length>longest)runs.length=0
      longest=length
      runs.push({from:start,to:i-1})
    }
    start=i+1
  }
  const scale=known.filter(v=>v>0).sort((a,b)=>a-b)
  const cuts=[...new Set([scale[Math.floor(count/3)],scale[Math.floor(count*2/3)]])].filter(v=>v<peak)
  const thresholds=[...cuts,peak].filter(Boolean)
  return {side,values,complete,count,peaks,runs,longest,thresholds,total:known.reduce((n,v)=>n+v,0)}
}
export type Summary=ReturnType<typeof summary>

const length=361
const indices=Array.from({length},(_,i)=>i)
const ranked=(i:number)=>i*157%361
const inRun=(i:number)=>i>=133&&i<=155
function regularDays(second:boolean){
  const required=[1,5,72,87,219,259,291]
  const pool=indices.filter(i=>i>4&&!inRun(i)&&i!==132&&i!==156&&i%3!==0&&!required.includes(i))
    .sort((a,b)=>ranked(a)-ranked(b))
  const shared=new Set([72,87,219,259,291,...pool.slice(0,116)])
  const buyOnly=new Set([5,...pool.slice(116,second?164:173)])
  const sellOnly=new Set([1,...pool.slice(173,211)])
  const result=indices.map(i=>({
    buy:Number(shared.has(i)||buyOnly.has(i)||inRun(i)&&i<147),
    sell:Number(shared.has(i)||sellOnly.has(i)||inRun(i)&&i>=147),
  }))
  function spread(side:Side,total:number,fixed:Record<number,number>){
    const available:number[]=[]
    result.forEach((d,i)=>{
      if(fixed[i])d[side]=fixed[i]
      else if(d[side]){
        d[side]=1+ranked(i)%7
        available.push(i)
      }
      total-=d[side]
    })
    for(let i=0;i<total;i++)result[available[i%available.length]][side]++
  }
  spread('buy',1248,{259:86})
  spread('sell',1197,{259:3,291:42})
  return result
}

export type Dataset='full'|'second'|'start'|'gap'|'single'|'oneDay'|'ties'|'overlap'|'new'|'unknown'|'gapBuy'|'gapSell'|'zeroGap'|'missing'|'few'|'threshold'
export function demoDays(dataset:Dataset,sides:Side[]){
  const regular=regularDays(dataset==='second')
  const days=indices.map((i):Day=>{
    let {buy,sell}:Day=regular[i]
    switch(dataset){
      case 'threshold':buy=i>4&&i<205?50:0;sell=0;break
      case 'few':buy=i===5?4:i===45?3:i===69?2:0;sell=0;break
      case 'missing':buy=null;break
      case 'zeroGap':buy=i<60?null:0;break
      case 'gapBuy':if(i>=142&&i<=148)buy=null;break
      case 'gapSell':if(i>=142&&i<=148)sell=null;break
      case 'gap':if(i>=142&&i<=148)return {buy:null,sell:null};break
      case 'start':if(i<60)return {buy:null,sell:null};break
      case 'single':buy=Number(i===74&&sides.includes('buy'));sell=Number(i===74&&!sides.includes('buy'));break
      case 'oneDay':buy=i===74?3:0;sell=i===74?2:0;break
      case 'ties':buy=[74,75,76,137,138,139].includes(i)?2:0;sell=[75,138].includes(i)?3:0;break
      case 'overlap':buy=i===137?8:inRun(i)?1:0;sell=i===137?3:0;break
      case 'new':buy=i===74?1:i>74?buy:0;sell=i>74?sell:0;break
    }
    return {buy:sides.includes('buy')?buy:0,sell:sides.includes('sell')?sell:0}
  })
  const all=summary(days,'all'),buy=summary(days,'buy'),sell=summary(days,'sell')
  const side:Side=buy.total||!buy.complete?'buy':'sell'
  const day=days.findIndex(d=>d[side])
  const first=day<0||dataset==='unknown'?undefined:{day,side,fromStart:days.slice(0,day).every(d=>d[side]!==null)}
  return {days,all,buy,sell,first}
}
export type Trading=ReturnType<typeof demoDays>
export function demoSteam(kind:string){
  if(!['full','short','zero','one','day','private'].includes(kind))return
  const days=indices.map(i=>kind==='short'&&i<180?null:Number(kind!=='zero'&&i>=60&&i<(kind==='day'?61:277)))
  return {days,accounts:kind==='zero'?0:kind==='one'||kind==='day'?1:8,paid:days.filter(Boolean).length,complete:!days.includes(null)}
}
