const {chromium} = require('playwright')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const origin = 'http://127.0.0.1:19885'

async function main() {
  const {handler,loadDraft} = await import('./server.mjs')
  const {fixture,local} = await import('./fixture.mjs')
  const folder = process.argv[2]
  fs.mkdirSync(folder,{recursive:true})
  const draft = loadDraft(process.env.TEST_CAMPAIGN)
  const {text,entities,button} = draft
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM,args:['--disable-background-networking']})
  const reports = []
  try {
    for (const width of [1366,360]) {
      const f = fixture()
      const audience = ['3011','3011','3012','3013',f.settings.owner]
      f.deny(['3013'])
      f.item = {message:{text,entities,button}}
      const delivery = f.open()
      let serve = handler({draft})
      const p = await browser.newPage({viewport:{width,height:920}})
      p.setDefaultTimeout(6500)
      const el = id=>p.locator('#'+id)
      const posts = [], external = [], errors = []
      let requests=0
      p.on('pageerror', e=>errors.push(e.message))
      // Route all resources to the new HTTP handler in memory. Never access the existing listener.
      await p.route('**/*',async route=>{
        const req=route.request()
        const url=new URL(req.url())
        if (url.origin!==origin) {external.push(url.protocol);return route.abort()}
        requests++
        const post = req.method()==='POST'
        if (post) posts.push(url.pathname)
        const headers = req.headers()
        if (post) {
          assert.equal(headers['x-publisher'],'local')
          assert.equal(headers.origin,origin)
        }
        const body = post ? req.postDataBuffer() : null
        const r = await local(serve,url.pathname,body,post?{'content-type':headers['content-type']}: {})
        await route.fulfill({status:r.status,headers:r.headers,body:r.body})
      })
      const shot = async name=>{
        await p.evaluate(()=>scrollTo(0,0))
        assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
        await p.screenshot({path:path.join(folder,name+'-'+width+'.png'),fullPage:true})
      }
      await p.goto(origin)
      await el('photo').waitFor()
      assert.ok(await el('delivery').isHidden())
      assert.equal(await el('preview').textContent(),text)
      assert.equal(await el('url').inputValue(),button.url)
      assert.equal(await el('cta').textContent(),button.label)
      await shot('draft')
      const baseline = requests
      await el('url').fill(button.url+'&lang=ru')
      await el('label').fill('Моя правка')
      assert.equal(requests,baseline)
      await p.reload()
      await el('photo').waitFor()
      assert.equal(await el('url').inputValue(),button.url+'&lang=ru')
      assert.equal(await el('cta').textContent(),'Моя правка')
      await el('url').fill(button.url)
      await el('label').fill(button.label)
      await el('check').click()
      await p.waitForTimeout(650)
      assert.match(await el('result').textContent(),/пройдена/)
      assert.equal(f.calls.length,0)
      serve = handler({draft,delivery})
      await p.reload()
      await el('photo').waitFor()
      assert.equal(await el('confirm').isHidden(),true)
      await el('self').dblclick()
      await p.waitForFunction(()=>document.getElementById('progress').textContent.includes('подключение к БД'))
      assert.ok(await el('confirm').isHidden())
      assert.ok(await el('self').isDisabled())
      assert.equal(f.calls.length,1)
      f.ids(audience)
      await el('status').click()
      await el('confirm').waitFor()
      assert.equal(f.calls.length,1)
      assert.equal(await el('send').textContent(),'Разослать всем (2)')
      assert.ok(await el('send').isDisabled())
      assert.match(await el('progress').textContent(),/FixtureBot/)
      assert.ok((await el('progress').textContent()).includes(button.url))
      await shot('mock')
      const beforeEdit = requests
      await el('reviewed').check()
      assert.ok(await el('send').isEnabled())
      await el('label').fill('Новая правка')
      assert.ok(await el('confirm').isHidden())
      await el('label').fill(button.label)
      assert.ok(await el('confirm').isHidden())
      assert.equal(requests,beforeEdit)
      await el('self').click()
      await el('confirm').waitFor()
      await el('reviewed').check()
      await el('send').dblclick()
      await p.waitForFunction(()=>document.getElementById('progress').textContent.includes('всего'))
      await delivery.task
      assert.equal(f.calls.length,4)
      await el('status').click()
      await p.waitForFunction(()=>document.getElementById('progress').textContent.includes('завершена'))
      const end=requests
      await p.waitForTimeout(700)
      assert.equal(requests,end)
      assert.match(await el('progress').textContent(),/Доставлено 2/)
      assert.deepEqual(posts,['/check','/self','/status','/self','/send','/status'])
      await el('remove').click()
      assert.ok(await el('self').isDisabled())
      assert.deepEqual(external,[])
      assert.deepEqual(errors,[])
      reports.push({width,posts,editing:0,automaticRequests:requests-end,external:external.length,
        trialClicks:2,mockOwnerReceipts:2,mockRecipientReceipts:2,realSends:0})
      await p.close()
    }
  } finally {await browser.close()}
  fs.writeFileSync(path.join(folder,'requests.json'),JSON.stringify({browser:browser.version(),inMemory:true,reports},null,2))
  console.log('In-memory panel OK',reports)
}
main().catch(e=>{console.error(e);process.exitCode=1})
