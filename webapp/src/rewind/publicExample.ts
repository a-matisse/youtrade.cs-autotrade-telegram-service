import {communityDays,monthWinners,skins} from './fixtures'
import {inventory,tradersResult} from './common'
import type {MapFacts,NightFacts,MonthLead,Negotiation,Holding,PeakHour} from './common'

// Original illustration for the demo's fifth category. It never identifies a production winner.
const glove='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 200" width="240" height="200">'+
  '<g transform="rotate(-16 120 100)" stroke="#232937" stroke-width="5" stroke-linejoin="round">'+
  '<path fill="#253049" d="M73 162L40 98Q32 76 49 76L75 99V37Q84 16 98 37V76V21Q112 2 122 24V72V29Q134 11 146 33V81V49Q158 32 169 50V114L153 170Z"/>'+
  '<path fill="#da6350" d="M78 82L166 83L157 134L86 139L69 108Z"/>'+
  '<path fill="#efae72" d="M72 152L158 149L161 184L77 187Z"/>'+
  '<path stroke="#f6d481" d="M89 101L124 118L151 98M86 50V67M110 40V60M134 49V68M157 58V75"/></g></svg>'

// Explicit storyboarding fixtures only. Reader never calls this factory.
export function publicExample(mode:string,variant:string,count=5){
  const values=communityDays()
  const short=mode==='short'
  const streak=mode==='peak'?0:short?4:217
  const map:MapFacts={
    weeks:mode==='weeks',first:0,values,streak,runs:streak?[{from:100,to:99+streak}]:[],
    peaks:mode==='series'?[]:mode==='peaks'?[259,288]:[259],
    units:1842,complete:mode!=='peaks',
  }
  if(short||mode==='peak'){
    map.values=values.map((n,i)=>i===259||short&&i>=100&&i<=103?n:null)
  }
  if(mode==='peaks')map.values[288]=1842
  const night:NightFacts=mode==='fallback'?{basis:'ALL',night:20136}:
    mode==='quarter'?{basis:'AUTO',night:250,automatic:1000,ratio:.25}:
    mode==='noRatio'?{basis:'AUTO',night:113}:
    variant==='sample'?{basis:'AUTO',night:40,automatic:200,ratio:.2}:
    {basis:'AUTO',night:18427,automatic:61798,ratio:.29818}
  const buyerFraction=variant==='words'?undefined:'1/3'
  const empty=['partial','sellOnly','none'].includes(mode)
  const person=(id:string)=>({id,name:skins[id].name.replace('∣','|')})
  const leaders:MonthLead[]=monthWinners.map((id,i)=>({month:i+1,items:[person(mode==='steady'?'line':id)]}))
  if(mode==='gaps'){
    leaders.splice(7,1)
    leaders.splice(0,2)
    leaders.push({month:12,items:[person('asi'),person('line')]})
  }
  const shares=[4,9,15,20,36,43,52,61,68].map((n,i)=>({month:i+3,ratio:n/100}))
  const bargain:Negotiation=mode==='prices'?{purchases:3,comparable:2,reductions:1,saved:'2.50',shares:[{month:11,ratio:.2},{month:12,ratio:2/6}]}:
    mode==='counts'||mode==='partial'?{purchases:24817,shares:[]}:
    mode==='chart'?{shares:shares.reverse().map((p,i)=>({...p,month:i+3}))}:
    {purchases:25481,comparable:25481,reductions:24817,saved:'112408.38',shares:mode==='noShares'?[]:shares}
  const peak:PeakHour={start:Date.UTC(2026,11,14,17),units:87,
    minutes:mode==='hourOnly'?undefined:[
      0,1,0,0,0,0,1,0,0,1,1,0,1,1,2,2,0,1,3,2,1,2,4,3,2,2,3,5,4,2,
      3,2,2,1,0,1,0,1,1,1,0,1,1,0,2,1,3,1,4,2,0,2,3,3,1,1,2,1,1,2,
    ]}
  const holding:Holding={linked:19324,totalNs:String(847n*365n*86400000000000n),medianNs:String(16n*86400000000000n)}
  const partial=mode==='partial'
  const items=[
    {category:'PISTOL',name:'USP-S | Kill Confirmed',render:'usp-s-kill-confirmed'},
    {category:'RIFLE',name:'AK-47 | Bloodsport',render:'ak-47-bloodsport'},
    {category:'SNIPER',name:'AWP | Asiimov',render:'awp-asiimov'},
    {category:'KNIFE',name:'★ Talon Knife | Blue Steel',render:'talon-knife-blue-steel'},
    {category:'GLOVES',name:'Перчатки | Закат',render:'neutral'},
  ].slice(0,partial?3:count)
  const bag=mode==='none'||mode==='noBag'?undefined:inventory({items,pricedOnly:partial})
  const gloves=bag?.items.find(item=>item.category==='GLOVES')
  if(gloves)gloves.skin={id:gloves.id,name:gloves.name,url:'data:image/svg+xml,'+encodeURIComponent(glove),box:[240,200]}
  return {
    inventory:bag,
    result:mode==='none'||mode==='noResult'?undefined:tradersResult(partial?
      {resultUsd:'10000.01',matched:207,scope:'MATCHED'}:{resultUsd:'184732.21',matched:12841,scope:'ALL'}),
    peak:['partial','buyOnly','none','noHour'].includes(mode)?undefined:peak,
    bargain:mode==='noBargain'||mode==='none'?undefined:bargain,
    holding:empty||mode==='noTime'?undefined:holding,
    map:empty||mode==='noMap'?undefined:map,
    night:empty||mode==='noNight'?undefined:night,
    months:!empty&&mode!=='noMonths'?leaders:undefined,
    phrase:buyerFraction==='1/3'?'Его покупал каждый третий трейдер Y.CS':undefined,
  }
}
