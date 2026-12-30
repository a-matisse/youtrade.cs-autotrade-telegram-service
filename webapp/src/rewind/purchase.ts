// The local reader works on synthetic confirmations. Prices are USD cents.
type Purchase={key:string;paid?:number;day:number;confirmed:boolean;render?:string}
export function mostExpensive(input:Purchase[],range?:string,side:'buy'|'sell'='buy'){
  const rows=input.filter(p=>p.confirmed)
  if(!rows.length||rows.some(p=>p.paid===undefined))return
  const max=Math.max(...rows.map(p=>p.paid!))
  const tied=rows.filter(p=>p.paid===max).sort((a,b)=>a.key.localeCompare(b.key))
  const winner=tied.find(p=>p.render)
  if(!winner?.render)return
  return {dateLabel:undefined as string|undefined,name:undefined as string|undefined,side,render:winner.render,day:winner.day,price:max/100,tied:tied.length>1,range,
    title:side==='sell'?(range?'Продажа периода':'Продажа года'):range?'Покупка периода':'Покупка года'}
}
export function purchaseSample(mode:string,broken:boolean){
  const paid=mode==='low'?3000:mode==='fraction'?3027:248736
  return mostExpensive([
    {key:'a',paid,day:219,confirmed:true,render:broken?undefined:mode==='rifle'?'blood':mode==='pistol'?'kill':'lore'},
    {key:'b',paid:mode==='unknown'?undefined:mode==='tie'?paid:2000,day:220,confirmed:true,render:'kill'},
  ],mode==='short'?'8–12 августа 2026 · UTC':undefined)
}

export function saleSample(mode:string,broken:boolean){
  const renders:Record<string,string>={same:'lore',different:'lore',rifle:'blood',pistol:'kill',leader:'line',table:'blood'}
  const render=Object.hasOwn(renders,mode)?renders[mode]:'talon'
  const price=mode==='low'?31:318421
  const second=mode==='tie'?price:10
  return mostExpensive([
    {key:'a',paid:price,day:291,confirmed:!['cancel','listed','gone'].includes(mode),render:broken?undefined:render},
    {key:'b',paid:mode==='unknown'?undefined:second,day:292,confirmed:!['single','cancel','listed','gone'].includes(mode),render:'kill'},
  ],mode==='short'?'18–24 октября 2026 · UTC':undefined,'sell')
}

type Execution={kind:'manual'|'auto'|'sell'|null;second:number|null;confirmed:boolean}
export function nightFacts(rows:Execution[],range?:string){
  const buys=rows.filter(r=>r.confirmed&&r.kind!=='sell')
  const automatic=buys.filter(r=>r.kind==='auto')
  const night=automatic.filter(r=>r.second!==null&&r.second>=0&&r.second<6*3600).length
  if(night<10)return
  const complete=!range&&!buys.some(r=>!r.kind||r.kind==='auto'&&r.second===null)
  return {night,auto:automatic.length,all:buys.length,range,complete}
}
export function nightShare(n:number,total:number){
  if(10*n<total)return
  if(2*n>total)return 'Кажется, ваш алгоритм — сова'
  if(4*n===total)return 'Ровно четверть ваших автопокупок.'
  for(const [d,word] of [[5,'пятая'],[4,'четвёртая'],[3,'третья']] as const){
    if(Math.abs(n/total-1/d)<=.01)return (n*d===total?'Каждая':'Примерно каждая')+' '+word+' автопокупка.'
  }
  return (n/total*100).toLocaleString('ru-RU',{maximumFractionDigits:1})+'% ваших автопокупок.'
}
export const nights={
  standard:[286,1144],sample:[40,200],nine:[9,100],ten:[10,100],eleven:[11,100],
  below:[10,101],near:[24,99],third:[33,99],owl:[51,100],half:[50,100],
  partial:[14,100],unknown:[9,100],missing:[12,100],
} as const
export function nightSampleFor(mode:keyof typeof nights){
  const [night,auto]=nights[mode]
  const size=mode==='sample'?1000:1248
  const rows=Array.from({length:size},(_,i):Execution=>({
    kind:i>=auto?'manual':'auto',confirmed:true,
    second:i>=auto?0:i>=night?21600:i%2?21599:0,
  }))
  if(mode==='unknown'||mode==='missing'){
    rows[auto-1].second=null
    rows[auto].kind=null
  }
  return nightFacts(rows,mode==='partial'?'1–14 августа 2026 · UTC':undefined)
}

type Deal={
  skin?:import('./model').Skin
  name?:string;
  id:string;kind:'bargain'|'direct'|'cancel';paid:number;ask?:number;offer?:number
  counter?:number;render?:string
}
export const modes={
  netZero:'В итоге ноль',netNegative:'В итоге минус',pricesOnly:'Встречная без первой ставки',
  counter:'Встречная цена',first:'Согласие сразу',short:'Первая ставка неизвестна',single:'Одна покупка',
  unknown:'Исходная цена неизвестна',partial:'Часть цен',zero:'Разница нулевая',negative:'Разница отрицательная',
  total:'Только итог',direct:'Прямой выкуп',cancel:'Лот снят',none:'Без торгов',
}
export function summarizeDeals(input:Deal[]){
  const rows=[...new Map(input.filter(r=>r.kind==='bargain').map(r=>[r.id,r])).values()]
  if(!rows.length)return
  const known=rows.filter(r=>r.ask!==undefined).map(r=>({...r,delta:r.ask!-r.paid}))
  const example=known.filter(r=>r.render&&r.delta>0).sort((a,b)=>
    Number(b.counter===b.paid)-Number(a.counter===a.paid)||a.delta-b.delta||a.id.localeCompare(b.id)).at(0)
  const sum=known.length?known.reduce((v,r)=>v+r.delta,0):undefined
  return {example,known:known.length,count:rows.length,sum,others:[...new Set(rows.flatMap(r=>
    r.render&&r.render!==example?.render?[r.render]:[]))].slice(0,3)}
}
export function dealSample(mode:keyof typeof modes){
  const item:Deal={id:'demo',kind:'bargain',paid:10000,ask:10300,render:'line'}
  switch(mode){
    case 'none':return
    case 'direct':case 'cancel':return summarizeDeals([{...item,kind:mode}])
    case 'unknown':return summarizeDeals([{...item,ask:undefined}])
    case 'zero':case 'negative':return summarizeDeals([{...item,ask:mode==='zero'?10000:9960}])
    case 'single':return summarizeDeals([{...item,offer:10000}])
  }
  if(mode==='netZero'||mode==='netNegative')return summarizeDeals([
    {...item,offer:9800,counter:10000},{...item,id:'other',ask:mode==='netZero'?9700:9660,render:'kill'},
  ])
  if(mode==='pricesOnly')item.counter=item.paid
  if(mode==='counter')Object.assign(item,{offer:9800,counter:10000})
  if(mode==='first')item.offer=item.paid
  if(mode==='total')item.render=undefined
  const rest=Array.from({length:426},(_,i):Deal=>({
    id:String(i),kind:'bargain',paid:1500,
    ask:mode==='partial'&&i>=300?undefined:1931+(i===0?331:0),
    render:mode==='total'?undefined:['asi','kill','blood'][i],
  }))
  return summarizeDeals([item,...rest])
}
