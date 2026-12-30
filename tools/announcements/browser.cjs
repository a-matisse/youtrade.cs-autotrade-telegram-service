const {chromium} = require('playwright')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const origin = 'http://127.0.0.1:19885'
const output = process.argv[2]
if (!output) throw Error('Specify an empty output directory')
fs.mkdirSync(output,{recursive:true})
const file = name => path.join(output,name)
const source = 'https://example.invalid/rewind/2026?src=bot'
const cta = 'Открыть итоги 2026'
const text = `🎄 Итоги 2026 года в Y.CS уже готовы

Какой скин в этом году покупали чаще всего? Попробуйте угадать с первой попытки.

Загляните в общие итоги и в свою историю, если она уже появилась в кабинете.

🎁 Зарегистрировались до выхода Rewind? В конце вас ждёт подарок. Забрать и активировать его можно по 10 января включительно, по Москве.`

// A synthetic card for exercising the upload, not a campaign asset.
function fixture(type) {
  const canvas = document.createElement('canvas')
  canvas.width = 1080
  canvas.height = 432
  const c = canvas.getContext('2d')
  c.fillStyle = '#881631'
  c.fillRect(0,0,1080,432)
  for (let i=0;i<8;i++) {
    c.beginPath()
    c.arc(870,335,580-i*65,0,Math.PI*2)
    c.fillStyle = ['#ac1c3b','#c72d43','#d93648','#ed514b','#fd7458','#ff9b67','#ffc78c','#fff1c5'][i]
    c.fill()
  }
  c.fillStyle='#fff6db'
  c.font='bold 44px Segoe UI'
  c.fillText('Y.CS   /   REWIND',60,100)
  c.font='bold 182px Segoe UI'
  c.fillText('2026',46,306)
  for (const [x,y,r] of [[519,93,25],[979,106,33],[653,334,28],[582,182,12],[859,53,14],[103,370,12],[1015,366,14]]) {
    c.beginPath()
    c.moveTo(x-r,y)
    for (const [u,v] of [[0,-1],[1,0],[0,1],[-1,0]]) c.quadraticCurveTo(x,y,x+u*r,y+v*r)
    c.fill()
  }
  c.translate(829,259)
  c.rotate(-.21)
  c.fillStyle='#781e41'
  c.fillRect(-108,-45,216,172)
  c.fillRect(-122,-86,244,35)
  c.strokeStyle='#fff6db'
  c.lineWidth=21
  c.beginPath()
  c.moveTo(0,127); c.lineTo(0,-93)
  c.bezierCurveTo(-123,-99,-52,-222,0,-93)
  c.bezierCurveTo(123,-99,52,-222,0,-93)
  c.stroke()
  return canvas.toDataURL(type)
}

async function inMemory(route) {
  const {handler} = await import('./server.mjs')
  const {local} = await import('./fixture.mjs')
  const r = route.request()
  const url = new URL(r.url())
  if (url.origin !== origin) return route.abort()
  const mock = await local(handler(),url.pathname,r.postDataBuffer(),{'content-type':r.headers()['content-type']})
  return route.fulfill({status:mock.status,headers:mock.headers,body:mock.body})
}

async function scenario(browser,width) {
  const mobile = width === 360
  const context = await browser.newContext({viewport:{width,height:mobile?800:930},hasTouch:mobile,locale:'ru-RU'})
  const p = await context.newPage()
  p.setDefaultTimeout(4000)
  const events = [], errors = [], blocked = []
  let fail = false
  p.on('pageerror',e => errors.push(e.message))
  p.on('request',r => events.push([r.method(),r.url(),r.resourceType()]))
  await p.route('**/*', async route => {
    const r = route.request()
    if (new URL(r.url()).origin !== origin) { blocked.push(r.url()); return route.abort() }
    if (r.method() === 'POST' && fail) return route.fulfill({status:503,body:'test'})
    return inMemory(route)
  })
  await p.addInitScript(() => {
    Object.defineProperty(navigator,'clipboard',{value:{writeText:async value => {window.copied = value}}})
    // Observe the exact FormData before Chromium strips uploads from DevTools postData.
    const original = window.fetch
    window.fetch = async (url,options) => {
      if (url !== '/check') throw Error('Unexpected API')
      const form = options.body
      const response = await original(url,options)
      const photo = form.get('photo')
      window.submitted = {message:JSON.parse(form.get('message')),
        bytes:photo ? Array.from(new Uint8Array(await photo.arrayBuffer())) : null}
      if (window.hold) await new Promise(resolve=>{window.release = resolve})
      return response
    }
  })
  await p.goto(origin)
  const el = id => p.locator('#'+id)
  const click = id => el(id).click()
  const select = async (start,end) => el('editor').evaluate((e,[a,b]) => {
    e.focus()
    const range = new Range()
    const at = offset => {
      const walker = document.createTreeWalker(e,NodeFilter.SHOW_TEXT)
      for (let n; (n=walker.nextNode());) {
        if (offset <= n.length) return [n,offset]
        offset -= n.length
      }
      throw Error('Range beyond editor')
    }
    range.setStart(...at(a))
    range.setEnd(...at(b))
    const s = getSelection()
    s.removeAllRanges()
    s.addRange(range)
    document.dispatchEvent(new Event('selectionchange'))
  },[start,end])
  const paste = value => el('editor').evaluate((e,value)=>{
    e.focus()
    const data = new DataTransfer()
    data.setData('text/html','<strong>HTML</strong><img src="/never">')
    data.setData('text/plain',value)
    e.dispatchEvent(new ClipboardEvent('paste',{clipboardData:data,bubbles:true,cancelable:true}))
  },value)
  const png = await p.evaluate(fixture,'image/png')
  const jpg = await p.evaluate(fixture,'image/jpeg')
  const image = async (action,url) => p.evaluate(([kind,url])=>{
    const data = new DataTransfer()
    const bytes = Uint8Array.from(atob(url.split(',')[1]),x=>x.charCodeAt(0))
    data.items.add(new File([bytes],'rewind.png',{type:'image/png'}))
    document.dispatchEvent(kind === 'paste' ? new ClipboardEvent(kind,{clipboardData:data,cancelable:true})
                                          : new DragEvent(kind,{dataTransfer:data,cancelable:true}))
  },[action,url])
  const attach = async () => {
    await image('paste',png)
    await el('photo').waitFor()
  }
  const countAPI = () => events.filter(e=>['fetch','xhr'].includes(e[2])).length
  const shot = async name => {
    await p.evaluate(()=>window.scrollTo(0,0))
    await p.screenshot({path:file(name+'-'+width+'.png'),fullPage:true})
  }
  const noOverflow = async () => assert.ok(await p.evaluate(()=> document.documentElement.scrollWidth <= innerWidth))
  await shot('empty')
  const initial = events.length
  const mixed = 'Итоги 2026 уже готовы 🎄'
  await paste(mixed)
  await select(0,5)
  await p.keyboard.press('Control+i')
  await select(0,mixed.length)
  const bold = p.locator('[data-mark="bold"]')
  const html = () => el('preview').innerHTML()
  const original = await html()
  await p.keyboard.press('Control+b')
  assert.equal(await bold.getAttribute('aria-pressed'),'true')
  const withBold = await html()
  await p.keyboard.press('Control+b')
  assert.equal(await bold.getAttribute('aria-pressed'),'false')
  assert.equal(await html(),original)
  await p.keyboard.press('Control+z')
  assert.equal(await html(),withBold)
  await p.keyboard.press('Control+y')
  assert.equal(await html(),original)
  await p.keyboard.press('Control+k')
  await el('inlineUrl').fill(source)
  await click('apply')
  await p.keyboard.press('Control+k')
  assert.equal(await el('inlineUrl').inputValue(),source)
  await el('inlineUrl').fill(source+'&lang=ru#G01')
  await click('apply')
  await p.keyboard.press('Control+k')
  assert.equal(await el('inlineUrl').inputValue(),source+'&lang=ru#G01')
  await click('unlink')
  assert.equal(await html(),original)
  await click('clear')
  await paste(text)
  assert.equal(await el('preview').textContent(),text)
  await select(3,8)
  await p.keyboard.press('Control+i')
  await select(0,text.indexOf('\n'))
  await p.keyboard.press('Control+b')
  assert.equal(await p.locator('#preview b').textContent(),text.split('\n')[0])
  await p.keyboard.press('Control+z')
  assert.equal(await p.locator('#preview b').count(),0)
  await p.keyboard.press('Control+y')
  await click('toggle')
  await el('label').fill(cta)
  await el('url').fill('http://example.invalid')
  assert.ok(await el('check').isDisabled())
  await el('url').fill(source+'&user_id=123')
  assert.ok(await el('check').isDisabled())
  await el('url').fill(source)
  await attach()
  await click('copy')
  assert.equal(await p.evaluate(()=>window.copied),text)
  const beforeReload = events.length - initial
  assert.equal(beforeReload,0)
  await p.reload()
  const reloadEnd = events.length
  assert.ok(await el('check').isDisabled())
  await select(0,text.length)
  await p.keyboard.press('End')
  await p.keyboard.press('x')
  await p.keyboard.press('Control+z')
  assert.equal(await el('preview').textContent(),text)
  await el('label').fill(cta+'!')
  await el('label').fill(cta)
  assert.ok(await el('check').isDisabled())
  assert.equal(events.length,reloadEnd)
  await p.reload()
  const loaded = events.length
  assert.ok(await el('check').isDisabled())
  await el('file').dispatchEvent('cancel')
  assert.ok(await el('check').isDisabled())
  await shot('missing')
  await click('withoutPhoto')
  assert.ok(await el('check').isEnabled())
  await attach()
  assert.equal(events.length,loaded)
  await p.reload()
  const loadedAgain = events.length
  assert.ok(await el('check').isDisabled())
  assert.match(await el('photoError').textContent(),/заново/)
  assert.ok(await el('photo').isHidden())
  assert.equal(await el('url').inputValue(),source)
  assert.equal(await p.locator('#preview b').textContent(),text.split('\n')[0])
  await image('drop',png)
  await el('photo').waitFor()
  await el('file').setInputFiles({name:'test.jpg',mimeType:'image/jpeg',buffer:Buffer.from(jpg.split(',')[1],'base64')})
  await p.waitForFunction(()=>document.querySelector('#photoName').textContent==='test.jpg')
  const broken = () => el('file').setInputFiles({name:'broken.png',mimeType:'image/png',buffer:Buffer.from('invalid')})
  await broken()
  await el('keepPhoto').waitFor()
  assert.ok(await el('check').isDisabled())
  assert.match(await el('photoError').textContent(),/прежнее/)
  assert.equal(await el('photoName').textContent(),'test.jpg')
  await el('file').dispatchEvent('cancel')
  assert.ok(await el('check').isDisabled())
  await shot('replacement')
  await click('keepPhoto')
  assert.ok(await el('check').isEnabled())
  await broken()
  await el('keepPhoto').waitFor()
  await image('drop',png)
  await p.waitForFunction(()=>document.querySelector('#photoName').textContent==='rewind.png')
  assert.ok(await el('check').isEnabled())
  await click('remove')
  await broken()
  await p.waitForFunction(()=>document.querySelector('#photoError').textContent.includes('JPEG'))
  assert.ok(await el('check').isDisabled())
  await attach()
  await noOverflow()
  assert.equal(await el('cta').textContent(),cta)
  assert.equal(await el('preview').textContent(),text)
  assert.equal(await el('destination').textContent(),source)
  const headline = await p.locator('#preview b').evaluate(b=>
    new Set([...b.getClientRects()].map(r=>Math.round(r.top))).size)
  assert.ok(headline <= 2)
  assert.equal(countAPI(),0)
  const afterReload = events.length - loadedAgain
  assert.equal(afterReload,0)
  const post = async (url,double=false) => {
    const sent = countAPI()
    const response = p.waitForResponse(origin+'/check')
    if (double) await el('check').dblclick()
    else await click('check')
    const r = await response
    const request = r.request()
    assert.equal(request.method(),'POST')
    assert.match(request.headers()['content-type'],/^multipart\/form-data/)
    if (!fail) {
      const result = await r.json()
      assert.equal(result.url,url)
      assert.equal(result.ok,true)
      assert.equal(result.type,url?'photo':'text')
    }
    await p.waitForFunction(()=>!document.querySelector('#check').disabled)
    assert.equal(countAPI()-sent,1)
  }
  await post(source,true)
  assert.match(await el('result').textContent(),/пройдена/)
  await shot('example')
  await el('preview').evaluate(e=>e.closest('.post').scrollIntoView({block:'center'}))
  await p.screenshot({path:file('preview-'+width+'.png')})
  const second = source+'&lang=ru#G01'
  await el('url').fill(second)
  assert.equal(await el('result').textContent(),'')
  await post(second)
  const submitted = await p.evaluate(()=>window.submitted)
  const bytes = Buffer.from(submitted.bytes)
  assert.deepEqual(bytes,Buffer.from(png.split(',')[1],'base64'))
  const {prepare} = await import('./server.mjs')
  const {photo:upload,...draft} = prepare(submitted.message,bytes)
  assert.deepEqual(upload,bytes)
  assert.equal(draft.caption,'<b>🎄 <i>Итоги</i>'+text.slice(8,text.indexOf('\n'))+'</b>'+text.slice(text.indexOf('\n')))
  assert.deepEqual(draft.reply_markup.inline_keyboard,[[{text:cta,url:second}]])
  await click('toggle')
  assert.equal(await el('result').textContent(),'')
  assert.equal(await el('url').inputValue(),'')
  assert.equal(await el('label').inputValue(),'')
  await click('clear')
  assert.equal(await p.evaluate(()=>sessionStorage.length),0)
  for (const n of [4096,1024]) {
    if (n===1024) await attach()
    await paste('🚀'+'я'.repeat(n-1))
    assert.ok(await el('check').isEnabled())
    await p.keyboard.press('End')
    await p.keyboard.press('x')
    assert.ok(await el('check').isDisabled())
    assert.equal(await el('counter').textContent(),(n+1)+' / '+n)
    await noOverflow()
    await click('clear')
  }
  await paste('Текст 🔥 после')
  await click('more')
  for (const type of ['italic','underline','strikethrough','spoiler','blockquote','code','text_link']) {
    await select(9,14)
    await p.locator('[data-mark="'+type+'"]').click()
    if (type==='text_link') {
      await el('inlineUrl').fill('https://example.invalid/a?x=1&y=2#ok')
      await click('apply')
    }
    assert.equal(await p.locator('#preview > *').textContent(),'после')
    await click('undo')
  }
  await post(null)
  await select(0,5)
  await p.keyboard.press('Control+i')
  assert.equal(await el('result').textContent(),'')
  await p.evaluate(()=>{window.hold=true})
  await click('check')
  await p.waitForFunction(()=>!!window.release)
  await attach()
  await broken()
  await el('keepPhoto').waitFor()
  await p.evaluate(()=>{window.hold=false;window.release()})
  await p.waitForTimeout(550)
  assert.equal(await el('result').textContent(),'')
  assert.ok(await el('check').isDisabled())
  await click('clear')
  assert.ok(await el('photoError').isHidden())
  assert.ok(await el('keepPhoto').isHidden())
  assert.equal(await p.evaluate(()=>sessionStorage.length),0)
  await paste('Текст после очистки')
  assert.ok(await el('check').isEnabled())
  fail = true
  await post(null)
  assert.match(await el('result').textContent(),/не удалась/)
  assert.equal(countAPI(),5)
  assert.equal(events.length-loadedAgain,5)
  assert.deepEqual(blocked,[])
  assert.deepEqual(errors,[])
  const report = {width,initialResources:initial,reloadResources:[reloadEnd-initial,loaded-reloadEnd,loadedAgain-loaded],
    editingRequests:beforeReload+afterReload,headlineLines:headline,
    confirmedUrls:[source,second],statusRequests:events.filter(e=>e[1].endsWith('/status')).length,
    api:events.filter(e=>e[1]===origin+'/check'),scenarios:['double click','two parameters and fragment','plain text','stale response','mock 503'],
    externalRequests:blocked.length,errors}
  if (!mobile) {
    fs.writeFileSync(file('fixture.png'),bytes)
    fs.writeFileSync(file('editor.json'),JSON.stringify(submitted.message,null,2))
    fs.writeFileSync(file('prepared.json'),JSON.stringify(draft,null,2))
  }
  await context.close()
  return report
}

async function main(){
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM,args:['--disable-background-networking']})
  try {
    const results = []
    for (const width of [1366,360]) results.push(await scenario(browser,width))
    const p = await browser.newPage()
    await p.route('**/*',inMemory)
    await p.addInitScript(()=>Object.defineProperty(window,'sessionStorage',{get(){throw Error()}}))
    await p.goto(origin)
    await p.locator('#editor').focus()
    await p.keyboard.type('test')
    assert.equal(await p.locator('#preview').textContent(),'test')
    assert.match(await p.locator('#info').textContent(),/памяти/)
    const report = {chromium:browser.version(),memoryFallback:true,results}
    fs.writeFileSync(file('requests.json'),JSON.stringify(report,null,2))
    console.log(report)
  } finally {await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
