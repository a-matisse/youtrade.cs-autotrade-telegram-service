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
  window.show=(accounts,basis)=>{
    const scenes=[{type:'L08g',accounts,basis,longestFullDays:7,avatar:'https://invalid.test/photo'},{type:'L09',activeDays:2}]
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
    assert.equal(await rail.locator('img,button').count(),0)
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
  await show(12)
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
  assert.deepEqual(errors,[])
  console.log('Steam account icons and four private PNG formats passed')
}finally{
  await browser?.close()
  await server.close()
}
