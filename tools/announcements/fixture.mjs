// Test-only boundary: inject a fake API, a virtual clock and an isolated directory.
// No listener, Telegram connection, environment credentials or real recipient files.
import {mkdtempSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {Readable} from 'node:stream'
import {Delivery} from './delivery.mjs'
import {prepare} from './server.mjs'

export function packet(message,photo=null) {
  return {message,photo,draft:prepare(message,photo)}
}

export function fixture() {
  const dir = mkdtempSync('.tmp/case-')
  const calls = []
  const settings = {dir,bot:'1001',owner:'1002',username:'FixtureBot'}
  let clock = 1000
  const time = {now:()=>clock,wait:async ms=>{clock += ms}}
  let ids
  const source = {
    reads:0, checks:0,
    async snapshot() {
      source.reads++
      if (!ids) throw Error('offline')
      return [...ids]
    },
    async available(id) {
      source.checks++
      if (!ids) throw Error('offline')
      return ids.includes(id)
    }
  }
  const state = {
    calls,settings,time,source,
    ids:rows=>{ids=rows},
    deny:rows=>writeFileSync(join(dir,'excluded.txt'),rows.join('\n')),
    open:()=>new Delivery({...settings,...time,api,source}),
    item:null
  }
  async function api(method,form) {
    if (method === 'getMe') return {ok:true,result:{id:Number(settings.bot),username:settings.username,is_bot:true}}
    const chat = form.get('chat_id')
    const photo = method === 'sendPhoto'
    const {message} = state.item
    calls.push({method,form,at:clock})
    const response = {ok:true,result:{
      message_id:calls.length,from:{is_bot:true,id:Number(settings.bot)},chat:{type:'private',id:Number(chat)},
      [photo?'caption':'text']:message.text,
      [photo?'caption_entities':'entities']:message.entities,
      reply_markup:JSON.parse(form.get('reply_markup')),
      ...(photo && {photo:[{width:10,height:10,file_id:'small'},{width:500,height:320,file_id:'reusable'}]})
    }}
    return state.respond?.(response,form,calls.length) ?? response
  }
  return state
}

export async function local(handler,url,form,headers={}) {
  const body = new Response(form)
  const bytes = Buffer.from(await body.arrayBuffer())
  const req = Object.assign(Readable.from([bytes]),{
    method:form?'POST':'GET',url,
    headers:{host:'127.0.0.1:19885',origin:'http://127.0.0.1:19885','x-publisher':'local',
      'content-type':body.headers.get('content-type'),'content-length':String(bytes.length),...headers}
  })
  const res = {
    headers:{},
    setHeader(name,value){this.headers[name]=value},
    writeHead(status,extra){this.status=status;Object.assign(this.headers,extra);return this},
    end(data){this.body=Buffer.from(data ?? '')}
  }
  await handler(req,res)
  return res
}
