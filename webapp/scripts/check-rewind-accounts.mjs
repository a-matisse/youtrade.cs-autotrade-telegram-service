// Standalone Playwright check. The real Reader receives a synthetic private response.
import {checkBackpack} from './check-backpack.mjs'
import {checkReader} from './check-reader.mjs'
import {checkPortraits} from './check-portraits.mjs'
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {fileURLToPath} from 'node:url'
import {createServer} from 'vite'

async function checkPublic(page){
  const next=()=>page.getByRole('button',{name:'Далее',exact:true}).click()
  const scene=id=>page.waitForSelector('[data-scene="'+id+'"]',{timeout:6000})
  for(const reduced of [false,true]){
    await page.emulateMedia({reducedMotion:reduced?'reduce':'no-preference'})
    await page.setViewportSize(reduced?{width:320,height:480}:{width:1280,height:800})
    await page.evaluate(n=>window.publicCase(n),reduced?4:5)
    await scene('G04')
    if(!reduced)await page.waitForFunction(()=>[...document.querySelectorAll('.rw-amount[data-kind=units] b:first-child')]
      .some(b=>!['rotateX(0deg)','rotateX(-90deg)',''].includes(b.style.transform)),null,{timeout:4000})
    await page.waitForFunction(()=>[...document.querySelectorAll('.rw-amount')].every(el=>
      [...el.querySelectorAll('b:first-child')].map(e=>e.textContent).join('')===el.dataset.value),null,{timeout:5500})
    assert.deepEqual(await page.locator('.rw-amount').evaluateAll(list=>list.map(el=>[el.dataset.kind,el.dataset.value])),
      [['units','1234567'],['usd','42103']])
    await next()
    await scene('G08a')
    const expected=['Desert Eagle | Code Red','AK-47 | Inheritance','AWP | Graphite']
    const names=selector=>page.locator(selector).evaluateAll(list=>list.map(el=>el.getAttribute('aria-label')))
    await page.waitForSelector('.rw-ticket:enabled',{timeout:5500})
    assert.deepEqual(await names('.rw-frame .rw-ticket .rw-render'),expected)
    assert.ok(await page.locator('.rw-frame .rw-ticket img').evaluateAll(imgs=>imgs.length===3&&imgs.every(img=>img.naturalWidth&&img.getBoundingClientRect().width>0)))
    await next()
    await scene('G09')
    if(!reduced)await page.waitForSelector('.rw-ticket[data-flight]',{state:'attached',timeout:1000})
    assert.deepEqual(await names('.rw-frame .rw-ledge .rw-render'),expected)
    assert.doesNotMatch(await page.locator('.rw-duration-copy').textContent(),/42 дня|две недели/)
    if(reduced){
      const total=page.locator('.rw-duration-copy strong')
      await total.waitFor({timeout:1500})
      assert.match(await total.textContent(),/^14 дней/)
    }
    await next()
    await scene('G06')
  }
  await page.evaluate(()=>window.publicCase(0))
  await scene('G04')
  await next()
  await scene('G08a')
  assert.equal(await page.locator('.rw-ticket .rw-render').count(),0)
  await next()
  await scene('G09')
  assert.equal(await page.locator('.rw-ledge .rw-render').count(),0)
}

const require=createRequire(import.meta.url)
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright')
const root=fileURLToPath(new URL('../',import.meta.url))
const server=await createServer({root,appType:'custom',configFile:false,envFile:false,esbuild:{jsx:'automatic'},
  cacheDir:'node_modules/.vite-rewind-accounts',
  optimizeDeps:{include:['react','react-dom','react-dom/client','react/jsx-dev-runtime','react-router-dom']},
  server:{host:'127.0.0.1',port:0,hmr:false,fs:{allow:[root,root+'../shared']}}})
const html=`<html lang="ru"><head><meta charset="utf-8"></head><body><main></main>
<script type="module">
  import {createElement,useState} from 'react'
  import {createRoot} from 'react-dom/client'
  import {MemoryRouter} from 'react-router-dom'
  import {useMotion} from '/src/rewind/motion'
  import {ApiError} from '/src/api/client'
  import {Reader} from '/src/rewind/Reader'
  import {Box} from '/src/rewind/Box'
  import {Player} from '/src/rewind/Player'
  import {open as fixture} from '/scripts/rewind-examples/outcomes.json'
  import {publicExample} from '/src/rewind/publicExample'
  import '/src/rewind/opening.css'
  import '/src/rewind/highlights.css'
  import {open} from '/src/rewind/browser.json'
  import '/src/styles.css'
  import '/src/components/layout/SiteHeader'
  import '/src/rewind/scenes.css'
  import '/src/rewind/purchases.css'
  import '/src/rewind/rewind.css'
  const root=createRoot(document.querySelector('main'))
  window.gift=state=>{
    let grant={state,deadline:'2027-01-11T00:00:00Z',code:'TEST',pct:'100'}
    window.claims=0
    const api={refresh:()=>new Promise(resolve=>{window.finishRefresh=()=>resolve({grant})}),
      estimate:async()=>undefined,submit:async current=>{
        const firstIssue=current.state==='AVAILABLE'
        if(firstIssue)window.claims++
        grant={...grant,state:firstIssue?'ISSUED':'ACTIVE'}
        return {grant,firstIssue}
      }}
    const slides=[{id:'L09',manual:true,render:()=>'Postcard'},
      {id:'L10',manual:true,render:()=>createElement(Box,{api,now:()=>Date.UTC(2026,11,31)})}]
    function GiftPlayer(){
      const [index,go]=useState(1)
      return createElement(Player,{slides,index,go,title:'Test',close:()=>{}})
    }
    root.render(createElement(MemoryRouter,null,createElement(GiftPlayer,{key:state})))
  }
  window.full=async modern=>{
    const url='https://community.akamai.steamstatic.com/economy/image/test'
    const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(url))
    const render=Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('')
    const base=structuredClone(fixture)
    const get=id=>base.scenes.find(s=>s.type===id)
    const l2=get('L02'),items=get('L04').options
    Object.assign(l2,{buyDates:l2.dates.slice(0,12),sellDates:l2.dates.slice(12)})
    if(modern){
      l2.days=Object.fromEntries(l2.dates.map((day,i)=>[day,{buy:i<12?1:0,sell:i>=12?1:0}]))
      for(const side of ['buy','sell']){
        get('L03')[side].items=items
        get('L08')[side].items=items
      }
      get('L14').items=items
      Object.assign(get('L08b'),{night:12,basis:'ALL',automatic:null})
    }
    get('L01').neutral=true
    Object.assign(get('L03').sell,{priced:10,knownUsd:'1023.21',totalUsd:null})
    Object.assign(get('L04'),{mode:'SINGLE',quiz:false,options:[{name:'Скин без изображения',render:'neutral'}]})
    Object.assign(get('L16'),{name:get('L12').name,render:get('L12').render,sameInstance:false})
    get('L05').render='neutral'
    for(const i of [2,3])get('L07').rows[i].render='neutral'
    Object.assign(get('L09'),{supportDates:['2026-01-01'],supportDays:1,sharedDays:0,togetherDays:24,buyUnits:12,sellUnits:11})
    const bargain={type:'L08a',count:1,showAggregate:true,fullSaving:true,signedUsd:'3.00',
      example:{render,name:'Test | Rose',ask:'103.00',paid:'100.00',signedUsd:'3.00'}}
    const steam={type:'L08g',accounts:12,basis:'SERVICE',longestFullDays:7}
    const scenes=base.scenes.filter(s=>modern||!['L08b','L08e'].includes(s.type))
    scenes.splice(scenes.indexOf(get('L16')),0,bargain)
    scenes.splice(-1,0,steam)
    window.actions=[]
    const api={edition:base.edition,ready:async()=>({state:'READY',private:true}),
      open:async()=>({body:{...base,kind:'private',generation:modern?4:3,scenes,images:{[render]:url}},view:'test'}),
      action:async(view,kind)=>{
        window.actions.push(kind)
        return {type:'L04',choice:null,options:[{...get('L04').options[0],leader:true,units:30}]}
      }}
    root.render(createElement(MemoryRouter,null,createElement(Reader,{api,key:'full'+modern})))
  }
  window.demoSlots=()=>publicExample('full','full').inventory.items.length
  window.postcards=async()=>{
    const url='https://community.akamai.steamstatic.com/economy/image/test'
    const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(url))
    const render=Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('')
    const period={from:'2026-01-01T00:00:00Z',until:'2026-12-30T00:00:00Z',zone:'UTC'}
    const days={type:'L09',activeDays:2,supportDays:2,sharedDays:1,togetherDays:3,buyUnits:5,sellUnits:3,
      supportDates:['2026-01-02','2026-01-03']}
    const buy={type:'L12',currency:'USD',priceUsd:'124.45',tied:1,date:'2026-01-02',name:'USP-S | Kill Confirmed',render:'demo-kill-confirmed'}
    const scenes=[days,buy,{...buy,type:'L16',priceUsd:'140.45',observedOnly:true,render,name:'Knife | Amber'}]
    window.actions=[]
    const api={edition:open.edition,ready:async()=>({state:'READY',private:true}),
      open:async()=>({body:{...open,period,scenes,images:{[render]:url}},view:'test'}),
      action:async(view,kind)=>{
        window.actions.push([view,kind])
        return {...scenes.find(s=>s.type===kind),period,projection:3,tradeDates:['2026-01-01','2026-01-02']}
      }}
    root.render(createElement(MemoryRouter,null,createElement(Reader,{api,key:'cards',community:()=>{}})))
  }
  window.publicCase=(n,onlyBag=false)=>{
    const items=[
      ['PISTOL','desert-eagle-code-red','Desert Eagle | Code Red'],
      ['RIFLE','ak-47-inheritance','AK-47 | Inheritance'],
      ['SNIPER','awp-graphite','AWP | Graphite'],
      ['KNIFE','talon-knife-slaughter','★ Talon Knife | Slaughter'],
      ['GLOVES','neutral','★ Sport Gloves | Vice'],
    ].slice(0,n).map(([category,render,name])=>({category,render,name}))
    const scenes=onlyBag?[]:[
      {type:'G04',buy:{units:1234567,totalUsd:null},sell:{units:789,totalUsd:'42103.00'}},
      {type:'G08',purchases:3850},
      {type:'G09',linked:17,totalNs:'1209600000000000'}]
    if(n)scenes.push({type:'G06',items,pricedOnly:false})
    const api={edition:open.edition,ready:async()=>({state:'READY',scope:'guest'}),
      open:async()=>({body:{...open,scenes,generation:4},view:'public'})}
    root.render(createElement(MemoryRouter,null,createElement(Reader,{api,guest:true,key:'public-'+n+onlyBag})))
  }
  window.comparison=(generation,guest)=>{
    const items=[
      ['PISTOL','usp-s-kill-confirmed','USP-S | Kill Confirmed'],
      ['RIFLE','ak-47-bloodsport','AK-47 | Bloodsport'],
      ['SNIPER','awp-asiimov','AWP | Asiimov'],
    ].map(([category,render,name])=>({category,render,name}))
    const api={edition:open.edition,ready:async()=>({state:'READY',private:true}),
      open:async()=>({body:{...open,generation:3,kind:'private',matchedCategories:['RIFLE'],
        scenes:[{type:'L03',buy:{units:3}}]},view:'private'})}
    const commonApi={edition:open.edition,ready:async()=>({state:'READY',scope:'guest'}),
      open:async()=>({body:{...open,generation,matchedCategories:['RIFLE'],scenes:[
        {type:'G04',buy:{units:54}},{type:'G06',items,pricedOnly:false}]},view:'public'})}
    root.render(createElement(MemoryRouter,null,createElement(Reader,{key:generation+'-'+guest,
      api:guest?commonApi:api,guest,commonApi,community:()=>{}})))
  }
  window.favourite=()=>{
    const options=[{render:'neutral',name:'Скин без изображения'}]
    const scenes=[{type:'L04',mode:'SINGLE',quiz:false,options},{type:'L14',familyCount:12}]
    const api={edition:open.edition,ready:async()=>({state:'READY',private:true}),
      open:async()=>({body:{...open,scenes},view:'test'}),
      action:async()=>({type:'L04',choice:null,options:[{...options[0],units:8,leader:true}]})}
    root.render(createElement(MemoryRouter,null,createElement(Reader,{api,key:'favorite'})))
  }
  window.personal=()=>{
    const dates=['2026-02-02','2026-02-03']
    const rows=[{slot:0,rank:1,profitUsd:'2',render:'neutral',name:'Скин без изображения'}]
    const scenes=[{type:'L02',activeDays:2,dates,buyDates:dates.slice(0,1),sellDates:dates},
      {type:'L07',observedOnly:true,totalUsd:'2',rows}]
    const api={edition:open.edition,ready:async()=>({state:'READY',private:true}),
      open:async()=>({body:{...open,scenes},view:'test'})}
    root.render(createElement(MemoryRouter,null,createElement(Reader,{api,key:'personal'})))
  }
  window.tie=(type,edition)=>{
    const options=Array.from({length:500},(_,i)=>({name:'AWP | Variant '+i,render:'neutral'}))
    const scenes=[{type,mode:'TIE',quiz:false,options}]
    const api={edition:open.edition,ready:async()=>({state:'READY',private:true}),
      open:async()=>({body:{...open,scenes},view:edition}),
      action:async()=>({type,choice:null,options:options.map(o=>({...o,units:4,leader:true}))})}
    root.render(createElement(MemoryRouter,null,createElement(Reader,{api,key:edition})))
  }
  function BrokenAnimation(){
    useMotion(100,()=>{throw Error('synthetic frame failure')})
    return null
  }
  function FrameTest(){
    const [index,go]=useState(0)
    return createElement(Player,{slides:[{id:'L01',manual:true,render:()=>createElement(BrokenAnimation)},
      {id:'L14',manual:true,render:()=>createElement('p',null,'Recovered after frame failure')}],
      index,go,title:'Frame test',close:()=>{}})
  }
  window.frameFailure=()=>root.render(createElement(MemoryRouter,null,createElement(FrameTest)))
  window.readerCase=mode=>{
    window.attempts={ready:0,open:0,action:0}
    const counts=window.attempts
    const guest=mode.startsWith('guest')
    const options=['AWP | Year','P250 | Test','AK-47 | Tree'].map(name=>({name,render:'neutral'}))
    const scenes=guest?[{type:'G01',mode:'QUIZ',quiz:true,options}]:[
      {type:'L01',neutral:['denied','withheld','generation'].includes(mode)},
      {type:'L04',mode:'SINGLE',quiz:false,options:options.slice(0,1)},
      {type:'L14',familyCount:17}]
    const api={edition:open.edition,ready:async()=>{
      if(++counts.ready===1&&mode==='probe')throw new ApiError(503,'probe')
      if(mode==='withdraw'||(counts.open&&mode==='generation'))return {state:'WITHHELD'}
      return guest?{state:'READY',scope:'guest'}:{state:'READY',private:true}
    },open:async()=>{
      if(++counts.open===1&&mode==='timeout')throw new ApiError(408,'timeout')
      const period={...open.period,from:'2026-02-01T00:00:00.000Z'}
      return {body:{...open,period,scenes,generation:1,kind:guest?'guest':'private'},view:'active'}
    },action:async(view,type,choice)=>{
      counts.action++
      if(type==='L01'&&mode==='probe')return {type,name:'AWP | Year',render:'neutral',side:'BUY',date:'2026-02-14'}
      if(type==='L01')return new Promise((resolve,reject)=>{window.endFirst=()=>reject(new ApiError(503,'late'))})
      if(mode==='denied')throw new ApiError(403,'denied')
      if(mode==='withheld')return {state:'WITHHELD'}
      if(mode==='generation')return {generation:2}
      if(counts.action===(mode==='timeout'?2:1))throw new ApiError(503,'once')
      return {type,choice,options:options.slice(0,guest?3:1).map((o,i)=>({...o,units:9-i,leader:i===0}))}
    }}
    root.render(createElement(MemoryRouter,null,createElement(Reader,{api,key:mode,guest,close:()=>{}})))
  }
  window.show=(accounts,basis)=>{
    const avatarUrls=accounts===12?['a','b'].map(x=>'https://avatars.steamstatic.com/'+x.repeat(40)+'_full.jpg'):[]
    const scenes=[{type:'L08g',accounts,basis,avatarUrls,longestFullDays:7,avatar:'https://invalid.test/photo'},{type:'L09',activeDays:2}]
    const api={edition:open.edition,ready:async()=>({state:'READY',private:true}),
      open:async()=>({body:{...open,scenes},view:'test'})}
    root.render(createElement(MemoryRouter,null,createElement(Reader,{api,key:accounts+basis})))
  }
</script></body></html>`
server.middlewares.use(async(req,res,next)=>{
  if(req.url!=='/accounts-test')return next()
  res.setHeader('Content-Type','text/html')
  res.end(await server.transformIndexHtml(req.url,html))
})
await server.listen()
let browser
try{
  browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_EXECUTABLE_PATH})
  const errors=[]
  const origin='http://127.0.0.1:'+server.httpServer.address().port
  const page=await browser.newPage()
  page.on('pageerror',error=>errors.push(error.message))
  await page.route('**/*',route=>{
    const url=new URL(route.request().url())
    if(url.origin===origin&&!url.pathname.startsWith('/api/'))return route.continue()
    errors.push(url.origin)
    return route.abort()
  })
  await page.goto(origin+'/accounts-test')
  await page.waitForFunction(()=>window.show!==undefined)
  const rail=page.locator('.rw-avatars')
  async function show(n,basis='SERVICE'){
    await page.evaluate(([count,kind])=>window.show(count,kind),[n,basis])
    await page.waitForFunction(count=>document.querySelectorAll('.rw-account-icon').length===Math.min(count,48),n)
    await page.waitForFunction(()=>document.querySelector('.rw-account-icon svg use').getBBox().width>0)
    assert.equal(await rail.locator('img,button').count(),n===12?2:0)
    assert.equal(await rail.locator('.rw-account-icon b').last().innerText(),String(Math.min(n,48)))
    assert.equal(await page.locator('.rw-support strong').count(),basis==='SERVICE'?1:0)
    assert.ok(await rail.evaluate(el=>{
      const box=el.getBoundingClientRect()
      const frame=el.closest('.rw-frame').getBoundingClientRect()
      return box.height>0&&box.left>=frame.left&&box.right<=frame.right&&box.bottom<=frame.bottom
    }))
  }
  await page.evaluate(()=>{document.documentElement.dataset.siteTheme='dark'})
  await page.setViewportSize({width:320,height:480})
  await page.emulateMedia({reducedMotion:'reduce'})
  await checkPublic(page)
  await checkBackpack(page)
  await page.setViewportSize({width:320,height:480})
  await checkReader(page)
  await checkPortraits(page)
  await show(1)
  await show(8)
  assert.equal(await rail.evaluate(el=>el.scrollLeft),0)
  await rail.press('ArrowRight')
  assert.ok(await rail.evaluate(el=>el.scrollLeft>0))
  await page.setViewportSize({width:640,height:360})
  await show(9)
  await show(1000000,'TRADE')
  assert.equal((await rail.locator('.rw-account-rest').innerText()).replace(/\s/g,''),'+999952')
  await page.setViewportSize({width:1280,height:800})
  await page.evaluate(()=>{document.documentElement.dataset.siteTheme='light'})
  await page.emulateMedia({reducedMotion:'no-preference'})
  await page.route('https://avatars.steamstatic.com/*',route=>{
    if(route.request().headers().referer)errors.push('avatar referer')
    return route.request().url().includes('/bbb')?route.abort():route.fulfill({contentType:'image/svg+xml',
      body:'<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><circle r="40" fill="blue"/></svg>'})
  })
  await show(12)
  await page.waitForFunction(()=>document.querySelector('.rw-avatars img')?.naturalWidth===40)
  await rail.locator('img').last().waitFor({state:'hidden'})
  await page.waitForFunction(()=>+document.querySelector('[data-scene=L08g]').dataset.clock>=1050)
  const [x,ms]=await rail.evaluate(el=>[el.scrollLeft,+el.closest('[data-scene]').dataset.clock])
  assert.ok(Math.abs(x-ms*.022)<2)
  await page.waitForFunction(()=>document.querySelector('.rw-avatars').scrollLeft>0)
  await rail.hover()
  await page.waitForSelector('[data-scene="L08g"][data-paused=true]')
  const before=await rail.evaluate(el=>el.scrollLeft)
  await page.mouse.wheel(0,80)
  await page.waitForFunction(x=>document.querySelector('.rw-avatars').scrollLeft>x,before)
  await page.evaluate(()=>window.dispatchEvent(new Event('youtrade:logout')))
  await rail.waitFor({state:'detached'})
  // Steam can grant image display while refusing pixel access for export.
  await page.route('https://community.akamai.steamstatic.com/economy/image/test',route=>
    route.request().resourceType()==='fetch'?route.abort():route.fulfill({contentType:'image/svg+xml',
      body:'<svg xmlns="http://www.w3.org/2000/svg" width="120" height="40"><rect width="120" height="40" fill="blue"/></svg>'}))
  await page.emulateMedia({reducedMotion:'reduce'})
  await page.setViewportSize({width:375,height:740})
  await page.evaluate(()=>window.postcards())
  const button=name=>page.getByRole('button',{name,exact:true})
  await page.waitForSelector('.rw-scene canvas.rw-poster[aria-busy=false]')
  assert.deepEqual(await page.evaluate(()=>window.actions),[])
  await button('Открытки').click()
  const bytes=new Set()
  for(const name of ['Мой год','Дни','Покупка','Продажа']){
    if(name!=='Мой год')await page.locator('.rw-detail').getByRole('button',{name,exact:true}).click()
    await page.waitForSelector('.rw-detail canvas.rw-poster[aria-busy=false]')
    const [download]=await Promise.all([page.waitForEvent('download'),button('Сохранить PNG').click()])
    const contents=[]
    for await(const chunk of await download.createReadStream())contents.push(chunk)
    const png=Buffer.concat(contents)
    assert.equal(png.readUInt32BE(16),1080)
    assert.equal(png.readUInt32BE(20),1920)
    assert.equal(await page.locator('.rw-detail canvas.rw-poster').evaluate(c=>c.toDataURL().split(',')[1]),png.toString('base64'))
    bytes.add(png.toString('base64'))
  }
  assert.equal(bytes.size,4)
  assert.deepEqual(await page.evaluate(()=>window.actions),['L09','L12','L16'].map(kind=>['test',kind]))
  await button('Закрыть детали').click()
  await button('Выбрать открытку').click()
  await page.waitForSelector('.rw-detail canvas.rw-poster[aria-busy=false]')
  await page.evaluate(()=>window.dispatchEvent(new Event('youtrade:logout')))
  await page.locator('.rw-poster').first().waitFor({state:'detached'})
  await page.evaluate(()=>window.personal())
  await button('Покупки').click()
  assert.match(await page.locator('.rw-copy h2').innerText(),/1\s+день покупок/)
  await button('Продажи').click()
  assert.match(await page.locator('.rw-copy h2').innerText(),/2\s+дня продаж/)
  await button('Далее').click()
  await button('Открытка').click()
  await page.waitForSelector('.rw-detail canvas.rw-poster[aria-busy=false]')
  await Promise.all([page.waitForEvent('download'),button('Сохранить PNG').click()])
  await page.evaluate(()=>window.favourite())
  await button('Показать итог').click()
  await page.waitForFunction(()=>document.querySelector('.rw-quiz img')?.naturalWidth===720)
  await button('Далее').click()
  await page.getByText('Одним любимчиком дело не ограничилось').waitFor()
  for(const [generation,guest] of [[3,false],[4,false],[3,true]]){
    const expected=generation===3&&!guest?1:0
    await page.evaluate(([n,g])=>window.comparison(n,g),[generation,guest])
    if(!guest)await button('Год в Y.CS').click()
    await page.waitForSelector('[data-scene=G04]')
    assert.equal(await page.locator('.rw-volume>p').count(),expected)
    await button('Далее').click()
    await page.waitForSelector('[data-scene=G06]')
    assert.equal(await page.locator('.rw-taste').count(),expected)
  }
  assert.equal(await page.evaluate(()=>window.demoSlots()),5)
  const scene=id=>page.waitForSelector('[data-scene="'+id+'"]',{timeout:5000})
  const shot=async name=>{
    if(process.env.REWIND_SCREENSHOTS)await page.screenshot({path:'/tmp/'+name+'.png'})
  }
  for(const modern of [false,true]){
    await page.evaluate(v=>window.full(v),modern)
    await scene('L01')
    assert.equal(await page.locator('.rw-nav').count(),0)
    assert.equal(await page.locator('.rw-progress i').count(),modern?17:15)
    await button('Смотреть итоги').click()
    await scene('L02')
    await shot('calendar'+modern)
    await button('Покупки').click()
    assert.equal(await page.locator('.rw-days button:not([data-level="0"])').count(),12)
    await button('Далее').click()
    await scene('L03')
    if(modern)assert.equal(await page.locator('.rw-flight img').count(),6)
    await button('Далее').click()
    await scene('L08')
    if(modern)assert.equal(await page.locator('.rw-pile img').count(),3)
    await button('Далее').click()
    await scene('L13')
    await button('Далее').click()
    await scene('L04')
    await page.emulateMedia({reducedMotion:'no-preference'})
    await button('Показать итог').click()
    await page.waitForSelector('.rw-quiz[data-animate=true]')
    await page.waitForFunction(()=>/30 покупок/.test(document.querySelector('.rw-copy').textContent))
    await page.emulateMedia({reducedMotion:'reduce'})
    for(const id of ['L14','L12',...modern?['L08b']:[],'L08d','L16',...modern?['L08e']:[],'L05','L06','L07','L08g','L09']){
      await button('Далее').click()
      await scene(id)
      if(id==='L14'&&modern)assert.equal(await page.locator('.rw-model img').count(),3)
      if(id==='L08b')assert.doesNotMatch(await page.locator('.rw-scene').innerText(),/авто/i)
      if(id==='L08d'){
        await page.locator('figure .rw-render img').dispatchEvent('error')
        await page.waitForFunction(()=>document.querySelector('figure .rw-render img')?.naturalWidth===720)
        assert.equal(await page.locator('figcaption').innerText(),'Test | Rose')
      }
      if(id==='L07')assert.equal(await page.locator('.rw-podium img').count(),5)
    }
    await page.waitForSelector('.rw-scene canvas.rw-poster[aria-busy=false]')
    await shot('cards'+modern)
    for(const width of [320,375]){
      await page.setViewportSize({width,height:740})
      assert.ok(await page.locator('.rw-scene .rw-switch').first().evaluate(el=>el.scrollWidth<=el.clientWidth+1))
    }
    assert.deepEqual(await page.evaluate(()=>window.actions),['L04'])
  }
  await page.emulateMedia({reducedMotion:'no-preference'})
  for(const state of ['ISSUED','AVAILABLE']){
    await page.evaluate(s=>window.gift(s),state)
    await page.getByText('Проверяем подарок…').waitFor()
    assert.equal(await page.locator('.rw-box').count(),0)
    await page.evaluate(()=>window.finishRefresh())
    if(state==='AVAILABLE'){
      await button('Пауза').click()
      await button('Открыть подарок').click()
      const lid=page.locator('.rw-gift[data-animated=true] .rw-box>span')
      await lid.waitFor()
      const paused=await lid.evaluate(el=>el.getAnimations().map(a=>a.playState))
      assert.deepEqual(paused,['paused','paused'])
      await button('Продолжить').click()
    }
    await page.waitForSelector('.rw-gift[data-open=true][data-animated='+String(state==='AVAILABLE')+']')
    await button('Активировать подарок').waitFor()
    const lid=page.locator('.rw-box>span')
    await lid.evaluate(el=>Promise.all(el.getAnimations().map(a=>a.finished)))
    if(state==='AVAILABLE'){
      await page.emulateMedia({reducedMotion:'reduce'})
      await page.waitForSelector('.rw-gift[data-animated=false]')
      await page.emulateMedia({reducedMotion:'no-preference'})
      await page.waitForSelector('.rw-stage[data-still=false]')
      assert.equal(await lid.evaluate(el=>el.getAnimations().length),0)
      await page.setViewportSize({width:640,height:350})
      const box=await lid.boundingBox()
      const content=await page.locator('.rw-gift-text').boundingBox()
      assert.ok(box.x+box.width<content.x)
    }
    const settled=await lid.boundingBox()
    await button('Активировать подарок').click()
    await page.getByText('Подарок активирован').waitFor()
    const after=await lid.boundingBox()
    assert.ok(Math.abs(settled.y-after.y)<1)
    await shot('gift'+state)
    await button('Назад').click()
    await page.getByText('Postcard').waitFor()
    await button('Далее').click()
    await page.getByText('Проверяем подарок…').waitFor()
    await page.evaluate(()=>window.finishRefresh())
    await page.locator('.rw-gift[data-animated=false]').getByText('Подарок активирован').waitFor()
    assert.equal(await page.evaluate(()=>window.claims),state==='AVAILABLE'?1:0)
    assert.equal(await lid.evaluate(el=>el.getAnimations().length),0)
  }
  assert.deepEqual(errors,[])
  console.log('Public G04 wheels, G08a to G09, G06 shapes, Steam avatars, calendar, favourite, private comparisons and ranking plus four PNG formats passed')
}finally{
  await browser?.close()
  await server.close()
}
