import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {project,answerCounts,revealOutcomes} from '../src/rewind/projection.ts'
import {amount,familyFor,podiumFor,exact} from '../src/rewind/outcomes.ts'

const {open,actions}=JSON.parse(readFileSync(new URL('./rewind-examples/outcomes.json',import.meta.url)))
const run=scenes=>project({...open,scenes},open.edition,true)?.scenes??[]
const find=id=>open.scenes.find(s=>s.type===id)
test('Reader unlocks only matching trades and inserts released families before the poster',()=>{
  const before=run(open.scenes)
  const stale=structuredClone(actions[0].outcomes)
  stale[0].rows[0].slot=2
  assert.equal(revealOutcomes(before,stale),before)
  for(const answer of [actions[0],actions.None]){
    const after=revealOutcomes(before,answer.outcomes)
    const winner=after.find(s=>s.id==='L07').podium.rows[0]
    assert.equal(winner.purchase,exact('116'))
    assert.equal(winner.sale,exact('176.08'))
    assert.equal(before.find(s=>s.id==='L07').podium.rows[0].purchase,undefined)
    assert.deepEqual(after.map(x=>x.id),before.map(x=>x.id))
  }
  const sales=run([{...find('L04'),type:'L08f'},find('L09')])
  const released=[actions.None.outcomes[0],find('L06'),find('L05')]
  assert.deepEqual(revealOutcomes(sales,released).map(s=>s.id),['L08f','L05','L06','L07','L09'])
})

const loss=find('L05'),gain=find('L06'),rank=find('L07')

test('a second answer does not discard scenes released by the first',()=>{
  const before=run([find('L04'),{...find('L04'),type:'L08f'},find('L09')])
  const first=revealOutcomes(before,[loss])
  const second=revealOutcomes(first,[gain,rank])
  assert.deepEqual(second.map(s=>s.id),['L04','L08f','L05','L06','L07','L09'])
})

test('I outcomes, direct projection, one response and explicit skip',()=>{
  const scenes=run(open.scenes)
  assert.deepEqual(scenes.map(s=>s.id),open.scenes.map(s=>s.type))
  const quiz=scenes.find(s=>s.id==='L04')
  for(const choice of [0,null]){
    const a=actions[choice??'None']
    assert.deepEqual(answerCounts(a,'L04',choice,quiz.slots),a.options.map(x=>x.units))
  }
  assert.deepEqual(run([gain,rank]).map(x=>x.id),['L06','L07'])
  assert.deepEqual(run([{...loss,render:'missing'},rank]).map(x=>x.id),['L07'])
  assert.equal(run([{...gain,includesL08e:undefined}])[0].loss.journey,false)
  assert.equal(run([{...gain,includesL08e:true}])[0].loss.journey,true)
})

test('L05 and L06 preserve signs below one cent and never infer a chronological order',()=>{
  for(const positive of [false,true]){
    for(const units of [1,2,12,13]){
      const value=positive?'0.000000000000001':'-0.000000000000001'
      const raw={...loss,units,positive:+positive,negative:+!positive,flat:units-1,
        positiveUsd:positive?value:'0',negativeUsd:positive?'0':value,netUsd:value,resultsUsd:undefined}
      const family=familyFor(raw,positive)
      assert.equal(family.results,undefined)
      assert.match(amount(family.total),/меньше/)
      assert.equal(familyFor(raw,!positive),undefined)
      assert.equal(!!familyFor({...raw,resultsUsd:[value,...Array(units-1).fill('0')]},positive),units<=12)
      assert.equal(familyFor({...raw,resultsUsd:['0']},positive),undefined)
    }
  }
  for(const invalid of ['0.0000000000000001','1e3',' 1',null,1])assert.equal(exact(invalid),undefined)
})
test('neutral art preserves facts and rank, including a partial observed ranking',()=>{
  const absent={render:'neutral',name:'Скин без изображения',observedOnly:true}
  const family={...loss,...absent}
  const rows=rank.rows.map(r=>r.slot===2?{...r,...absent}:r)
  const ranking={...rank,rows,observedOnly:true}
  const [bad,top]=run([family,ranking])
  assert.equal(bad.loss.observedOnly,true)
  assert.equal(top.podium.observedOnly,true)
  assert.deepEqual(top.podium.rows.map(r=>r.rank),[1,2,2,4,5])
  assert.match(top.podium.rows[2].skin.url,/^data:image\/svg/)
  assert.equal(run([{...ranking,rows:rows.slice(0,1),totalUsd:'50'}])[0].podium.rows.length,1)
})

test('L07 totals, ranks, absence of unproven details and single duplicate',()=>{
  const valid=podiumFor(rank)
  assert.deepEqual(valid.rows.map(r=>r.rank),[1,2,2,4,5])
  assert.equal(valid.total,exact('134'))
  assert.equal(valid.rows[0].purchase,undefined)
  assert.equal(podiumFor({...rank,totalUsd:'135'}),undefined)
  for(const patch of [{rank:3},{slot:3},{profitUsd:'0'},{render:'unlisted'}]){
    const rows=rank.rows.map((r,i)=>i===2?{...r,...patch}:r)
    assert.equal(podiumFor({...rank,rows}),undefined)
  }
  const one={...gain,units:1,flat:0,positive:1,negative:0,positiveUsd:'50',negativeUsd:'0',netUsd:'50',resultsUsd:['50']}
  const single={...rank,rows:[rank.rows[0]],totalUsd:'50'}
  assert.deepEqual(run([one,single]).map(x=>x.id),['L06'])
  assert.deepEqual(run([one,{...single,rows:[{...rank.rows[0],fromL06:undefined}]}]).map(x=>x.id),['L06','L07'])
})
