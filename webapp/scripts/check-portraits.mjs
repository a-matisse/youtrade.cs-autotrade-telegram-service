import assert from 'node:assert/strict'

export async function checkPortraits(page){
  const original='https://community.akamai.steamstatic.com/economy/image/approved/360fx360f'
  const backup='https://cdn.steamstatic.com/items/backup.png'
  const png=Buffer.from(await page.evaluate(()=>{
    const c=document.createElement('canvas')
    c.width=c.height=48
    const ctx=c.getContext('2d')
    ctx.fillStyle='#f800f8'
    ctx.fillRect(0,0,48,48)
    return c.toDataURL().split(',')[1]
  }),'base64')
  await page.route(original,route=>route.fulfill({body:png,contentType:'image/png'}))
  await page.route(backup,route=>route.fulfill({body:png,contentType:'image/png',headers:{'access-control-allow-origin':'*'}}))
  const report=await page.evaluate(async({original,backup})=>{
    const {readPictures,storyPortrait}=await import('/src/rewind/catalog.ts')
    const {paint}=await import('/src/rewind/artwork.ts')
    const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(original))
    const render=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('')
    const options=['AWP | Variant','StatTrak™ AWP | Variant'].map(name=>({name,render}))
    const body={images:{[render]:original},imageAlternatives:{[render]:[backup]},scenes:[{type:'L08f',options}]}
    const request=window.fetch
    window.fetch=(url,opts)=>url===original?Promise.reject(new TypeError('CORS')):request(url,opts)
    const pics=await readPictures(body)
    window.fetch=request
    const [first,second]=options.map(o=>storyPortrait(render,o.name,pics))
    const canvas=document.createElement('canvas')
    canvas.className='rw'
    canvas.width=1080
    canvas.height=1920
    document.body.append(canvas)
    const award={title:'Test',price:1,day:1,skin:first.skin,name:first.name,side:'buy'}
    await paint(canvas,{style:'skin',award},()=>true)
    const pixel=(x,y)=>[...canvas.getContext('2d').getImageData(x,y,1,1).data]
    const awardPixel=pixel(540,920)
    await paint(canvas,{style:'five',five:{rows:[{rank:1,skin:second.skin,name:second.name}]}},()=>true)
    const rowPixel=pixel(326,1166)
    canvas.remove()
    return {distinct:first.id!==second.id,source:first.skin.url,awardPixel,rowPixel}
  },{original,backup})
  const pixel=[248,0,248,255]
  assert.deepEqual(report,{distinct:true,source:original,awardPixel:pixel,rowPixel:pixel})
  const fallback=await page.evaluate(async original=>{
    const {winterArt}=await import('/src/rewind/winterArt.ts')
    const {paint}=await import('/src/rewind/artwork.ts')
    const models=['AWP','AK-47','Glock-18','★ Bayonet','★ Hand Wraps','MP7','Nova','Revolution Case','Sticker']
    const canvas=document.createElement('canvas')
    canvas.className='rw'
    canvas.width=1080
    canvas.height=1920
    document.body.append(canvas)
    const c=canvas.getContext('2d')
    const data=await Promise.all(models.map(async model=>{
      const skin=winterArt(model+' | Test')
      const image=new Image()
      image.src=skin.url
      await image.decode()
      c.clearRect(0,0,180,180)
      c.drawImage(image,0,0,180,180)
      return c.getImageData(90,90,1,1).data[3]
    }))
    const name='AWP | Test'
    const skin={name,id:'x',url:original}
    const award={title:'Award',price:1,day:1,side:'buy',skin,name}
    await paint(canvas,{style:'skin',award},()=>true)
    const awardPixel=c.getImageData(540,920,1,1).data[0]
    await paint(canvas,{style:'five',five:{rows:[{rank:1,skin,name}]}},()=>true)
    const rowPixel=c.getImageData(326,1166,1,1).data[0]
    const {skins}=await import('/src/rewind/fixtures.ts')
    skins.test={...skin,url:'data:image/png;base64,AA=='}
    try{
      await paint(canvas,{style:'skin',record:'favourite',champion:'test',wins:3},()=>true)
    }finally{
      delete skins.test
    }
    const favouritePixel=c.getImageData(540,920,1,1).data[0]
    const png=canvas.toDataURL().startsWith('data:image/png')
    canvas.remove()
    return {data,awardPixel,rowPixel,png,favouritePixel}
  },original)
  assert.deepEqual(fallback.data,Array(9).fill(255))
  assert.ok(fallback.awardPixel>150&&fallback.rowPixel>150&&fallback.favouritePixel>150&&fallback.png)
  await page.unroute(original)
  await page.unroute(backup)
  for(const type of ['L04','L08f']){
    await page.evaluate(t=>window.tie(t,t),type)
    await page.getByText('Показать итог',{exact:true}).click()
    await page.waitForFunction(()=>document.querySelectorAll('.rw-quiz img').length===3)
    const visible=()=>page.locator('.rw-quiz img').evaluateAll(nodes=>nodes.every(n=>n.naturalWidth&&n.getBoundingClientRect().height>0))
    assert.ok(await visible())
    await page.getByLabel('Предыдущие лидеры').click()
    await page.waitForFunction(()=>document.querySelectorAll('.rw-quiz img').length===2)
    assert.match(await page.locator('.rw-quiz').innerText(),/Variant 499/)
    await page.evaluate(()=>window.dispatchEvent(new Event('youtrade:session-change')))
    await page.waitForFunction(()=>!document.querySelector('.rw-quiz'))
  }
}
