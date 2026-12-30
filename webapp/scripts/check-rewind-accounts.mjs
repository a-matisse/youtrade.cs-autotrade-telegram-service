// Standalone Playwright check. The real Reader receives a synthetic private response.
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {fileURLToPath} from 'node:url'
import {createServer} from 'vite'

const require=createRequire(import.meta.url)
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright')
const root=fileURLToPath(new URL('../',import.meta.url))
const server=await createServer({root,appType:'custom',configFile:false,envFile:false,esbuild:{jsx:'automatic'},
  cacheDir:'node_modules/.vite-rewind-accounts',
  optimizeDeps:{include:['react','react-dom','react-dom/client','react/jsx-dev-runtime','react-router-dom']},
  server:{host:'127.0.0.1',port:0,hmr:false,fs:{allow:[root,root+'../shared']}}})
const html=`<html lang="ru"><head><meta charset="utf-8"></head><body><main></main>
<script type="module">
  import {createElement} from 'react'
  import {createRoot} from 'react-dom/client'
  import {MemoryRouter} from 'react-router-dom'
  import {Reader} from '/src/rewind/Reader'
  import {open} from '/src/rewind/browser.json'
  import '/src/styles.css'
  import '/src/components/layout/SiteHeader'
  import '/src/rewind/scenes.css'
  import '/src/rewind/purchases.css'
  import '/src/rewind/rewind.css'
  const root=createRoot(document.querySelector('main'))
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
  await button('Открытки').click()
  const bytes=new Set()
  for(const name of ['Мой год','Дни','Покупка','Продажа']){
    if(name!=='Мой год')await button(name).click()
    await page.waitForSelector('canvas.rw-poster[aria-busy=false]')
    const [download]=await Promise.all([page.waitForEvent('download'),button('Сохранить PNG').click()])
    const contents=[]
    for await(const chunk of await download.createReadStream())contents.push(chunk)
    const png=Buffer.concat(contents)
    assert.equal(png.readUInt32BE(16),1080)
    assert.equal(png.readUInt32BE(20),1920)
    assert.equal(await page.locator('canvas.rw-poster').evaluate(c=>c.toDataURL().split(',')[1]),png.toString('base64'))
    bytes.add(png.toString('base64'))
  }
  assert.equal(bytes.size,4)
  assert.deepEqual(await page.evaluate(()=>window.actions),['L09','L12','L16'].map(kind=>['test',kind]))
  await button('Закрыть детали').click()
  await button('Выбрать открытку').click()
  await page.waitForSelector('canvas.rw-poster[aria-busy=false]')
  await page.evaluate(()=>window.dispatchEvent(new Event('youtrade:logout')))
  await page.locator('.rw-poster').waitFor({state:'detached'})
  await page.evaluate(()=>window.personal())
  await button('Покупки').click()
  assert.match(await page.locator('.rw-copy h2').innerText(),/1\s+день покупок/)
  await button('Продажи').click()
  assert.match(await page.locator('.rw-copy h2').innerText(),/2\s+дня продаж/)
  await button('Далее').click()
  await button('Открытка').click()
  await page.waitForSelector('canvas.rw-poster[aria-busy=false]')
  await Promise.all([page.waitForEvent('download'),button('Сохранить PNG').click()])
  await page.evaluate(()=>window.favourite())
  await button('Показать итог').click()
  await page.waitForFunction(()=>document.querySelector('.rw-quiz img')?.naturalWidth===240)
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
  assert.deepEqual(errors,[])
  console.log('Steam avatars, calendar, favourite, private comparisons and ranking plus four PNG formats passed')
}finally{
  await browser?.close()
  await server.close()
}
