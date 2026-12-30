// Vite development entry only. Synthetic sessions live in this process.
import {randomUUID} from 'node:crypto'
import {readFileSync} from 'node:fs'

const sample=JSON.parse(readFileSync(new URL('../src/rewind/browser.json',import.meta.url),'utf8'))
const examplesI=JSON.parse(readFileSync(new URL('./rewind-examples/stories.json',import.meta.url),'utf8'))
const deadline='2027-01-10T21:00:00Z'
const uuid=/^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i
const quiz=['demo-asiimov','demo-bloodsport','demo-kill-confirmed'].map((render,slot)=>({render,name:['AWP | Asiimov','AK-47 | Bloodsport','USP-S | Kill Confirmed'][slot]}))
const cards={...sample.open,edition:'cards',scenes:[
  {type:'L01',neutral:false},
  {type:'L12',name:'★ M9 Bayonet | Lore',render:'demo-lore',currency:'USD',date:'2026-02-14',priceUsd:'2487.36',tied:1},
  {type:'L16',name:'★ Talon Knife | Blue Steel',render:'demo-talon',currency:'USD',date:'2026-02-28',priceUsd:'3184.21',tied:1},
  {type:'L09',activeDays:2},
]}
const examples={cards,february:sample.open,quiz:{...sample.open,edition:'quiz',scenes:['L04','L08f'].map(type=>({type,mode:'QUIZ',quiz:true,options:quiz}))}}
const sessions=new Map()
const decisions=new Map()
const views=new Map()
function save(map,key,value){
  if(map.size>=256)map.delete(map.keys().next().value)
  map.set(key,value)
}
export function lab(req,res,next,port=54126){
  const host='127.0.0.1:'+port
  if(!req.url.startsWith('/api/web/v1/user/'))return next()
  const reply=(code,body={})=>{
    res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store'})
    res.end(JSON.stringify(body))
  }
  if(req.headers.host!==host||req.headers.authorization||
    req.headers['sec-fetch-site']&&req.headers['sec-fetch-site']!=='same-origin'||
    req.method==='POST'&&(req.headers.origin!=='http://'+host||req.headers['content-type']!=='application/json'))return reply(403)
  const sid=req.headers.cookie?.match(/(?:^|; )rw_lab=([a-f0-9-]+)/)?.[1]
  let session=sessions.get(sid)
  const get=req.method==='GET'
  if(!session){
    if(!get)return reply(401)
    const id=randomUUID()
    session={grants:new Map(),credit:'110.00'}
    save(sessions,id,session)
    res.setHeader('Set-Cookie','rw_lab='+id+'; Path=/api/web/v1/user/; SameSite=Strict; HttpOnly')
  }
  let raw=''
  req.on('data',data=>{if(raw.length<=1024)raw+=data})
  req.on('end',()=>{
    if(raw.length>1024)return reply(400)
    let body
    try{body=JSON.parse(raw||'{}')}catch{return reply(400)}
    if(!body||typeof body!=='object'||Array.isArray(body))return reply(400)
    const path=req.url.slice('/api/web/v1/user/'.length)
    const story=/^stories\/(february|quiz|cards|annual|buys|sales|dates|bargain|base|jan-lost|usd-absent)\/(ready|open|action)$/.exec(path)
    if(story){
      const [,edition,op]=story
      const source=examplesI[edition]
      if(!source&&!examples[edition])return reply(404)
      if(get&&op==='ready')return reply(200,source?.ready??sample.ready)
      if(req.method!=='POST')return reply(405)
      if(op==='open'&&raw&&Object.keys(body).length===0){
        const token=randomUUID()
        save(views,token,{session,edition,until:Date.now()+600000,choices:new Map()})
        res.setHeader('X-Story-View',token)
        return reply(200,source?source.open:examples[edition])
      }
      if(op!=='action')return reply(400)
      const context=views.get(req.headers['x-story-view'])
      if(context?.session!==session||context.edition!==edition||context.until<Date.now())return reply(409)
      if(source){
        const answer=Object.hasOwn(source.actions,body.kind)?source.actions[body.kind]:null
        if(!answer)return reply(404)
        if(!answer.options)return Object.keys(body).length===1?reply(200,answer):reply(400)
        const {choice}=body
        if(Object.keys(body).length!==2||choice!==null&&(!Number.isInteger(choice)||!answer.options[choice]))return reply(400)
        return reply(200,{...answer,choice,correct:choice===null?undefined:answer.options[choice].leader})
      }
      if(edition==='cards'&&Object.keys(body).length===1){
        const scene=cards.scenes.find(s=>s.type===body.kind)
        if(!scene)return reply(404)
        if(scene.type==='L01')return reply(200,{type:'L01',name:'★ M9 Bayonet | Lore',render:'demo-lore',side:'BUY',date:'2026-02-14'})
        return reply(200,{...scene,projection:3,period:cards.period})
      }
      if(edition!=='quiz'||!['L04','L08f'].includes(body.kind)||Object.keys(body).length!==2||
        ![null,0,1,2].includes(body.choice))return reply(400)
      if(context.choices.has(body.kind)&&context.choices.get(body.kind)!==body.choice)return reply(409)
      context.choices.set(body.kind,body.choice)
      const counts=body.kind==='L04'?[8,17,2]:[22,3,7]
      const options=quiz.map((slot,i)=>({...slot,units:counts[i],leader:counts[i]===Math.max(...counts)}))
      return reply(200,{type:body.kind,mode:'QUIZ',choice:body.choice,families:3,firstIndex:null,
        total:counts.reduce((x,y)=>x+y,0),correct:options[body.choice]?.leader,options})
    }
    if(get&&path==='top-ups/estimate?base=100.00')return reply(200,{kind:'ESTIMATE',credit:session.credit,totalPct:session.credit==='110.00'?'10':'110'})
    const match=/^top-ups\/campaigns\/(winter|replay)(?:\/(claim|activate))?$/.exec(path)
    if(!match)return reply(404)
    const [,campaign,action]=match
    const current=session.grants.get(campaign)??{campaign,state:'AVAILABLE',pct:'100',deadline,maxUseCount:1,maxUseCountPerUser:1}
    if(!action&&get)return reply(200,current)
    if(!action||req.method!=='POST')return reply(405)
    const {requestId,code}=body
    if(typeof requestId!=='string'||!uuid.test(requestId)||Object.keys(body).some(k=>!['code','requestId'].includes(k))||
      (action==='claim'?code!=null:typeof code!=='string'||!code.trim()))return reply(400)
    const prior=decisions.get(requestId)
    if(prior)return prior.session===session&&prior.code===code&&prior.campaign===campaign&&prior.action===action?
      reply(200,prior.result):reply(409)
    let result=current
    if(action==='claim'&&current.state==='AVAILABLE'){
      result={...current,state:'ISSUED',code:'DEMO-'+randomUUID().slice(0,8).toUpperCase()}
      session.grants.set(campaign,result)
      if(campaign!=='replay')res.setHeader('X-YCS-First-Issue','1')
    }
    if(action==='activate'){
      if(code!==session[campaign])return reply(404)
      if(current.state==='ISSUED'){
        result={...current,state:'ACTIVE',code:undefined,requestId}
        session.grants.set(campaign,result)
        session.credit='210.00'
      }else result={...current,state:'ALREADY_ACTIVE',requestId:undefined}
    }
    if(result.state==='ISSUED')session[campaign]=result.code
    save(decisions,requestId,{session,campaign,code,action,result})
    // Simulate a lost reply only after saving the decision in the isolated lab.
    return campaign==='replay'?reply(503):reply(200,result)
  })
}
