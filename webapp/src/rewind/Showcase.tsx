import {useLayoutEffect,useMemo,useRef} from 'react'
import {runEnd,runStart,peakMotion} from './peak'
import {number,type Skin} from './model'
import {unit} from './daily'
import {durationLabel,hourLabel,type PeakHour,type Holding} from './common'
import {drawWatches,metal} from './dial'
import {illustrations,skins} from './fixtures'
import {Render} from './Parts'
import {useMotion,useTimeline} from './motion'
import {ramp,smooth} from './sequence'
import './showcase.css'

function Cabinet({peak,transfer=false,delay=0}:{peak?:ReturnType<typeof peakMotion>;transfer?:boolean;delay?:number}){
  const surface=useRef<HTMLCanvasElement>(null)
  const paint=useRef<ReturnType<typeof metal>>()
  const timeline=useTimeline()
  function draw(t:number,resize=false){
    const canvas=surface.current!
    const ms=t-delay
    const parent=canvas.parentElement!
    const palette=paint.current??=metal(getComputedStyle(canvas))
    const css=parent.style
    const rise=smooth(ramp(ms,910,2140))
    css.setProperty('--ray',String(peak?1:rise))
    css.setProperty('--cast',String(peak?0:smooth(ramp(ms,delay?-350:0,450))*(1-smooth(ramp(ms,1540,970)))))
    css.setProperty('--shade',String(peak&&!transfer?0:peak?1-smooth(ramp(ms,0,840)):1))
    if(!peak&&ms<1560)return
    if(resize||peak||ms<=6140||!canvas.dataset.set){
      drawWatches(canvas,peak&&!transfer?Math.max(1150,ms):ms,palette,peak?.(ms))
      if(ms>6140)canvas.dataset.set='true'
    }
    if(peak)return
    const labels=parent.querySelectorAll<HTMLElement>('.rw-example-days')
    const progress=smooth(ramp(ms,4360,1760))
    const join=smooth(ramp(ms,6480,820))
    for(const label of labels){
      const text=Math.round(14*progress)+' дн.'
      if(label.textContent!==text)label.textContent=text
    }
    css.setProperty('--days',String(smooth(ramp(ms,4300,360))*(1-smooth(ramp(ms,6980,350)))))
    css.setProperty('--join',String(join))
  }
  useMotion(peak?runEnd+1250:delay+8100,draw)
  useLayoutEffect(()=>{
    const observer=new ResizeObserver(()=>draw(timeline.ms,true))
    observer.observe(surface.current!)
    return ()=>observer.disconnect()
  })
  // Keep the watches above the plinths but behind the stationary items.
  function ledges(items:boolean){
    if(peak&&!transfer)return null
    return <div className="rw-displays">
      {illustrations.map((id,i)=><div key={id} className="rw-ledge" data-rank={i}>
        {items?<Render skin={skins[id]}/>:<>
          <div className="rw-plinth"/>
          <div className="rw-shadow" style={{maskImage:'url("'+skins[id].url+'")'}}/>
        </>}
      </div>)}
    </div>
  }
  return <div className="rw-display" aria-hidden="true">
    {ledges(false)}
    <canvas ref={surface}/>
    {ledges(true)}
    {!peak&&illustrations.map((id,i)=><b className="rw-example-days" key={id} data-rank={i}/>)}
  </div>
}

export function InventorySum({data,delay}:{data:Holding;delay:number}){
  const root=useRef<HTMLDivElement>(null)
  const total=durationLabel(data.totalNs)
  useMotion(delay+12300,t=>{
    const ms=t-delay
    const el=root.current!
    const visible=(from:number,to=Infinity)=>smooth(ramp(ms,from,390))*(1-smooth(ramp(ms,to,320)))
    const phases=[delay?visible(-1300,-480):0,visible(-70,2690),visible(2980,3850),visible(4150,5680),
      visible(6070,8630),visible(7360,8630),visible(8930,10950),visible(11270)]
    Array.from(el.children).forEach((node,i)=>{
      const fraction=phases[i]
      const item=node as HTMLElement
      item.style.opacity=String(fraction)
      item.style.visibility=fraction?'visible':'hidden'
      item.style.transform=i===7?'none':'translateY('+(1-fraction)*9+'px)'
    })
  })
  return <>
    <Cabinet delay={delay}/>
    <div className="rw-duration-copy" ref={root}>
      <p>А теперь давайте сложим время</p>
      <h2>У каждого скина<br/>своё <em>время.</em></h2>
      <p>Представьте</p>
      <p><small>Пример</small>Три скина лежат в инвентаре две недели</p>
      <p className="rw-example-caption">По календарю — 14 дней</p>
      <p className="rw-example-total">На троих — <em>42 дня</em></p>
      <p>А теперь представьте, сколько времени прошло у всех наших скинов</p>
      <strong style={{fontSize:total.length>12?'min(8cqw,12cqh)':undefined}}>{total}<small>За весь период · {number(data.linked)} {unit(data.linked,'сделка','сделки','сделок')}</small></strong>
    </div>
  </>
}

export function Peak({data,until,transfer,items}:{data:PeakHour;until:number;transfer:boolean;items:Skin[]}){
  const root=useRef<HTMLDivElement>(null)
  const date=useRef<HTMLTimeElement>(null)
  const counter=useRef<HTMLElement>(null)
  const motion=useMemo(()=>peakMotion(data,until),[data,until])
  const interval=hourLabel(data.start)
  const count=number(data.units)
  useMotion(runEnd+1250,t=>{
    const el=root.current!
    const {stamp,fraction,settle,total,pulse}=motion(t)
    const css=el.style
    const show=(key:string,v:number)=>{
      css.setProperty('--'+key,String(v))
      if(key!=='beat'&&key!=='closing'&&key!=='face')el.querySelector<HTMLElement>('[data-part="'+key+'"]')!.style.visibility=v?'visible':'hidden'
    }
    show('intro',smooth(ramp(t,320,410))*(1-smooth(ramp(t,2570,420))))
    show('date',smooth(ramp(t,620,320))*smooth(ramp(Math.abs(t-3000),0,165))*(1-smooth(ramp(t,runEnd+50,270))))
    show('face',transfer?1:smooth(ramp(t,0,430)))
    show('count',total===undefined?0:smooth(ramp(t,runStart,240))*(1-smooth(ramp(t,runEnd+70,330))))
    show('beat',pulse)
    show('result',smooth(ramp(t,runEnd+530,550)))
    show('closing',smooth(ramp(t,runEnd+820,420)))
    const stampText=new Date(stamp).toISOString().slice(0,10).split('-').reverse().join('.')
    const label=t<3000?stampText:interval
    if(date.current!.textContent!==label)date.current!.textContent=label
    if(total!==undefined&&counter.current!.textContent!==String(total))counter.current!.textContent=String(total)
    const orbit=el.querySelectorAll<HTMLElement>('.rw-orbit-item')
    orbit.forEach((node,i)=>{
      const home=orbit.length===4?[5,7,3,1][i]/8:orbit.length===3?[4,7,1][i]/8:i/orbit.length+.125
      const angle=(home+(fraction-1)*.29)*Math.PI*2
      const side=orbit.length===4?(i%2?1:-1):Math.sign(Math.cos(home*Math.PI*2))
      const row=orbit.length===4?(i<2?0:1):Number(Math.sin(home*Math.PI*2)>0)
      const x=(1-settle)*Math.cos(angle)+settle*side*(row?.93:1)
      const y=(1-settle)*Math.sin(angle)+settle*(orbit.length===3&&!i?-.74:row?-.43:-1.05)
      // Perspective keeps the lower arc clear of the UTC caption.
      const depth=1-(1-settle)*.44*Math.pow(Math.abs(Math.sin(angle)),4)
      node.style.transform='translate(-50%,-50%) translate(calc('+x+' * var(--orbit-x)),calc('+y+' * var(--orbit-y))) rotate('+(side*10+18*Math.sin(angle)*(1-settle))+'deg) scale('+depth+')'
      node.style.opacity=String(smooth(ramp(t,2970+i*105,540)))
    })
  })
  return <div className="rw-hourly" ref={root} data-transfer={transfer} data-wide={interval.length>30}>
    <Cabinet peak={motion} transfer={transfer}/>
    <h2 data-part="intro">А теперь — всего <em>один час</em></h2>
    <div className="rw-hourly-items" aria-hidden="true">
      {items.map(s=><div key={s.id} className="rw-orbit-item"><Render skin={s}/></div>)}
    </div>
    <b data-part="count" style={{fontSize:count.length>2?`min(${24/count.length}cqw,${23/count.length}cqh)`:undefined}} className="rw-hourly-count" aria-hidden="true" ref={counter}/>
    <time data-part="date" ref={date} aria-hidden="true"/>
    <div data-part="result" className="rw-hourly-final">
      <time dateTime={new Date(data.start).toISOString()}>{interval}</time>
      <strong style={{fontSize:count.length>3?'min('+84/(count.length*.59+4.2)+'cqw,12cqh)':undefined}}>{count} {unit(data.units,'продажа','продажи','продаж')}</strong>
      <p>{data.observedOnly?'Среди зафиксированных продаж':'Вот это был час.'}</p>
    </div>
  </div>
}
