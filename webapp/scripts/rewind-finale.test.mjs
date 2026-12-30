import test from 'node:test'
import assert from 'node:assert/strict'
import {commonProjection,inventory,tradersResult,privateMatches,saving} from '../src/rewind/common.ts'
import {assignments,unfold} from '../src/rewind/unfold.ts'
import {arrange,accept,turn,fits} from '../src/rewind/packing.ts'
import {sequence,silhouette} from '../src/rewind/silhouette.ts'

const result={type:'G19',resultUsd:'11621.6930',matched:7,scope:'MATCHED'}
const items=[
  ['PISTOL','usp-s-kill-confirmed','USP-S | Kill Confirmed'],
  ['RIFLE','ak-47-bloodsport','AK-47 | Bloodsport'],
  ['SNIPER','awp-asiimov','AWP | Asiimov'],
  ['KNIFE','talon-knife-blue-steel','★ Talon Knife | Blue Steel'],
].map(([category,render,name])=>({category,render,name}))
const bag={type:'G06',pricedOnly:false,items}
const period={from:'2026-01-01T00:00:00Z',until:'2026-12-28T00:00:00Z',zone:'UTC'}
const open=(...scenes)=>commonProjection({state:'READY',scenes,period,matchedCategories:['KNIFE']})

test('G19 · exact decimal gate before rounding, exact count, disclosure scope',()=>{
  for(const resultUsd of ['9999.99','9999.9999','10000.00','0','-114000',null,'16.6230',10001,'1e10','Infinity','10000.','+10001',' NaN']){
    assert.equal(open({...result,resultUsd}),undefined)
  }
  for(const resultUsd of ['10000.0001','10000.01','10000.000000000000000001']){
    assert.equal(saving(open({...result,resultUsd}).result.resultUsd).rounded,10000)
  }
  for(const matched of [0,-1,'7',1.1,1e20])assert.equal(tradersResult({...result,matched}),undefined)
  for(const scope of ['UNKNOWN','ALL ',null])assert.equal(tradersResult({...result,scope}),undefined)
  assert.equal(open({...result,scope:'ALL'}).result.scope,'ALL')
  assert.equal(saving(open(result).result.resultUsd).rounded,11622)
})
test('G06 keeps five confirmed categories including repeated neutral art',()=>{
  const row={category:'GLOVES',render:'neutral'}
  const result=inventory({...bag,classifiedOnly:true,items:[...items.slice(0,3),{...items[3],render:'neutral'},row]})
  assert.equal(result.items.length,5)
  assert.equal(result.items[4].name,'Перчатки')
  assert.equal(new Set(result.items.map(item=>item.id)).size,5)
  assert.equal(result.classifiedOnly,true)
})

test('G06 · preserve order, exclude ambiguous or missing winners without substituting, keep G19',()=>{
  assert.deepEqual(inventory({...bag,items:items.toReversed()}).items.map(v=>v.category),items.map(v=>v.category))
  const missing={...items[3],render:'https://invalid.invalid/a.webp'}
  assert.equal(inventory({...bag,pricedOnly:true,items:[...items.slice(0,3),missing]}).items.length,3)
  const duplicate={category:'KNIFE',render:'m9-bayonet-lore',name:'★ M9 Bayonet | Lore'}
  assert.equal(inventory({...bag,items:[...items,duplicate]}).items.length,3)
  assert.equal(inventory({...bag,items:items.slice(1,3)}),undefined)
  assert.equal(open({...bag,items:[]},result).result.matched,7)
  assert.equal(open(bag).inventory.items.length,4)
  assert.equal(open(bag,{...result,resultUsd:'10000'}).result,undefined)
  assert.equal(open(),undefined)
})
test('G06b · private, same edition, verified categories only, guest ignores personal fields',()=>{
  const facts={state:'READY',kind:'private',edition:'one',matchedCategories:['KNIFE']}
  assert.deepEqual(privateMatches(facts,'one'),['KNIFE'])
  assert.equal(privateMatches(facts,'two'),undefined)
  assert.equal(privateMatches({...facts,kind:'guest'},'one'),undefined)
  assert.deepEqual(privateMatches({...facts,matchedCategories:[]},'one'),[])
  for(const matchedCategories of [undefined,null,['KNIFE','KNIFE'],['OTHER']])assert.equal(privateMatches({...facts,matchedCategories},'one'),undefined)
  assert(!JSON.stringify(open(bag)).includes('matchedCategories'))
})
test('G12 → G06 · reserve exact matches before assigning vacancies, including interruption',()=>{
  assert.deepEqual(assignments(['a','b','c','d'],['c','b','x']),[2,1,0,undefined])
  assert.deepEqual(assignments(['a','b'],[]),[undefined,undefined])
  assert.deepEqual(assignments(['a','a','a'],['x','a']),[1,0,undefined])
  assert.equal(unfold({querySelector:()=>null},{}),undefined)
})
test('G06 · repeat, interruption, restart, independent of translation or slot order',()=>{
  const shape=(...r)=>r.flatMap((line,y)=>[...line].flatMap((v,x)=>v==='1'?[{x:x+1,y:y+1,w:1,h:1}]:[])).reverse()
  const two=shape('11111','00011','11111','111','0111')
  const zero=shape('0111','11011','11011','11011','0111')
  const seven=shape('11111','11111','00011','0111','0111')
  const y=shape('11011','11011','11011','0111','0111')
  const t=shape('111111','111111','0011','0011','0011').map(p=>({...p,x:p.x-1}))
  const other=shape('11')
  const play=(...boards)=>boards.reduce(sequence,{})
  assert.equal(play(two,other,two,zero,other,two,seven).effect,'2027')
  assert.equal(play(two,zero,y,t).effect,'YT')
  assert.equal(play(two,zero,y,t,two,seven).effect,undefined)
  const state=play(two,zero,two,seven)
  assert.equal(sequence(sequence(state,other),seven),state)
})
test('G06 · legal moves from actual visible dimensions to a two, no initial effect',()=>{
  let list=arrange([[482,241],[648,178],[492,183],[464,325]].map((box,id)=>({id:String(id),box})))
  assert.equal(silhouette(list),undefined)
  for(const [i,x,y,rotate] of [[3,1,3],[2,2,5],[0,4,1,true],[1,1,1]]){
    const piece={...rotate?turn(list[i],1):list[i],x,y}
    assert(fits(list,piece))
    list=accept(list,piece)
  }
  assert.equal(silhouette(list),'2')
})
