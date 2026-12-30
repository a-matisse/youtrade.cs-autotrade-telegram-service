import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {appendFileSync,readFileSync,unlinkSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {fixture,local,packet} from './fixture.mjs'
import {handler,loadDraft} from './server.mjs'
import {liveSettings} from './delivery.mjs'

const message = {text:'🔥 Тест & проверка',entities:[{type:'bold',offset:3,length:4}],
  button:{label:'Открыть',url:'https://example.invalid/path?a=1&b=2#top'}}
const base = packet(message)
const control = () => ({request:randomUUID()})
const confirm = r => ({proof:r.proof,reviewed:'yes'})
const self = (d,item=base) => d.action('self',item,control())
const start = (d,r,item=base) => d.action('send',item,confirm(r))
const status = (d,item=base) => d.action('status',item)
const make = (item=base) => {
  const f = fixture()
  f.item = item
  return f
}
const busy = {ok:false,error_code:429,parameters:{retry_after:3}}

test('K campaign and expected.json, same handler, no source required for one self test',async()=>{
  const path = process.env.TEST_CAMPAIGN
  const draft = loadDraft(path)
  const {text,entities,button,png} = draft
  const bytes = Buffer.from(png,'base64')
  const file = new File([bytes],'photo.png',{type:'image/png'})
  const item = packet({text,entities,button},file)
  const {photo,...actual} = item.draft
  assert.deepEqual(actual,JSON.parse(readFileSync(join(path,'expected.json'))))
  const f = make(item)
  const delivery = f.open()
  const mock = handler({draft,delivery})
  const offline = handler({draft})
  const form = new FormData()
  form.set('message',JSON.stringify(item.message))
  form.set('photo',file)
  assert.equal((await local(offline,'/check',form)).status,200)
  assert.equal((await local(offline,'/self',form)).status,404)
  assert.equal((await local(offline,'/photo.png')).status,404)
  for (const headers of [{host:'other'},{origin:'http://example.invalid'},{'x-publisher':''},{'sec-fetch-site':'cross-site'}])
    assert.equal((await local(mock,'/self',form,headers)).status,403)
  form.set('request',randomUUID())
  form.set('chat_id','1010')
  assert.equal((await local(mock,'/self',form)).status,400)
  form.delete('chat_id')
  form.delete('photo')
  assert.equal((await local(mock,'/self',form)).status,400)
  assert.equal(f.calls.length,0)
  form.set('photo',file)
  const result = JSON.parse((await local(mock,'/self',form)).body)
  assert.equal(result.trial,'sent')
  assert.equal(result.reason,'source')
  assert.equal(result.proof,undefined)
  await local(mock,'/self',form)
  assert.equal(f.calls.length,1)
  const [{method,form:sent}] = f.calls
  assert.equal(method,'sendPhoto')
  assert.equal(sent.get('chat_id'),f.settings.owner)
  assert.equal(sent.get('parse_mode'),'HTML')
  assert.equal(sent.get('caption'),actual.caption)
  assert.deepEqual(JSON.parse(sent.get('reply_markup')),actual.reply_markup)
  assert.ok(bytes.equals(Buffer.from(await sent.get('photo').arrayBuffer())))
  assert.equal(sent.has('allow_paid_broadcast'),false)
  f.ids([f.settings.owner,'1010'])
  const r = await delivery.action('status',item,{request:form.get('request')})
  assert.equal(r.total,1)
  assert.equal(f.calls.length,1)
  await start(delivery,r,item)
  await delivery.task
  assert.equal(f.calls.length,2)
  assert.ok(f.calls.slice(1).every(c=>c.form.get('photo')==='reusable'))
  assert.equal((await status(delivery,item)).counts.sent,1)
})

test('05B.1 synthetic profiles map to two unique recipients, explicit status after source setup',async()=>{
  const cases = JSON.parse(readFileSync(join(process.env.TEST_CAMPAIGN,'../evidence/05B.1/delivery-cases.json')))
  const f = make()
  const d = f.open()
  const ticket = control()
  const r = await d.action('self',base,ticket)
  assert.equal(r.reason,'source')
  const ids = new Map()
  const allowed = [], denied = []
  for (const row of cases.audience) {
    if (!ids.has(row.recipient)) ids.set(row.recipient,String(3000+ids.size))
    const id = ids.get(row.recipient)
    allowed.push(id)
    if (row.blocked || row.optedOut) denied.push(id)
  }
  f.ids(allowed)
  f.deny(denied)
  const ready = await d.action('status',base,ticket)
  assert.equal(ready.total,cases.expectedRecipients.length)
  await start(d,ready)
  await d.task
  const actual = f.calls.slice(1).map(c=>c.form.get('chat_id'))
  assert.ok(actual.length===cases.expectedRecipients.length &&
    cases.expectedRecipients.every(key=>actual.includes(ids.get(key))))
  assert.equal((await status(f.open())).phase,'done')
})

test('mismatched bot or missing photo receipt cannot authorize or fall back to text',async()=>{
  const item = packet(message,new File(['test'],'fixture.png',{type:'image/png'}))
  const f = make(item)
  f.ids(['2101'])
  const d = f.open()
  f.settings.username = 'OtherBot'
  await assert.rejects(self(d,item))
  assert.equal(f.calls.length,0)
  f.settings.username = d.username
  f.respond = r=>{delete r.result.photo;return r}
  assert.equal((await self(d,item)).trial,'unknown')
  assert.ok(f.calls.length===1 && f.calls[0].method==='sendPhoto')
})

test('journal disappearance fails closed before calling a recipient',async()=>{
  const f=make()
  f.ids(['3101'])
  const d=f.open()
  const r=await self(d)
  unlinkSync(d.log.path)
  await assert.rejects(start(d,r))
  assert.equal(f.calls.length,1)
  assert.equal((await status(d)).reason,'journal')
})

test('exclude invalid, group and own addresses, fail closed for malformed exclusions',async()=>{
  assert.throws(()=>liveSettings({}))
  const f = make()
  const d = f.open()
  for (const invalid of ['-123','0','+10','1,2','1.2','99999999999999999','abc']) {
    f.ids([invalid])
    assert.equal((await self(d)).reason,'empty')
  }
  f.ids([f.settings.owner,f.settings.bot])
  assert.equal((await self(d)).reason,'empty')
  f.deny(['-1'])
  assert.equal((await self(d)).reason,'source')
  assert.ok(f.calls.every(c=>c.form.get('chat_id')===f.settings.owner))
})

test('proof binds exact fields, file bytes, owner, bot, one run and explicit review',async()=>{
  const photo = new File(['image'],'image.png',{type:'image/png'})
  const item = packet(message,photo)
  const f = make(item)
  f.ids(['2011','2012'])
  const d = f.open()
  await assert.rejects(start(d,{proof:randomUUID()},item))
  const r = await self(d,item)
  await assert.rejects(d.action('send',item,{proof:r.proof}))
  for (const changed of [
    packet({...message,text:message.text+'!'},photo),packet({...message,entities:[]},photo),
    packet({...message,button:{...message.button,label:'Далее'}},photo),
    packet({...message,button:{...message.button,url:message.button.url+'2'}},photo),
    packet(message,new File(['changed'],'image.png',{type:'image/png'})),base])
    await assert.rejects(start(d,r,changed))
  await assert.rejects(start(f.open(),r,item))
  f.settings.owner='3001'
  await assert.rejects(self(f.open(),item))
  f.settings.owner='1002'
  f.settings.bot='3002'
  await assert.rejects(start(f.open(),r,item))
  f.settings.bot='1001'
  const attempts = await Promise.allSettled([start(d,r,item),start(d,r,item)])
  assert.equal(attempts.filter(a=>a.status==='fulfilled').length,1)
  await d.task
  await assert.rejects(start(d,r,item))
  await assert.rejects(self(f.open(),item))
  assert.equal(f.calls.length,3)
})

test('fixed audience, new exclusions during retry_after, duplicates, 403 and definitive rejection',async()=>{
  const f = make()
  f.ids([f.settings.owner,'2001','2001','2002','2003','2004','2005','2006','2007','2008'])
  f.deny(['2002','2003'])
  const d = f.open()
  const r = await self(d)
  assert.equal(r.total,6)
  f.ids(['2001','2004','2005','2006','2007','2099'])
  f.respond = (_,form,n)=>{
    if (n===2) return busy
    if (n===4) {f.deny(['2004']);return busy}
    if (n===5) return {ok:false,error_code:403}
    if (n===6) return {ok:false,error_code:400}
  }
  await start(d,r)
  await d.task
  assert.deepEqual((await status(d)).counts,{sent:2,blocked:1,skipped:2,failed:1,pending:0,unknown:0})
  assert.ok(f.calls[2].at-f.calls[1].at>=3000)
  assert.ok(f.calls[4].at-f.calls[3].at>=3000)
  assert.ok(f.calls.slice(1).every((c,i)=>c.at-f.calls[i].at>=200))
  assert.ok(f.calls.every(c=>c.method==='sendMessage'))
  assert.equal(f.calls[0].form.get('text'),'🔥 <b>Тест</b> &amp; проверка')
  assert.ok(!f.calls.some(c=>['2002','2003','2008','2099'].includes(c.form.get('chat_id'))))
  assert.equal(f.source.reads,2)
  assert.equal((await f.open().audience()).size,4)
})

test('unknown after acceptance, torn write, manual resume and no duplicates after restart',async()=>{
  const f = make()
  f.ids(['4001','4002','4003'])
  let d=f.open()
  const r=await self(d)
  f.respond=(_,form,n)=>{if(n===3)throw Error('lost response')}
  await start(d,r)
  await d.task
  appendFileSync(d.log.path,'{"kind":"partial')
  d=f.open()
  const paused=await status(d)
  assert.equal(paused.phase,'paused')
  assert.equal(paused.counts.unknown,1)
  assert.equal(paused.counts.pending,1)
  assert.equal(f.calls.length,3)
  await assert.rejects(start(d,r))
  await d.action('resume',base,confirm(paused))
  await d.task
  await assert.rejects(d.action('resume',base,confirm(paused)))
  assert.equal((await status(d)).phase,'done')
  assert.equal(new Set(f.calls.map(c=>c.form.get('chat_id'))).size,4)
  assert.ok(!readFileSync(d.log.path,'utf8').includes(message.text))
})

test('process interrupted inside attempt, remaining recipients survive, no automatic replay',async()=>{
  const f=make()
  f.ids(['5001','5002'])
  const d=f.open()
  const r=await self(d)
  let signal
  const entered = new Promise(resolve=>{signal=resolve})
  f.respond=()=>new Promise(()=>signal())
  await start(d,r)
  await entered
  const recovered = f.open()
  const s=await status(recovered)
  assert.equal(s.counts.unknown,1)
  assert.equal(s.counts.pending,1)
  assert.equal(f.calls.length,2)
  f.respond=null
  await recovered.action('resume',base,confirm(s))
  await recovered.task
  assert.equal(f.calls.length,3)
  assert.equal((await status(recovered)).counts.sent,1)
})

test('wait survives restart and DB loss pauses before next attempt',async()=>{
  const f=make()
  f.ids(['6001','6002'])
  let d=f.open()
  const r=await self(d)
  f.respond=()=>({...busy,parameters:{retry_after:40}})
  await start(d,r)
  await d.task
  d=f.open()
  assert.equal((await status(d)).proof,undefined)
  await f.time.wait(40000)
  f.respond=()=>{f.ids(null)}
  await d.action('resume',base,confirm(await status(d)))
  await d.task
  assert.equal((await status(d)).reason,'source')
  assert.equal((await status(d)).counts.pending,1)
})

test('bad receipt never authorizes mass action, no self retry on uncertain acceptance',async()=>{
  for (const mutate of [
    r=>{r.ok=false},r=>{r.result.chat.type='group'},r=>{r.result.chat.id++},
    r=>{r.result.from.id++},r=>{r.result.text='other'},r=>{r.result.entities=[]},
    r=>{delete r.result.reply_markup},r=>{r.result.reply_markup.inline_keyboard[0][0].url+='?'},
    r=>{r.result.reply_markup.inline_keyboard[0][0].text='wrong'}]) {
    const f=make()
    f.ids(['7001'])
    const d=f.open()
    f.respond=r=>{mutate(r);return r}
    const result=await self(d)
    assert.equal(result.trial,'unknown')
    assert.equal(result.proof,undefined)
    await self(f.open())
    assert.equal(f.calls.length,1)
  }
})

test('no file fallback, DB loss at confirmation freezes the displayed set even on restart',async()=>{
  const f = make()
  const d = f.open()
  writeFileSync(join(f.settings.dir,'allowed.txt'),'9999')
  const ticket = control()
  const trial = await d.action('self',base,ticket)
  assert.equal(trial.reason,'source')
  f.ids(['8001','8002','8003','8003','-50','0',f.settings.owner,f.settings.bot])
  assert.equal((await d.action('status',base,control())).proof,undefined)
  const offered = await d.action('status',base,ticket)
  assert.equal(offered.total,3)
  assert.equal(f.calls.length,1)
  f.ids(null)
  const paused = await start(d,offered)
  assert.equal(paused.phase,'paused')
  assert.equal(paused.reason,'source')
  assert.equal(paused.counts.pending,3)
  await assert.rejects(start(d,offered))
  assert.equal((await status(d)).proof,undefined)
  const again = f.open()
  f.ids(['8002','8003','8004'])
  const resume = await status(again)
  f.deny(['8002'])
  await again.action('resume',base,confirm(resume))
  await again.task
  assert.equal((await status(again)).counts.skipped,2)
  assert.deepEqual(f.calls.map(c=>c.form.get('chat_id')),[f.settings.owner,'8003'])
})

test('DB revocation after 429, connection loss between recipients, manual continuation only',async()=>{
  const f = make()
  f.ids(['9101','9102','9103','9104'])
  const d = f.open()
  const r = await self(d)
  f.respond = (_,form,n)=>{
    if (n===2) {f.ids(['9102','9103','9104']);return busy}
    if (n===3) f.ids(null)
  }
  await start(d,r)
  await d.task
  assert.equal(f.source.reads,2)
  const lost = await status(d)
  assert.equal(lost.reason,'source')
  assert.equal(lost.phase,'paused')
  assert.equal(lost.counts.pending,2)
  assert.equal(lost.proof,undefined)
  assert.ok(f.calls[2].at-f.calls[1].at>=3000)
  f.ids(['9101','9102','9103','9104','9105'])
  const resume = await status(d)
  assert.equal(f.calls.length,3)
  f.ids(['9101','9102','9104','9105'])
  await d.action('resume',base,confirm(resume))
  await d.task
  assert.deepEqual(f.calls.map(c=>c.form.get('chat_id')),[f.settings.owner,'9101','9102','9104'])
  assert.deepEqual((await status(d)).counts,{sent:2,skipped:2,failed:0,unknown:0,blocked:0,pending:0})
})
