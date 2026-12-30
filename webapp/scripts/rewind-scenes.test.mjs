import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {project,answerCounts,asset,lossFor} from '../src/rewind/projection.ts'
const json=name=>JSON.parse(readFileSync(new URL('./rewind-examples/'+name+'.json',import.meta.url)))
const records=json('stories')
const {linked:[deal,path],shortIndependent,draftOnly}=json('scenes')
const sample=json('linked').open
const run=(...scenes)=>project({...sample,scenes},sample.edition,true)?.scenes??[]
test('direct, unmodified browser projections · 50/50 scenes, 3/3 answers',()=>{
  let scenes=0,answers=0
  for(const {open,actions} of Object.values(records)){
    const got=project(open,open.edition,true).scenes
    assert.deepEqual(got.map(x=>x.id),open.scenes.map(x=>x.type==='L08a'?'L08d':x.type))
    scenes+=got.length
    for(const s of got.filter(x=>x.slots)){
      const a=actions[s.id]
      assert.deepEqual(answerCounts(a,s.id,a.choice,s.slots),a.options.map(x=>x.units))
      answers++
    }
  }
  assert.deepEqual([scenes,answers],[50,3])
})
test('question and answer preserve order and reject corrupt explicit slots',()=>{
  for(const [edition,type] of [['buys','L04'],['sales','L08f']]){
    const q=records[edition].open.scenes.find(s=>s.type===type)
    const a=records[edition].actions[type]
    const options=a.options
    const slots=run(q)[0].slots
    const read=o=>answerCounts({...a,options:o},type,a.choice,slots)
    const swap=xs=>[xs[1],xs[0],xs[2]]
    assert.equal(read(swap(options)),undefined)
    for(const mutate of [xs=>xs.slice(1),xs=>xs.concat(xs[0]),xs=>xs.map((o,i)=>i?o:{...o,slot:1}),
      xs=>xs.map((o,i)=>i?o:{...o,slot:'0'}),xs=>xs.map((o,i)=>i?o:{...o,slot:null})]){
      assert.equal(read(mutate(options)),undefined)
      assert.equal(run({...q,options:mutate(q.options)}).length,0)
    }
    assert.equal(read(options.map(x=>({...x,leader:!x.leader}))),undefined)
    assert.equal(read(options.map(x=>({...x,name:'Other'}))),undefined)
    assert.equal(read(options.map(x=>({...x,render:'other'}))),undefined)
    assert.equal(answerCounts(a,type,null,slots),undefined)
    assert.deepEqual(read(options.map((o,slot)=>({...o,slot}))),options.map(x=>x.units))
  }
})
test('private quiz allows verified neutral names but never remaps a choice',()=>{
  const neutral=xs=>xs.map(x=>({...x,render:'neutral'}))
  for(const [edition,type] of [['buys','L04'],['sales','L08f']]){
    const q=records[edition].open.scenes.find(s=>s.type===type)
    const a=records[edition].actions[type]
    const slots=run({...q,options:neutral(q.options)})[0].slots
    const read=options=>answerCounts({...a,options},type,a.choice,slots)
    assert.deepEqual(read(neutral(a.options)),a.options.map(x=>x.units))
    assert.equal(read(neutral(a.options).toReversed()),undefined)
  }
})

test('daily volumes and item examples stay attached to the appropriate side',()=>{
  const dates=['2026-02-01','2026-02-02','2026-02-03']
  const days=Object.fromEntries(dates.map((day,i)=>[day,{buy:i+1,sell:i}]))
  const calendar={type:'L02',dates,days,activeDays:3}
  const buy={units:6,items:[{name:path.name,render:path.render}]}
  const [activity,total,peak,collection]=run(calendar,{type:'L03',buy},{type:'L08',buy:{...buy,dates}},{type:'L14',familyCount:8,items:buy.items})
  assert.equal(activity.calendar.trading.all.total,9)
  assert.equal(activity.calendar.trading.buy.total,6)
  assert.equal(activity.calendar.trading.sell.count,2)
  assert.equal(activity.calendar.trading.all.longest,3)
  assert.equal(run({...calendar,days:{...days,[dates[0]]:{buy:-1,sell:2}}})[0].calendar,undefined)
  assert.equal(total.rows[0].items[0].name,path.name)
  assert.equal(peak.data.peakItems.sell.length,0)
  assert.equal(peak.data.peakItems.buy[0].name,path.name)
  assert.equal(collection.items[0].name,path.name)
})

test('TIE is not a three-card game, respects the 500 family limit',()=>{
  const q=n=>({type:'L04',mode:'TIE',quiz:false,options:Array.from({length:n},(_,i)=>({render:'s'+i,name:'Item '+i}))})
  for(const n of [4,500]){
    const question=run(q(n))[0]
    assert.equal(question.quiz,false)
    assert.equal(question.slots.length,n)
    assert.equal(run({...q(n),quiz:true}).length,0)
  }
  assert.equal(run(q(501)).length,0)
})
test('fractional execution prices preserve the journey and exact bargain difference',()=>{
  const example={...deal.example,ask:'103.005',paid:'100.001',signedUsd:'3.004'}
  const [bargain,journey]=run({...deal,example},{...path,purchaseUsd:example.paid,soldForUsd:'120.019'})
  assert.equal(bargain.deal.example.ask,10301)
  assert.equal(bargain.deal.example.delta,300)
  assert.equal(journey.path.sold,12002)
  assert.equal(run({...deal,example:{...example,signedUsd:'3.00'}}).length,0)
})

test('positive V1 only, original days, no invented bid, no repeat of L17',()=>{
  assert.equal(run(deal)[0].deal.example.offer,undefined)
  for(const [id,linked] of [['linked',true],['independent',false]]){
    const data=json(id).open
    const slides=project(data,id,true).scenes
    const value=slides.find(s=>s.id==='L08e').path
    assert.equal(value.linked,linked)
    assert.equal(value.profit,linked?1290:896)
    assert.equal(value.events.length,0)
  }
  assert.equal(run({...path,boughtOn:'LIS_SKINS'})[0].path.buy,'LIS-SKINS')
  const held={...path,type:'L17',tied:false,pairs:2,total:2}
  assert.deepEqual(run(held,{...path,sameAsL17:true}).map(s=>s.id),['L17'])
  assert.deepEqual(run(held,path).map(s=>s.id),['L17','L08e'])
  assert.deepEqual(run(held,shortIndependent).map(s=>s.id),['L17','L08e'])
  for(const invalid of [{profitUsd:null},{profitUsd:'0.00'},{profitUsd:'-9.00'},{profitUsd:'0.004'},
    {soldDate:'2026-02-29'},{fullDays:13},{events:[{date:'2026-03-26',type:'LISTED'}]}]){
    assert.deepEqual(run(deal,{...path,...invalid}).map(x=>x.id),['L08d'])
  }
})
test('render catalog is local, bound to the name and permits 200 characters',()=>{
  assert.equal(asset('demo-redline','USP-S | Kill Confirmed'),undefined)
  assert.equal(asset('https://invalid.test/item.png',path.name),undefined)
  assert.equal(asset('awp-dragon-lore','AWP | Dragon Lore'),'dragon')
  const name=path.name+' ('+'x'.repeat(197-path.name.length)+')'
  assert.equal(name.length,200)
  assert.equal(run({...path,name})[0].path.name,name)
  assert.equal(run({...path,name:name+' '}).length,0)
})
test('L05 requires a complete negative net, not the worst individual result',()=>{
  assert.equal(lossFor(draftOnly).total,-4260n*10n**13n)
  for(const patch of [{netUsd:'0.00'},{netUsd:'-55.00'},{netUsd:null},{resultsUsd:['-42.60']},{positive:0},{negativeUsd:null}])
    assert.equal(lossFor({...draftOnly,...patch}),undefined)
  assert.equal(lossFor({...draftOnly,units:1,positive:0,negative:1,positiveUsd:'0.00',negativeUsd:'-0.01',netUsd:'-0.01'}).total,-10_000_000_000_000n)
})

test('L13 · a December amount can win over November without a complete calendar month',()=>{
  const rows={'2026-11':{usd:'44.99',fullMonth:true},'2026-12':{usd:'45.00',fullMonth:false}}
  const read=()=>run({type:'L13',buy:{months:rows,leaders:['2026-12']}})
  assert.deepEqual(read()[0].data.money.buy.chart.records,[11])
  delete rows['2026-11'].usd
  assert.equal(read().length,0)
})
