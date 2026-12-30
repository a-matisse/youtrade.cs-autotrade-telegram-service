import type {Timeline} from './motion'
import {ramp,smooth} from './sequence.ts'

const length=1440
export function captureFace(stage:HTMLElement){
  const face=stage.querySelector<HTMLCanvasElement>('.rw-hourly canvas')
  if(!face||!face.dataset.radius)return
  const items=Array.from(stage.querySelectorAll<HTMLElement>('.rw-orbit-item')).flatMap(item=>{
    const skin=item.querySelector<HTMLElement>('.rw-render')
    if(!skin||Number(getComputedStyle(item).opacity)<.95)return []
    const matrix=new DOMMatrix(getComputedStyle(item).transform)
    const angle=Math.atan2(matrix.b,matrix.a)*180/Math.PI
    const scale=Math.hypot(matrix.a,matrix.b)
    return [{bitmap:(skin.querySelector('img')?.offsetWidth??0)*scale,box:item.getBoundingClientRect(),w:item.offsetWidth*scale,h:item.offsetHeight*scale,angle,id:skin.dataset.item,node:skin.cloneNode(true) as HTMLElement}]
  })
  const labels=Array.from(stage.querySelectorAll<HTMLElement>('.rw-hourly [data-part],.rw-hourly-count')).flatMap(el=>{
    const css=getComputedStyle(el)
    if(css.visibility==='hidden'||!Number(css.opacity))return []
    const box=el.getBoundingClientRect(),node=el.cloneNode(true) as HTMLElement
    const original=[el,...el.querySelectorAll('*')]
    ;[node,...node.querySelectorAll<HTMLElement>('*')].forEach((part,i)=>{
      const style=getComputedStyle(original[i])
      for(const key of ['font','letter-spacing','text-align','color','line-height','display','background','border-radius','align-items','justify-content','gap'])
        part.style.setProperty(key,style.getPropertyValue(key))
    })
    return [{box,node,opacity:Number(css.opacity)}]
  })
  return {face,box:face.getBoundingClientRect(),items,labels}
}

type Face=NonNullable<ReturnType<typeof captureFace>>

export function assignments(sources:(string|undefined)[],slots:(string|undefined)[]){
  const free=new Set(slots.keys())
  const matched=sources.map(id=>{
    const index=slots.findIndex((value,i)=>id&&value===id&&free.has(i))
    free.delete(index)
    return index
  })
  const rest=[...free]
  return matched.map(slot=>slot<0?rest.shift():slot)
}

// The detached face is the last actual frame, even when Next interrupts the sweep.
export function unfold(stage:HTMLElement,{face,box,items,labels}:Face,time:Timeline){
  const bag=stage.querySelector<HTMLElement>('.rw-bag')
  const grid=bag?.querySelector<HTMLElement>('.rw-grid')
  if(!bag||!grid||!grid.querySelector('.rw-slot'))return
  const rect=stage.getBoundingClientRect()
  const target=grid.getBoundingClientRect()
  const layer=document.createElement('div')
  layer.inert=true
  layer.ariaHidden='true'
  Object.assign(layer.style,{position:'absolute',inset:'0',pointerEvents:'none',overflow:'clip',zIndex:'2'})
  const canvas=document.createElement('canvas')
  const scale=Math.min(window.devicePixelRatio,2)
  canvas.width=rect.width*scale
  canvas.height=rect.height*scale
  Object.assign(canvas.style,{width:'100%',height:'100%'})
  layer.append(canvas)
  const ctx=canvas.getContext('2d')!
  ctx.scale(scale,scale)
  ctx.strokeStyle=getComputedStyle(stage).getPropertyValue('--rw-sale')
  const x=box.left-rect.left,y=box.top-rect.top
  const cx=x+box.width/2,cy=y+Number(face.dataset.center),radius=Number(face.dataset.radius)
  const left=target.left-rect.left,top=target.top-rect.top
  const destinations=Array.from(grid.querySelectorAll<HTMLElement>('.rw-slot .rw-render'))
  for(const {node,box:b} of labels){
    Object.assign(node.style,{position:'absolute',inset:'auto',left:b.left-rect.left+'px',top:b.top-rect.top+'px',margin:'0',width:b.width+'px',height:b.height+'px'})
    layer.append(node)
  }
  const slots=assignments(items.map(item=>item.id),destinations.map(el=>el.dataset.item))
  const flights=items.map(({id,node,box:from,angle,w,h,bitmap},i)=>{
    const slot=slots[i]
    const dest=slot===undefined?undefined:destinations[slot]
    const match=dest&&dest.dataset.item===id
    const last=slot===destinations.length-1
    const slotNode=dest?.closest<HTMLElement>('.rw-slot')
    const end=slotNode?.getBoundingClientRect()??from
    const destinationWidth=dest?.querySelector('img')?.offsetWidth
    const ratio=match&&bitmap&&destinationWidth?destinationWidth*(Number(getComputedStyle(dest).scale)||1)/bitmap:Math.min(end.width/w,end.height/h)
    const finalAngle=Number(slotNode?.dataset.angle??0)
    if(match)dest.style.visibility='hidden'
    Object.assign(node.style,{position:'absolute',left:'0',top:'0',width:w+'px',height:h+'px',transformOrigin:'center',margin:'0'})
    layer.append(node)
    return (ms:number)=>{
      const p=smooth(ramp(ms,70+i*30,695))
      const mid=(a:number,b:number)=>a+(b-a)*p
      const cx=mid(from.left+from.width/2,end.left+end.width/2)
      const cy=mid(from.top+from.height/2,end.top+end.height/2)
      const turn=last?smooth(ramp(ms,860,570)):1
      const rotation=mid(angle,finalAngle+(turn-1)*90)
      const zoom=mid(1,ratio*(.65+.35*turn))
      node.style.transform='translate('+(cx-rect.left-w/2)+'px,'+(cy-rect.top-h/2)+'px) rotate('+rotation+'deg) scale('+zoom+')'
      // Keep one visible bitmap throughout the frame and slot crossfade.
      if(match){
        dest.style.visibility=ms<1090?'hidden':''
        node.style.visibility=ms<1090?'':'hidden'
      }else node.style.opacity=String(1-smooth(ramp(ms,dest?680:100,185)))
    }
  })
  bag.inert=true
  stage.append(layer)
  const restore=()=>{
    layer.remove()
    destinations.forEach(el=>el.style.removeProperty('visibility'))
    bag.inert=false
    bag.style.removeProperty('opacity')
  }
  const stop=time.subscribe(ms=>{
    if(ms>=length){restore();return}
    const p=smooth(ramp(ms,40,750))
    const fade=smooth(ramp(ms,865,225))
    bag.style.opacity=String(fade)
    ctx.clearRect(0,0,rect.width,rect.height)
    ctx.globalAlpha=1-smooth(ramp(ms,0,440))
    ctx.drawImage(face,x,y,box.width,box.height)
    ctx.globalAlpha=(1-fade)*.88
    ctx.lineWidth=1.7-p*.7
    ctx.beginPath()
    // Each quarter of the dial fans into half of each horizontal or vertical line.
    for(let i=0;i<60;i++){
      const a=i*Math.PI/30
      const dx=Math.sin(a),dy=-Math.cos(a)
      const vertical=Math.abs(dy)>Math.abs(dx)
      const across=vertical?dx:dy
      const line=Math.round(3+3*across*Math.SQRT2)
      const tx=vertical?left+line*target.width/6:left+(dx>0?target.width:0)
      const ty=vertical?top+(dy>0?target.height:0):top+line*target.height/6
      ctx.moveTo((cx+radius*.91*dx)*(1-p)+tx*p,(cy+radius*.91*dy)*(1-p)+ty*p)
      ctx.lineTo((cx+radius*.81*dx)*(1-p)+(vertical?tx:left+target.width/2)*p,
        (cy+radius*.81*dy)*(1-p)+(vertical?top+target.height/2:ty)*p)
    }
    ctx.stroke()
    labels.forEach(({node,opacity})=>node.style.opacity=String(opacity*(1-smooth(ramp(ms,0,300)))))
    flights.forEach(draw=>draw(ms))
  },length)
  return ()=>{stop();restore()}
}
