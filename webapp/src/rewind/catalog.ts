import type {Skin} from './model'

// Public render keys are opaque. Never derive a URL from a response.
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
type Row=Record<string,unknown>
const row=(v:unknown):v is Row=>!!v&&typeof v==='object'&&!Array.isArray(v)

async function decode(id:string,name:string,url:unknown):Promise<Skin|undefined>{
  if(typeof url!=='string'||!url.startsWith(prefix))return
  try{
    const raw=atob(url.slice(prefix.length))
    if(raw.slice(0,4)!=='RIFF'||raw.slice(8,12)!=='WEBP')return
    const bytes=Uint8Array.from(raw,c=>c.charCodeAt(0))
    const hash=await crypto.subtle.digest('SHA-256',bytes)
    if(Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('')!==id)return
    const image=new Image()
    image.src=url
    await image.decode()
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
    if(r>=l)return {id,name,url,box:[r-l+1,b-t+1],image:[w,h,l,t]}
  }catch{
    // A broken portrait excludes only the dependent content.
  }
}

// Only decode entries referenced by the current step. Never share bytes across views.
export async function readPictures(body:unknown,known?:Pictures,kind?:string):Promise<Pictures>{
  const pictures=new Map<string,Skin>()
  if(!row(body))return pictures
  const images=row(body.images)?body.images:{}
  const names=new Map<string,string>()
  function include(list:unknown){
    if(!Array.isArray(list))return
    for(const item of list){
      if(!row(item)||typeof item.render!=='string'||!digest.test(item.render))continue
      const {render,name}=item
      const bound=known?.get(render)?.name
      if(bound&&bound!==name)continue
      const valid=typeof name==='string'&&name.length<=200&&name.trim()
      const conflict=names.has(render)&&names.get(render)!==name
      names.set(render,valid&&!conflict?name:'')
    }
  }
  const action=body.type==='G01'||!!kind&&body.type===kind
  const scenes=action?[body,...(Array.isArray(body.outcomes)?body.outcomes:[])]:Array.isArray(body.scenes)?body.scenes:[]
  const hidden=!action&&scenes.some(s=>row(s)&&s.type==='G01'&&s.quiz===true)
  for(const s of scenes){
    if(!row(s))continue
    if(s.type==='G01'||s.type==='L04'||s.type==='L08f'){
      if(Array.isArray(s.options)&&s.options.length<=3)include(s.options)
      if(s.type==='G01'&&!hidden)include(s.reach)
    }
    if(s.type==='L08a')include([s.example])
    if(s.type==='L07'&&Array.isArray(s.rows)&&s.rows.length<=5)include(s.rows)
    if(s.type==='L01'&&action&&kind==='L01')include([s])
    if(typeof s.type==='string'&&['L12','L16','L17','L08c','L18','L08e','L05','L06'].includes(s.type))include([s])
    if(s.type==='G06'&&Array.isArray(s.items)&&s.items.length<=5)include(s.items)
    if(!hidden&&s.type==='G05'&&row(s.months))Object.values(s.months).forEach(include)
  }
  await Promise.all([...names].map(async ([id,name])=>{
    if(!name)return
    const cached=known?.get(id)
    const skin=cached&&(images[id]===undefined||cached.url===images[id])?cached:await decode(id,name,images[id])
    if(skin)pictures.set(id,skin)
  }))
  return pictures
}

// Keep the verified portrait next to its key for the lifetime of this view.
export function pictureFor(item:Row,pictures?:Pictures){
  const ref=typeof item.name==='string'&&portrait(item.render,item.name,pictures)
  if(ref)return {key:ref.local??ref.id,...(ref.skin?{skin:ref.skin}:{})}
}

export function portrait(render:unknown,name:string,pictures?:Pictures):PortraitRef|undefined{
  const local=asset(render,name)
  if(local){
    // Editions can share an old illustration without sharing a vote.
    if(/StatTrak™|Souvenir | \(/.test(name))return {id:local+'-'+name,local,name}
    return {id:local,name}
  }
  const skin=typeof render==='string'?pictures?.get(render):undefined
  if(skin?.name===name)return {id:skin.id,name,skin}
}
