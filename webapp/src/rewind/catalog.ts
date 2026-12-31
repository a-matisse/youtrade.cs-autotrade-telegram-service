import type {Skin} from './model'

// Public render keys are opaque. Only the image map can supply a CDN reference.
const stock:Record<string,[string,string]>={
  'awp-redline':['line','AWP | Redline'],
  'usp-s-kill-confirmed':['kill','USP-S | Kill Confirmed'],
  'awp-asiimov':['asi','AWP | Asiimov'],
  'ak-47-bloodsport':['blood','AK-47 | Bloodsport'],
  'desert-eagle-code-red':['red','Desert Eagle | Code Red'],
  'm9-bayonet-lore':['lore','★ M9 Bayonet | Lore'],
  'talon-knife-blue-steel':['talon','★ Talon Knife | Blue Steel'],
  'ak-47-gold-arabesque':['arabesque','AK-47 | Gold Arabesque'],
  'ak-47-inheritance':['inheritance','AK-47 | Inheritance'],
  'ak-47-asiimov':['akAsi','AK-47 | Asiimov'],
  'awp-graphite':['graphite','AWP | Graphite'],
  'awp-dragon-lore':['dragon','AWP | Dragon Lore'],
  'talon-knife-slaughter':['slaughter','★ Talon Knife | Slaughter'],
}
const aliases:Record<string,string>={
  'demo-redline':'awp-redline','demo-kill-confirmed':'usp-s-kill-confirmed','demo-bloodsport':'ak-47-bloodsport',
  'demo-code-red':'desert-eagle-code-red','demo-asiimov':'awp-asiimov','demo-talon':'talon-knife-blue-steel','demo-lore':'m9-bayonet-lore',
}
// Legacy synthetic publications have placeholder names, never used as production aliases.
const synthetic:Record<string,string>={'demo-0':'kill','demo-a':'asi','demo-b':'blood','demo-c':'kill',image0:'line',imagea:'asi',imageb:'blood',imagec:'kill'}
export const displayName=(name:string)=>name.replace('∣','|')
export function asset(render:unknown,name:unknown){
  if(typeof render!=='string'||typeof name!=='string'||!name.trim()||[...name].length>200)return
  if(Object.hasOwn(synthetic,render)&&/^(?:Test \| )?(?:Item|Finish) [0abc]$/.test(name))return synthetic[render]
  const code=Object.hasOwn(aliases,render)?aliases[render]:render
  if(!Object.hasOwn(stock,code))return
  const [key,title]=stock[code]
  const normalized=displayName(name).replace(/^(★ )?(?:StatTrak™ |Souvenir )/,'$1').trim()
  if(normalized===title||normalized.startsWith(title+' (')&&normalized.endsWith(')'))return key
}

export type Pictures=ReadonlyMap<string,Skin>
export type PortraitRef={id:string;name:string;local?:string;skin?:Skin}
const digest=/^[a-f0-9]{64}$/
const prefix='data:image/webp;base64,'
const cdn=/^https:\/\/(?:community[.]akamai[.]steamstatic[.]com|cdn[.]steamstatic[.]com|raw[.]githubusercontent[.]com)\/[a-zA-Z0-9_./~%+=@-]{1,2048}$/
type Row=Record<string,unknown>
const row=(v:unknown):v is Row=>!!v&&typeof v==='object'&&!Array.isArray(v)

function allowed(url:unknown):url is string{
  return typeof url==='string'&&cdn.test(url)&&!url.includes('..')&&url.trim()===url
}

async function verifiedSource(id:string,url:unknown){
  if(typeof url!=='string')return
  try{
    const remote=url.startsWith('https://')
    let bytes:Uint8Array<ArrayBuffer>
    if(remote){
      if(!allowed(url))return
      bytes=new TextEncoder().encode(url)
    }else{
      if(!url.startsWith(prefix))return
      const raw=atob(url.slice(prefix.length))
      if(raw.slice(0,4)!=='RIFF'||raw.slice(8,12)!=='WEBP')return
      bytes=Uint8Array.from(raw,c=>c.charCodeAt(0))
    }
    const hash=await crypto.subtle.digest('SHA-256',bytes)
    if(Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('')!==id)return
    return url
  }catch{return}
}

async function decode(id:string,name:string,url:string,signal:AbortSignal):Promise<Skin|undefined>{
  try{
    const remote=url.startsWith('https://')
    const image=new Image()
    if(signal.aborted)return
    if(remote){
      let response:Response
      try{
        response=await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal})
      }catch(error){
        // Steam may allow display but deny CORS pixel access. Keep the verified
        // original frame without reading it into a canvas or exporting its pixels.
        if(!(error instanceof TypeError)||signal.aborted||
          !/^https:\/\/(?:community\.akamai\.steamstatic\.com\/economy\/image\/[\w-]+(?:\/\d{1,4}f?x\d{1,4}f?)?|cdn\.steamstatic\.com\/.+|raw\.githubusercontent\.com\/.+\.(?:png|webp|jpe?g|avif))$/i.test(url))return
        image.referrerPolicy='no-referrer'
        const cancel=()=>image.removeAttribute('src')
        signal.addEventListener('abort',cancel,{once:true})
        try{
          image.src=url
          await image.decode()
          const w=image.naturalWidth,h=image.naturalHeight
          if(!signal.aborted&&w&&h&&w*h<=4096**2)return {id,name,url,box:[w,h],image:[w,h,0,0]}
          return
        }finally{
          signal.removeEventListener('abort',cancel)
        }
      }
      if(!response.ok||Number(response.headers.get('content-length'))>12582912)return
      const blob=await response.blob()
      if(blob.size>12582912||!['image/png','image/jpeg','image/webp','image/avif'].includes(blob.type))return
      image.src=await new Promise<string>((resolve,reject)=>{
        const reader=new FileReader()
        reader.onload=()=>resolve(String(reader.result))
        reader.onerror=()=>reject(reader.error)
        reader.readAsDataURL(blob)
      })
      await image.decode()
    }else{
      image.src=url
      await image.decode()
    }
    const w=image.naturalWidth,h=image.naturalHeight
    if(!w||!h||w*h>4096**2)return
    // Measure transparent padding once per decoded portrait, never while dragging.
    const canvas=document.createElement('canvas')
    canvas.width=w
    canvas.height=h
    const ctx=canvas.getContext('2d')!
    ctx.drawImage(image,0,0)
    const pixels=ctx.getImageData(0,0,w,h).data
    let l=w,r=-1,t=h,b=-1
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      if(pixels[(w*y+x)*4+3]<12)continue
      l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=y
    }
    const displayUrl=remote?image.src:url
    if(r>=l)return {id,name,url:displayUrl,box:[r-l+1,b-t+1],image:[w,h,l,t]}
  }catch{
    // A broken portrait excludes only the dependent content.
  }
}

// Only decode entries referenced by the current step. Never share bytes across views.
export async function readPictures(body:unknown,known?:Pictures,kind?:string):Promise<Pictures>{
  const pictures=new Map<string,Skin>()
  if(!row(body))return pictures
  const images=row(body.images)?body.images:{}
  const alternatives=row(body.imageAlternatives)?body.imageAlternatives:{}
  const names=new Map<string,Set<string>>()
  const fallback=new Set<string>()
  function include(list:unknown,allowNeutral=false){
    if(!Array.isArray(list))return
    for(const item of list){
      if(!row(item)||typeof item.render!=='string'||!digest.test(item.render))continue
      const {render,name}=item
      if(allowNeutral)fallback.add(render)
      if(typeof name!=='string'||name.length>200||!name.trim())continue
      const group=names.get(render)??new Set<string>()
      group.add(name)
      names.set(render,group)
    }
  }
  const action=body.type==='G01'||!!kind&&body.type===kind
  const scenes=action?[body,...(Array.isArray(body.outcomes)?body.outcomes:[])]:Array.isArray(body.scenes)?body.scenes:[]
  const hidden=!action&&scenes.some(s=>row(s)&&s.type==='G01'&&s.quiz===true)
  for(const s of scenes){
    if(!row(s))continue
    if(s.type==='G01'||s.type==='L04'||s.type==='L08f'){
      if(Array.isArray(s.options)&&s.options.length<=3)include(s.options,true)
      if(s.type==='G01'&&!hidden)include(s.reach,true)
    }
    if(s.type==='L03'||s.type==='L08'){
      for(const side of [s.buy,s.sell]){
        if(row(side)&&Array.isArray(side.items)&&side.items.length<=(s.type==='L03'?3:8))include(side.items)
      }
    }
    if((s.type==='L14'||s.type==='L04'&&action)&&Array.isArray(s.items)&&s.items.length<=8)include(s.items)
    if(s.type==='L08a')include([s.example],true)
    if(s.type==='L07'&&Array.isArray(s.rows)&&s.rows.length<=5)include(s.rows,true)
    if(s.type==='L01'&&action&&kind==='L01')include([s],true)
    if(typeof s.type==='string'&&['L12','L16','L17','L08c','L18','L08e','L05','L06'].includes(s.type))include([s],true)
    if(s.type==='G06'&&Array.isArray(s.items)&&s.items.length<=5)include(s.items,true)
    if(!hidden&&s.type==='G05'&&row(s.months))Object.values(s.months).forEach(list=>include(list,true))
  }
  await Promise.allSettled([...names].map(async ([id,group])=>{
    const [first]=group
    const cached=known?.get(id)
    const source=images[id]===undefined&&cached?undefined:await verifiedSource(id,images[id])
    if(!source&&(!cached||images[id]!==undefined))return
    const more=alternatives[id]
    const backups=Array.isArray(more)?[...new Set(more.slice(0,3).filter(allowed))].filter(url=>url!==source):[]
    const signal=AbortSignal.timeout(6500)
    const current=!source&&more===undefined&&[...group].every(name=>known?.get(id+'-'+name)?.name===name||cached?.name===name)
    let skin=cached&&!cached.url.startsWith('data:image/svg')&&
      (!cached.backup||backups.includes(cached.backup)||current)?cached:undefined
    if(skin?.print&&!current)skin={...skin,print:undefined}
    if(!skin&&source)skin=await decode(id,first,source,backups.length?AbortSignal.timeout(3200):signal)
    // A display-only Steam image works on a slide but cannot be drawn into a PNG.
    if((!skin||skin.url.startsWith('https:')&&!skin.print)&&backups.length){
      for(const url of backups){
        const next=await decode(id,first,url,signal)
        if(!next)continue
        if(!skin)skin={...next,backup:url}
        else if(!next.url.startsWith('https:'))skin={...skin,print:next}
        if(!skin.url.startsWith('https:')||skin.print)break
      }
    }
    // One image may represent several finishes or editions. Keep the exact names
    // declared in this step and distinct voting identities, sharing only pixels.
    for(const name of group){
      const key=(cached?.name??first)===name?id:id+'-'+name
      const bitmap=skin??(fallback.has(id)?parcel(name):undefined)
      if(!bitmap)continue
      const item=bitmap.name===name&&bitmap.id===key?bitmap:{...bitmap,name,id:key}
      pictures.set(key,item)
      if(!pictures.has(id))pictures.set(id,item)
    }
  }))
  return pictures
}

// Keep the verified portrait next to its key for the lifetime of this view.
export function pictureFor(item:Row,pictures?:Pictures){
  const ref=typeof item.name==='string'&&storyPortrait(item.render,item.name,pictures)
  if(ref)return {key:ref.local??ref.id,...(ref.skin?{skin:ref.skin}:{})}
}

export function storyPortrait(render:unknown,name:string,pictures?:Pictures):PortraitRef|undefined{
  const ref=portrait(render,name,pictures)
  if(render==='neutral'||ref?.skin?.url.startsWith('data:image/svg')){
    for(const code of Object.keys(stock)){
      const local=asset(code,name)
      if(local)return {id:ref?.id??'neutral-'+name,name,local}
    }
  }
  if(render==='neutral'&&name.trim()&&name.length<=200){
    const skin=parcel(name)
    return {id:skin.id,name,skin}
  }
  return ref
}

function parcel(name:string):Skin{
  const id='neutral-'+name
  // A generic wrapped parcel keeps the layout and reveal without suggesting a different item.
  const svg='<svg xmlns="http://www.w3.org/2000/svg" width="240" height="180" viewBox="0 0 240 180">'+
    '<path fill="#d9a954" d="M48 65h144v105H48z"/><path fill="#ffe5a7" d="M38 48h164v35H38z"/>'+
    '<path fill="none" stroke="#bf4147" stroke-width="13" d="M120 170V48C55 48 75-29 120 48C165-29 185 48 120 48Z"/></svg>'
  return {id,name,url:'data:image/svg+xml,'+encodeURIComponent(svg),box:[240,180],image:[240,180,0,0]}
}

export function portrait(render:unknown,name:string,pictures?:Pictures):PortraitRef|undefined{
  const local=asset(render,name)
  if(local){
    // Editions can share an old illustration without sharing a vote.
    if(/StatTrak™|Souvenir | \(/.test(name))return {id:local+'-'+name,local,name}
    return {id:local,name}
  }
  const skin=typeof render==='string'&&digest.test(render)?pictures?.get(render+'-'+name)??pictures?.get(render):undefined
  if(skin?.name===name)return {id:skin.id,name,skin}
}
