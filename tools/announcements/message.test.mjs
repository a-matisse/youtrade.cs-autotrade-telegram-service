import test from 'node:test'
import assert from 'node:assert/strict'
import {local} from './fixture.mjs'
import {count,coveringMark,format,photoSize,replaceRange,telegramHtml,validate,validUrl} from './message.mjs'
import {handler,simulate} from './server.mjs'

const base = {text:'🔥 Тест & <пример>',entities:[],button:null}
const url = 'https://example.invalid/rewind/2026?src=bot&lang=ru#G01'

test('UTF-16, escaping and button URL round trip',()=>{
  const entities = format(base.text,[],3,7,'text_link',url)
  const message = {...base,entities,button:{label:'Открыть',url}}
  assert.equal(count('🔥'),1)
  assert.equal(validate(message), '')
  assert.equal(telegramHtml(message),'🔥 <a href="'+url.replace('&','&amp;')+'">Тест</a> &amp; &lt;пример&gt;')
  assert.equal(simulate(message,null).url,url)
  assert.throws(()=>simulate({...base,entities:[{type:'bold',offset:1,length:3}]},null))
  assert.deepEqual(replaceRange(entities,0,2,1),[{type:'text_link',offset:2,length:4,url}])
})
test('overlap splits correctly, code is exclusive, invalid nesting is rejected',()=>{
  const text = 'abcdef'
  let entities = format(text,[],0,4,'bold')
  entities = format(text,entities,2,6,'italic')
  assert.equal(telegramHtml({text,entities}),'<b>ab<i>cd</i></b><i>ef</i>')
  entities = format(text,entities,1,5,'code')
  assert.equal(telegramHtml({text,entities}),'<b>a</b><code>bcde</code><i>f</i>')
  assert.throws(()=>simulate({...base,entities:[{type:'bold',offset:0,length:5},{type:'italic',offset:3,length:6}]}))
  assert.throws(()=>simulate({...base,entities:[{type:'script',offset:0,length:5}]}))
})
test('HTTPS and non-personal source only for Rewind',()=>{
  for (const value of ['https://example.invalid/a?a=1&b=2#intro',url,url.replace('bot','share'),url.replace('bot','group')])
    assert.ok(validUrl(value))
  for (const value of ['http://example.invalid','//example.invalid','https://a:b@example.invalid','https://example.invalid/%xy',
    url.replace('bot','123'),url.replace('src','%75ser_id'),url.replace('lang','code'),url.replace('G01','token=abcd'),
    url.replace('lang=ru','src=bot'),url.replace('lang','token')]) assert.equal(validUrl(value),false)
})
test('outer decoration and quote toggle without changing inner styles or emoji',()=>{
  const text = '🚀 Итоги уже готовы  '
  const inner = format(text,[],3,8,'italic')
  for (const type of ['bold','blockquote','underline']) {
    const entities = format(text,inner,0,text.length,type)
    assert.equal(validate({...base,text,entities}),'')
    assert.ok(coveringMark(text,entities,0,text.length,type))
    assert.deepEqual(format(text,entities,0,text.length,type),inner)
  }
  const split = [{offset:0,length:8,type:'bold'},{offset:8,length:4,type:'bold'}]
  assert.ok(coveringMark(text,split,0,12,'bold'))
  assert.ok(coveringMark(text,split,0,13,'bold')) // trailing space
  assert.ok(!coveringMark(text,split,0,14,'bold'))
  assert.deepEqual(format(text,split,0,12,'bold'),[])
})
test('one link across different styles, edit, remove and restore the original HTML',()=>{
  const text = 'Итоги 🎄 года'
  const original = format(text,format(text,[],0,5,'italic'),9,text.length,'bold')
  const first = format(text,original,0,text.length,'text_link',url)
  const next = url.replace('lang=ru','lang=en')
  const edited = format(text,first,0,text.length,'text_link',next)
  assert.equal(coveringMark(text,edited,0,text.length,'text_link').url,next)
  assert.equal(edited.filter(m=>m.type==='text_link').length,1)
  assert.equal(validate({...base,text,entities:edited}),'')
  assert.deepEqual(format(text,edited,0,text.length,'text_link',null),original)
  const mixed = format(text,edited,0,5,'text_link',url)
  assert.equal(coveringMark(text,mixed,0,text.length,'text_link'),undefined)
})
test('limits after formatting and malformed photo',()=>{
  for (const photo of [null,{size:200}]) {
    const n = photo ? 1024 : 4096
    const message = {...base,text:'я'.repeat(n),entities:[{type:'bold',offset:0,length:n}]}
    assert.equal(simulate(message,photo).characters,n)
    assert.throws(()=>simulate({...message,text:message.text+'🚀'},photo))
  }
  assert.throws(()=>photoSize(new ArrayBuffer(500),'image/png'))
  assert.throws(()=>photoSize(new ArrayBuffer(10000001),'image/jpeg'))
})

const serve = handler()
async function status(headers={},body='bad',path='/check',method='POST') {
  const lower = Object.fromEntries(Object.entries(headers).map(([key,value])=>[key.toLowerCase(),value]))
  return (await local(serve,path,method==='POST'?body:null,lower)).status
}
test('loopback handler denies unexpected origins, hosts, paths and bodies',async()=>{
  assert.equal(await status({Origin:'https://example.invalid'}),403)
  assert.equal(await status({Host:'example.invalid:19885'}),403)
  assert.equal(await status({'X-Publisher':''}),403)
  assert.equal(await status({'Sec-Fetch-Site':'cross-site'}),403)
  assert.equal(await status(),400)
  assert.equal(await status({},'','/server.mjs','GET'),404)
  assert.equal(await status({},'','/status','GET'),404)
  for (const variant of ['extra','duplicate','image','invalid']) {
    const form = new FormData()
    form.set('message',JSON.stringify(base))
    if (variant === 'extra') form.set('recipients','[]')
    if (variant === 'duplicate') form.append('message',JSON.stringify(base))
    if (variant === 'image') form.set('photo',new Blob(['broken'],{type:'image/png'}),'x.png')
    if (variant === 'invalid') form.set('message',JSON.stringify({...base,button:{label:'test',url:'http://example.invalid'}}))
    const response = await local(serve,'/check',form)
    assert.equal(response.status,400)
  }
})
