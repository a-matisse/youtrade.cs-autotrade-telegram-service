import assert from 'node:assert/strict'

const sizes = [[360,800], [390,844], [430,932], [768,1024], [1280,720], [1440,900], [1920,1080], [2560,1440]]
const boundaries = [320,359,361,379,380,381,429,431,539,540,541,619,620,621,679,680,681,799,800,801,959,960,961,979,980,981,1099,1100,1101]
const widths = [...sizes, ...boundaries.map(width => [width,900])]
const values = [0,.01,9.99,99.99,999.99,9999.99,999999.99,123456789.12,-123456789.12,-.001,null]
const docs = 'https://docs.youtradecs.xyz'
const articles = ['/', '/faq', '/start/what-is-ycs','/start/checklist','/start/money','/csfloat/account',
  '/csfloat/keys','/csfloat/funding','/connect/account','/connect/worker','/connect/bargain','/connect/autosell',
  '/connect/quickconfig','/connect/launch','/observe/history','/observe/trade-lock','/help/security','/help/troubleshooting','/404']

async function geometry(page, cases) {
  for (const [width, height] of cases) {
    await page.setViewportSize({width, height})
    const issues = await page.evaluate(async () => {
      await document.fonts.ready
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      const errors = []
      const root = document.documentElement
      if (root.scrollWidth > root.clientWidth) errors.push(['page', root.scrollWidth, root.clientWidth])
      const footer = document.querySelector('.site-footer')
      const rect = selector => footer.querySelector(selector).getBoundingClientRect()
      const frame = footer.getBoundingClientRect()
      const inner = rect('.site-footer-inner')
      // Independent reference sizes catch drift even if a token and all its consumers change together.
      const expectSize = (label, actual, expected) => {
        if (!Number.isFinite(actual) || Math.abs(actual - expected) > 1) errors.push([label, actual, expected])
      }
      const header = document.querySelector('.site-header')
      const nav = header.querySelector('.site-header-inner')
      const navInset = matchMedia('(max-width: 430px)').matches ? 6 : matchMedia('(max-width: 620px)').matches ? 15 : 24
      expectSize('header height', header.offsetHeight, matchMedia('(max-width: 620px)').matches ? 61 : 65)
      expectSize('navigation width', nav.offsetWidth, Math.min(1180, header.clientWidth - 2 * navInset))
      expectSize('footer width', inner.width, Math.min(1180, frame.width - (frame.width <= 620 ? 32 : 48)))
      const icon = footer.querySelector('.site-control--icon')
      const target = matchMedia('(pointer: coarse)').matches ? 36 : 34
      expectSize('footer control width', icon.offsetWidth, target)
      expectSize('footer control height', icon.offsetHeight, target)
      expectSize('icon width', rect('.site-control--icon svg').width, 20)
      expectSize('icon height', rect('.site-control--icon svg').height, 20)
      const link = footer.querySelector('.site-footer-link')
      if (getComputedStyle(link).fontSize !== '11px' || link.offsetHeight < 36) errors.push(['footer link'])
      for (const node of document.querySelectorAll('.portfolio-select select, .site-control--large')) {
        if (node.offsetWidth && node.offsetHeight < 44) errors.push(['small action', node.className])
      }
      const panel = document.querySelector('.portfolio-section')
      if (panel && getComputedStyle(panel).borderRadius !== '16px') errors.push(['panel radius'])
      const center = selector => {
        const box = rect(selector)
        return box.top + box.height / 2
      }
      if (Math.abs(inner.left - frame.left - (frame.right - inner.right)) > 1) errors.push(['footer margins'])
      for (const node of footer.querySelectorAll('a, img, svg, p, small')) {
        const box = node.getBoundingClientRect()
        if (box.left < inner.left - 1 || box.right > inner.right + 1 ||
            box.top < frame.top || box.bottom > frame.bottom) errors.push(['footer bounds', node.className])
      }
      if (frame.width > 300) {
        const top = center('.site-footer-brand')
        const bottom = center('.site-footer-identity .site-control')
        if (Math.abs(top - center('.site-footer-bot a')) > 1 || Math.abs(top - center('.site-footer-legal a')) > 1 ||
            Math.abs(bottom - center('.site-footer-legal a:last-child')) > 1) errors.push(['footer alignment'])
      }
      for (const node of document.querySelectorAll('.site-wallet-balance, .portfolio-metrics dt, .portfolio-metrics dd, .portfolio-distribution-legend dt, .portfolio-distribution-legend dd, .portfolio-balance-pair dd, .portfolio-chart-dates, .module-meta, .module-status, .system-heading h2')) {
        if (!node.offsetWidth) continue
        const box = node.getBoundingClientRect()
        if (node.scrollWidth > node.clientWidth + 1) errors.push([node.className, node.clientWidth, node.scrollWidth])
        const range = document.createRange()
        range.selectNodeContents(node)
        for (const rect of range.getClientRects()) {
          if (rect.left < box.left - 1 || rect.right > box.right + 1) errors.push([node.className, 'range'])
        }
        if (node.tagName === 'DT') {
          const value = node.nextElementSibling.getBoundingClientRect()
          if (box.bottom > value.top + 1 && box.right > value.left + 1) errors.push(['pair'])
        }
      }
      return errors
    })
    assert.deepEqual(issues, [], page.url() + ' ' + width + ' ' + JSON.stringify(issues))
  }
}

async function checkHeaderTransition(page, dashboard) {
  const account = page.locator('.site-account')
  const profile = await page.locator('.site-profile-trigger').elementHandle()
  await page.setViewportSize({width:320, height:800})
  const left = await profile.evaluate(el => el.getBoundingClientRect().left)
  const check = async active => {
    const result = await account.evaluate(async (el, active) => {
      const profile = el.querySelector('.site-profile-trigger')
      const slot = el.querySelector('.site-wallet-slot')
      const frames = []
      const deadline = performance.now() + 2000
      do {
        await new Promise(requestAnimationFrame)
        frames.push([getComputedStyle(el).borderRadius, profile.getBoundingClientRect().left,
          document.documentElement.scrollWidth <= innerWidth, slot.inert === !active])
      } while (el.getAnimations({subtree:true}).length && performance.now() < deadline)
      return {frames, width:slot.getBoundingClientRect().width, opacity:getComputedStyle(slot).opacity}
    },active)
    assert.ok(result.frames.every(([radius,x,fit,inert]) => radius === '10px' && Math.abs(x-left) < 1 && fit && inert),
      JSON.stringify(result.frames))
    assert.equal(result.opacity, active ? '1' : '0')
    assert.equal(result.width > 0, active)
    assert.ok(await profile.evaluate(el=>el.isConnected), 'the same avatar survives SPA navigation')
  }
  await page.locator('.site-header .site-brand').click()
  const enter = page.getByRole('link',{name:/Зайти в кабинет/}).first()
  await enter.waitFor()
  await check(false)
  assert.equal(await page.getByRole('button',{name:'Скрывать суммы'}).count(),0)
  await enter.click()
  await page.waitForURL('**/dashboard')
  await check(true)
  await page.setViewportSize({width:1440,height:900})
  await dashboard(page)
  console.log('persistent header, fixed corner radius, avatar anchor, wallet transition passed')
}

async function checkPagination(page) {
  const pager = page.locator('.portfolio-pagination')
  const path = '**/user/portfolio/positions?*'
  const read = () => pager.evaluate(el => [scrollY, el.getBoundingClientRect().top])
  await pager.waitFor()
  await page.evaluate(() => scrollTo({top:document.body.scrollHeight, behavior:'instant'}))
  for (const name of ['Далее','Назад']) {
    const before = await read()
    let release
    const hold = new Promise(done => { release = done })
    await page.route(path, async route => { await hold; await route.continue() })
    try {
      await pager.getByRole('button',{name}).click()
      await page.locator('.portfolio-wide .portfolio-loading').waitFor()
      assert.deepEqual(await read(), before, 'paging must retain the controls during loading')
    } finally {
      release()
    }
    await page.locator('.portfolio-table').waitFor()
    assert.deepEqual(await read(), before, 'same-size pages must not move the document')
    await page.unroute(path)
  }
  await page.evaluate(() => scrollTo({top:0, behavior:'instant'}))
}

export async function checkInterface({origin, newContext, login, dashboard, navigate, browser}) {
  const context = await newContext({locale: 'ru-RU', timezoneId: 'Asia/Tbilisi', viewport: {width: 1440, height: 900}})
  const page = await context.newPage()
  page.setDefaultTimeout(7000)
  const find = selector => page.locator(selector).first()
  const field = name => page.getByRole('combobox', {name})
  const period = field('Период'), portfolio = field('Портфель'), status = field('Статус')
  const mask = page.getByRole('button', {name: 'Скрывать суммы'})
  const plot = find('.portfolio-chart-plot')
  const trigger = find('.site-profile-trigger')
  await login(page)
  await find('#app-loader').waitFor({state:'detached'})
  // Exercise the landing page and its embedded media in a separate tab.
  const transitions = await context.newPage()
  transitions.setDefaultTimeout(7000)
  await transitions.goto(origin + '/dashboard')
  await dashboard(transitions)
  await transitions.locator('#app-loader').waitFor({state:'detached'})
  await checkHeaderTransition(transitions, dashboard)
  await transitions.reload()
  await dashboard(transitions)
  await transitions.close()
  await checkPagination(page)
  await geometry(page, widths)
  await page.setViewportSize({width: 1440,height: 900})
  // Measure the static header only after the startup translation of #root has finished.
  await find('#app-loader').waitFor({state:'detached'})
  const anchor = await trigger.boundingBox()
  await portfolio.selectOption('5')
  await period.selectOption('7')
  await status.selectOption('LISTED')
  await page.setViewportSize({width: 960,height: 900})
  await status.waitFor({state: 'detached'})
  await page.setViewportSize({width: 961,height: 900})
  assert.equal(await status.inputValue(), 'LISTED')
  const first = page.waitForRequest('**/user/portfolio/history?*')
  await page.reload()
  const url = new URL((await first).url())
  assert.equal(url.searchParams.get('tdpId'), '5')
  assert.equal(url.searchParams.get('until_seconds') - url.searchParams.get('from_seconds'), 604800)
  await dashboard(page)
  assert.equal(await status.inputValue(), 'LISTED')
  await find('#app-loader').waitFor({state:'detached'})
  await page.setViewportSize({width: 1440,height: 900})
  await mask.click()
  assert.deepEqual(await trigger.boundingBox(), anchor)
  await plot.press('Home')
  await find('.portfolio-chart-tooltip').waitFor()
  assert.match(await find('.portfolio-chart-tooltip').innerText(), /\*{4}/)
  await plot.press('Escape')
  await find('.portfolio-chart-tooltip').waitFor({state: 'detached'})
  const peer = await context.newPage()
  await peer.goto(origin + '/dashboard')
  await dashboard(peer)
  assert.equal(await peer.locator('.site-wallet-balance').innerText(), '****')
  await peer.getByRole('combobox', {name:'Период'}).selectOption('1')
  assert.equal(await period.inputValue(), '7')
  await mask.click()
  assert.equal(await peer.locator('.site-wallet-balance').innerText(), '****')
  await peer.reload()
  await dashboard(peer)
  assert.equal(await peer.locator('.site-wallet-balance').innerText(), '****')
  await peer.close()
  await portfolio.selectOption('')
  await status.selectOption('')
  await page.setViewportSize({width:390,height:844})
  await plot.waitFor()
  const top = async () => (await find('.portfolio-overview').boundingBox()).y
  for (const delay of [0, 200, 1500, 5000]) {
    const path = '**/user/portfolio/history?*'
    await page.route(path, async route => {
      await new Promise(resolve => setTimeout(resolve,delay))
      await route.continue()
    })
    const y = await top()
    await period.selectOption('30')
    if (delay) {
      await find('.portfolio-history .portfolio-loading').waitFor()
      assert.ok(Math.abs(y - await top()) <= 2)
    }
    await plot.waitFor()
    assert.ok(Math.abs(y - await top()) <= 2)
    await page.unroute(path)
    await period.selectOption('7')
    await plot.waitFor()
  }
  console.log('context, masking, geometry, latency passed')
  let value
  await page.route('**/user/service-wallet', route => route.fulfill({json:{serviceBalanceUsd:value}}))
  await page.route('**/user/portfolio', async route => {
    const data = await (await route.fetch()).json()
    Object.assign(data.capital, {buyAvailableUsd:value,buyPendingUsd:value,estimatedPnlUsd:value,
      matchedOpenCostUsd:value,estimatedReturnPercent:value,partial:value === null})
    data.portfolios[0].name = 'Long'.repeat(60)
    await route.fulfill({json:data})
  })
  const valuation = find('.portfolio-valuation')
  for (value of values) {
    await page.reload()
    await dashboard(page)
    await valuation.waitFor()
    const amount = value === null ? '—' : new Intl.NumberFormat('ru-RU', {style:'currency',currency:'USD'}).format(value)
    assert.equal(await find('.portfolio-valuation dd').textContent(), amount)
    if (value === null) await page.getByText('Доли рассчитаны по доступным данным').waitFor()
    await geometry(page, Math.abs(value) > 1e8 ? widths : sizes)
  }
  value = 123456789.12
  await page.reload()
  await dashboard(page)
  await find('.site-theme-toggle').click()
  await geometry(page, widths)
  await mask.click()
  await geometry(page, sizes)
  await page.setViewportSize({width:1440,height:900})
  for (const px of [447,448,449]) {
    await valuation.evaluate((node,w) => {node.style.boxSizing='content-box';node.style.width=w+'px'}, px)
    const columns = await find('.portfolio-valuation dl').evaluate(el => getComputedStyle(el).gridTemplateColumns.split(' ').length)
    assert.equal(columns, px < 448 ? 1 : 3)
  }
  console.log('money matrix, B02 passed')
  await page.route('**/overview/documents?*', route => route.fulfill({json:[],headers:{'Access-Control-Allow-Origin':'*'}}))
  await navigate(page, '/terms')
  await find('.document-empty').waitFor()
  await find('#app-loader').waitFor({state:'detached'})
  assert.deepEqual(await trigger.boundingBox(), anchor)
  await find('[lang="ka"]').click()
  await page.reload()
  await find('.document-empty').waitFor()
  assert.equal(await find('button[lang="ka"]').getAttribute('aria-pressed'), 'true')
  await trigger.click()
  await page.getByRole('button', {name:'Выйти'}).click()
  await trigger.waitFor({state:'detached'})
  await find('.site-account-link').waitFor()
  assert.deepEqual(await page.evaluate(() => Object.keys(localStorage).filter(key => key.startsWith('ycs:v1:42:'))), [])
  await page.route('**/v1/overview', route => route.fulfill({headers:{'Access-Control-Allow-Origin':'*'},json:{
    statistics:{daily:[{date:'2026-11-20',revenue:115,cost:100,sales:1}]},balanceMarketPricing:{available:true,totalFeePercent:2}}}))
  await page.route('**/overview/deals', route => route.fulfill({headers:{'Access-Control-Allow-Origin':'*'},
    json:Array.from({length:3},(_,i)=>({itemName:'Fixture '+i,cost:100,revenue:112,profit:12,source:'CSFLOAT',destination:'MARKET_CSGO',soldAt:'2026-11-20T12:00:00Z'}))}))
  await navigate(page, '/')
  await find('.orbit-deal').waitFor()
  await page.emulateMedia({reducedMotion:'reduce'})
  await find('.hero-deals[data-paused]').waitFor()
  const card = await find('.orbit-deal').boundingBox()
  await page.waitForTimeout(250)
  assert.deepEqual(await find('.orbit-deal').boundingBox(),card)
  await geometry(page,widths)
  assert.equal(await page.locator('.profit-chart circle').count(),2)
  await find('.profit-chart').press('Home')
  await find('.chart-tooltip').waitFor()
  assert.match(await find('.chart-tooltip').innerText(), /12\.70/)
  await find('#withdrawal-fee').press('End')
  await page.getByText('$9.25',{exact:true}).first().waitFor()
  console.log('documents, logout, orbit, fee passed')
  for (const path of articles) {
    await page.goto(docs + path, {waitUntil:'domcontentloaded'})
    await find('.site-footer').waitFor()
    if (path === '/404') await page.getByText('Страница не найдена',{exact:true}).waitFor()
    await geometry(page,sizes)
  }
  for (const code of [400,401,403,404,405,408,410,413,414,415,422,429,500,501,502,503,504]) {
    await page.goto(origin + '/errors/' + code + '.html')
    assert.equal(await page.locator('script').count(),0)
    assert.ok(await page.locator('.site-brand img').evaluate(e=>e.naturalWidth>0))
    await geometry(page,sizes)
  }
  console.log('learning, static errors passed', browser.browserType().name(), browser.version())
}
