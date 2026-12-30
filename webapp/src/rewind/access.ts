import {paceSample,holdingSample} from './saleTime'
import {purchaseSample,saleSample,dealSample,nightSampleFor} from './purchase'
import {privateMatches} from './common'
import {publicExample} from './publicExample'
import {privateStory,publicStory,quiz as questions,type Scene} from './fixtures'
import {salesSample,calendarMoney,inventoryFor,peakFor,ranking,type Inventory} from './highlights'
import {demoDays,demoSteam} from './daily'
import type {Scenario,Side} from './model'

export type Feed='personal'|'public'|'gift'|'poster'
export const times={T:Date.parse('2026-12-30T12:00Z'),E:Date.parse('2027-01-10T21:00Z'),end:Date.parse('2027-01-20T21:00Z')}

// Synthetic evidence is independent of the viewer's current permission.
export function factsFor({pace,holding,profile,variant,bargain,purchase,sale:mode,sales:leaderMode,broken,night,steam,dataset,publicVariant,inventory,month,count}:Scenario,limited:boolean){
  const hasBuy=profile==='both'||profile==='buy'
  const hasSell=profile==='both'||profile==='sell'
  const priceCoverage=(mode:string)=>({buy:!['unknown','noBuy'].includes(mode),sell:!['unknown','noSell'].includes(mode)})
  const standard=['full','second','unknown'].includes(dataset)
  const publicComplete=publicVariant!=='partial'
  const sidesShown:Side[]=(['buy','sell'] as const).filter(side=>
    publicVariant!=='none'&&publicVariant!==(side==='buy'?'sellOnly':'buyOnly'))
  const q=questions.G01
  const candidates=q.ids.slice(0,variant==='one'?1:variant==='two'?2:3).map((id,i)=>({
    id,count:q.counts[variant==='triple'||variant==='tie'&&i===0?1:i],
  }))
  const leaders=candidates.filter(item=>item.count===Math.max(...candidates.map(o=>o.count)))
  const winner=leaders.length===1?leaders[0]:undefined
  const buyers=!publicComplete?[]:variant==='buyersTie'?['asi','kill']:
    [variant==='outside'?'blood':variant==='double'&&winner?winner.id:q.buyersLeader]
  const community={
    ...publicExample(publicVariant,variant,count),
    sides:sidesShown,candidates,winner,buyers,playable:!!winner&&candidates.length===3,
    comparable:publicVariant!=='independent',verified:variant!=='unverified',
    prices:priceCoverage(publicVariant),calendar:publicComplete,family:publicComplete,
    askHistory:publicComplete,examples:publicComplete&&!limited,
  }
  const partial=variant==='partial'
  const trading=demoDays(dataset,hasBuy?(hasSell?['buy','sell']:['buy']):hasSell?['sell']:[])
  const buy=trading.buy.total>0,sell=trading.sell.total>0
  const sides:Side[]=buy?(sell?['buy','sell']:['buy']):sell?['sell']:[]
  const full=(s:Side)=>trading[s].complete&&sides.includes(s)&&(standard||['gapBuy','gapSell','zeroGap','missing'].includes(dataset))
  const series=(s:Side)=>calendarMoney(s,month,dataset,priceCoverage(variant)[s])
  const money={buy:series('buy'),sell:series('sell')}
  const prices={buy:full('buy')&&money.buy.total!==undefined,sell:full('sell')&&money.sell.total!==undefined}
  const award=prices.buy?purchaseSample(purchase,broken||purchase==='missing'):undefined
  const sale=prices.sell?saleSample(mode,broken||mode==='missing'):undefined
  // Only this fixture supplies a confirmed cycle for the two selected winners.
  const sameInstance=mode==='same'&&award?.render==='lore'&&sale?.render==='lore'
  const sales=salesSample(leaderMode,!buy&&trading.buy.complete&&sell&&trading.sell.complete&&standard&&!partial)
  const shift=standard&&buy&&!partial?nightSampleFor(night):undefined
  const deals=standard&&buy?dealSample(partial?'unknown':bargain):undefined
  const months=sides.filter(s=>money[s].chart)
  const calendar=!partial&&sides.length>0
  const peaks={buy:peakFor(trading.buy),sell:peakFor(trading.sell)}
  const records=sides.filter(s=>calendar&&peaks[s])
  const collection:Inventory=buy&&(full('buy')||dataset==='few'||dataset==='threshold')&&!partial?inventoryFor(inventory):{}
  const quiz=ranking(collection.top??[])
  const champion=quiz.winners.length===1?quiz.winners[0].key:undefined
  // Illustrations belong to the verified side and day of the full demo only.
  const examples={
    buy:full('buy')?['kill','blood','asi']:[],
    sell:full('sell')?['red','talon','line']:[],
  }
  const peakItems={
    buy:full('buy')?['asi','blood','kill','red','line','asi','blood','kill']:[],
    sell:full('sell')?['talon','red','line','blood','red','talon']:[],
  }
  const service=profile==='guest'||profile==='empty'?undefined:demoSteam(steam)
  const serviced=!!service?.accounts
  const hasStory=serviced||sides.length>0
  return {
    buy,sell,sides,prices,months,money,examples,peakItems,peaks,peakSides:records,collection,quiz,champion,
    trading,service,serviced,hasStory,standard,community,
    pace:paceSample(pace,standard&&sell&&!partial&&!limited),
    holding:holdingSample(holding,standard&&buy&&sell&&!partial&&!broken,award?.render,sale?.render),
    pairs:standard&&buy&&sell&&!partial, family:standard&&!partial, calendar,
    placements:standard&&!limited&&!partial, recoveries:!limited&&!partial&&service?.complete,
    award,sale,sameInstance,sales,shift,deals,
    matches:standard&&buy&&!partial?privateMatches({state:'READY',kind:'private',edition:'demo',
      matchedCategories:variant==='zeroMatches'?[]:variant==='oneMatch'?['PISTOL']:['PISTOL','RIFLE','SNIPER']},'demo'):undefined,
    bargain, limited,showLoss:variant!=='noLoss',
  }
}

type Facts=ReturnType<typeof factsFor>
type Rights={reserve?:boolean;personal:boolean;ready:boolean;gift:boolean;expired:boolean;target:string;minimal:boolean}
export function resolveEdition(f:Facts,r:Rights){
  const {buy,sell,pairs,family,calendar,community}=f
  const allowed:Record<Scene,boolean>={
    L01:f.hasStory,L02:calendar&&f.trading.all.total>1,L03:buy||sell,L08:f.peakSides.length>0,
    L13:f.months.length>0,L04:f.quiz.max>1,L14:!!(f.collection.families||f.collection.leaders),L12:!!f.award,
    L08b:!!f.shift,L08d:!!f.deals,L08f:f.sales.max>1,L16:!!f.sale,
    L08c:f.pace?.fastest!==undefined,L18:f.pace?.median!==undefined,L17:!!f.holding,L08e:pairs&&!f.limited&&f.bargain!=='first',
    L05:pairs&&family&&f.showLoss,L06:pairs&&family,L07:pairs,L08g:f.serviced,L09:f.hasStory,L10:r.gift&&!r.expired,
    G01:community.sides.includes('buy')&&community.candidates.length>1&&community.verified,G04:!!community.sides.length,G13:!!community.map,G07:!!community.night,G05:!!community.months,G08a:!!community.bargain,G09:!!community.holding,
    G12:!!community.peak&&!f.limited&&(r.target==='G12'||!!r.reserve),G06:!!community.inventory,G19:false,G14:true,
  }
  const personal=r.personal?privateStory.filter(id=>allowed[id]):[]
  const last=personal.findIndex(id=>id===r.target)
  const routes:Record<Feed,readonly Scene[]>={
    personal:r.minimal&&last>=0?personal.slice(0,last+1):personal,
    public:r.ready&&publicStory.some(id=>id!=='G14'&&allowed[id])?publicStory.filter(id=>allowed[id]):[],
    gift:r.gift?['L10']:[],poster:r.ready?['L09']:[],
  }
  const records:('favourite'|'lore'|'talon')[]=[]
  if(r.personal){
    if(allowed.L04&&f.champion)records.push('favourite')
    if(allowed.L12)records.push('lore')
    if(allowed.L16)records.push('talon')
  }
  return {...f,routes,records,matches:r.personal?f.matches:undefined,personal:personal.length>0}
}
export type Edition=ReturnType<typeof resolveEdition>
