import {test} from 'node:test'
import assert from 'node:assert/strict'
import {demoDays, demoSteam, date, summary} from '../src/rewind/daily.ts'

const both=['buy','sell']
test('distinct UTC days, first event preference, annual totals and peaks',()=>{
  const {all,buy,sell,days,first}=demoDays('full',both)
  assert.deepEqual([buy.count,sell.count,days.filter(d=>d.buy&&d.sell).length,all.count],[193,169,121,241])
  assert.deepEqual([buy.total,sell.total,all.total],[1248,1197,2445])
  assert.equal(date(first.day),'6 января')
  assert.equal(date(demoDays('full',['sell']).first.day),'2 января')
  assert.deepEqual(all.runs,[{from:133,to:155}])
  assert.deepEqual([date(133),date(155),all.longest],['14 мая','5 июня',23])
  assert.deepEqual([all.peaks,buy.peaks,sell.peaks],[[259],[259],[291]])
  assert.deepEqual(days[259],{buy:86,sell:3})
  for(const stats of [all,buy,sell]){
    assert.equal(stats.thresholds.at(-1),Math.max(...stats.values))
    assert.equal(stats.thresholds.length,new Set(stats.thresholds).size)
  }
  assert.equal(demoDays('second',both).all.count,232)
})

test('unknown coverage breaks streaks and forbids a record claim',()=>{
  const gap=demoDays('gap',both)
  assert.equal(gap.all.longest,9)
  assert.equal(gap.all.peaks.length,0)
  assert.equal(gap.all.values[142],null)
  assert.equal(gap.all.values[0],0)
  assert.equal(demoDays('start',both).first.fromStart,false)
  assert.equal(demoDays('unknown',both).first,undefined)
  assert.equal(summary([{buy:1,sell:null}],'all').complete,false)
  assert.equal(demoDays('full',[]).all.count,0)
  assert.equal(demoSteam('none'),undefined)
  assert.equal(demoSteam('zero').paid,0)
  assert.equal(demoSteam('short').complete,false)
  assert.equal(demoSteam('full').paid,217)
})

test('ties, record inside streak, single event',()=>{
  const ties=demoDays('ties',both).all
  assert.equal(ties.runs.length,2)
  assert.deepEqual(ties.peaks,[75,138])
  const overlap=demoDays('overlap',both).all
  assert.ok(overlap.runs.some(r=>r.from<=overlap.peaks[0]&&r.to>=overlap.peaks[0]))
  assert.equal(demoDays('single',both).all.total,1)
  assert.equal(demoDays('single',['sell']).first.side,'sell')
})

test('fixture contract only: one execution via Bargain and two profiles on one UTC day',()=>{
  const events=[
    ['a','buy',1,'2026-03-15T21:15:00-03:00','Bargain'],
    ['a','buy',1,'2026-03-16T00:15:00Z','execution'],
    ['b','buy',2,'2026-03-16T08:00:00Z'],
    ['c','buy',2,'2026-03-16T10:00:00Z'],
    ['d','sell',1,'2026-03-16T12:00:00Z'],
    ['e','sell',2,'2026-03-17T01:00:00+02:00'],
  ]
  const unique=[...new Map(events.map(e=>[e[0],e])).values()]
  const dates=new Set(unique.map(e=>new Date(e[3]).toISOString().slice(0,10)))
  const fixture=demoDays('oneDay',both)
  assert.deepEqual([...dates],['2026-03-16'])
  assert.equal(date(fixture.first.day),'16 марта')
  assert.equal(fixture.all.total,unique.length)
  assert.equal(fixture.all.count,dates.size)
  assert.equal(fixture.all.longest,0)
  for(const side of both)assert.equal(fixture[side].total,unique.filter(e=>e[1]===side).length)
})
