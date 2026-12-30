// Run with Playwright and CHROMIUM. All panel requests are fulfilled in memory.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const {gzipSync}=require('node:zlib')

async function main() {
  const {handler}=await import('./server.mjs')
  const {local}=await import('./fixture.mjs')
  const origin='http://127.0.0.1:19885'
  const out=process.argv[2]
  fs.mkdirSync(out,{recursive:true})
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--disable-background-networking']})
  try {
    const p=await browser.newPage({viewport:{width:1366,height:880}})
    p.setDefaultTimeout(7000)
    const [webp,webm]=await p.evaluate(async()=>{
      const canvas=document.createElement('canvas')
      canvas.width=canvas.height=64
      const ctx=canvas.getContext('2d')
      const stream=canvas.captureStream(24)
      const recorder=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp8'})
      const chunks=[]
      recorder.ondataavailable=e=>chunks.push(e.data)
      const stopped=new Promise(ok=>recorder.onstop=ok)
      recorder.start()
      for(let i=0;i<14;i++){
        ctx.fillStyle=i%2?'#085ec8':'#4d93bd'
        ctx.fillRect(0,0,64,64)
        await new Promise(ok=>setTimeout(ok,50))
      }
      recorder.stop()
      await stopped
      stream.getTracks().forEach(t=>t.stop())
      return [canvas.toDataURL('image/webp').split(',')[1],Array.from(new Uint8Array(await new Blob(chunks).arrayBuffer()))]
    })
    const tgs=gzipSync(JSON.stringify({v:'5.7.4',fr:30,ip:0,op:30,w:64,h:64,assets:[],layers:[
      {ty:1,ind:1,sr:1,ip:0,op:30,st:0,sw:48,sh:48,sc:'#19b975',ks:{
        o:{a:1,k:[{t:0,s:[10],e:[100],i:{x:[0.7],y:[0.7]},o:{x:[0.3],y:[0.3]}},{t:30,s:[100]}]},
        r:{a:0,k:0},p:{a:0,k:[32,32,0]},a:{a:0,k:[24,24,0]},s:{a:0,k:[100,100,100]}
      }}
    ]}))
    const ids=['5269351803295676117','5269351803295676118','5269351803295676119','5269351803295676120']
    const media={'0.tgs':tgs,'1.webm':Buffer.from(webm),'2.webp':Buffer.from(webp,'base64')}
    const calls=[],requests=[],errors=[]
    const api=async(method,form)=>{
      calls.push(method)
      if(method==='getCustomEmojiStickers'){
        const [id]=JSON.parse(form.get('custom_emoji_ids'))
        const file_id=Object.keys(media)[ids.indexOf(id)]
        return {ok:true,result:file_id?[{file_id,custom_emoji_id:id}]:[]}
      }
      assert.equal(method,'getFile')
      return {ok:true,result:{file_path:'stickers/'+form.get('file_id')}}
    }
    api.download=async name=>media[name.slice('stickers/'.length)]
    const app=handler({delivery:{api,username:'FixtureBot'}})
    p.on('pageerror',e=>errors.push(e.message))
    await p.route('**/*',async route=>{
      const req=route.request(),url=new URL(req.url())
      if(url.origin!==origin || req.method()!=='GET'){errors.push('unexpected network');return route.abort()}
      if(url.pathname.startsWith('/emoji/')){
        requests.push(url.pathname)
        assert.equal(req.headers()['x-publisher'],'local')
      }
      const r=await local(app,url.pathname,null)
      await route.fulfill({status:r.status,headers:r.headers,body:r.body})
    })
    const tag=i=>'<tg-emoji emoji-id="'+ids[i]+'">💲</tg-emoji>'
    const paste=value=>p.locator('#editor').evaluate((e,value)=>{
      e.focus()
      const data=new DataTransfer()
      data.setData('text/plain',value)
      e.dispatchEvent(new ClipboardEvent('paste',{clipboardData:data,bubbles:true,cancelable:true}))
    },value)
    const draft=()=>p.evaluate(()=>JSON.parse(sessionStorage.getItem('ycs.announcement')))
    const ready=()=>p.waitForFunction(()=>document.querySelectorAll('#preview .playing').length===4)
    await p.goto(origin)
    await p.locator('#editor').click()
    await paste('🔥 Текст '+tag(0)+tag(0)+' '+tag(1)+' '+tag(2)+' '+tag(3)+'!')
    assert.equal(await p.locator('#editor').textContent(),'🔥 Текст 💲💲 💲 💲 💲!')
    await ready()
    const result=await p.evaluate(async()=>{
      const video=document.querySelector('#preview video')
      const canvas=document.querySelector('#preview canvas')
      const img=document.querySelector('#preview img')
      const frames=new Set(),times=new Set()
      for(let i=0;i<10;i++){
        frames.add(canvas.toDataURL())
        times.add(video.currentTime)
        await new Promise(ok=>setTimeout(ok,95))
      }
      return {frames:frames.size,times:times.size,loop:video.loop,muted:video.muted,image:img.naturalWidth,
        fallback:document.querySelector('#preview tg-emoji:not(.playing)').textContent}
    })
    assert.ok(result.frames>1 && result.times>1 && result.loop && result.muted && result.image===64)
    assert.equal(result.fallback,'💲')
    await p.screenshot({path:path.join(out,'emoji.png')})
    await p.keyboard.type('abc')
    await p.keyboard.press('Control+a')
    await p.keyboard.press('Control+b')
    await p.keyboard.press('Control+b')
    const original=await draft()
    assert.deepEqual(original.entities.map(e=>e.custom_emoji_id),[ids[0],...ids])
    assert.equal(requests.length,4)
    await p.reload()
    await ready()
    assert.deepEqual(await draft(),original)
    assert.equal(calls.filter(x=>x==='getFile').length,3)
    await p.locator('#editor').click()
    await p.keyboard.press('Control+a')
    await paste(tag(0)+tag(1))
    await p.keyboard.press('Backspace')
    assert.deepEqual((await draft()).entities.map(e=>e.custom_emoji_id),[ids[0]])
    await p.keyboard.press('Control+z')
    await p.keyboard.press('Home')
    await p.keyboard.press('Delete')
    assert.deepEqual((await draft()).entities.map(e=>e.custom_emoji_id),[ids[1]])
    await p.keyboard.press('End')
    await paste('<img src=x onerror="alert(1)">')
    assert.equal(await p.locator('#editor img').count(),0)
    assert.equal(requests.length,8)
    assert.deepEqual(errors,[])
    console.log(JSON.stringify({browser:browser.version(),...result,distinct:4,requestsPerPage:4,
      editRequests:0,fileLoads:3,external:0,realSends:0}))
  } finally {await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
