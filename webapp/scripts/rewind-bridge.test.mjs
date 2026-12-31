import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {answerCounts,holdingProjection,project} from '../src/rewind/projection.ts'
import {readPictures,storyPortrait} from '../src/rewind/catalog.ts'
import {presentHolding} from '../src/rewind/saleTime.ts'

test('Placeholder images cannot identify real trades',()=>{
  for(const ref of [storyPortrait('demo-a','Test | Item a'),storyPortrait('imageb','Finish b')]){
    assert.equal(ref.local,undefined)
    assert.equal(ref.skin.illustration,true)
  }
})

const {open}=JSON.parse(readFileSync(new URL('../src/rewind/browser.json',import.meta.url)))
const item={type:'L17',name:'USP-S | Kill Confirmed',render:'demo-kill-confirmed',acquiredDate:'2026-09-07',soldDate:'2026-09-15',
  fullDays:7,pairs:2,total:2,tied:false}
const held=(changes={},allowed=true)=>holdingProjection({...item,...changes},allowed)
const exact=(acquired,sold,days=7)=>presentHolding({acquired,sold,days,included:2,total:2,verified:true,render:'kill'},true)

test('check28 · route follows projection and unit count does not imply dollars',()=>{
  const result=project(open,'february',true)
  assert.deepEqual(result.scenes.map(s=>s.id),['L01','L02','L03'])
  assert.equal(result.scenes[1].days,2)
  assert.deepEqual(result.scenes[2].rows,[{side:'sell',units:2,price:undefined}])
  assert.equal(project(open,'other',true),undefined)
  assert.equal(project(open,'february',false),undefined)
  for(const dates of [['2026-02-27','2026-02-27'],['2026-02-28','2026-03-01'],['2026-02-28','2026-02-30']]){
    assert.equal(project({...open,scenes:[{...open.scenes[1],dates}]},'february',true),undefined)
  }
  const scene={type:'L03',sell:{units:1,totalUsd:'0.00'},buy:null}
  assert.equal(project({...open,scenes:[{type:'L99'},scene]},'february',true).scenes[0].rows[0].price,0)
})
test('calendar splits require an exact union and avatar URLs require a Steam origin',()=>{
  const read=s=>project({...open,scenes:[s]},open.edition,true).scenes[0]
  const calendar=open.scenes[1],buyDates=calendar.dates.slice(0,1),sellDates=calendar.dates
  assert.deepEqual(read({...calendar,buyDates,sellDates}).buyDates,buyDates)
  assert.equal(read({...calendar,buyDates,sellDates:buyDates}).buyDates,undefined)
  const url='https://avatars.steamstatic.com/'+'a'.repeat(40)+'_full.jpg'
  const avatarUrls=[url,url+'?token',url.replace('com','com.example'),null,url.replace('https','http'),url]
  assert.deepEqual(read({type:'L08g',accounts:5,basis:'SERVICE',avatarUrls}).avatarUrls,[url,'','','',''])
})

test('priced subtotal never replaces the full volume',()=>{
  const row=sell=>project({...open,scenes:[{type:'L03',sell}]},open.edition,true).scenes[0].rows[0]
  const partial={units:4,totalUsd:null,priced:3,knownUsd:'127.002'}
  assert.deepEqual(row(partial),{side:'sell',units:4,price:undefined,subtotal:{units:3,usd:127.002}})
  assert.equal(row({...partial,knownUsd:'0'}).subtotal.usd,0)
  for(const invalid of [{priced:0},{priced:4},{priced:5},{priced:1.5},{knownUsd:'-1'},{knownUsd:null},{totalUsd:'130.00'}]){
    assert.equal(row({...partial,...invalid}).subtotal,undefined)
  }
})
test('verified peak, Steam subscription, postcard and aggregate coexist without a portrait',()=>{
  const scenes=[
    {type:'L08',sell:{units:3,dates:['2026-02-02'],comparison:[6,4]}},
    {type:'L08a',count:10,showAggregate:true,example:null,fullSaving:false,signedUsd:null},
    {type:'L08g',basis:'SERVICE',accounts:2,longestFullDays:10},
    {type:'L09',activeDays:3,supportDays:13,sharedDays:2,togetherDays:14},
  ]
  const result=project({...open,scenes},open.edition,true).scenes
  assert.deepEqual(result.map(s=>s.id),['L08','L08d','L08g','L09'])
  assert.equal(result[0].data.peaks.sell.count,3)
  assert.equal(result[1].deal.count,10)
  assert.equal(result[1].deal.sum,undefined)
  assert.equal(result[2].paid,10)
  assert.equal(result[3].days,14)
  assert.equal(project({...open,scenes:[{...scenes[1],showAggregate:false}]},open.edition,true),undefined)
})
test('record among priced items keeps its scope on open and export',()=>{
  for(const type of ['L12','L16']){
    const scene={type,name:item.name,render:item.render,priceUsd:'10.22',currency:'USD',date:'2026-02-15',tied:1}
    const read=observedOnly=>project({...open,scenes:[{...scene,observedOnly}]},open.edition,true)?.scenes[0].award
    assert.equal(read(true).range,'Среди сделок с известной ценой')
    assert.equal(read(undefined).range,undefined)
    assert.equal(read('false'),undefined)
  }
})
test('L09 uses unique days and rejects inconsistent modern data without legacy fallback',()=>{
  const card=fields=>project({...open,scenes:[{type:'L09',...fields}]},open.edition,true)?.scenes[0]
  const both={activeDays:2,supportDays:2,sharedDays:1,togetherDays:3}
  assert.deepEqual(card({supportDays:2,togetherDays:2}),{id:'L09',days:2,support:true})
  assert.deepEqual(card(both),{id:'L09',days:3,support:true})
  assert.deepEqual(card({activeDays:2,togetherDays:2}),{id:'L09',days:2})
  assert.deepEqual(card({activeDays:2}),{id:'L09',days:2})
  for(const togetherDays of [null,undefined,0,2,4,2.5,'3'])
    assert.equal(card({...both,togetherDays}),undefined)
  assert.equal(card({...both,tradeDates:['2026-02-01','2026-02-01']}),undefined)
})

test('Private WebP references are bound to their view, name and action',async()=>{
  const name='StatTrak™ AK-47 | Bloodsport',render='a'.repeat(64)
  const skin={id:render,name,url:'verified-in-this-view'}
  const known=new Map([[render,skin]])
  const example={name,render,ask:'103.00',paid:'100.00',signedUsd:'3.00'}
  const scene={type:'L08a',count:3,example}
  const body={...open,scenes:[scene]}
  const pictures=await readPictures(body,known)
  const deal=project(body,open.edition,true,pictures).scenes[0].deal
  assert.equal(deal.example.skin,skin)
  assert.equal(deal.example.render,render)
  assert.equal(deal.sum,undefined)
  assert.equal(project(body,open.edition,false,pictures),undefined)
  assert.equal(project(body,open.edition,true),undefined)
  assert.equal(project({...open,scenes:[{...scene,example:{...example,name:'AK-47 | Bloodsport'}}]},open.edition,true,pictures),undefined)
  const first={type:'L01',name,render}
  assert.equal((await readPictures({scenes:[first]},known)).size,0)
  assert.equal((await readPictures(first,known,'L01')).get(render),skin)
  const podium={type:'L07',rows:[{name,render}]}
  assert.equal((await readPictures({type:'L04',outcomes:[podium]},known,'L04')).get(render),skin)
  for(const type of ['L12','L16','L05','L06','L17','L08e','L08c','L18']){
    const dto={type,name,render}
    assert.equal((await readPictures({scenes:[dto]},known)).get(render),skin)
    assert.equal((await readPictures({...dto,images:{[render]:'invalid'}},known,type)).get(render).illustration,true)
  }
})

test('Steam display fallback requires a verified economy image and successful decode',async t=>{
  const url='https://community.akamai.steamstatic.com/economy/image/test_1'
  const hash=value=>createHash('sha256').update(value).digest('hex')
  const read=(src,render=hash(src))=>readPictures({images:{[render]:src},
    scenes:[{type:'L08a',example:{render,name:'Test'}}]})
  const seen=[]
  globalThis.Image=class {
    naturalWidth=120
    naturalHeight=80
    async decode(){seen.push(this.src);if(this.src!==url)throw Error('broken')}
  }
  t.after(()=>{delete globalThis.Image})
  const request=t.mock.method(globalThis,'fetch',async()=>{throw new TypeError('CORS')})
  assert.deepEqual((await read(url)).get(hash(url)).box,[120,80])
  assert.equal((await read(url+'x',hash(url))).get(hash(url)).illustration,true)
  assert.match((await read(url+'x')).get(hash(url+'x')).url,/^data:image\/svg/)
  const other=url.replace('economy','other')
  assert.match((await read(other)).get(hash(other)).url,/^data:image\/svg/)
  request.mock.mockImplementation(async()=>new Response(null,{status:404}))
  assert.match((await read(url)).get(hash(url)).url,/^data:image\/svg/)
  assert.deepEqual(seen,[url,url+'x'])
  const record={type:'L12',render:hash(url),name:'Verified item'}
  const broken=await readPictures({scenes:[record],images:{[record.render]:url}})
  assert.match(broken.get(record.render).url,/^data:image\/svg/)
  assert.equal(broken.get(record.render).name,record.name)
  assert.equal((await readPictures({scenes:[record],images:{[record.render]:url+'x'}})).get(record.render).illustration,true)
})

test('7 days 2 hours across 8 calendar days, ISO timestamps remain exact',()=>{
  assert.equal(exact('2026-09-07T23:00:00Z','2026-09-15T01:00:00Z').days,7)
  assert.equal(held().days,7)
  assert.equal((held().end-held().start)/86400000,8)
  assert.equal(exact('2026-09-07T23:00:00Z','2026-09-15T01:00:00Z',8),undefined)
  assert.equal(exact('2026-09-07T23:00:00Z','2026-09-14T22:00:00Z',6),undefined)
  assert.equal(exact('2026-09-07T23:00:00.000000001Z','2026-09-14T23:00:00Z'),undefined)
  assert.equal(exact('2026-09-07','2026-09-14T00:00:00Z'),undefined)
})
test('L17 · month and year boundaries, two pairs and access',()=>{
  assert.equal(held({acquiredDate:'2026-01-28',soldDate:'2026-02-05'}).days,7)
  assert.match(held({acquiredDate:'2029-12-27',soldDate:'2030-01-04'}).title,/встретили/)
  assert.equal(held({total:null}).days,7)
  assert.equal(held({},false),undefined)
  for(const c of [{pairs:1},{pairs:2.5},{total:1},{fullDays:6},{fullDays:9},{fullDays:7.1},{fullDays:'7'},
    {render:'other'},{name:''},{acquiredDate:'2026-02-30'},{soldDate:'2026-09-01'},{soldDate:'2026-09-15T00:00:00Z'}])
    assert.equal(held(c),undefined)
  assert.equal(project({...open,scenes:[item]},open.edition,true),undefined)
})
test('reveal binds question, slots, render and choice',()=>{
  const slots=['demo-lore','demo-asiimov','demo-redline'].map((render,slot)=>({render,name:render,slot}))
  const options=slots.map((x,i)=>({...x,units:i+1,leader:i===2}))
  for(const type of ['L04','L08f']){
    const body={type,choice:null,options}
    assert.deepEqual(answerCounts(body,type,null,slots),[1,2,3])
    assert.equal(answerCounts(body,type,0,slots),undefined)
    assert.equal(answerCounts({...body,options:options.slice().reverse()},type,null,slots),undefined)
    assert.equal(answerCounts({...body,options:slots},type,null,slots),undefined)
  }
})

test('aliases, missing CDN and changed alternatives remain bound to the current projection',async t=>{
  const main='https://cdn.steamstatic.com/first'
  const spare='https://cdn.steamstatic.com/second'
  const render=createHash('sha256').update(main).digest('hex')
  const names=['Test | Variant','StatTrak™ Test | Variant']
  const options=names.map(name=>({name,render}))
  const body={images:{[render]:main},scenes:[{type:'L08f',options}],
    imageAlternatives:{[render]:['https://invalid.test/other',spare]}}
  globalThis.Image=class {
    naturalWidth=64
    naturalHeight=32
    async decode(){if(this.src!==spare)throw Error('missing')}
  }
  t.after(()=>{delete globalThis.Image})
  const attempts=[]
  t.mock.method(globalThis,'fetch',async url=>{attempts.push(url);throw new TypeError('CORS')})
  const pictures=await readPictures(body)
  const aliases=names.map(name=>storyPortrait(render,name,pictures))
  assert.deepEqual(attempts,[main,spare])
  assert.deepEqual(aliases.map(ref=>ref.skin.url),[spare,spare])
  assert.notEqual(aliases[0].id,aliases[1].id)
  assert.equal(storyPortrait(render,'undeclared',pictures),undefined)
  const next=await readPictures({...body,imageAlternatives:{}},pictures)
  assert.match(next.get(render).url,/^data:image\/svg/)
  assert.deepEqual(attempts,[main,spare,main])
  assert.equal((await readPictures({...body,images:{[render]:spare}},pictures)).get(render).illustration,true)
  assert.equal(storyPortrait('neutral','Souvenir AWP | Redline (Field-Tested)').local,'line')
  assert.equal(storyPortrait('neutral','AWP | Redline 2').local,undefined)
})

test('L03, L08 and L14 keep individual fallback ornaments without leaking unverified alternatives',async t=>{
  const render='c'.repeat(64)
  const items=['AWP | Winter','★ Hand Wraps | Snow','Knife | Ice'].map(name=>({render,name}))
  const scenes=[{type:'L03',buy:{units:5,items}},{type:'L14',familyCount:9,items},
    {type:'L08',sell:{units:5,dates:['2026-02-15'],items}}]
  const response={...open,scenes,imageAlternatives:{[render]:['https://cdn.steamstatic.com/unused']}}
  const request=t.mock.method(globalThis,'fetch',async()=>{throw Error('unverified')})
  const pictures=await readPictures(response)
  const [totals,collection,peak]=project(response,open.edition,true,pictures).scenes
  for(const refs of [totals.rows[0].items,collection.items,peak.data.peakItems.sell]){
    assert.deepEqual(refs.map(v=>v.name),items.map(v=>v.name))
    assert.equal(new Set(refs.map(v=>v.skin.url)).size,3)
    assert.ok(refs.every(o=>o.skin.illustration))
  }
  await readPictures(response,pictures)
  assert.equal(request.mock.callCount(),0)
})
