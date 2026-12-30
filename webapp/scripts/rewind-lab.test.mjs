import {test} from 'node:test'
import {randomUUID} from 'node:crypto'
import {createServer} from 'node:http'
import assert from 'node:assert/strict'
import {lab} from './rewind-lab.mjs'

test('isolated lab · private view and terminal promo replay',async t=>{
  const server=createServer((req,res)=>{
    req.headers.host='127.0.0.1:54126'
    lab(req,res,()=>res.writeHead(404).end())
  })
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  t.after(()=>server.close())
  const url='http://127.0.0.1:'+server.address().port+'/api/web/v1/user/'
  let cookie=''
  async function call(path,body,expected=200,view){
    const headers={'content-type':'application/json',origin:'http://127.0.0.1:54126',cookie}
    if(view)headers['X-Story-View']=view
    const r=await fetch(url+path,{method:body?'POST':'GET',headers,body:JSON.stringify(body)})
    assert.equal(r.status,expected)
    assert.equal(r.headers.get('cache-control'),'no-store')
    if(r.headers.has('set-cookie'))cookie=r.headers.get('set-cookie').split(';')[0]
    return {first:r.headers.get('X-YCS-First-Issue'),value:await r.json(),view:r.headers.get('x-story-view')}
  }
  const records=JSON.parse((await import('node:fs')).readFileSync(new URL('./rewind-examples/stories.json',import.meta.url)))
  for(const [key,source] of Object.entries(records)){
    const remote='stories/'+key+'/'
    await call(remote+'ready')
    const {view,value}=await call(remote+'open',{})
    assert.deepEqual(value,source.open)
    for(const s of value.scenes.filter(x=>x.options)){
      const a=source.actions[s.type]
      const reveal=await call(remote+'action',{kind:s.type,choice:a.choice},200,view)
      assert.deepEqual(reveal.value.options,a.options)
    }
  }
  const story='stories/quiz/'
  assert.equal((await call(story+'ready')).view,null)
  const first=await call(story+'open',{}),second=await call(story+'open',{})
  assert.ok(first.view&&first.view!==second.view)
  assert.doesNotMatch(JSON.stringify(first.value),/leader|units|correct|answer|firstIndex/)
  await call(story+'action',{kind:'L04',choice:3},400,first.view)
  await call(story+'action',{kind:'L04',choice:0},200,first.view)
  await call(story+'action',{kind:'L04',choice:1},409,first.view)
  await call(story+'action',{kind:'L04',choice:null},200,second.view)
  const gift='top-ups/campaigns/winter',claim=gift+'/claim',activate=gift+'/activate'
  const a={requestId:randomUUID()}
  assert.equal((await call(gift)).value.state,'AVAILABLE')
  await call(claim,{...a,pct:999},400)
  const {value:issued,first:signal}=await call(claim,a)
  assert.equal(signal,'1')
  assert.equal((await call(claim,a)).first,null)
  assert.equal((await call(claim,{requestId:randomUUID()})).first,null)
  assert.equal((await call(gift)).first,null)
  assert.equal(issued.state,'ISSUED')
  const b={requestId:randomUUID(),code:issued.code}
  const active=(await call(activate,b)).value
  assert.ok(active.requestId===b.requestId&&active.state==='ACTIVE'&&!active.code)
  assert.ok((await call(claim,a)).value.code===issued.code)
  assert.equal((await call(gift)).value.state,'ACTIVE')
  assert.equal((await call(activate,b)).value.requestId,b.requestId)
  await call(activate,{...b,code:'different'},409)
  await call(claim,{requestId:b.requestId},409)
  const c={...b,requestId:randomUUID()}
  for(let i=0;i<2;i++)assert.equal((await call(activate,c)).value.state,'ALREADY_ACTIVE')
  assert.equal((await call('top-ups/estimate?base=100.00')).value.credit,'210.00')
  cookie=''
  assert.equal((await call(gift)).value.state,'AVAILABLE')
  await call(claim,a,409)
  await call(story+'action',{kind:'L04',choice:0},409,first.view)
})
