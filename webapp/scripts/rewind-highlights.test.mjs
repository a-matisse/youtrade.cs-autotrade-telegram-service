import {test} from 'node:test'
import assert from 'node:assert/strict'
import {demoDays,summary} from '../src/rewind/daily.ts'
import {salesSample,soldFamilies,share,ranking,inventoryFor,peakFor,calendarMoney,monthly} from '../src/rewind/highlights.ts'

test('coverage is per side, positive partial days still count once',()=>{
  const full=demoDays('full',['buy','sell'])
  const gap=demoDays('gap',['buy','sell'])
  assert.deepEqual([gap.buy.total,gap.sell.total,gap.all.count],[1220,1183,234])
  assert.equal(peakFor(gap.sell),undefined)
  const partial=demoDays('gapBuy',['buy','sell'])
  assert.deepEqual(partial.sell,full.sell)
  assert.equal(partial.all.complete,false)
  assert.equal(peakFor(partial.buy),undefined)
  assert.equal(summary([{buy:2,sell:null}],'all').count,1)
  for(const fixture of ['missing','zeroGap']){
    const d=demoDays(fixture,['buy','sell'])
    assert.equal(d.buy.total,0)
    assert.equal(d.buy.complete,false)
    assert.equal(d.first,undefined)
    assert.deepEqual(d.sell,full.sell)
  }
})

test('peaks use the unrounded ratio before applying either gate',()=>{
  const data=demoDays('full',['buy','sell'])
  assert.deepEqual(peakFor(data.buy),{day:259,count:86,tied:false,comparison:13})
  assert.deepEqual(peakFor(data.sell),{day:291,count:42,tied:false,comparison:6})
  const peak=values=>peakFor(summary(values.map(buy=>({buy,sell:0})),'buy'))
  assert.equal(peak([3]),undefined)
  assert.equal(peak([8,1,1,1]).comparison,undefined)
  assert.equal(peak([4,2,2,2,1]).comparison,undefined)
  assert.equal(peak([4,2,2,1,1]).comparison,2)
  assert(peak([4,4,1]).tied)
})

test('December eligible, amounts in cents conserved, null never becomes a complete month',()=>{
  for(const side of ['buy','sell']){
    for(const mode of ['winter','spring','summer','autumn','tie','neutral','december']){
      const {chart,total}=calendarMoney(side,mode)
      assert.equal(total,side==='buy'?84352.4:89148.6)
      assert.equal(chart.values.length,12)
      if(mode==='december')assert.deepEqual(chart.records,[11])
      else assert.equal(chart.season,mode)
      if(mode==='tie')assert.equal(chart.records.length,2)
    }
    assert.equal(calendarMoney(side,'one').chart,undefined)
    assert.equal(calendarMoney(side,'gap').chart.values[2],null)
    assert.equal(calendarMoney(side,'gap').total,undefined)
  }
  const row=usd=>({usd,full:true,countKnown:true})
  assert.equal(monthly([row(0),row(null),row(10)],'buy').max,10)
  for(const extra of [row(null),row(-1),row(Infinity),{...row(5),countKnown:false},{usd:5}]){
    assert.equal(monthly([extra,row(10)],'buy'),undefined)
  }
  assert.deepEqual(monthly([{...row(100),full:false},row(9),row(3)],'sell').records,[0])
  for(const side of ['buy','sell']){
    const {chart,total}=calendarMoney(side,'december','gap')
    assert.equal(total,undefined)
    assert.deepEqual(chart.values.slice(1,5).map(v=>v!==null),[true,false,true,false])
    assert.equal(chart.max,chart.values[11])
    assert.equal(calendarMoney(side,'','single').chart,undefined)
  }
})

test('quiz leaders and ties come from verified family keys',()=>{
  for(const key of ['mixed','first','outside'])assert(ranking(inventoryFor(key).top).playable)
  for(const key of ['one','two','tie','many','once','unclassified'])assert(!ranking(inventoryFor(key).top??[]).playable)
  assert.deepEqual(ranking(inventoryFor('first').top).winners.map(f=>f.key),['kill'])
  assert(!inventoryFor('outside').top.some(f=>f.key==='kill'))
  assert.equal(ranking(inventoryFor('many').top).winners.length,3)
  assert.equal(inventoryFor('families').leaders,undefined)
  assert.equal(inventoryFor('model').families,undefined)
  assert.equal(inventoryFor('models').leaders.length,2)
})

test('all families, weapons only denominator, strict threshold before display rounding',()=>{
  const mixed=inventoryFor('mixed')
  assert.deepEqual([mixed.families,mixed.weapons,mixed.leaders[0].count],[438,1200,312])
  assert.equal(share(mixed.leaders[0].count,mixed.weapons),'26%')
  for(const count of [499,500])assert.equal(share(count,10000),undefined)
  assert.equal(share(501,10000),'5,01%')
  assert.equal(share(5001,100000),'> 5%')
  assert.equal(share(1,0),undefined)
})

test('sale leadership uses confirmed instances including table imports and rejects ambiguous history',()=>{
  const row={instance:1,key:'line',kind:'sale',table:true}
  const input=[row,row,{...row,instance:2},...['gone','cancel','relist'].map(kind=>({...row,instance:3,kind}))]
  assert.deepEqual(soldFamilies(input,true),[{key:'line',count:2}])
  assert.deepEqual(soldFamilies([...input,{...row,key:'blood'}],true),[])
  assert.deepEqual(soldFamilies(input,false),[])
  assert.equal(salesSample('table',true).playable,true)
  for(const mode of ['tie','triple','one','two','once','single','unknown','unknownBuy','unclassified']){
    assert.equal(salesSample(mode,true).playable,false)
  }
})
