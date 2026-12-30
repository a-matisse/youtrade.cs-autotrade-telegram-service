import {test} from 'node:test'
import assert from 'node:assert/strict'
import {saleSample,mostExpensive,purchaseSample,nightFacts,nightShare,nightSampleFor,dealSample,summarizeDeals} from '../src/rewind/purchase.ts'
import {bargainTiming} from '../src/rewind/sequence.ts'

test('maximum paid, tie, partial period and absent render',()=>{
  assert.equal(purchaseSample('low').price,30)
  assert.equal(purchaseSample('fraction').price,30.27)
  assert.equal(purchaseSample('short').title,'Покупка периода')
  assert.equal(purchaseSample('tie').tied,true)
  assert.equal(purchaseSample('unknown'),undefined)
  assert.equal(purchaseSample('',true),undefined)
  const winner={key:'b',paid:10,confirmed:true,render:'lore',day:1}
  assert.equal(mostExpensive([winner,{...winner,paid:50,confirmed:false}]).price,.1)
  assert.equal(mostExpensive([winner,{...winner,paid:50,render:undefined}]),undefined)
})
test('UTC boundary and evidence for the personal night shift',()=>{
  const event={kind:'auto',confirmed:true,second:0}
  const base=Array(9).fill(event)
  for(const row of [{kind:'manual'},{kind:'sell'},{kind:null},{second:null},{second:21600},{confirmed:false}]){
    assert.equal(nightFacts([...base,{...event,...row}]),undefined)
  }
  const shift=nightFacts([...base,{...event,second:21599},{...event,second:21600}])
  assert.deepEqual([shift.night,shift.auto],[10,11])
  assert.equal(nightSampleFor('nine'),undefined)
  assert.equal(nightSampleFor('ten').night,10)
  assert.equal(nightSampleFor('eleven').night,11)
  assert.equal(nightSampleFor('missing').complete,false)
  assert.equal(nightSampleFor('partial').complete,false)
})
test('shares are classified before display rounding',()=>{
  assert.equal(nightShare(10,101),undefined)
  assert.match(nightShare(10,100),/10%/)
  assert.match(nightShare(286,1144),/Ровно четверть/)
  assert.match(nightShare(285,1144),/Примерно каждая четвёртая/)
  assert.match(nightShare(40,200),/Каждая пятая/)
  assert.match(nightShare(10,30),/Каждая третья/)
  assert.match(nightShare(50,100),/50%/)
  assert.match(nightShare(51,100),/сова/)
})
test('Bargain sums unique confirmed negotiations, with signs, never reads an offer ID as a price',()=>{
  for(const mode of ['direct','cancel','none'])assert.equal(dealSample(mode),undefined)
  const d=dealSample('counter')
  assert.deepEqual([d.example.delta,d.sum,d.count,d.known],[300,184237,427,427])
  assert.equal(dealSample('partial').known,301)
  assert.equal(dealSample('unknown').sum,undefined)
  assert.equal(dealSample('zero').sum,0)
  assert.equal(dealSample('negative').sum,-40)
  const one={kind:'bargain',id:'a',ask:500,paid:300,render:'kill',acceptedOffer:98}
  const two={...one,id:'b',ask:260}
  const three={...one,id:'c',ask:300}
  const results=summarizeDeals([one,one,two,three,{...one,id:'d',kind:'direct'},{...one,id:'e',kind:'cancel'}])
  assert.deepEqual([results.count,results.sum,results.example.offer],[3,160,undefined])
  const bid={...one,id:'x',offer:200,counter:300}
  for(const rows of [[one,bid],[bid,one]])assert.equal(summarizeDeals(rows).example.id,'x')
})
test('repeat gate follows the last visible effect for each branch',()=>{
  for(const [mode,end] of Object.entries({counter:9250,first:8000,short:6800,single:4700,total:1600,negative:1600,unknown:1600})){
    const t=bargainTiming(dealSample(mode))
    assert.equal(t.end,end)
    assert.equal(t.textAt+450,end)
    if(t.aggregate)assert.equal(t.countAt+1650,t.textAt)
  }
})

test('only eligible winners supply the price and render for both nominations',()=>{
  for(const sample of [purchaseSample,saleSample]){
    assert.equal(sample('tie',true).render,'kill')
    assert.equal(sample('unknown',false),undefined)
    assert.equal(sample('standard',true),undefined)
  }
  assert.equal(saleSample('tie',true).price,3184.21)
  assert.equal(saleSample('tie',true).day,292)
  assert.equal(saleSample('short').title,'Продажа периода')
  assert.equal(saleSample('table').render,'blood')
  for(const kind of ['cancel','listed','gone'])assert.equal(saleSample(kind),undefined)
})
test('a counter without an initial offer is not a dialogue or a positive total',()=>{
  const prices=bargainTiming(dealSample('pricesOnly'))
  assert.equal(prices.counter,false)
  assert.equal(prices.end,6800)
  for(const [key,value] of [['netZero',0],['netNegative',-40]]){
    const deals=dealSample(key)
    assert.equal(deals.example.delta,300)
    assert.equal(deals.sum,value)
    assert.equal(bargainTiming(deals).end,9250)
  }
})
