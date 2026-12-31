import {test} from 'node:test'
import assert from 'node:assert/strict'
import {peakMotion,runStart,runEnd,runLength} from '../src/rewind/peak.ts'
import {hourLabel,commonProjection,revealRanking,revealedMonths,durationLabel,saving} from '../src/rewind/common.ts'

const period={from:'2026-01-01T00:00:00Z',until:'2026-03-01T00:00:00Z',zone:'UTC'}
const project=(...scenes)=>commonProjection({state:'READY',period,scenes})
const options=[
  {name:'AWP | Redline',render:'awp-redline'},
  {name:'AWP | Asiimov',render:'awp-asiimov'},
  {name:'USP-S | Kill Confirmed',render:'usp-s-kill-confirmed'},
]
const question={type:'G01',mode:'QUIZ',quiz:true,options}
const answer={...question,choice:1,reach:[options[1]],options:options.map((o,i)=>({...o,units:25-i,leader:!i}))}

test('G01 · require exact catalog match and preserve server order and selection',()=>{
  const q=project(question).ranking
  assert.deepEqual(q.options.map(o=>o.id),['line','asi','kill'])
  assert.equal(q.options[0].count,undefined)
  assert.equal(project({...question,options:[options[0],options[1],{name:options[2].name}]}),undefined)
  assert.equal(project({...question,options:[...options.slice(0,2),{...options[2],name:'AWP | Redline'}]}),undefined)
  assert.equal(revealRanking(answer,q,0),undefined)
  assert.equal(revealRanking({...answer,options:answer.options.toReversed()},q,1),undefined)
  assert.equal(revealRanking(answer,q,1).oneIn,undefined)
  assert.equal(revealRanking({...answer,oneIn:3},q,1).oneIn,3)
  assert.equal(project({...question,mode:'TIE',quiz:false,options:options.map(o=>({...o,units:20,leader:true}))}).ranking.options.length,3)
})

test('G01 and G05 preserve distinct neutral names, answer order and matching slots',()=>{
  const neutral=list=>list.map(x=>({...x,render:'neutral'}))
  const q=project({...question,options:neutral(options)}).ranking
  const a={...answer,options:neutral(answer.options)}
  assert.deepEqual(revealRanking(a,q,1).options.map(o=>o.name),options.map(o=>o.name))
  assert.equal(revealRanking({...a,options:a.options.toReversed()},q,1),undefined)
  const months={'2026-01':neutral(options.slice(0,1)),'2026-02':neutral(options.slice(1))}
  assert.equal(project({type:'G05',months}).months[1].items.length,2)
})

test('G04 · independent totals, price absent is distinct from zero, no hidden result',()=>{
  const amounts=project({type:'G04',buy:{units:60,totalUsd:'600.5'},sell:{units:2,totalUsd:null},result:800}).amounts
  assert.deepEqual(amounts,{buy:{units:60,usd:601},sell:{units:2,usd:undefined}})
  assert.equal(project({type:'G04',sell:{units:3,totalUsd:'0.00'}}).amounts.sell.usd,0)
  assert.equal(project({type:'G04',buy:{units:1,totalUsd:'1000000000000.499999'}}).amounts.buy.usd,1000000000000)
  assert.equal(project({type:'G04',buy:{units:1,totalUsd:'99999999999999999'}}).amounts.buy.usd,undefined)
  assert.equal(project({type:'G04'}),undefined)
})

test('G13 · no fabricated zeros or joined gaps, peak can be outside a run',()=>{
  const days={'2026-01-31':1,'2026-02-01':2,'2026-02-03':8,'2026-02-09':8}
  const s={type:'G13',days,streak:2,ranges:[['2026-01-31','2026-02-01']]}
  const peak={dates:['2026-02-03','2026-02-09'],units:8,complete:false}
  const map=project({...s,peak}).calendar
  assert.equal(map.values[32],null)
  assert.deepEqual(map.runs,[{from:30,to:31}])
  assert.deepEqual(map.peaks,[33,39])
  assert.equal(map.complete,false)
  assert.equal(project({...s,streak:4,ranges:[['2026-01-31','2026-02-03']]}),undefined)
  assert.equal(project({...s,peak,streak:undefined}).calendar.streak,0)
  assert.equal(project(s).calendar.peaks.length,0)
})

test('G07 · neutral all-buy fallback, 10-unit threshold and public ratio only',()=>{
  const s={type:'G07',basis:'AUTO',night:10,automatic:100,ratio:'0.10'}
  assert.equal(project(s).night.ratio,.1)
  assert.equal(project({...s,night:9}),undefined)
  assert.equal(project({...s,ratio:undefined}).night.ratio,undefined)
  assert.equal(project({...s,automatic:110,ratio:'0.09091'}).night.ratio,undefined)
  assert.deepEqual(project({...s,basis:'ALL'}).night,{night:10,basis:'ALL'})
  assert.equal(commonProjection({state:'WITHHELD',period,scenes:[s]}),undefined)
})

const autumn=(...scenes)=>commonProjection({state:'READY',scenes,period:{...period,from:'2026-10-01T00:00:00Z',until:'2026-12-29T00:00:00Z'}})
test('G05 · defer leadership until G01, UTC slice, equal leaders and unavailable portraits',()=>{
  const months={'2026-09':[options[0]],'2026-10':[options[0]],'2026-12':options.slice(1)}
  const group={type:'G05',months}
  const data=autumn(question,group)
  assert.equal(data.months,undefined)
  const list=revealedMonths({outcomes:[group]},data.window)
  assert.deepEqual(list.map(m=>m.month),[10,12])
  assert.deepEqual(list[1].items.map(o=>o.id),['asi','kill'])
  assert.deepEqual(autumn(group).months,list)
  months['2026-12'].push({name:'Unknown',render:'unknown'})
  assert.equal(autumn(group),undefined)
  assert.equal(revealedMonths({},data.window),undefined)
})

test('G08 · independent denominators, partial prices, positive reductions and decimal rounding',()=>{
  const entry={type:'G08',purchases:3,months:{'2026-10':{buys:2},'2026-11':{buys:5,bargain:1},'2026-12':{buys:6,bargain:2}},comparable:2,reductions:1,signedUsd:'2.50'}
  const b=autumn(entry).bargain
  assert.deepEqual(b.shares,[{month:11,ratio:.2},{month:12,ratio:2/6}])
  assert.deepEqual([b.purchases,b.comparable,b.reductions],[3,2,1])
  assert.deepEqual(saving(b.saved),{rounded:3,exact:'$2,50'})
  assert.equal(saving('2.499999999999999').rounded,2)
  assert.equal(autumn({...entry,months:{},comparable:4}).bargain.saved,undefined)
  assert.equal(autumn({...entry,signedUsd:'-0.40'}).bargain.saved,undefined)
  assert.deepEqual(autumn({type:'G08',purchases:3}).bargain,{purchases:3,shares:[]})
  assert.equal(autumn({type:'G08'}),undefined)
})

test('G09 · 42 or 43 days, half nanoseconds and year boundary beyond safe integers',()=>{
  const s={type:'G09',linked:2,totalNs:'3628800000000000',medianNs:'1814400000000000'}
  assert.equal(durationLabel(autumn(s).holding.totalNs),'42 дня')
  assert.equal(durationLabel(autumn(s).holding.medianNs,true),'21 день')
  assert.equal(durationLabel(String(86400000000000n*43n)),'43 дня')
  assert.equal(durationLabel('1.5',true),'1,5 нс')
  const edge=847n*365n*86400000000000n+365n*43200000000000n
  assert.equal(durationLabel(String(edge-1n)),'847 лет')
  assert.equal(durationLabel(String(edge)),'848 лет')
  assert.equal(autumn({...s,linked:0}),undefined)
  assert.equal(autumn({...s,totalNs:1e20}),undefined)
})

test('G09 · compact medians keep half ticks and mark approximations',()=>{
  assert.equal(durationLabel('1814401000000000',true),'21 день 1 секунда')
  assert.equal(durationLabel('1857600000000000',true),'21 день 12 часов')
  assert.equal(durationLabel('1814401000000000.5',true),'≈ 21 день 1 секунда')
  assert.equal(durationLabel('12250000000',true),'12 секунд 250 мс')
  assert.equal(durationLabel('0.5',true),'0,5 нс')
  assert.equal(durationLabel('0',true),'0 секунд')
  assert.equal(autumn({type:'G09',linked:2,totalNs:'5',medianNs:'5.5'}).holding.medianNs,undefined)
})

test('G01 · one legacy image does not collapse distinct editions or finishes',()=>{
  const read=names=>project({...question,options:names.map(name=>({...options[0],name}))}).ranking.options
  for(const names of [['AWP | Redline','StatTrak™ AWP | Redline','Souvenir AWP | Redline'],
    ['AWP | Redline','AWP | Redline (Phase 1)','AWP | Redline (Phase 2)']]){
    const choices=read(names)
    assert.deepEqual(choices.map(c=>c.name),names)
    assert.equal(new Set(choices.map(c=>c.id)).size,3)
  }
})

const hour={type:'G12',startUtc:'2026-12-14T17:00:00Z',units:87}
test('G12 · hour stands alone, valid UTC boundaries, minimum and malformed data',()=>{
  const at=Date.UTC(2026,11,14,17)
  assert.deepEqual(autumn(hour).peak,{start:at,units:87})
  assert.equal(autumn({...hour,scope:'OBSERVED'}).peak.observedOnly,true)
  assert.equal(autumn({...hour,units:10}).peak.units,10)
  for(const units of [9,10.5,1e25,null,'87'])assert.equal(autumn({...hour,units}),undefined)
  for(const startUtc of ['2026-12-14T17:01:00Z','2026-12-29T00:00:00Z','2026-12-14T17:00:00','2026-11-31T02:00:00Z','2026-12-14T24:00:00Z'])
    assert.equal(autumn({...hour,startUtc}),undefined)
  assert(autumn({...hour,startUtc:'2026-12-28T23:00:00Z'}).peak)
  assert.equal(hourLabel(Date.UTC(2026,11,31,23)),'31 декабря · 23:00–00:00 · 1 января UTC')
  assert.equal(hourLabel(at),'14 декабря · 17:00–18:00 UTC')
  assert.equal(autumn({type:'G09',linked:2,totalNs:'3628800000000000'},{...hour,units:9}).holding.linked,2)
})

test('G12 · retain the hour if minute precision is absent or unusable',()=>{
  const valid=Array(60).fill(0)
  valid[1]=32
  valid[59]=55
  for(const minutes of [undefined,{},valid.slice(1),[0,...valid],Array(60).fill(1),[-1,33,...valid.slice(2)],[.5,31.5,...valid.slice(2)]]){
    const peak=autumn({...hour,minutes}).peak
    assert.equal(peak.units,87)
    assert.equal(peak.minutes,undefined)
    assert.equal(peakMotion(peak,peak.start+3600000)(runEnd).total,undefined)
  }
  const peak=autumn({...hour,minutes:valid}).peak
  const frame=peakMotion(peak,Date.UTC(2026,11,29))
  assert.equal(frame(runStart).fraction,0)
  assert.equal(frame(runEnd).fraction,1)
  assert.equal(frame(runStart).hour,17)
  assert.equal(frame(runStart).stamp,Date.UTC(2026,11,14))
  for(let i=0;i<60;i++){
    const step=frame(runStart+runLength*(i+.5)/60)
    assert.equal(step.total,i<2?0:32)
  }
  assert.equal(frame(runEnd).total,87)
})
