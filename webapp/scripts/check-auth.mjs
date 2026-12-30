// Run with the local Postman simulation and an installed Playwright module.
import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {resolve, extname, sep} from 'node:path'
import {fileURLToPath} from 'node:url'
import {mkdir} from 'node:fs/promises'
import {createRequire} from 'node:module'
import assert from 'node:assert/strict'

const require = createRequire(import.meta.url)
const playwright = require(process.env.PLAYWRIGHT_MODULE || 'playwright')
const engine = process.env.UI_ENGINE ?? 'chromium'
assert.ok(['chromium','webkit','firefox'].includes(engine))
const root = fileURLToPath(new URL('../dist', import.meta.url))
const backend = `http://127.0.0.1:${process.env.WEB_AUTH_MOCK_PORT || '4921'}/backend`
// WebKit requires HTTPS even on loopback for the fixture's Secure cookie.
const tls = process.env.UI_TLS_DIR
const origin = (tls ? 'https' : 'http') + '://127.0.0.1:4192'
const docsRoot = fileURLToPath(new URL('../../user-docs/.vitepress/dist', import.meta.url))
const request = (path, init) => fetch(backend + path, init)
const state = async () => (await request('/__fixture__/state')).json()
const count = (calls, path) => calls.filter(call => call.path === path).length
const portfolioPaths = ['/api/web/v1/user/portfolio', '/api/web/v1/user/portfolio/positions',
  '/api/web/v1/user/portfolio/history', '/api/web/v1/user/performance', '/api/web/v1/user/service-wallet']

function contrast(foreground, background) {
  const luminance = color => color.match(/[\d.]+/g).slice(0, 3).map(Number)
    .map(value => value / 255).map(value => value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4)
    .reduce((sum, value, index) => sum + value * [.2126, .7152, .0722][index], 0)
  const a = luminance(foreground), b = luminance(background)
  return (Math.max(a, b) + .05) / (Math.min(a, b) + .05)
}

const handle = async (req, res) => {
  try {
    const path = new URL(req.url, origin).pathname
    if (path.startsWith('/api/') || path.startsWith('/__fixture__/')) {
      const headers = new Headers()
      for (const name of ['authorization', 'cookie', 'origin', 'content-type']) if (req.headers[name]) headers.set(name, req.headers[name])
      const chunks = []; for await (const chunk of req) chunks.push(chunk)
      const reply = await request(req.url, {method: req.method, headers, redirect: 'manual',
        body: chunks.length ? Buffer.concat(chunks) : undefined})
      res.writeHead(reply.status, Object.fromEntries(reply.headers))
      res.end(Buffer.from(await reply.arrayBuffer()))
      return
    }
    const docs = path.startsWith('/__docs__/')
    const staticRoot = docs ? docsRoot : root
    const docsPath = docs ? path.slice('/__docs__'.length) : ''
    const file = resolve(staticRoot, docs ? '.' + (docsPath === '/' ? '/index.html' : extname(docsPath) ? docsPath : docsPath + '.html')
      : path.startsWith('/assets/') || path.startsWith('/errors/') || path === '/app-loader.js' ? '.' + path : 'app.html')
    if (!file.startsWith(staticRoot + sep)) throw new Error('Invalid fixture path')
    res.writeHead(200, {'Content-Type': {'.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json', '.woff2': 'font/woff2'}[extname(file)]})
    res.end(await readFile(file))
  } catch {res.writeHead(502); res.end('Fixture connection failed')}
}
const server = tls ? (await import('node:https')).createServer({
  key: await readFile(resolve(tls,'key.pem')), cert: await readFile(resolve(tls,'cert.pem'))
}, handle) : createServer(handle)
await new Promise(resolve => server.listen(4192, '127.0.0.1', resolve))
const browser = await playwright[engine].launch({headless: true,
  ...(process.env.PLAYWRIGHT_EXECUTABLE_PATH ? {executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH} : {})})
const errors = []
const contexts = []
async function newContext(options = {}) {
  const context = await browser.newContext({ignoreHTTPSErrors: !!tls, ...options})
  contexts.push(context)
  await context.route('https://**', route => route.request().url().startsWith(origin + '/') ? route.continue() : route.abort())
  await context.route('https://docs.youtradecs.xyz/**', async route => {
    const url = new URL(route.request().url())
    const reply = url.pathname === '/api/web/v1/steam/currency' ? await request(url.pathname)
      : await context.request.get(origin + '/__docs__' + url.pathname + url.search)
    if (reply instanceof Response) {
      await route.fulfill({status: reply.status, headers: Object.fromEntries(reply.headers), body: Buffer.from(await reply.arrayBuffer())})
    } else await route.fulfill({response: reply})
  })
  await context.route(/^https:\/\/youtradecs\.xyz\/api\/web\/v1\/(overview(?:\/(deals|documents|operations))?|steam\/currency)(\?.*)?$/, async route => {
    const url = new URL(route.request().url())
    const reply = await request(url.pathname + url.search)
    await route.fulfill({status: reply.status, contentType: 'application/json',
      headers: {'Access-Control-Allow-Origin': origin}, body: await reply.text()})
  })
  context.on('page', page => page.on('pageerror', error => errors.push(error.message)))
  return context
}
async function dashboard(page) {
  await page.waitForURL('**/dashboard')
  await page.getByRole('heading', {name: 'Личный кабинет', exact: true}).waitFor()
  await page.locator('.portfolio-loading').first().waitFor({state: 'detached'})
}
async function navigate(page, path) {
  await page.evaluate(path => {history.pushState({}, '', path); window.dispatchEvent(new PopStateEvent('popstate'))}, path)
}
async function login(page) {
  await page.goto(origin + '/auth')
  await page.getByRole('button', {name: 'Telegram', exact: true}).click()
  await dashboard(page)
}
async function openProfile(page) {
  await page.mouse.move(0, 200)
  await page.locator('.site-profile-trigger').hover()
  await page.locator('.site-profile[open]').waitFor()
}

async function checkHistoryMarker(plot) {
  const onLine = await plot.evaluate(element => {
    const path = element.querySelector('path')
    const box = element.querySelector('.portfolio-chart-marker').getBoundingClientRect()
    const center = new DOMPoint(box.x + box.width / 2, box.y + box.height / 2)
    return path.isPointInStroke(center.matrixTransform(path.getScreenCTM().inverse()))
  })
  assert.ok(onLine, 'the marker center must stay on the rendered capital line')
}

async function checkPortfolio(page) {
  const privacy = page.getByRole('button', {name: 'Скрывать суммы'})
  const wallet = page.getByRole('group', {name: 'Сервисный баланс'})
  await wallet.getByText(/42,15/).waitFor()
  await page.getByText('+6,32%', {exact: true}).waitFor()
  assert.equal(await page.locator('.portfolio-charts h2').allTextContents().then(titles => titles.join('|')),
    'Распределение капитала|История капитала')
  assert.equal(await page.getByText('Разбивка по портфелям', {exact: true}).count(), 0)
  assert.equal(await page.locator('.portfolio-balance-row').filter({hasText: 'Продажа'}).getByText(/35,00/).count(), 1)
  assert.equal(await page.locator('.portfolio-valuation [data-sign="positive"]').count(), 2)
  const valuation = page.locator('.portfolio-valuation h3')
  const income = page.getByRole('heading', {name: 'Доходы за сегодня 1', exact: true})
  assert.equal(await valuation.innerText(), 'Оценка предметов 2/2')
  await income.waitFor()
  const typography = locator => locator.evaluate(element => {
    const {color, fontSize, fontWeight, letterSpacing} = getComputedStyle(element)
    return {color, fontSize, fontWeight, letterSpacing}
  })
  assert.deepEqual(await typography(income), await typography(valuation))
  assert.deepEqual(await typography(income.locator('span')), await typography(valuation.locator('span')))
  const filters = await page.locator('.portfolio-select').evaluateAll(fields => fields.map(field => {
    const select = field.querySelector('select')
    const icon = field.querySelector('svg')
    const input = select.getBoundingClientRect()
    const arrow = icon.getBoundingClientRect()
    return {appearance: getComputedStyle(select).appearance, height: input.height,
      inset: input.right - arrow.right, centerOffset: input.y + input.height / 2 - arrow.y - arrow.height / 2}
  }))
  assert.equal(filters.length, 3)
  for (const {appearance, height, inset, centerOffset} of filters) {
    assert.equal(appearance, 'none')
    assert.ok(height >= 44)
    assert.equal(inset, 12)
    assert.ok(Math.abs(centerOffset) < 1)
  }
  const period = page.getByRole('combobox', {name: 'Период'})
  const outline = () => period.evaluate(async select => {
    const {transitionDuration, transitionProperty} = getComputedStyle(select)
    await Promise.all(select.getAnimations().map(animation => animation.finished))
    return {color: getComputedStyle(select).outlineColor, transitionDuration, transitionProperty}
  })
  await page.getByRole('combobox', {name: 'Портфель'}).focus()
  await page.keyboard.press('Tab')
  assert.equal(await period.evaluate(select => document.activeElement === select), true)
  const focusedOutline = await outline()
  assert.equal(focusedOutline.transitionProperty, 'outline-color')
  assert.equal(focusedOutline.transitionDuration, '0.14s')
  assert.notEqual(focusedOutline.color, 'rgba(0, 0, 0, 0)')
  await period.click()
  await period.selectOption('7')
  assert.equal((await outline()).color, 'rgba(0, 0, 0, 0)')
  await page.keyboard.press('Escape')
  await period.selectOption('30')
  const balanceIconOffsets = []
  for (const box of await page.locator('.portfolio-balance-pair').all()) {
    assert.ok((await box.boundingBox()).height <= 40, 'balance amounts stay in a compact row')
    const offsets = []
    for (const cell of await box.locator(':scope > div').all()) {
      const icon = await cell.locator('svg').boundingBox()
      assert.equal(icon.width, 20)
      assert.equal(await cell.locator('dd').evaluate(amount => getComputedStyle(amount).textAlign), 'center')
      offsets.push(icon.x)
    }
    balanceIconOffsets.push(offsets)
  }
  assert.deepEqual(balanceIconOffsets[0], balanceIconOffsets[1])
  const distribution = page.locator('.portfolio-distribution-ring')
  const initialShare = distribution.locator('output[data-kind="buy"]')
  assert.equal(await initialShare.innerText(), '41,67%', 'equal shares select the first segment')
  const donut = distribution.locator('svg')
  const ring = await donut.boundingBox()
  const radius = await donut.evaluate(svg => svg.querySelector('circle').r.baseVal.value / svg.viewBox.baseVal.width)
  for (const [kind, degrees, percent] of [['buy', 75, '41,67%'], ['sale', 180, '16,67%'], ['items', 285, '41,67%']]) {
    const angle = degrees * Math.PI / 180
    await page.mouse.move(ring.x + ring.width * (.5 + radius * Math.sin(angle)),
      ring.y + ring.height * (.5 - radius * Math.cos(angle)))
    const share = distribution.locator(`output[data-kind="${kind}"]`)
    await share.waitFor()
    assert.equal(await share.innerText(), percent)
    assert.equal((await typography(share)).color, await distribution.locator(`circle[data-kind="${kind}"]`)
      .evaluate(element => getComputedStyle(element).stroke))
  }
  const hoveredSegment = distribution.locator('circle[data-kind="items"]')
  const strokeWidth = () => hoveredSegment.evaluate(element => parseFloat(getComputedStyle(element).strokeWidth))
  await hoveredSegment.evaluate(async element => {
    await Promise.all(element.getAnimations().map(animation => animation.finished))
  })
  assert.equal(await strokeWidth(), 30)
  const lastShare = distribution.locator('output[data-kind="items"] .portfolio-amount')
  await page.mouse.move(0, 200)
  assert.equal(await lastShare.innerText(), '41,67%', 'the last segment remains selected when the pointer leaves')
  const shareAnimation = () => lastShare.evaluate(element => getComputedStyle(element).animationName)
  assert.equal(await shareAnimation(), 'portfolio-share-in')
  await page.emulateMedia({reducedMotion: 'reduce'})
  assert.equal((await outline()).transitionDuration, '0s')
  assert.equal(await shareAnimation(), 'none')
  assert.equal(await strokeWidth(), 24)
  assert.equal(await hoveredSegment.evaluate(element => getComputedStyle(element).transitionDuration), '0s')
  await page.emulateMedia({reducedMotion: null})
  assert.equal(await page.getByText('После продажи', {exact: true}).count(), 1)
  assert.equal(await page.getByText(/Старейший расчёт|Сделок в расчёте|^Оборот продаж/u).count(), 0)
  assert.doesNotMatch(await page.locator('.portfolio-page').innerText(), /(?:Профиль|Аккаунт|Портфель|Набор)\s*#\d+/u)
  const capitalChart = page.getByRole('img', {name: 'Изменение оценочного капитала в долларах'})
  const capitalLine = capitalChart.locator('path')
  await capitalLine.waitFor()
  assert.equal(await capitalLine.count(), 1, 'one line spans the gaps between observations')
  assert.equal(await capitalChart.locator('circle').count(), 0)
  const readTheme = () => page.evaluate(() => document.documentElement.dataset.siteTheme)
  const initialTheme = await readTheme()
  for (const theme of ['light', 'dark']) {
    if (await readTheme() !== theme) await page.locator('.site-theme-toggle').click()
    const {paper, colors} = await distribution.evaluate(ring => ({
      paper: getComputedStyle(ring.closest('.portfolio-section')).backgroundColor,
      colors: [...ring.querySelectorAll('.portfolio-distribution-segment')].map(segment => getComputedStyle(segment).stroke),
    }))
    assert.equal(new Set(colors).size, 3)
    for (const color of colors) assert.ok(contrast(color, paper) >= 4.5)
    assert.ok(contrast(await capitalLine.evaluate(line => getComputedStyle(line).stroke), paper) >= 3)
    if (process.env.AUTH_SCREENSHOT_DIR) {
      await mkdir(process.env.AUTH_SCREENSHOT_DIR, {recursive: true})
      await page.locator('.portfolio-charts').screenshot({path: resolve(process.env.AUTH_SCREENSHOT_DIR, `capital-charts-${theme}.png`)})
    }
  }
  if (await readTheme() !== initialTheme) await page.locator('.site-theme-toggle').click()
  await page.getByRole('rowheader', {name: /AK-47 \| Slate/}).waitFor()
  await page.getByRole('button', {name: 'Далее', exact: true}).click()
  await page.getByRole('rowheader', {name: /AWP \| Redline/}).waitFor()
  assert.equal(await page.locator('.portfolio-table [data-sign="negative"]').count(), 2)
  await privacy.click()
  assert.equal(await privacy.getAttribute('aria-pressed'), 'true')
  assert.equal(await wallet.innerText(), '****')
  const displayedValues = await page.locator('.portfolio-page .portfolio-amount').allTextContents()
  assert.ok(displayedValues.every(value => value === '****' || value.endsWith('%')))
  assert.ok(displayedValues.includes('+6,32%'))
  assert.equal(await page.locator('.portfolio-table [data-sign="negative"]').count(), 1)
  await distribution.locator('circle[data-kind="buy"]').focus()
  assert.equal(await distribution.locator('output').innerText(), '41,67%')
  await page.reload()
  await dashboard(page)
  assert.equal(await privacy.getAttribute('aria-pressed'), 'true')
  await privacy.click()
  await wallet.getByText(/42,15/).waitFor()
  await page.getByText('+6,32%', {exact: true}).waitFor()
  await page.getByRole('combobox', {name: 'Статус'}).selectOption('LISTED')
  await page.getByText('Открытых позиций пока нет').waitFor()
  await page.getByRole('combobox', {name: 'Статус'}).selectOption('')

  const historyUrl = '**/api/web/v1/user/portfolio/history?*'
  await page.route(historyUrl, async route => {
    const response = await route.fetch()
    const history = await response.json()
    const start = Math.ceil(history.fromSeconds / 86400) * 86400
    const samples = [[300, 90], [6 * 3600 - 300, 110], [6 * 3600, 190], [86400, 220]]
    const points = samples.map(([offset, totalCapitalUsd]) => ({
      ...history.points[0], snapshotAt: start + offset, capital: {...history.points[0].capital, totalCapitalUsd},
    }))
    await route.fulfill({response, json: {...history, points}})
  })
  for (const [days, minimum, turns] of [['7', '100,00', 1], ['30', '130,00', 0]]) {
    await period.selectOption(days)
    await capitalLine.waitFor()
    const chart = page.locator('.portfolio-chart-plot')
    const popup = chart.locator('.portfolio-chart-tooltip')
    assert.equal(await page.locator('.portfolio-history-caption').count(), 0)
    await chart.press('Home')
    await popup.locator('.portfolio-chart-estimate').waitFor({state:'hidden'})
    assert.equal(await popup.locator('strong').innerText(), await popup.locator('.portfolio-amount').innerText())
    const size = node => [node.offsetWidth, node.offsetHeight]
    const exactSize = await popup.evaluate(size)
    await chart.hover({position:{x:40,y:40}})
    await popup.locator('.portfolio-chart-estimate').waitFor({state:'visible'})
    assert.deepEqual(await popup.evaluate(size), exactSize)
    await checkHistoryMarker(chart)
    if (turns) {
      await chart.press('Home')
      await chart.press('ArrowRight')
      await checkHistoryMarker(chart)
    }
    await chart.press('Escape')
    const amounts = await page.locator('.portfolio-chart-scale .portfolio-amount').allTextContents()
    assert.ok(amounts[0].startsWith('220,00') && amounts[1].startsWith(minimum))
    assert.equal((await capitalLine.getAttribute('d')).match(/Q /g)?.length ?? 0, turns)
  }
  await page.unroute(historyUrl)
  await period.selectOption('1')

  const walletReads = count((await state()).calls, portfolioPaths[4])
  const selectedSummary = '**/api/web/v1/user/portfolio?tdpId=5'
  await page.route(historyUrl, async route => {
    const response = await route.fetch()
    const history = await response.json()
    const rise = Math.floor(history.points.length / 3)
    const fall = Math.floor(history.points.length * 2 / 3)
    const samples = [[0, 208], [Math.floor(rise / 2), 208.3], [rise - 2, 208.1], [rise - 1, 208], [rise, 225],
      [Math.floor((rise + fall) / 2), 224.8], [fall - 1, 225], [fall, 214], [history.points.length - 1, 240]]
    const points = samples.map(([index, totalCapitalUsd]) => {
      const point = history.points[index]
      return {...point, capital: {...point.capital, totalCapitalUsd}}
    })
    await route.fulfill({response, json: {...history, points}})
  })
  await page.route(selectedSummary, async route => {
    const response = await route.fetch()
    const summary = await response.json()
    await route.fulfill({response, json: {...summary, capital: {
      ...summary.capital, totalCapitalUsd: 300, inventoryEstimatedUsd: 160,
    }}})
  })
  const filteredPaths = portfolioPaths.slice(0, 4)
  const filtered = filteredPaths.map(path => page.waitForResponse(response => {
    const url = new URL(response.url())
    return url.pathname === path && url.searchParams.get('tdpId') === '5' && response.ok()
  }))
  await page.getByRole('combobox', {name: 'Портфель'}).selectOption('5')
  const [, , historyWithGaps, performance] = await Promise.all(filtered)
  const {points} = await historyWithGaps.json()
  const path = await capitalLine.getAttribute('d')
  const commands = path.split(/ (?=[MLQ] )/).map(command => ({
    kind: command[0], coordinates: command.slice(2).split(' ').map(Number),
  }))
  assert.deepEqual(commands[0].coordinates, [1, 90])
  assert.deepEqual(commands.at(-1).coordinates, [99, 10])
  assert.deepEqual(commands.map(command => command.kind), ['M', 'L', 'Q', 'L', 'Q', 'L', 'Q', 'L', 'Q', 'L'])
  assert.ok(commands[2].coordinates[0] - commands[1].coordinates[0] >= 3.9,
    'the line begins turning before the edge of a densely sampled plateau')
  let lastX = 0
  for (const {coordinates} of commands) {
    for (let index = 0; index < coordinates.length; index += 2) {
      const [x, y] = coordinates.slice(index, index + 2)
      assert.ok(x >= lastX && y >= 10 && y <= 90)
      lastX = x
    }
  }
  const plot = page.locator('.portfolio-chart-plot')
  const tooltip = plot.locator('.portfolio-chart-tooltip')
  assert.doesNotMatch(await page.locator('.portfolio-history').innerText(), /Снимки|между оценками/)
  await plot.press('Home')
  await checkHistoryMarker(plot)
  // This sample is omitted from the flat section of the simplified path.
  await plot.press('ArrowRight')
  await checkHistoryMarker(plot)
  assert.match(await tooltip.locator('.portfolio-amount').innerText(), /208,30/)
  assert.equal(await tooltip.locator('time').getAttribute('datetime'), new Date(points[1].snapshotAt * 1000).toISOString())
  await plot.press('Escape')
  // Keep keyboard focus on the mask toggle while the pointer inspects the chart.
  await privacy.focus()
  const bounds = await plot.boundingBox()
  // Inspect a point well outside the 3px snap zone, then the exact endpoint.
  const hoverX = (commands.at(-2).coordinates.at(-2) + 99) / 2
  await page.mouse.move(bounds.x + bounds.width * hoverX / 100, bounds.y + bounds.height / 2)
  await tooltip.waitFor()
  await checkHistoryMarker(plot)
  assert.equal(await plot.locator('.portfolio-chart-marker').count(), 1)
  assert.match(await tooltip.locator('strong').innerText(), /^≈/)
  const estimate = Number((await tooltip.locator('.portfolio-amount').innerText()).match(/[\d,]+/)[0].replace(',', '.'))
  assert.ok(estimate > 214 && estimate < 240, 'the tooltip interpolates the drawn curve between observations')
  assert.ok(await tooltip.locator('time').getAttribute('datetime'))
  await page.mouse.move(bounds.x + bounds.width * .99, bounds.y + bounds.height / 2)
  await tooltip.getByText(/240,00/).first().waitFor()
  await checkHistoryMarker(plot)
  await tooltip.locator('.portfolio-chart-estimate').waitFor({state:'hidden'})
  assert.doesNotMatch(await tooltip.locator('strong').innerText(), /^≈/)
  await privacy.press('Space')
  assert.equal(await tooltip.locator('.portfolio-amount').innerText(), '****')
  await privacy.press('Space')
  await page.mouse.move(0, 0)
  await tooltip.waitFor({state: 'detached'})
  await page.unroute(historyUrl)
  const chartDates = page.locator('.portfolio-chart-dates span')
  const expectedDates = await page.evaluate(timestamps => timestamps.map(timestamp =>
    new Intl.DateTimeFormat('ru-RU', {dateStyle: 'short', timeStyle: 'short'}).format(timestamp * 1000)),
  [points[0].snapshotAt, points.at(-1).snapshotAt])
  assert.deepEqual(await chartDates.allTextContents(), expectedDates, 'the timeline spans the available observations')
  const largestShare = distribution.locator('output[data-kind="items"]')
  assert.equal(await largestShare.innerText(), '53,33%', 'the largest segment is selected even if it is last')
  await page.unroute(selectedSummary)
  const performanceParams = new URL(performance.url()).searchParams
  const midnight = await page.evaluate(() => new Date().setHours(0, 0, 0, 0) / 1000)
  assert.equal(Number(performanceParams.get('from_seconds')), midnight)
  assert.ok(Number(performanceParams.get('until_seconds')) > midnight)
  assert.equal(count((await state()).calls, portfolioPaths[4]), walletReads, 'the wallet belongs to the profile')

  const performanceReads = count((await state()).calls, portfolioPaths[3])
  await page.route(historyUrl, route =>
    route.fulfill({status: 503, contentType: 'application/json', body: '{}'}))
  const history = page.waitForResponse(response =>
    new URL(response.url()).pathname === portfolioPaths[2] && response.status() === 503)
  await page.getByRole('combobox', {name: 'Период'}).selectOption('7')
  const historyParams = new URL((await history).url()).searchParams
  assert.equal(Number(historyParams.get('until_seconds')) - Number(historyParams.get('from_seconds')), 7 * 86400)
  await page.getByRole('alert').filter({hasText: 'история капитала'}).waitFor()
  await page.getByText('+6,32%', {exact: true}).waitFor()
  assert.equal(count((await state()).calls, portfolioPaths[3]), performanceReads)
  assert.equal(await wallet.getByText(/42,15/).isVisible(), true)
  await page.unroute(historyUrl)

  await page.route(historyUrl, async route => {
    const response = await route.fetch()
    const history = await response.json()
    const [point, missing] = history.points
    await route.fulfill({response, json: {...history, points: [
      point, {...missing, capital: {...missing.capital, totalCapitalUsd: null}},
    ]}})
  })
  await page.getByRole('combobox', {name: 'Период'}).selectOption('1')
  const singlePoint = capitalChart.locator('circle')
  assert.equal(await singlePoint.getAttribute('cx'), '50')
  assert.equal(await capitalLine.count(), 0)
  assert.equal(await chartDates.count(), 1, 'missing estimates do not extend the timeline')
  await page.unroute(historyUrl)
}

async function checkPortfolioRefresh(page) {
  const status = page.getByRole('combobox', {name: 'Статус'})
  await status.selectOption('NOT_LISTED')
  await page.getByRole('button', {name: 'Далее', exact: true}).click()
  const position = page.getByRole('rowheader', {name: /AWP \| Redline/})
  await position.waitFor()

  const walletPath = portfolioPaths[4]
  const wallet = page.getByRole('group', {name: 'Сервисный баланс'})
  let walletStatus = 503
  let releaseWallet
  const pendingWallet = new Promise(resolve => {releaseWallet = resolve})
  await page.route(`**${walletPath}`, async route => {
    await pendingWallet
    await route.fulfill({status: walletStatus, json: {product: 'YOUTRADE_PRO', serviceBalanceUsd: 43.21}})
  })
  const refreshed = portfolioPaths.slice(0, 4).map(path => page.waitForResponse(response => {
    const url = new URL(response.url())
    return url.pathname === path && url.searchParams.get('tdpId') === '5' && response.ok()
  }))
  const overview = page.waitForResponse(response => response.url().endsWith(portfolioPaths[0]) && response.ok())
  const walletFailure = page.waitForResponse(response => response.url().endsWith(walletPath) && response.status() === 503)
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 100))
  await page.clock.fastForward(5 * 60 * 1000)
  const [, positions, history] = await Promise.all([...refreshed, overview])
  const positionParams = new URL(positions.url()).searchParams
  assert.equal(positionParams.get('status'), 'NOT_LISTED')
  assert.equal(positionParams.get('afterId'), '11')
  const historyParams = new URL(history.url()).searchParams
  assert.equal(Number(historyParams.get('until_seconds')) - Number(historyParams.get('from_seconds')), 86400)
  assert.equal(await wallet.getByText(/42,15/).isVisible(), true)
  assert.equal(await wallet.getAttribute('aria-busy'), 'false')
  releaseWallet()
  await (await walletFailure).finished()
  assert.equal(await position.isVisible(), true)

  const hideTab = hidden => page.evaluate(hidden => {
    Object.defineProperty(document, 'hidden', {value: hidden, configurable: true})
    document.dispatchEvent(new Event('visibilitychange'))
  }, hidden)
  await hideTab(true)
  const callsBefore = (await state()).calls.filter(call => portfolioPaths.includes(call.path)).length
  await page.clock.fastForward(5 * 60 * 1000)
  assert.equal((await state()).calls.filter(call => portfolioPaths.includes(call.path)).length, callsBefore)
  assert.equal(await wallet.getByText(/42,15/).isVisible(), true)
  assert.equal(await page.getByRole('alert').count(), 0)

  walletStatus = 200
  await hideTab(false)
  await page.clock.runFor(1)
  await wallet.getByText(/43,21/).waitFor()
  await page.unroute(`**${walletPath}`)
  await page.clock.resume()
}

async function checkOperationPreview() {
  const context = await newContext({viewport: {width: 375, height: 812}})
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], {origin})
  const page = await context.newPage()
  const path = '/api/web/v1/overview/operations'
  let releaseOperations
  const pendingOperations = new Promise(resolve => {releaseOperations = resolve})
  await page.route(`**${path}`, async route => {
    await pendingOperations
    await route.fallback()
  })
  await page.clock.install()
  await page.goto(origin + '/auth')
  await page.getByRole('heading', {name: 'Войти в Y.CS'}).waitFor()
  await page.locator('#app-loader').waitFor({state: 'detached'})
  assert.equal(count((await state()).calls, path), 0, 'mobile login does not fetch the operation feed')
  await page.setViewportSize({width: 1280, height: 900})
  const preview = page.locator('.operation-preview-stage')
  const loader = preview.locator('.site-wait-line')
  await loader.waitFor()
  assert.equal(await loader.count(), 1)
  const loadingBox = await preview.boundingBox()
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 100))
  releaseOperations()
  const cards = preview.locator('.operation-preview-card')
  const slots = preview.locator('.operation-preview-slot')
  const empty = () => preview.locator('.operation-preview-slot:empty')
  const getSlot = element => element.evaluate(el => [...el.parentElement.children].indexOf(el))
  const getName = async button => (await button.getAttribute('aria-label')).replace('Скопировать название: ', '')
  const cardNames = async () => Promise.all((await cards.getByRole('button').all()).map(getName))
  const leaving = preview.locator('[data-leaving="true"]')
  await slots.first().waitFor({state: 'attached'})
  assert.equal(await slots.count(), 9)
  assert.equal(await cards.count(), 0)
  for (let size = 1; size <= 8; size++) {
    await page.clock.runFor(130)
    await cards.nth(size - 1).waitFor({state: 'attached'})
    assert.equal(await cards.count(), size, 'the grid fills one tile at a time')
    assert.equal(await leaving.count(), 0, 'rotation waits for the initial fill')
  }
  await page.clock.resume()
  assert.equal(new Set(await cardNames()).size, 8, 'different trades for the same skin only show once')
  assert.deepEqual(await preview.boundingBox(), loadingBox, 'loading reserves the grid space')
  const form = await page.locator('.auth-page-form').boundingBox()
  assert.ok(form.x > 1280 / 2, 'the form sits inside the right half')

  const nextRotation = async () => {
    await page.clock.fastForward(1_251)
    await leaving.waitFor({state: 'attached'})
    assert.equal(await cards.count(), 8, 'the outgoing and incoming cards never overlap')
    return leaving.getAttribute('data-operation-id')
  }
  const initial = await nextRotation()
  const pinned = preview.locator(`[data-operation-id="${initial}"]`)
  const pinBox = await pinned.boundingBox()
  await page.mouse.move(pinBox.x + pinBox.width / 2, pinBox.y + pinBox.height / 2)
  await leaving.waitFor({state: 'detached'})
  assert.equal(await pinned.getAttribute('data-leaving'), 'false', 'hover cancels the outgoing card')

  const copy = pinned.getByRole('button', {name: /^Скопировать название/})
  const name = await getName(copy)
  assert.equal(await copy.evaluate(button => document.getElementById(button.getAttribute('aria-describedby')).className),
    'operation-preview-details', 'the card describes the direction and amount')
  assert.ok(!(await pinned.innerText()).includes(name), 'the card does not display the skin name on hover')
  await copy.locator('.operation-preview-image').click()
  await pinned.getByText('Скопировано', {exact: true}).waitFor()
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), name)
  assert.ok(await pinned.evaluate(el => parseFloat(getComputedStyle(el).scale)) > 1, 'hover expands the card')
  assert.equal(await pinned.locator('.operation-preview-image').evaluate(el => getComputedStyle(el).filter), 'none')

  const vacancy = await getSlot(empty())
  const pinnedSlot = await getSlot(pinned.locator('..'))
  const outgoing = await nextRotation()
  assert.notEqual(outgoing, initial, 'hover leaves the other cards in rotation')
  const outgoingSlot = await getSlot(leaving.locator('..'))
  const distance = index => Math.hypot(index % 3 - vacancy % 3, Math.floor(index / 3) - Math.floor(vacancy / 3))
  assert.ok(Array.from({length: 9}, (_, index) => index)
    .filter(index => index !== pinnedSlot && distance(index) > distance(outgoingSlot)).length <= 1,
    'the outgoing card is one of the two farthest eligible cards from the vacancy')
  const outgoingName = await getName(leaving.getByRole('button'))
  await page.clock.fastForward(551)
  const arrivedCard = slots.nth(vacancy).locator('.operation-preview-card')
  const arrived = await arrivedCard.getAttribute('data-operation-id')
  assert.notEqual(arrived, outgoing, 'the new card occupies the previous vacancy')
  assert.equal(await empty().count(), 1)
  assert.equal(await pinned.count(), 1)
  assert.notEqual(await nextRotation(), arrived, 'the latest card skips the next rotation')
  await page.clock.fastForward(551)
  await leaving.waitFor({state: 'detached'})
  assert.ok(!(await cardNames()).includes(outgoingName), 'a removed skin cannot return immediately')

  await page.mouse.move(960, 160)
  await cards.first().getByRole('button').focus()
  await page.keyboard.press('Tab')
  const focusedCard = preview.locator('.operation-preview-card:has(:focus-visible)')
  const focused = await focusedCard.getAttribute('data-operation-id')
  const focusedName = await getName(focusedCard.getByRole('button'))
  await page.keyboard.press('Enter')
  await focusedCard.getByText('Скопировано', {exact: true}).waitFor()
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), focusedName)
  assert.notEqual(await nextRotation(), focused, 'keyboard focus holds the selected card')
  await page.clock.fastForward(551)
  await leaving.waitFor({state: 'detached'})

  await page.emulateMedia({reducedMotion: 'reduce'})
  const cardIds = () => cards.evaluateAll(rows => rows.map(row => row.dataset.operationId))
  const before = await cardIds()
  await page.clock.fastForward(3_001)
  assert.deepEqual(await cardIds(), before, 'reduced motion keeps the grid static')
  if (process.env.AUTH_SCREENSHOT_DIR) {
    await mkdir(process.env.AUTH_SCREENSHOT_DIR, {recursive: true})
    await page.screenshot({path: resolve(process.env.AUTH_SCREENSHOT_DIR, 'login-grid-focus.png')})
  }
  const reads = count((await state()).calls, path)
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', {configurable: true, value: true})
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await page.clock.fastForward(30_001)
  assert.equal(count((await state()).calls, path), reads, 'hidden pages do not poll')
  await request('/__fixture__/operations?value=unavailable')
  const failedRefresh = page.waitForResponse(response => response.url().includes(path) && response.status() === 503)
  await page.evaluate(() => {
    delete document.hidden
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await failedRefresh
  assert.deepEqual(await cardIds(), before, 'a temporary failure keeps the current snapshot')
  await request('/__fixture__/operations?value=empty')
  await page.clock.fastForward(30_001)
  await page.getByText('Операций пока нет.').waitFor()

  await request('/__fixture__/operations?value=initial')
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 100))
  await page.reload({waitUntil: 'domcontentloaded'})
  await cards.nth(7).waitFor({state: 'attached'})
  assert.equal(await empty().count(), 1, 'reduced motion fills the grid without a timer')

  await context.close()
  contexts.pop()
}
async function checkControlStyles(page) {
  const sample = locator => locator.evaluate(element => {
    const style = getComputedStyle(element)
    const surface = getComputedStyle(document.querySelector('.site-header'))
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 1
    const paint = canvas.getContext('2d')
    paint.fillStyle = surface.backgroundColor
    paint.fillRect(0, 0, 1, 1)
    const alpha = paint.getImageData(0, 0, 1, 1).data[3] / 255
    paint.globalCompositeOperation = 'destination-over'
    paint.fillStyle = document.documentElement.dataset.siteTheme === 'dark' ? '#fff' : '#000'
    paint.fillRect(0, 0, 1, 1)
    const rgb = [...paint.getImageData(0, 0, 1, 1).data].slice(0, 3)
    return {background: style.backgroundColor, color: style.color, border: style.borderTopWidth,
      radius: style.borderTopLeftRadius, width: element.getBoundingClientRect().width,
      height: element.getBoundingClientRect().height, outline: style.outlineWidth,
      surface: `rgb(${rgb.join(', ')})`, alpha}
  })
  await page.setViewportSize({width: 1280, height: 900})
  for (const theme of ['dark', 'light']) {
    if (await page.evaluate(() => document.documentElement.dataset.siteTheme) !== theme) await page.locator('.site-theme-toggle').click()
    await page.mouse.move(0, 200)
    await page.waitForTimeout(180)
    const icon = page.locator('.site-theme-toggle')
    const idle = await sample(icon)
    assert.equal(idle.border, '0px')
    assert.equal(idle.background, 'rgba(0, 0, 0, 0)')
    assert.equal(idle.radius, '10px')
    assert.ok(idle.width >= 34 && idle.height >= 34)
    assert.ok(idle.alpha >= .9 && idle.alpha < 1, 'the shared header is slightly translucent')
    assert.ok(contrast(idle.color, idle.surface) >= 3)
    const login = page.locator('.site-account-link')
    const loginStyle = await sample(login)
    assert.ok(contrast(loginStyle.color, loginStyle.background) >= 4.5)
    await icon.hover()
    await page.waitForTimeout(180)
    const hover = await sample(icon)
    assert.notEqual(hover.background, idle.background)
    assert.ok(contrast(hover.color, hover.background) >= 3)
    if (process.env.AUTH_SCREENSHOT_DIR) await page.screenshot({path: resolve(process.env.AUTH_SCREENSHOT_DIR, `controls-hover-${theme}.png`), clip: {x: 0, y: 0, width: 1280, height: 90}})
    await page.mouse.down()
    await page.waitForTimeout(180)
    assert.notEqual((await sample(icon)).background, hover.background)
    await page.mouse.move(0, 200)
    await page.mouse.up()
    await icon.focus()
    await page.keyboard.press('Tab')
    await page.keyboard.press('Shift+Tab')
    assert.equal((await sample(icon)).outline, '2px')
    if (process.env.AUTH_SCREENSHOT_DIR) await page.screenshot({path: resolve(process.env.AUTH_SCREENSHOT_DIR, `controls-${theme}.png`), clip: {x: 0, y: 0, width: 1280, height: 90}})
    await page.keyboard.press('Tab')
  }
}
async function checkLayout(page, name) {
  await page.locator('#app-loader').waitFor({state: 'detached'})
  await page.locator('.site-header .ticker-item em').first().waitFor()
  for (const width of [320, 375, 768, 960, 1280]) {
    await page.setViewportSize({width, height: 900})
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${name} must fit at ${width}px`)
    const header = await page.evaluate(() => {
      const root = document.querySelector('.site-header').getBoundingClientRect()
      const ticker = document.querySelector('.currency-ticker').getBoundingClientRect()
      const nav = document.querySelector('.site-header-inner').getBoundingClientRect()
      return {height: root.height, top: root.top, tickerTop: ticker.top, tickerBottom: ticker.bottom,
        navTop: nav.top, duration: getComputedStyle(document.querySelector('.ticker-track')).animationDuration}
    })
    assert.ok(header.height <= (width <= 620 ? 61 : 65), `${name} header must remain slim at ${width}px`)
    assert.equal(header.tickerTop, header.top)
    assert.equal(header.tickerBottom, header.navTop)
    assert.equal(header.duration, '60s')
    const formButton = page.locator('.auth-page-login')
    if (await formButton.count()) assert.ok(await formButton.evaluate(element => element.getBoundingClientRect().height >= 44), `login form action must remain easy to tap at ${width}px`)
    if (process.env.AUTH_SCREENSHOT_DIR && [375, 1280].includes(width)) {
      await mkdir(process.env.AUTH_SCREENSHOT_DIR, {recursive: true})
      await page.screenshot({path: resolve(process.env.AUTH_SCREENSHOT_DIR, `${name}-${width}.png`), fullPage: true})
    }
  }
  await page.evaluate(() => window.scrollTo(0, 500))
  assert.equal(Math.round(await page.locator('.site-header').evaluate(element => element.getBoundingClientRect().top)), 0)
  await page.evaluate(() => window.scrollTo(0, 0))
}
async function run() {
  if (process.env.UI_MOTION) {
    const {checkMotion} = await import('./check-motion.mjs')
    await checkMotion({origin, newContext, login})
    assert.deepEqual(errors, [])
    return
  }
  if (process.env.UI_CONTINUITY) {
    const {checkContinuity} = await import('./check-continuity.mjs')
    await checkContinuity({origin, newContext, login, dashboard, navigate})
    assert.deepEqual(errors, [])
    return
  }
  if (process.env.UI_ENGINE) {
    const {checkInterface} = await import('./check-interface.mjs')
    await checkInterface({origin, newContext, login, dashboard, navigate, browser})
    assert.deepEqual(errors, [])
    return
  }
  await request('/__fixture__/reset')
  await checkOperationPreview()
  await request('/__fixture__/reset')
  for (const code of ['telegram_login_failed', 'access_denied', 'login_expired', 'temporarily_unavailable', '<unexpected>']) {
    const failedLoginContext = await newContext()
    const failedLogin = await failedLoginContext.newPage()
    const before = count((await state()).calls, '/api/web/v1/auth/refresh')
    await failedLogin.goto(origin + '/auth/callback?error=' + encodeURIComponent(code))
    await failedLogin.waitForURL('**/auth')
    await failedLogin.getByRole('alert').waitFor()
    assert.ok(!(await failedLogin.getByRole('alert').innerText()).includes('<unexpected>'))
    assert.equal(count((await state()).calls, '/api/web/v1/auth/refresh'), before)
    await failedLogin.setViewportSize({width: 375, height: 812})
    assert.ok(await failedLogin.locator('.site-toast').evaluate(element => {
      const box = element.getBoundingClientRect()
      return box.left >= 0 && box.right <= innerWidth && getComputedStyle(element).position === 'fixed'
    }))
    if (process.env.AUTH_SCREENSHOT_DIR && code === 'telegram_login_failed') {
      await mkdir(process.env.AUTH_SCREENSHOT_DIR, {recursive: true})
      await failedLogin.locator('#app-loader').waitFor({state: 'detached'})
      await failedLogin.waitForTimeout(180)
      await failedLogin.screenshot({path: resolve(process.env.AUTH_SCREENSHOT_DIR, 'toast-dark-mobile.png')})
      await failedLogin.locator('.site-theme-toggle').click()
      await failedLogin.waitForTimeout(180)
      await failedLogin.screenshot({path: resolve(process.env.AUTH_SCREENSHOT_DIR, 'toast-light-mobile.png')})
    }
    await failedLogin.getByRole('button', {name: 'Закрыть уведомление'}).click()
    assert.equal(await failedLogin.getByRole('alert').count(), 0)
    await login(failedLogin)
    await failedLoginContext.close()
    contexts.pop()
  }
  const notificationContext = await newContext()
  const notificationPage = await notificationContext.newPage()
  await notificationPage.clock.install()
  await login(notificationPage)
  await notificationPage.route('**/api/web/v1/user/p2p/document-acceptances', route => route.request().method() === 'POST'
    ? route.fulfill({status: 503, contentType: 'application/json', body: '{}'}) : route.continue())
  await navigate(notificationPage, '/terms')
  await notificationPage.getByRole('button', {name: 'Принять условия', exact: true}).click()
  await notificationPage.getByRole('alert').waitFor()
  assert.equal(await notificationPage.locator('.site-toast').count(), 1)
  await notificationPage.getByRole('button', {name: 'English', exact: true}).click()
  assert.equal(await notificationPage.getByRole('alert').count(), 0)
  await notificationPage.getByRole('button', {name: 'Русский', exact: true}).click()
  await notificationPage.getByRole('button', {name: 'Принять условия', exact: true}).click()
  await notificationPage.getByRole('alert').waitFor()
  await navigate(notificationPage, '/dashboard')
  await dashboard(notificationPage)
  assert.equal(await notificationPage.getByRole('alert').count(), 0)
  await checkPortfolio(notificationPage)
  await checkPortfolioRefresh(notificationPage)
  await navigate(notificationPage, '/')
  await notificationPage.getByRole('alert').waitFor({state: 'detached'})
  await notificationContext.close()
  contexts.pop()
  const expiredContext = await newContext()
  await expiredContext.route('**/api/web/v1/auth/refresh', async route => {
    await new Promise(resolve => setTimeout(resolve, 1500))
    await route.continue()
  })
  const expired = await expiredContext.newPage()
  await expired.goto(origin + '/auth/callback')
  await expired.getByRole('button', {name: 'Завершаем вход…'}).waitFor()
  await expired.waitForURL('**/auth')
  await expired.getByRole('alert').filter({hasText: 'Не удалось завершить вход'}).waitFor()
  await expiredContext.close()
  contexts.pop()
  await request('/__fixture__/reset')
  const restoringContext = await newContext()
  await restoringContext.route('**/api/web/v1/auth/refresh', async route => {
    await new Promise(resolve => setTimeout(resolve, 1500))
    await route.continue()
  })
  const restoring = await restoringContext.newPage()
  await restoring.goto(origin + '/dashboard')
  await restoring.locator('#app-loader').waitFor({state: 'detached'})
  await restoring.locator('.site-header').waitFor({state: 'visible'})
  await restoring.locator('.site-section-wait').waitFor({state: 'visible'})
  assert.equal(await restoring.locator('.site-header .site-session-status').count(), 1)
  await restoring.waitForURL('**/auth')
  await restoringContext.close()
  contexts.pop()
  await request('/__fixture__/reset')
  const context = await newContext()
  const page = await context.newPage()
  await Promise.all([page.waitForResponse(response => response.url().endsWith('/api/web/v1/auth/refresh')),
    page.goto(origin)])
  assert.equal(new URL(page.url()).pathname, '/')
  assert.equal(count((await state()).calls, '/api/web/v1/auth/refresh'), 1)
  await page.locator('#app-loader').waitFor({state: 'detached'})
  const footer = page.locator('.site-footer')
  const sitemapLinks = page.locator('.site-header-inner>.site-nav')
  assert.equal(await sitemapLinks.getByRole('link').count(), 3)
  assert.equal(await sitemapLinks.getByRole('link', {name: /Обучение|Документы/u}).count(), 0)
  assert.equal(await footer.getByRole('link').count(), 6)
  assert.equal(await footer.getByRole('link', {name: 'Telegram-бот'}).getAttribute('href'), 'https://t.me/youtradecs_bot')
  assert.equal(await footer.getByRole('link', {name: 'Группа Y.CS в Telegram'}).getAttribute('href'), 'https://t.me/youtradecs')
  assert.equal(await page.getByRole('link', {name: 'Открыть бота', exact: true}).count(), 0)
  const footerTops = await footer.locator('.site-footer-inner > div:not(.site-footer-notes)').evaluateAll(columns =>
    columns.map(column => column.getBoundingClientRect().top))
  assert.ok(footerTops.every(top => top === footerTops[0]), 'footer columns align at the top')
  const bot = await footer.getByRole('link', {name: 'Telegram-бот'}).boundingBox()
  const faq = await footer.getByRole('link', {name: 'FAQ', exact: true}).boundingBox()
  assert.equal(bot.y, faq.y)
  const legal = await footer.locator('.site-footer-legal').boundingBox()
  assert.equal(faq.x, legal.x)
  assert.ok(Math.abs(legal.x - bot.x - bot.width - 40) < 1, 'the bot link sits beside the FAQ column')
  const logo = await footer.locator('.site-footer-brand img').boundingBox()
  assert.equal(await footer.getByRole('link', {name: 'Главная Y.CS'}).innerText(), '')
  const groupLink = footer.getByRole('link', {name: 'Группа Y.CS в Telegram'})
  const groupIcon = await groupLink.boundingBox()
  assert.equal(logo.x + logo.width / 2, groupIcon.x + groupIcon.width / 2)
  assert.ok(logo.y + logo.height < groupIcon.y)
  const icon = await groupLink.locator('svg').boundingBox()
  assert.deepEqual([icon.width, icon.height], [20, 20])
  assert.deepEqual([groupIcon.width, groupIcon.height], [34, 34])
  const groupBackground = () => groupLink.evaluate(link => getComputedStyle(link).backgroundColor)
  assert.equal(await groupBackground(), 'rgba(0, 0, 0, 0)')
  await groupLink.hover()
  await groupLink.evaluate(async link => { await Promise.all(link.getAnimations().map(animation => animation.finished)) })
  assert.notEqual(await groupBackground(), 'rgba(0, 0, 0, 0)')
  await page.mouse.move(0, 0)
  const description = footer.locator('p')
  const disclaimer = footer.locator('small')
  assert.equal((await description.boundingBox()).y, (await disclaimer.boundingBox()).y)
  assert.equal(await description.innerText(), 'Автоматизация торговли предметами CS2')
  assert.equal(await disclaimer.innerText(), 'Y.CS не связан с Valve Corporation. Торговля связана с рыночным риском')
  assert.equal(await page.getByText('Торговая система CS2', {exact: true}).count(), 0)
  assert.equal(await page.getByRole('link', {name: 'Как это работает'}).count(), 0)
  assert.equal(await page.locator('#pricing .section-heading').innerText(), 'Актуальные условия Y.CS')
  const heroAccent = page.locator('.hero-copy h1 em')
  assert.equal(await heroAccent.innerText(), 'Y.CS работает')
  const accentColor = await heroAccent.evaluate(element => getComputedStyle(element).color)
  const finalCall = page.locator('.final-cta')
  const headline = await finalCall.getByRole('heading').boundingBox()
  const actions = await finalCall.locator('.final-actions').boundingBox()
  assert.ok(Math.abs(headline.y + headline.height / 2 - actions.y - actions.height / 2) < 1,
    'the closing actions align with the title center')
  if (process.env.AUTH_SCREENSHOT_DIR) {
    await mkdir(process.env.AUTH_SCREENSHOT_DIR, {recursive: true})
    await footer.screenshot({path: resolve(process.env.AUTH_SCREENSHOT_DIR, 'landing-footer.png')})
  }
  await page.evaluate(() => {
    window.__siteDocument = 'preserved'
    document.querySelector('.site-header').dataset.preserved = 'yes'
    document.querySelector('.site-footer').dataset.preserved = 'yes'
  })
  await page.getByRole('link', {name: 'Начать работу'}).click()
  await page.waitForURL('**/auth')
  assert.equal(await page.locator('.operation-preview-title-accent').evaluate(element => getComputedStyle(element).color), accentColor)
  assert.equal(await page.evaluate(() => window.__siteDocument), 'preserved')
  assert.equal(await page.locator('.site-header').getAttribute('data-preserved'), 'yes')
  assert.equal(await footer.getAttribute('data-preserved'), 'yes')
  assert.equal(await page.locator('#app-loader').count(), 0)
  await page.getByRole('button', {name: 'Включить светлую тему'}).click()
  await footer.getByRole('link', {name: 'Оферты и условия', exact: true}).click()
  await page.waitForURL('**/terms')
  assert.equal(await page.evaluate(() => document.documentElement.dataset.siteTheme), 'light')
  assert.equal(await page.locator('.site-header').getAttribute('data-preserved'), 'yes')
  const learningHref = await footer.getByRole('link', {name: 'Обучение', exact: true}).getAttribute('href')
  assert.equal(new URL(learningHref).searchParams.get('theme'), 'light')
  await page.getByRole('link', {name: 'Y.CS — на главную', exact: true}).click()
  await page.getByRole('link', {name: 'Начать работу'}).click()
  await page.getByRole('button', {name: 'Telegram', exact: true}).waitFor()
  await page.waitForTimeout(750)
  await checkLayout(page, 'login')
  await checkControlStyles(page)
  const guestNav = await page.locator('.site-header-inner>.site-nav').boundingBox()
  const guestBrand = await page.locator('.site-brand').boundingBox()
  assert.ok(guestNav.x - guestBrand.x - guestBrand.width <= 24, 'navigation must remain beside the brand')
  await login(page)
  await navigate(page, '/')
  assert.equal(await page.getByRole('link', {name: /^Зайти в кабинет/}).getAttribute('href'), '/dashboard')
  const trigger = page.locator('.site-profile-trigger')
  await trigger.click()
  await page.locator('.site-profile[open]').waitFor()
  assert.equal(page.url(), origin + '/')
  await trigger.click()
  await page.locator('.site-profile:not([open])').waitFor()
  await trigger.press('Enter')
  await page.locator('.site-profile-menu').getByRole('link', {name: 'Личный кабинет'}).click()
  await dashboard(page)
  await footer.getByRole('link', {name: 'Telegram-бот'}).waitFor()
  await checkLayout(page, 'cabinet')
  const userNav = await page.locator('.site-header-inner>.site-nav').boundingBox()
  assert.equal(userNav.x, guestNav.x, 'signing in must not move the site navigation')
  await openProfile(page)
  assert.equal(await page.locator('.site-profile-menu').getByText(/^Привет/).count(), 0)
  assert.equal(await page.locator('.site-avatar-placeholder').count(), 1)
  assert.ok(!await page.locator('.site-profile-trigger').evaluate(element => getComputedStyle(element, '::after').content.includes('⌄')))
  await page.keyboard.press('Escape')
  assert.equal(await page.locator('.site-profile').getAttribute('open'), null)
  await page.getByRole('button', {name: 'Скрывать суммы'}).focus()
  await page.keyboard.press('Tab')
  await page.getByRole('link', {name: 'Личный кабинет', exact: true}).waitFor()
  await page.keyboard.press('Escape')
  await page.locator('h1').click()

  await request('/__fixture__/profile?value=avatar')
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await page.locator('.site-avatar').waitFor()
  await page.waitForFunction(() => document.querySelector('.site-avatar')?.naturalWidth > 0)
  await openProfile(page)
  await page.getByRole('link', {name: 'Личный кабинет', exact: true}).hover()
  assert.equal(await page.locator('.site-profile').getAttribute('open'), '')
  await page.keyboard.press('Escape')
  await navigate(page, '/')
  await page.locator('.site-theme-toggle').focus()
  await page.keyboard.press('Tab')
  await page.keyboard.press('Enter')
  await page.getByRole('link', {name: 'Личный кабинет', exact: true}).click()
  await dashboard(page)
  await request('/__fixture__/profile?value=broken')
  const profilePath = '/api/web/v1/user/profile'
  const brokenBefore = count((await state()).calls, profilePath)
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await page.locator('.site-avatar-placeholder').waitFor()
  await page.waitForTimeout(350)
  assert.equal(count((await state()).calls, profilePath), brokenBefore + 2,
    'a broken image must cause one profile reload without an infinite retry loop')

  // Signed image URLs are used unchanged; the profile owns nickname and avatar separately from auth/me.
  for (const mode of ['uploaded', 'renew', 'expiry']) {
    await request('/__fixture__/profile?value=' + mode)
    const before = count((await state()).calls, profilePath)
    await page.evaluate(() => window.dispatchEvent(new Event('focus')))
    await page.waitForFunction(() => document.querySelector('.site-avatar')?.naturalWidth > 0)
    await page.waitForTimeout(350)
    assert.equal(count((await state()).calls, profilePath), before + (mode === 'uploaded' ? 1 : 2))
    const signedUrl = await page.locator('.site-avatar').getAttribute('src')
    assert.ok(signedUrl.startsWith('/api/web/v1/user/profile/avatar/file/fixture-id?signature=valid&generation='))
  }

  for (const mode of ['missing', 'unavailable']) {
    await request('/__fixture__/profile?value=' + mode)
    await page.evaluate(() => window.dispatchEvent(new Event('focus')))
    await openProfile(page)
    await page.locator('.site-profile-error').filter({hasText: mode === 'missing' ? 'войдите через Telegram ещё раз' : 'Не удалось загрузить профиль'}).waitFor()
    assert.equal(new URL(page.url()).pathname, '/dashboard', 'profile availability is independent of authentication')
    if (mode === 'missing') await page.getByRole('button', {name: 'Войти заново', exact: true}).waitFor()
    await page.keyboard.press('Escape')
  }
  await request('/__fixture__/profile?value=legacy')
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  const edition = process.env.VITE_REWIND_EDITION ?? 'rewind-2026'
  const campaign = process.env.VITE_REWIND_CAMPAIGN ?? (edition === 'rewind-2026' ? edition : undefined)
  const releaseReads = []
  if (edition && /^[\w-]{1,64}$/.test(edition)) {
    releaseReads.push(`GET /api/web/v1/user/stories/${edition}/ready`)
    if (campaign && /^[\w-]{1,64}$/.test(campaign)) {
      releaseReads.push(`GET /api/web/v1/user/top-ups/campaigns/${campaign}`)
    }
  }
  const extraCalls = (await state()).calls.filter(call => call.path.startsWith('/api/web/v1/user/') &&
    !call.path.startsWith(profilePath) && !portfolioPaths.includes(call.path))
  assert.deepEqual([...new Set(extraCalls.map(call => call.method + ' ' + call.path))].sort(), releaseReads,
    'beyond profile and portfolio, only read readiness and campaign status for the configured release')
  assert.equal(await page.evaluate(() => sessionStorage.getItem('youtrade.jwt')), null)
  assert.equal(await page.evaluate(() => localStorage.getItem('youtrade.jwt')), null)
  assert.equal(await page.evaluate(() => document.cookie.includes('refresh')), false)
  const refreshCookies = (await context.cookies()).filter(cookie => cookie.name.includes('refresh'))
  assert.equal(refreshCookies.length, 1)
  assert.equal(refreshCookies[0].httpOnly, true)
  assert.equal(refreshCookies[0].sameSite, 'Strict')
  assert.equal(refreshCookies[0].path, '/api/web/v1/auth')
  let before = count((await state()).calls, '/api/web/v1/auth/refresh')
  await page.reload()
  await dashboard(page)
  assert.equal(count((await state()).calls, '/api/web/v1/auth/refresh'), before + 1)
  const second = await context.newPage()
  before = count((await state()).calls, '/api/web/v1/auth/refresh')
  await second.goto(origin + '/dashboard')
  await dashboard(second)
  assert.equal(count((await state()).calls, '/api/web/v1/auth/refresh'), before, 'a new tab must reuse the in-memory credentials of its peer')

  before = count((await state()).calls, '/api/web/v1/auth/refresh')
  await page.goto(origin + '/api/web/v1/auth/telegram')
  await dashboard(page)
  assert.equal(count((await state()).calls, '/api/web/v1/auth/refresh'), before + 1,
    'the OAuth callback must consume its new cookie instead of reusing a previous login from another tab')

  // Expired access in concurrent tabs: exactly one rotation, then each GET succeeds.
  await request('/__fixture__/expire')
  before = count((await state()).calls, '/api/web/v1/auth/refresh')
  const acceptancesPath = '/api/web/v1/user/p2p/document-acceptances'
  await Promise.all([page.waitForResponse(response => response.url().endsWith(acceptancesPath) && response.status() === 200),
    second.waitForResponse(response => response.url().endsWith(acceptancesPath) && response.status() === 200),
    navigate(page, '/terms'), navigate(second, '/terms')])
  assert.equal(count((await state()).calls, '/api/web/v1/auth/refresh'), before + 1)
  await Promise.all([navigate(page, '/dashboard'), navigate(second, '/dashboard')])
  await Promise.all([dashboard(page), dashboard(second)])

  // An expired credential must not cause an automatic replay of an authenticated write.
  await navigate(page, '/terms')
  await page.getByRole('button', {name: 'Принять условия', exact: true}).waitFor()
  await request('/__fixture__/expire')
  const writesBefore = (await state()).calls.filter(call => call.path === acceptancesPath && call.method === 'POST').length
  await page.getByRole('button', {name: 'Принять условия', exact: true}).click()
  await page.getByRole('alert').filter({hasText: 'Сессия обновлена. Повторите действие.'}).waitFor()
  assert.equal((await state()).calls.filter(call => call.path === acceptancesPath && call.method === 'POST').length, writesBefore + 1)
  await navigate(page, '/dashboard')
  await dashboard(page)

  // Expired access before logout is renewed once; logout revokes the browser session in both tabs.
  await request('/__fixture__/expire')
  before = count((await state()).calls, '/api/web/v1/auth/refresh')
  await openProfile(page)
  await page.getByRole('button', {name: 'Выйти', exact: true}).click()
  await Promise.all([page.waitForURL('**/auth'), second.waitForURL('**/auth')])
  assert.equal(count((await state()).calls, '/api/web/v1/auth/refresh'), before + 1)
  assert.equal(count((await state()).calls, '/api/web/v1/auth/logout'), 2)
  await page.reload()
  await page.getByRole('button', {name: 'Telegram', exact: true}).waitFor()
  assert.equal(new URL(page.url()).pathname, '/auth')

  // New login is also recognized by an already-open guest tab.
  await login(page)
  await page.waitForTimeout(200)
  await dashboard(second)
  const otherDevice = await newContext()
  const other = await otherDevice.newPage()
  await login(other)

  // The backend rotates refresh but the reply is lost: the frontend must not send it again.
  await request('/__fixture__/mode?value=lost-response')
  await request('/__fixture__/expire')
  before = count((await state()).calls, '/api/web/v1/auth/refresh')
  await navigate(page, '/terms')
  await page.waitForTimeout(300)
  await navigate(page, '/dashboard')
  await page.waitForURL('**/auth')
  await page.waitForTimeout(350)
  assert.equal(count((await state()).calls, '/api/web/v1/auth/refresh'), before + 1, 'ambiguous refresh must never be replayed')
  await request('/__fixture__/mode?value=ok')
  await Promise.all([other.waitForResponse(response => response.url().endsWith(acceptancesPath) && response.status() === 200),
    navigate(other, '/terms')])
  await context.close()

  const failedContext = await newContext()
  const failed = await failedContext.newPage()
  await failed.goto(origin + '/auth')
  await failed.getByRole('button', {name: 'Telegram', exact: true}).waitFor()
  await failed.waitForFunction(() => !document.querySelector('.auth-page-login').disabled)
  await request('/__fixture__/mode?value=unavailable')
  before = count((await state()).calls, '/api/web/v1/auth/refresh')
  await failed.getByRole('button', {name: 'Telegram', exact: true}).click()
  await failed.getByRole('alert').filter({hasText: 'Не удалось восстановить вход'}).waitFor()
  assert.equal(count((await state()).calls, '/api/web/v1/auth/refresh'), before + 1)
  await request('/__fixture__/mode?value=blocked')
  await failed.getByRole('button', {name: 'Telegram', exact: true}).click()
  await failed.getByRole('alert').filter({hasText: 'Вход недоступен'}).waitFor()
  await failedContext.close()

  const docs = await otherDevice.newPage()
  await docs.goto(learningHref)
  await docs.waitForFunction(() => document.documentElement.dataset.siteTheme === 'light')
  assert.equal(await docs.locator('.site-header').count(), 1)
  assert.equal(await docs.locator('.VPNav').isVisible(), false)
  assert.equal(await docs.locator('.site-footer').getByRole('link', {name: 'Telegram-бот'}).count(), 1)
  await checkLayout(docs, 'learning')
  assert.equal((await docs.locator('.site-header-inner>.site-nav').boundingBox()).x, userNav.x,
    'the learning and main headers must use the same navigation alignment')
  await docs.evaluate(() => {document.querySelector('.site-header').dataset.preserved = 'yes'})
  await docs.locator('a[href="/start/checklist"]').first().click()
  await docs.waitForURL('**/start/checklist')
  assert.equal(await docs.locator('.site-header').getAttribute('data-preserved'), 'yes')
  await checkLayout(docs, 'learning-article')
  await docs.setViewportSize({width: 375, height: 900})
  await docs.getByRole('button', {name: 'Включить тёмную тему'}).click()
  await docs.locator('.site-mobile-nav>summary').click()
  await docs.locator('.site-mobile-nav').getByRole('link', {name: 'Тарифы', exact: true}).waitFor()
  assert.equal(await docs.locator('.site-mobile-nav').getByRole('link', {name: /Обучение|Документы/u}).count(), 0)
  await docs.keyboard.press('Escape')
  assert.equal(await docs.locator('.site-mobile-nav').getAttribute('open'), null)
  const cabinetHref = await docs.getByRole('link', {name: 'Кабинет', exact: true}).getAttribute('href')
  assert.equal(new URL(cabinetHref).searchParams.get('theme'), 'dark')
  await docs.goto(cabinetHref.replace('https://youtradecs.xyz', origin))
  await dashboard(docs)
  assert.equal(await docs.evaluate(() => document.documentElement.dataset.siteTheme), 'dark')
  await otherDevice.close()

  await request('/__fixture__/mode?value=ok')
  const touchContext = await newContext({hasTouch: true, isMobile: true, viewport: {width: 375, height: 812}})
  const touch = await touchContext.newPage()
  const positionsBeforeMobile = count((await state()).calls, portfolioPaths[1])
  await login(touch)
  await navigate(touch, '/')
  await touch.locator('.site-profile-trigger').tap()
  await touch.getByRole('link', {name: 'Личный кабинет', exact: true}).tap()
  await dashboard(touch)
  await touch.locator('.site-profile-trigger').tap()
  await touch.getByRole('link', {name: 'Личный кабинет', exact: true}).waitFor()
  await touch.locator('.portfolio-page').tap({position: {x: 2, y: 8}})
  assert.equal(await touch.locator('.site-profile').getAttribute('open'), null)
  assert.equal(count((await state()).calls, portfolioPaths[1]), positionsBeforeMobile,
    'mobile shows statistics without fetching the positions table')
  const staticContext = await newContext({javaScriptEnabled: false, viewport: {width: 320, height: 720}})
  const staticError = await staticContext.newPage()
  await staticError.goto(origin + '/errors/404.html')
  await staticError.locator('.site-header').waitFor()
  await staticError.locator('.site-footer').getByRole('link', {name: 'Telegram-бот'}).waitFor()
  assert.equal(await staticError.locator('script').count(), 0)
  assert.ok(await staticError.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  assert.deepEqual(errors, [])
  const calls = (await state()).calls
  assert.ok(!calls.some(call => call.path.startsWith('/api/telegram/') || call.path === '/auth/telegram'))
  assert.ok(!calls.some(call => call.path === '/api/web/v1/auth/session'))
  console.log(JSON.stringify({checks: 'passed', cases: ['public operation grid, loading, rotation and copy', 'OAuth failure return and retry', 'expired callback with toast', 'callback progress in login form', 'guest', 'OIDC callback', 'memory-only access', 'HttpOnly cookie',
    'button hover/pressed/focus', 'button contrast in both themes', 'stable header alignment', 'separate authenticated profile', 'signed avatar URL', 'avatar error and expiry renewal', 'missing profile without logout', 'compact profile menu', 'hover and keyboard profile menu', 'touch profile menu',
    'header visible during session restoration', 'SPA shell persists', 'shared theme', 'learning header', 'cross-domain theme handoff', 'reload', 'parallel tabs', 'new callback with an existing peer', 'expired access', 'no automatic write replay', 'server logout', 'new login in peer', 'lost refresh reply', 'independent devices', '503/403 messages', 'mobile layout', 'portfolio filters, history and cursors', 'portfolio background refresh', 'toast dismissal on navigation'],
    refreshRequests: count(calls, '/api/web/v1/auth/refresh'), pageErrors: errors}))
}

try {
  await run()
} finally {
  for (const context of contexts) await context.close()
  await browser.close()
  server.closeAllConnections()
  await new Promise(resolve => server.close(resolve))
}
