import assert from 'node:assert/strict'

async function checkEstimate(plot) {
  await plot.scrollIntoViewIfNeeded()
  const timings = await plot.evaluate(async el => {
    const svg = el.querySelector('svg')
    const bounds = svg.getBoundingClientRect()
    const move = async offset => {
      el.dispatchEvent(new PointerEvent('pointermove',{bubbles:true, pointerType:'mouse',
        clientX:bounds.left + bounds.width * .01 + offset, clientY:bounds.top + 10}))
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
    }
    const sign = () => el.querySelector('.portfolio-chart-estimate')
    const opacity = () => Number(getComputedStyle(sign()).opacity)
    const transition = () => sign().getAnimations().find(a=>a.transitionProperty === 'opacity')
    await move(5)
    const incoming = transition()
    const show = incoming?.effect.getTiming().duration
    incoming?.finish()
    await move(0)
    const outgoing = transition()
    const {delay,duration} = outgoing.effect.getTiming()
    outgoing.pause()
    outgoing.currentTime = 150
    const held = opacity()
    await move(5)
    const restored = opacity()
    await move(0)
    const second = transition()
    second.pause()
    second.currentTime = 250
    const fading = opacity()
    second.finish()
    return {show, delay, duration, held, restored, fading, hidden:opacity()}
  })
  const {fading, ...other} = timings
  assert.deepEqual(other,{show:100,delay:200,duration:100,held:1,restored:1,hidden:0})
  assert.ok(fading > 0 && fading < 1)
  await plot.press('Escape')
  console.log('estimate fade in, delayed fade out and interruption passed')
}

export async function checkMotion({newContext, login, origin}) {
  const ctx = await newContext({viewport:{width:1440,height:900}})
  const page = await ctx.newPage()
  page.setDefaultTimeout(6000)
  await page.clock.install({time:new Date('2026-12-26T08:00:00Z')})
  await page.addInitScript(()=>{
    window.signals=[]
    const animate=Element.prototype.animate
    Element.prototype.animate=function(...args){
      if (this.matches('.portfolio-amount')) window.signals.push(this.className)
      if (this.matches('.portfolio-section-header h2')) window.signals.push(this.textContent)
      return animate.apply(this,args)
    }
  })
  let delta = 0, held = true
  await page.route('**/user/portfolio/positions?*', async route=>{
    const data = await (await route.fetch()).json()
    data.positions[0].held = held
    await route.fulfill({json:data})
  })
  await page.route('**/user/service-wallet',route=>route.fulfill({json:{serviceBalanceUsd:42.15+delta}}))
  // Isolate changes in status and wallet from the rolling time axis.
  let history
  await page.route('**/user/portfolio/history?*',async route=>{
    history ??= await (await route.fetch()).json()
    await route.fulfill({json:history})
  })
  await login(page)
  assert.equal(await page.locator('.portfolio-header time').count(),0)
  const signals=()=>page.evaluate(()=>window.signals.splice(0))
  const tick=async()=>{
    const reads=['/user/portfolio/positions?', '/user/service-wallet'].map(path=>page.waitForResponse(r=>r.url().includes(path)))
    await page.clock.fastForward(301000)
    await Promise.all(reads)
    await page.waitForTimeout(180)
    return signals()
  }
  assert.deepEqual(await signals(),[])
  await page.locator('#app-loader').waitFor({state:'detached'})
  const plot = page.locator('.portfolio-chart-plot')
  await checkEstimate(plot)
  const selected = page.locator('.portfolio-chart-tooltip time')
  await plot.press('End')
  const latest = await selected.getAttribute('datetime')
  delta=.001
  assert.deepEqual(await tick(),[])
  assert.equal(await selected.getAttribute('datetime'),latest)
  delta=1
  assert.deepEqual(await tick(),['portfolio-amount'])
  held=false
  assert.deepEqual(await tick(),['Открытые позиции'])
  await page.getByRole('button',{name:'Скрывать суммы'}).click()
  delta=2
  assert.deepEqual(await tick(),[])
  await page.emulateMedia({reducedMotion:'reduce'})
  held=true
  assert.deepEqual(await tick(),[])
  await page.emulateMedia({reducedMotion:'no-preference'})
  await plot.press('End')
  const last = history.points.at(-1)
  history.points = [last]
  await tick()
  assert.equal(await selected.getAttribute('datetime'),latest)
  await plot.press('ArrowLeft')
  assert.equal(await selected.getAttribute('datetime'),latest)
  history.points = [{...last, snapshotAt:last.snapshotAt-1}]
  await tick()
  await selected.waitFor({state:'detached'})
  console.log('same timestamp, shortened history, deleted observation passed')
  console.log('rounded amounts, 01, 06, mask, reduced motion passed')

  let batch=1
  const cors={'Access-Control-Allow-Origin':'*'}
  await page.route('**/overview/deals',r=>r.fulfill({headers:cors,json:Array.from({length:3},(_,i)=>({
    itemName:'Test '+batch+'-'+i,imageUrl:null,cost:100,revenue:112,profit:12,source:'CSFLOAT',destination:'MARKET_CSGO',soldAt:'2026-11-20T12:00:00Z'
  }))}))
  await page.route('**/v1/overview',r=>r.fulfill({headers:cors,json:{pricing:{},balanceMarketPricing:{available:true,totalFeePercent:2},
    statistics:{daily:Array.from({length:4},(_,i)=>({date:'2026-11-2'+i,sales:5,revenue:115+i*15,cost:100+i*i*5}))}}}))
  await page.route('https://www.youtube-nocookie.com/**',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><title>Fixture player</title>'}))
  await page.goto(origin,{waitUntil:'domcontentloaded'})
  const card=page.locator('.orbit-deal').first()
  await page.locator('#app-loader').waitFor({state:'detached'})
  await card.focus()
  assert.ok(await card.evaluate(el=>document.activeElement===el))
  await page.locator('.hero-deals[data-paused]').waitFor()
  const position=await card.boundingBox()
  batch++
  const feed=page.waitForResponse('**/overview/deals')
  await page.clock.fastForward(301000)
  await feed
  await page.waitForTimeout(180)
  assert.match(await card.textContent(),/Test 1-/)
  assert.deepEqual(await card.boundingBox(),position)
  await page.emulateMedia({reducedMotion:'reduce'})
  await page.keyboard.press('Tab')
  await page.locator('.site-theme-toggle').focus()
  await page.waitForFunction(()=> document.querySelector('.orbit-deal').textContent.includes('Test 2-'))
  assert.equal(await page.locator('.orbit-deal').evaluateAll(nodes=>new Set(nodes.map(node=>node.style.transform)).size),3)
  await page.emulateMedia({reducedMotion:'no-preference'})
  const fee=page.locator('#withdrawal-fee')
  const total=page.locator('.results-total-value')
  await total.getByText('$69.00').waitFor()
  await fee.press('End')
  await page.waitForTimeout(260)
  assert.equal(await total.getAttribute('aria-busy'),'true')
  await page.waitForTimeout(700)
  assert.equal(await total.innerText(),'$52.50')
  await fee.press('Home')
  await fee.press('ArrowRight')
  assert.equal(await fee.getAttribute('aria-valuetext'),'2,05%')
  for (const width of [360,620,621,980,981,1440]) {
    await page.setViewportSize({width,height:900})
    const svg=page.locator('.profit-chart svg')
    await svg.scrollIntoViewIfNeeded()
    const bounds=await svg.boundingBox()
    for (const x of [1,bounds.width/2,bounds.width-1]) {
      await svg.hover({position:{x,y:35}})
      await page.waitForTimeout(70)
      const box=await page.locator('.chart-tooltip').boundingBox()
      assert.ok(box.x>=0 && box.x+box.width<=width)
    }
  }
  console.log('orbit focus, refresh, fee transition, tooltip edges passed')
  await page.locator('.video-frame').scrollIntoViewIfNeeded()
  const play=page.getByRole('button',{name:'Продолжить видео'})
  await play.click()
  assert.equal(await play.count(),1)
  const info=async data=>page.locator('.video-frame iframe').evaluate((node,info)=>{
    dispatchEvent(new MessageEvent('message',{source:node.contentWindow,origin:'https://www.youtube-nocookie.com',data:JSON.stringify({event:'infoDelivery',info})}))
  },data)
  await info({muted:false,playerState:1,currentTime:10,duration:120})
  await page.getByRole('button',{name:'Поставить на паузу'}).waitFor()
  await page.getByRole('button',{name:'Выключить звук'}).waitFor()
  await page.clock.fastForward(9000)
  await page.getByText('Нет ответа от плеера').waitFor()
  await info({muted:true,playerState:2})
  await play.waitFor()
  await ctx.close()
  console.log('player pending, confirmed play, mute, timeout and recovery passed')
}
