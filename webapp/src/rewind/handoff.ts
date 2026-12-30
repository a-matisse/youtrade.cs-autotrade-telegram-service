import {captureFace,unfold} from './unfold'
import type {Timeline} from './motion'

// Capture only stable visual anchors from the live scene, never another transition.
type Anchor={box:DOMRect;copy:HTMLElement;portrait?:ReturnType<typeof bitmap>}

// Render already fits the alpha bounds into both axes. Follow its bitmap, not the slot.
function bitmap(node:Element){
  const image=node.querySelector('img')
  if(!image)return
  let angle=0,zoom=1
  for(let el:Element|null=image;el&&!el.classList.contains('rw-frame');el=el.parentElement){
    const css=getComputedStyle(el)
    const m=new DOMMatrix(css.transform==='none'?undefined:css.transform)
    angle+=Math.atan2(m.b,m.a)*180/Math.PI+(parseFloat(css.rotate)||0)
    zoom*=Math.hypot(m.a,m.b)*(parseFloat(css.scale)||1)
  }
  const box=image.getBoundingClientRect(),css=getComputedStyle(image)
  const w=parseFloat(css.width)*zoom,h=parseFloat(css.height)*zoom
  if(!w||!h)return
  return {image,angle,w,h,x:box.x+box.width/2,y:box.y+box.height/2}
}
export type Departure={dial?:ReturnType<typeof captureFace>;from:string;back:boolean;surface:string;items:Anchor[];fade?:Anchor}
const selectors:Record<string,string>={
  G08a:'.rw-ticket',G13:'.rw-date-ring',G07:'.rw-midnight-dial',
  G01:'.rw-option[data-win=true] .rw-render',
  L01:'.rw-date b',L14:'.rw-finishes .rw-render',L17:'.rw-dates>span,.rw-ownership .rw-render',
  L05:'.rw-loss .rw-render',L06:'.rw-loss .rw-render',
}

function visible(node:Element,arrival=false){
  const box=node.getBoundingClientRect()
  if(!box.width||!box.height)return false
  for(let el:Element|null=node;el&&!el.classList.contains('rw-stage');el=el.parentElement){
    // The frame is stable. Measure the destination in its final layout.
    if(arrival&&el.classList.contains('rw-scene'))break
    const style=getComputedStyle(el)
    if(Number(style.opacity)<.95||style.visibility!=='visible')return false
  }
  return true
}

export function depart(stage:HTMLElement,from:string,back:boolean):Departure{
  const items:Anchor[]=[]
  if(!back&&selectors[from]){
    const nodes=stage.querySelectorAll<HTMLElement>('.rw-frame '+selectors[from])
    for(const node of Array.from(nodes)){
      if(!visible(node))continue
      if(from==='G01'&&(!node.querySelector('img')?.naturalWidth||nodes.length!==1))continue
      let box=node.getBoundingClientRect()
      const copy=document.createElement('div')
      if(from==='G08a'){
        if(Number(stage.dataset.clock)<5600&&stage.dataset.still!=='true')continue
        const ticket=node.cloneNode(true) as HTMLElement
        ticket.removeAttribute('aria-pressed')
        const w=node.offsetWidth,h=node.offsetHeight
        box=new DOMRect(box.x+(box.width-w)/2,box.y+(box.height-h)/2,w,h)
        copy.dataset.angle=String(Number(node.style.getPropertyValue('--index'))*11-4)
        // The detached ticket no longer has its .rw-year ancestor or sibling position.
        ticket.dataset.flight=''
        Object.assign(ticket.style,{inset:'0',width:'100%',height:'100%',transform:'none',padding:'5%',
          background:getComputedStyle(node).background,translate:'none',scale:'none'})
        copy.append(ticket)
      }else if(node.classList.contains('rw-render')){
        const image=node.cloneNode(true) as HTMLElement
        Object.assign(image.style,{width:'100%',height:'100%',transform:'none',margin:'0'})
        copy.append(image)
      }else{
        const text=node.querySelector('b')??node
        copy.textContent=from==='L17'?text.querySelector('span:last-child')?.textContent??text.textContent:text.textContent
        const css=getComputedStyle(text)
        Object.assign(copy.style,{font:css.font,color:css.color,whiteSpace:'nowrap'})
      }
      items.push({box,copy,portrait:node.matches('.rw-render')?bitmap(node):undefined})
    }
  }
  const settled=stage.dataset.still==='true'||Number(stage.dataset.clock)>=4600
  const scene=!back&&(from==='G09'||from==='L05'||from==='L08e'||from==='G13'||from==='G01'||(from==='G04'&&settled))?stage.querySelector<HTMLElement>('.rw-scene'):null
  let fade=scene&&visible(scene)?{box:scene.getBoundingClientRect(),copy:scene.cloneNode(true) as HTMLElement}:undefined
  if(fade&&from==='G09'){
    const source=stage.querySelector<HTMLCanvasElement>('.rw-display canvas')
    if(source)fade.copy.querySelector('canvas')?.getContext('2d')?.drawImage(source,0,0)
  }
  if(!back&&from==='L18'){
    const watch=stage.querySelector<SVGSVGElement>('.rw-watch svg')
    if(watch){
      const copy=document.createElement('div')
      const dial=watch.cloneNode(true) as SVGSVGElement
      Object.assign(dial.style,{width:'100%',height:'100%'})
      copy.append(dial)
      fade={box:watch.getBoundingClientRect(),copy}
    }
  }
  if(!back&&from==='G19'){
    const total=stage.querySelector<HTMLElement>('.rw-traders')
    if(total){
      const copy=total.cloneNode(true) as HTMLElement
      const canvases=total.querySelectorAll('canvas')
      copy.querySelectorAll('canvas').forEach((canvas,i)=>canvas.getContext('2d')?.drawImage(canvases[i],0,0))
      fade={copy,box:total.getBoundingClientRect()}
    }
  }
  if(!back&&from==='G06'){
    const grid=stage.querySelector<HTMLElement>('.rw-grid')
    if(grid&&visible(grid)){
      const copy=grid.cloneNode(true) as HTMLElement
      copy.querySelectorAll('small,.rw-target,.rw-shape').forEach(el=>el.remove())
      fade={copy,box:grid.getBoundingClientRect()}
    }
  }
  if(!back&&from==='G07'){
    const village=stage.querySelector<HTMLElement>('.rw-frame .rw-village')
    if(village&&items.length&&(settled||Number(stage.dataset.clock)>=3000)){
      const copy=village.cloneNode(true) as HTMLElement
      const style=getComputedStyle(village)
      for(const name of ['--village','--rise','--moon','--face','--minute','--hour'])copy.style.setProperty(name,style.getPropertyValue(name))
      fade={copy,box:village.getBoundingClientRect()}
    }
  }
  if(!back&&from==='G05'){
    const hero=stage.querySelector<HTMLElement>('.rw-frame .rw-winners')
    if(hero&&visible(hero)){
      const copy=hero.cloneNode(true) as HTMLElement
      copy.style.setProperty('--season',getComputedStyle(hero).getPropertyValue('--season'))
      fade={copy,box:hero.getBoundingClientRect()}
    }
  }
  return {from,back,items,fade,dial:!back&&from==='G12'?captureFace(stage):undefined,surface:getComputedStyle(stage).backgroundImage}
}

export function arrive(stage:HTMLElement,to:string,d:Departure,time:Timeline){
  const pair=d.from+'>'+to
  if(stage.dataset.still==='true'&&['G07>G05','G05>G08a','G08a>G09','G09>G12'].includes(pair))return
  if(pair==='G12>G06'&&d.dial&&stage.dataset.still!=='true')return unfold(stage,d.dial,time)
  if(to==='G14'&&d.fade&&stage.dataset.still!=='true'&&(d.from==='G19'||d.from==='G06')){
    const {box,copy}=d.fade
    copy.inert=true
    copy.ariaHidden='true'
    if(d.from==='G06'){
      const rect=stage.getBoundingClientRect()
      Object.assign(copy.style,{position:'absolute',left:box.left-rect.left+'px',top:box.top-rect.top+'px',
        width:box.width+'px',height:box.height+'px',margin:'0',zIndex:'-1'})
    }
    stage.append(copy)
    const cancel=time.subscribe(ms=>{
      copy.style.opacity=String(Math.max(0,1-ms/760))
      if(ms>=760)copy.remove()
    },760)
    return ()=>{cancel();copy.remove()}
  }
  if(pair==='G06>G19'&&d.fade&&stage.dataset.still!=='true'){
    const {box,copy}=d.fade
    const rect=stage.getBoundingClientRect()
    copy.inert=true
    copy.ariaHidden='true'
    Object.assign(copy.style,{position:'absolute',left:box.left-rect.left+'px',top:box.top-rect.top+'px',
      width:box.width+'px',height:box.height+'px',margin:'0',zIndex:'-1',pointerEvents:'none'})
    stage.append(copy)
    const cancel=time.subscribe(ms=>{
      const t=Math.min(ms/880,1)
      const p=t*t*(3-2*t)
      const x=(rect.left+rect.width/2-box.left-box.width/2)*p
      const y=(rect.top+rect.height/2-box.top-box.height/2)*p
      copy.style.transform='translate('+x+'px,'+y+'px) scale('+(1+p*1.52)+')'
      copy.style.opacity=String(1-p)
      if(t===1)copy.remove()
    },880)
    return ()=>{cancel();copy.remove()}
  }
  if(pair==='L08c>L18'||pair==='L18>L08c')return
  const animations:Animation[]=[]
  const cleanups:(()=>void)[]=[]
  function follow(anchor:Anchor|undefined,target:HTMLElement|null){
    const start=anchor?.portrait
    if(!target||!start?.image.naturalWidth||!visible(target,true))return false
    const end=bitmap(target)
    if(!end||start.image.src!==end.image.src)return false
    const {image}=start
    const layer=document.createElement('div')
    layer.inert=true
    layer.ariaHidden='true'
    Object.assign(layer.style,{position:'absolute',pointerEvents:'none',inset:'0',overflow:'clip',zIndex:'3'})
    Object.assign(image.style,{position:'absolute',left:start.x-rect.x-start.w/2+'px',top:start.y-rect.y-start.h/2+'px',
      width:start.w+'px',height:start.h+'px',maxWidth:'none',translate:'none',rotate:'none',transformOrigin:'center'})
    target.style.visibility='hidden'
    layer.append(image)
    stage.append(layer)
    let alive=true,moved=false,decoded=false
    const release=()=>{
      alive=false
      target.style.removeProperty('visibility')
      layer.remove()
    }
    cleanups.push(release)
    void end.image.decode().then(()=>{decoded=true;if(alive&&moved)release()},release)
    const duration=to==='G04'?790:710
    cleanups.push(time.subscribe(ms=>{
      if(!alive)return
      const t=Math.min(1,ms/duration)
      const f=t*t*(3-2*t)
      const dx=(end.x-start.x)*f,dy=(end.y-start.y)*f
      image.style.transform='translate('+dx+'px,'+dy+'px) rotate('+(start.angle+(end.angle-start.angle)*f)+'deg) scale('+
        (1+(end.w/start.w-1)*f)+','+(1+(end.h/start.h-1)*f)+')'
      moved=t===1
      if(moved&&decoded)release()
    },duration))
    return true
  }
  const layers=new Set<HTMLElement>()
  const rect=stage.getBoundingClientRect()
  const query=(selector:string)=>stage.querySelector<HTMLElement>(selector)
  const easing='cubic-bezier(.22,.68,.24,1)'
  function play(node:Element|null,frames:Keyframe[],duration=240,delay=0,curve=easing){
    if(!node)return
    // Exit children finish before the detached parent does. Keep their final pose until removal.
    const fill=d.fade?.copy.contains(node)?'both':'backwards'
    animations.push(node.animate(frames,{duration,delay,fill,easing:curve}))
  }
  function temporary(el:HTMLElement,frames:Keyframe[],duration:number,background=false,curve=background?'ease-in-out':easing){
    const layer=document.createElement('div')
    layer.ariaHidden='true'
    layer.inert=true
    Object.assign(layer.style,{position:'absolute',inset:'0',pointerEvents:'none',overflow:'clip',zIndex:background?'-1':'2'})
    el.style.position='absolute'
    if(el.matches('.rw-scene'))el.style.minHeight='0'
    // The quiz must retain its own responsive slot sizes during the crossfade.
    if(d.from==='G01'&&el===d.fade?.copy)layer.dataset.scene=d.from
    layer.append(el)
    stage.append(layer)
    layers.add(layer)
    const effect=el.animate(frames,{duration,fill:'both',easing:curve})
    animations.push(effect)
    const remove=()=>{layer.remove();layers.delete(layer)}
    void effect.finished.then(remove,remove)
    return layer
  }
  function place({copy,box}:Anchor){
    Object.assign(copy.style,{left:box.left-rect.left+'px',top:box.top-rect.top+'px',width:box.width+'px',height:box.height+'px',...(copy.classList.contains('rw-scene')?{}:{display:'grid',placeItems:'center'})})
    return copy
  }
  function carry(anchor:Anchor|undefined,target:Element|null){
    if(!anchor||!target||!visible(target,true))return
    const {box}=anchor
    const dest=target.getBoundingClientRect()
    const move='translate('+(dest.x-box.x+(dest.width-box.width)/2)+'px,'+(dest.y-box.y+(dest.height-box.height)/2)+'px)'
    const scale=Math.min(dest.width/box.width,dest.height/box.height,1)
    temporary(place(anchor),[{opacity:1,transform:'none'},{opacity:.85,offset:.62},{transform:move+' scale('+scale+')',opacity:0}],460)
    play(target,[{opacity:0},{opacity:1}],190,265)
  }
  function enter(selector:string,offset:number,delay=0){
    play(query(selector),[{opacity:0,transform:'translateX('+-Math.abs(offset)+'px)'},{opacity:1,transform:'none'}],240,delay)
  }
  const [a]=d.items
  if(d.back&&to!=='G07')enter('.rw-copy',12)
  else if(d.back)return
  else switch(pair){
    case 'G01>G04':{
      const item=query('.rw-volume [data-winner=true] .rw-render')
      if(follow(a,item)){
        const origin=d.fade?.copy.querySelector<HTMLElement>('[data-win=true] .rw-render')
        if(origin)origin.style.visibility='hidden'
      }
      if(d.fade){
        d.fade.copy.querySelector('.rw-quiz')?.setAttribute('data-animate','false')
        temporary(place(d.fade),[{opacity:1},{opacity:0}],220)
      }
      break
    }
    case 'G04>G13':{
      if(d.fade){
        for(const side of ['buy','sell']){
          const total=d.fade.copy.querySelector('.rw-total[data-side='+side+']')
          if(total)play(total,[{opacity:1},{opacity:0,transform:'translateY('+(side==='buy'?12:-12)+'px)'}],200)
        }
        for(const art of d.fade.copy.querySelectorAll('figure'))play(art,[{transform:'none'},{transform:'scale(.84)',opacity:0}],420)
        temporary(place(d.fade),[{opacity:1},{opacity:1,offset:.25},{opacity:0}],480)
      }
      enter('.rw-record',0,d.fade?325:0)
      enter('.rw-calendar',0,270)
      break
    }
    case 'G13>G07':{
      const clock=query('.rw-midnight-dial')
      if(a&&clock&&visible(clock,true)){
        const ring=d.fade?.copy.querySelector<HTMLElement>('.rw-date-ring')
        if(ring)ring.style.boxShadow='none'
        const target=clock.getBoundingClientRect()
        const dx=a.box.x+a.box.width/2-target.x-target.width/2
        const dy=a.box.y+a.box.height/2-target.y-target.height/2
        const scale=Number(getComputedStyle(clock).scale)||1
        const transform='translate('+dx/scale+'px,'+dy/scale+'px) scale('+a.box.width/target.width+')'
        play(clock,[{transform},{transform:'none'}],650)
      }else play(clock,[{opacity:0,transform:'scale(.66)'},{opacity:1,transform:'none'}],470)
      if(d.fade)temporary(place(d.fade),[{opacity:1},{opacity:0}],350)
      break
    }
    case 'G07>G05':{
      if(!a||!d.fade)break
      const village=d.fade.copy
      const moon=village.querySelector<HTMLElement>('.rw-midnight-dial')
      const buttons=stage.querySelectorAll<HTMLElement>('.rw-frame .rw-almanac button[data-month]')
      if(!moon||!buttons.length)break
      Object.assign(village.style,{position:'absolute',inset:'0',zIndex:'0'})
      const disk=a.box
      const descent=rect.height*.12
      // Keep the setting disk below its original position until the whole sky is gone.
      play(moon,[{transform:'none'},{transform:'translateY('+descent+'px)',offset:.53},
        {transform:'translateY('+descent+'px)'}],1250,0,'linear')
      const light=document.createElement('div')
      light.className='rw-first-light'
      village.append(light)
      play(light,[{opacity:0},{opacity:.85,offset:.62},{opacity:0}],1000)
      temporary(village,[{opacity:1},{opacity:1,offset:.35},{opacity:0}],1180,true)
      const active=query('.rw-almanac [aria-pressed=true]')
      const scale=query('.rw-almanac')
      play(scale,[{opacity:0},{opacity:1}],300,855)
      if(active){
        const dest=active.getBoundingClientRect()
        const line=document.createElement('div')
        const x=disk.x+disk.width/2,y=disk.bottom
        Object.assign(line.style,{left:x-rect.x+'px',top:y-rect.y+'px',width:disk.width*.76+'px',height:disk.height*.2+'px',
          translate:'-50% -100%',borderBottom:'2px solid var(--rw-gold)',borderRadius:'50%',transformOrigin:'50% 100%'})
        const tx=dest.left+dest.width/2-x,ty=dest.bottom+4-y
        const end='translate('+tx+'px,'+ty+'px) scale('+dest.width*.6/(disk.width*.76)+',1)'
        temporary(line,[{opacity:0},{opacity:1,offset:.27},{opacity:1,transform:end,borderRadius:'0%',offset:.88},{opacity:0,transform:end,borderRadius:'0%'}],1190)
      }
      // Any month may be unavailable. Its tick fades in place.
      const strokes=document.createElement('div')
      strokes.style.inset='0'
      for(let i=0;i<12;i++){
        const angle=i*Math.PI/6
        const x=disk.x+disk.width*(.5+.4*Math.sin(angle))
        const y=disk.y+disk.height*(.5-.4*Math.cos(angle))
        const hand=document.createElement('i')
        hand.className='rw-hour-mark'
        hand.style.left=x-rect.left+'px'
        hand.style.top=y-rect.top+'px'
        strokes.append(hand)
        const button=Array.from(buttons).find(el=>Number(el.dataset.month)===i+1)
        hand.dataset.month=String(i+1)
        const dest=button?.getBoundingClientRect()
        const initial='rotate('+30*i+'deg)'
        const down='translateY('+descent*.72+'px) '+initial
        const target=dest?'translate('+(dest.x+dest.width/2-x)+'px,'+(dest.y+dest.height/2-y)+'px) rotate(0deg)':down
        play(hand,[{opacity:0,transform:initial},{opacity:1,offset:.2,transform:'translateY('+(descent*.34)+'px) '+initial},
          {opacity:1,offset:.39,transform:down,easing},{opacity:dest?1:0,offset:.86,transform:target},
          {opacity:0,transform:target}],1070+i*18,0,'linear')
        if(button)play(button,[{opacity:0},{opacity:1}],260,890+i*15)
      }
      temporary(strokes,[{opacity:1},{opacity:1}],1340)
      play(query('.rw-winners'),[{opacity:0,filter:'brightness(1.35)'},{opacity:1,filter:'none'}],430,910)
      for(const node of stage.querySelectorAll('.rw-frame .rw-month-title'))play(node,[{opacity:0},{opacity:1}],380,690)
      break
    }
    case 'G05>G09':
    case 'G05>G08a':
      if(d.fade){
        const hero=place(d.fade)
        hero.style.display='grid'
        hero.style.placeItems='stretch'
        temporary(hero,[{opacity:1},{opacity:0,transform:'translateY(4%) scale(.93)'}],485)
      }
      break
    case 'G08a>G09':{
      for(const [i,tag] of d.items.entries()){
        const id=tag.copy.firstElementChild?.getAttribute('data-ticket')
        const target=query('.rw-frame .rw-ledge [data-item="'+id+'"]')
        if(!target)continue
        const dest=target.getBoundingClientRect(),box=tag.box
        const dx=dest.x+dest.width/2-box.x-box.width/2,dy=dest.y+dest.height/2-box.y-box.height/2
        const delay=i*75
        const move='perspective(700px) translate('+dx+'px,'+dy+'px)'
        temporary(place(tag),[{transform:'perspective(700px) rotate('+tag.copy.dataset.angle+'deg)'},{transform:move,offset:.65},{transform:move+' rotateY(90deg)',opacity:0}],760+delay)
        play(target,[{transform:'perspective(700px) rotateY(-90deg)',opacity:0},{transform:'none',opacity:1}],430,610+delay)
      }
      break
    }
    case 'G09>G06':{
      const grid=query('.rw-grid')
      if(grid&&d.fade){
        const copy=place(d.fade)
        copy.style.display='block'
        const display=copy.querySelector('.rw-display')
        const dest=grid.getBoundingClientRect()
        const x=dest.x+dest.width/2-d.fade.box.x-d.fade.box.width/2
        const y=dest.y+dest.height/2-d.fade.box.y-d.fade.box.height/2
        play(display,[{transform:'none'},{transform:'translate('+x+'px,'+y+'px) scale(.73)'}],730)
        temporary(copy,[{opacity:1},{opacity:1,offset:.17},{opacity:0}],810)
        play(grid,[{opacity:0,clipPath:'inset(30% round 50%)',transform:'scale(.78)'},{opacity:1,clipPath:'inset(0 round 3%)',transform:'none'}],690,270)
        enter('.rw-bag .rw-copy',6,520)
      }
      break
    }
    case 'G09>G12':break
    case 'L01>L02':
      carry(a,query('[data-seed=true],.rw-activity [data-active=true]'))
      break
    case 'L02>L03':enter('.rw-totals',8,105);break
    case 'L08>L13':enter('.rw-months',10);break
    case 'L13>L04':case 'L16>L08f':enter('.rw-quiz',16);break
    case 'L04>L14':enter('.rw-copy',0);break
    case 'L05>L06':{
      const surface=document.createElement('div')
      Object.assign(surface.style,{inset:'0',background:d.surface})
      temporary(surface,[{opacity:1},{opacity:0}],850,true)
      if(d.fade){
        const copy=place(d.fade)
        copy.style.display='grid'
        copy.querySelectorAll('.rw-outcomes li').forEach((el,i)=>play(el,[{opacity:1},{opacity:0,transform:'translateY(-12px)'}],230,i*31))
        temporary(copy,[{opacity:1},{opacity:0}],620)
      }
      break
    }
    case 'L14>L12':case 'L08b>L08d':{
      const surface=document.createElement('div')
      Object.assign(surface.style,{inset:'0',background:d.surface})
      temporary(surface,[{opacity:1},{opacity:0}],470,true)
      if(a)temporary(place(a),[{opacity:1},{opacity:0}],310)
      break
    }
    case 'L17>L08e':{
      const same=!!query('.rw-journey[data-same=true]')
      if(same){
        follow(d.items.find(it=>it.portrait),query('.rw-journey .rw-render'))
        const dates=d.items.filter(it=>!it.portrait)
        carry(dates[0],query('.rw-path button:first-child'))
        carry(dates[1],query('.rw-path button:last-child'))
      }
      play(query('.rw-path>div:first-child'),[{transform:'scaleX(.55)',opacity:0},{transform:'none',opacity:1}],400)
      if(!same)enter('.rw-journey figure',13,165)
      break
    }
    case 'L06>L07':follow(a,query('[data-transfer=true] .rw-render'));break
    case 'L18>L17':{
      const wind=query('.rw-ownership .rw-wind')
      if(d.fade&&wind){
        const layer=temporary(place(d.fade),[
          {transform:'none',opacity:1},
          {transform:'translateX(-100cqw) rotate(-24deg)',opacity:0}
        ],820,false,'cubic-bezier(.32,.08,.57,1)')
        layer.style.zIndex='auto'
        wind.before(layer)
        play(query('.rw-ownership figure'),[{opacity:0},{opacity:1}],420,205)
        play(query('.rw-ownership .rw-copy'),[{opacity:0},{opacity:1}],370,290)
      }
      break
    }
    case 'L08e>L05':
      if(d.fade){
        const copy=place(d.fade)
        const surface=document.createElement('div')
        Object.assign(surface.style,{inset:'0',background:d.surface})
        temporary(surface,[{opacity:1},{opacity:0}],525,true)
        temporary(copy,[{opacity:1,transform:'none'},{opacity:0,transform:'translateX(-3%)'}],365)
        enter('.rw-loss .rw-copy',12,190)
      }
      break
    case 'L12>L08b':case 'L08d>L16':break
    case 'G04>G07':case 'G13>G05':break
    default:enter('.rw-copy',12)
  }
  const observer=new ResizeObserver(()=>{
    if(stage.clientWidth!==Math.round(rect.width)||stage.clientHeight!==Math.round(rect.height))clear()
  })
  observer.observe(stage)
  const pause=new MutationObserver(()=>{
    for(const anim of animations)if(anim.playState==='running'&&stage.dataset.paused==='true')anim.pause()
    else if(anim.playState==='paused'&&stage.dataset.paused==='false')anim.play()
  })
  pause.observe(stage,{attributes:true,attributeFilter:['data-paused']})
  function clear(){
    observer.disconnect()
    pause.disconnect()
    cleanups.forEach(clear=>clear())
    layers.forEach(node=>node.remove())
    animations.forEach(anim=>anim.cancel())
  }
  return clear
}
