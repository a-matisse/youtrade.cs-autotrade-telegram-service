import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID,createHash} from 'node:crypto'
import {fixture,local,packet} from './fixture.mjs'
import {handler} from './server.mjs'
import {emojiFiles,telegramApi} from './telegram.mjs'
import {pastedText,normalize,format,replaceRange,validate,telegramHtml} from './message.mjs'

const id='5269351803295676117', other='5269351803295676118'
const tag=(value=id,symbol='💲')=>'<tg-emoji emoji-id="'+value+'">'+symbol+'</tg-emoji>'
const parse = text=>({...pastedText(text),button:null})

test('plain paste, long ID, adjacent identical marks, UTF-16 and escaped untrusted markup',()=>{
  const prefix='🔥 привет! '.repeat(80)
  const sample=prefix+tag()+tag()+tag(other,'👩‍💻')
  const m=parse(sample)
  m.entities=normalize(m.text,m.entities)
  assert.equal(validate(m),'')
  assert.deepEqual(m.entities.map(e=>[e.offset,e.length,e.custom_emoji_id]),
    [[prefix.length,2,id],[prefix.length+2,2,id],[prefix.length+4,5,other]])
  assert.equal(telegramHtml(m),sample)
  assert.deepEqual(pastedText('🔥 Привет'),{text:'🔥 Привет',entities:[]})
  for (const text of ['<img src=x>',tag('0'),tag('a'),tag(id,'two'),tag(id,'💲💲'),
    tag().replace('emoji-id','onclick="bad" emoji-id')]) {
    assert.equal(parse(text).entities.length,0)
    assert.ok(!telegramHtml(parse(text)).includes('<'))
  }
  for (const value of [Number(id),'0','1" onload="x','9223372036854775808']) {
    const bad=parse(tag())
    bad.entities[0].custom_emoji_id=value
    assert.ok(validate(bad))
  }
})
test('restore a legacy draft with literal tg-emoji, retaining decorations and offsets',()=>{
  const smoke = tag('5273773850084015860','🚬')
  const original = '🔥 '+smoke+smoke+' OK'
  const marks = [{type:'bold',offset:3,length:smoke.length*2},
    {type:'italic',offset:original.length-2,length:2}]
  const m = pastedText(original,marks)
  assert.equal(m.text,'🔥 🚬🚬 OK')
  assert.equal(telegramHtml(m),'🔥 <b>'+smoke+smoke+'</b> <i>OK</i>')
  assert.deepEqual(pastedText(m.text,m.entities),m)
})

test('editing before and between emoji, formatting toggle, deletion and code',()=>{
  const m=parse(tag()+tag(other))
  const bold=format(m.text,m.entities,0,m.text.length,'bold')
  assert.equal(telegramHtml({...m,entities:bold}),'<b>'+tag()+tag(other)+'</b>')
  assert.deepEqual(format(m.text,bold,0,m.text.length,'bold'),m.entities)
  const marks=replaceRange(m.entities,2,2,3)
  assert.equal(telegramHtml({text:'💲abc💲',entities:marks}),tag()+'abc'+tag(other))
  assert.equal(telegramHtml({text:'💲',entities:replaceRange(m.entities,0,2,0)}),tag(other))
  const content=parse('abc'+tag()+'xyz')
  content.entities=format(content.text,content.entities,0,8,'code')
  assert.equal(validate(content),'')
  assert.equal(telegramHtml(content),'<code>abc</code>'+tag()+'<code>xyz</code>')
})

test('text and caption, ID-only changes require another trial, old message hashes are stable',async()=>{
  for (const photo of [null,new File(['mock'],'header.png',{type:'image/png'})]) {
    const f=fixture()
    f.ids(['7111'])
    const d=f.open()
    const item=f.item=packet(parse('🔥 '+tag()+tag(other)),photo)
    const ready=await d.action('self',item,{request:randomUUID()})
    assert.equal(ready.phase,'ready')
    const control={proof:ready.proof,reviewed:'yes'}
    await assert.rejects(d.action('send',packet(parse('🔥 '+tag(other)+tag(other)),photo),control))
    await d.action('send',item,control)
    await d.task
    assert.equal(f.calls.length,2)
    for(const {form,method} of f.calls){
      assert.equal(method,photo?'sendPhoto':'sendMessage')
      assert.equal(form.get(photo?'caption':'text'),'🔥 '+tag()+tag(other))
    }
    const old=await d.identify(packet({text:'ok',button:null,entities:[{type:'bold',offset:0,length:2}]}))
    const oldKey=JSON.stringify([f.settings.bot,'ok',[['bold',0,2,null]],null,null,null])
    assert.equal(old.version,createHash('sha256').update(oldKey).digest('hex'))
  }
})
test('denied, stripped, rounded or substituted emoji never authorize a send',async()=>{
  for (const change of [
    ()=>({ok:false,error_code:400,description:'CUSTOM_EMOJI_NOT_ALLOWED'}),
    ()=>({ok:false,error_code:403,description:'custom emoji not permitted'}),
    r=>{r.result.entities=[]},
    r=>{r.result.entities[0].custom_emoji_id=Number(id)},
    r=>{r.result.entities[0].custom_emoji_id=other}
  ]){
    const f=fixture()
    f.ids(['7111'])
    f.item=packet(parse(tag()))
    f.respond=r=>{const copy=structuredClone(r);return change(copy) ?? copy}
    const d=f.open()
    const r=await d.action('self',f.item,{request:randomUUID()})
    assert.equal(r.reason,r.trial==='failed' ? 'emojiRights' : 'emoji')
    assert.equal(r.proof,undefined)
    assert.equal(f.source.reads,0)
    await assert.rejects(d.action('send',f.item,{proof:randomUUID(),reviewed:'yes'}))
  }
})
test('emoji endpoint rejects cross-origin, invalid and unverified requests, never relays a file URL',async()=>{
  let calls=0
  const api=async(method,form)=>{
    calls++
    if(method==='getCustomEmojiStickers'){
      assert.deepEqual(JSON.parse(form.get('custom_emoji_ids')),[id])
      return {ok:true,result:[{file_id:'opaque',custom_emoji_id:id}]}
    }
    return {ok:true,result:{file_path:'https://example.invalid/file.webp'}}
  }
  api.download=async()=>{calls+=100}
  const app=handler({delivery:{api}})
  const path='/emoji/'+id
  assert.equal((await local(handler(),path,null)).status,404)
  for(const headers of [{'x-publisher':''},{origin:'https://example.invalid'},{host:'invalid'}])
    assert.equal((await local(app,path,null,headers)).status,403)
  assert.equal((await local(app,path+'/more',null)).status,404)
  assert.equal(calls,0)
  const result=await local(app,path,null)
  assert.equal(result.status,404)
  assert.equal(result.body.length,0)
  assert.equal(calls,2)
})

test('local preview fetches by string ID, caches media and keeps delivery routes closed',async()=>{
  const readOnly=telegramApi('unused',true)
  for (const method of ['sendPhoto','sendMessage','getMe']) assert.throws(()=>readOnly(method))
  let downloads=0
  const api=async(method,form)=>{
    if(method==='getCustomEmojiStickers'){
      assert.deepEqual(JSON.parse(form.get('custom_emoji_ids')),[id])
      return {ok:true,result:[{file_id:'private',custom_emoji_id:id}]}
    }
    assert.equal(method,'getFile')
    return {ok:true,result:{file_path:'stickers/file.webm'}}
  }
  const bytes=Buffer.from([0x1a,0x45,0xdf,0xa3])
  api.download=async()=>{downloads++;return bytes}
  const app=handler({media:emojiFiles(api)})
  const boot=JSON.parse(Buffer.from((await local(app,'/',null)).body.toString().match(/data-boot="([^"]+)"/)[1],'base64'))
  assert.deepEqual(boot,{emoji:true})
  for (let i=0;i<2;i++) {
    const result=await local(app,'/emoji/'+id,null)
    assert.equal(result.status,200)
    assert.deepEqual(result.body,bytes)
  }
  assert.equal(downloads,1)
  for(const action of ['send','self','resume','status'])
    assert.equal((await local(app,'/'+action,new FormData())).status,404)
})
