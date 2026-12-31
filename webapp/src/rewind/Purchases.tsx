import {silhouette,type Shape} from './outline'
import type {Skin} from './model'
import {useRef,useMemo,useEffect,useState,useId,useLayoutEffect} from 'react'
import {useMotion} from './motion'
import {Counter,Button,Render,Success} from './Parts'
import {date,unit} from './daily'
import {money,number} from './model'
import {featured,skins} from './fixtures'
import {bargainTiming,purchaseStage,ramp,smooth,soften,type Negotiation} from './sequence'
import {nightShare} from './purchase'
import type {Edition} from './access'
import type {Playback} from './Player'

function Prize({skin,sale,recognition}:{skin:Skin;sale:boolean;recognition:boolean}){
  const [shape,set]=useState<Shape>()
  const [fallback,fail]=useState(false)
  const root=useRef<SVGSVGElement>(null)
  const bitmap=useRef<HTMLDivElement>(null)
  const id=useId().replaceAll(':','')
  // The catalog keeps an HTTPS URL only when the CDN permits display but not pixel reads.
  const displayOnly=skin.illustration||skin.url.startsWith('https:')
  useEffect(()=>{
    if(displayOnly)return
    let alive=true
    silhouette(skin).then(s=>{if(alive)set(s)},()=>{if(alive)fail(true)})
    return ()=>{alive=false}
  },[displayOnly,skin])
  useMotion(purchaseStage.reveal+640,ms=>{
    const stroke=smooth(ramp(ms,505,1245)),open=ramp(ms,purchaseStage.reveal,480)
    const texture=soften(ramp(ms,purchaseStage.reveal,345))
    const scale=.96+.07*texture-.03*smooth(ramp(ms,purchaseStage.reveal+235,405))
    const tint=recognition?'color-mix(in srgb,var(--rw-platinum) '+ramp(ms,950,680)*100+'%,var(--rw-gold))':undefined
    if(bitmap.current){
      const style=bitmap.current.style
      style.setProperty('--texture',String(texture))
      style.setProperty('--rim',stroke*(1-texture)*100+'%')
      style.transform='scale('+scale+')'
      if(tint)style.color=tint
      return
    }
    const node=root.current
    if(!node||!shape)return
    const outline=node.querySelector<SVGGElement>('.rw-outline')!
    if(stroke<1||!outline.hasAttribute('data-closed')){
      shape.curves.forEach((curve,i)=>outline.children[i].setAttribute('d',curve.prefix(stroke)))
      outline.toggleAttribute('data-closed',stroke===1)
    }
    outline.style.opacity=String(stroke>0?1-texture:0)
    if(tint)outline.style.color=tint
    node.querySelector<SVGPathElement>('.rw-shadow-shape')!.style.opacity=String(1-texture)
    node.querySelector<SVGImageElement>('.rw-colour')!.style.opacity=String(texture)
    const shine=node.querySelector('rect')!
    shine.style.opacity=String(.48*Math.sin(Math.PI*open))
    shine.setAttribute('x',String(shape.left+shape.width*((sale?1-open:open)*1.5-.5)))
    node.style.transform='scale('+scale+')'
  })
  if(displayOnly||fallback)return <div className="rw-prize-bitmap" ref={bitmap}><Render skin={skin}/></div>
  if(!shape)return null
  const {paths,w,h,left,top,width,height,angle}=shape
  const rotate='rotate('+angle*180/Math.PI+')'
  return <svg ref={root} role="img" aria-label={skin.name} data-item={skin.id}
    viewBox={[left-4,top-4,width+8,height+8].join(' ')}>
    <defs>
      <mask id={id} style={{maskType:'alpha'}}><image href={skin.url} width={w} height={h} transform={rotate}/></mask>
      <linearGradient id={id+'light'}>
        {[0,.5,1].map(t=><stop key={t} offset={t} stopColor="var(--rw-ice)" stopOpacity={t===.5?1:0}/>)}
      </linearGradient>
    </defs>
    <path className="rw-shadow-shape" transform={rotate} d={paths.join('')} fillRule="evenodd" fill="var(--rw-night)"/>
    <image className="rw-colour" href={skin.url} width={w} height={h} transform={rotate}/>
    <g mask={'url(#'+id+')'}>
      <rect y={top} width={width*.5} height={height} fill={'url(#'+id+'light)'}/>
    </g>
    <g className="rw-outline" transform={rotate} stroke="currentColor" strokeLinejoin="round" strokeLinecap="round" fill="none">
      {paths.map((d,i)=><path key={i} d={d} strokeWidth={i?1:1.65}/>)}
    </g>
  </svg>
}

type AwardProps={award:NonNullable<Edition['award']>;long:boolean;time:Playback;preview:()=>void
  intro:string;recognition:boolean;seen:()=>void}
// Composite the diffuse wash and both beams into one opaque texture. Keep the
// item, foil and its vector contour independent at full device resolution.
function Beams({sale}:{sale:boolean}){
  const surface=useRef<HTMLCanvasElement>(null)
  const draw=useRef<(ms:number)=>void>()
  const last=useRef(0)
  useLayoutEffect(()=>{
    const canvas=surface.current!
    const ctx=canvas.getContext('2d',{alpha:false})!
    const light=document.createElement('canvas')
    const wash=document.createElement('canvas')
    function prepare(){
      const {clientWidth:w,clientHeight:h}=canvas
      if(!w||!h)return
      const ratio=Math.min(320/w,256/h)
      const width=Math.round(w*ratio),height=Math.round(h*ratio)
      if(draw.current&&width===canvas.width&&height===canvas.height)return
      wash.width=light.width=canvas.width=width
      wash.height=canvas.height=height
      light.height=Math.round(height*.85)
      const vars=getComputedStyle(canvas)
      const tone=vars.color
      const field=wash.getContext('2d')!
      field.scale(width,height)
      const glow=field.createRadialGradient(.5,.47,0,.5,.47,.5)
      glow.addColorStop(0,vars.getPropertyValue(sale?'--rw-blue':'--rw-emerald').trim())
      glow.addColorStop(1,'transparent')
      field.fillStyle=glow
      field.fillRect(0,0,1,1)
      const c=light.getContext('2d')!
      const cone=c.createConicGradient(Math.PI/2-Math.atan2(.48*w,.565*h*.85),width*.02,0)
      cone.addColorStop(0,tone)
      cone.addColorStop(1/24,'transparent')
      cone.addColorStop(23/24,'transparent')
      cone.addColorStop(1,tone)
      c.fillStyle=cone
      c.fillRect(0,0,width,light.height)
      const shade=c.createLinearGradient(0,0,0,light.height)
      shade.addColorStop(0,'transparent')
      shade.addColorStop(.33,tone)
      shade.addColorStop(1,'transparent')
      c.globalCompositeOperation='destination-in'
      c.fillStyle=shade
      c.fillRect(0,0,width,light.height)
      ctx.fillStyle=vars.getPropertyValue(sale?'--rw-night':'--rw-pine').trim()
      draw.current=t=>{
        ctx.resetTransform()
        ctx.globalAlpha=1
        ctx.fillRect(0,0,width,height)
        ctx.globalAlpha=.8*smooth(ramp(t,245,1320))*(1-.83*smooth(ramp(t,purchaseStage.reveal+150,1470)))
        ctx.drawImage(wash,0,0)
        const open=soften(ramp(t,purchaseStage.reveal,650))
        for(const side of [1,-1]){
          const sweep=smooth(ramp(t,side===1?275:400,1240))
          const skew=side*Math.tan(((sweep-1)*28+open*(sale?-21:4))*Math.PI/180)
          ctx.setTransform(side,0,skew,1,(side===1?0:width)-skew*light.height/2,-height*.05)
          ctx.drawImage(light,0,0)
        }
      }
      draw.current(last.current)
    }
    const observer=new ResizeObserver(prepare)
    observer.observe(canvas)
    prepare()
    return ()=>{observer.disconnect();draw.current=undefined}
  },[sale])
  useMotion(purchaseStage.reveal+1620,t=>{
    last.current=t
    draw.current?.(t)
  })
  return <canvas className="rw-beams" ref={surface}/>
}

function Fans(){
  return <div aria-hidden="true" className="rw-fans">{Array.from({length:72},(_,i)=>{
    const side=i%2?1:-1
    const rand=(n:number)=>(i*n+13)%73/73
    return <i key={i} style={{
      left:50+side*(14+rand(13)*17)+'%',
      '--drift':side*(6+rand(19)*27)+'cqw','--rise':-(5+rand(47)*20)+'cqh',
      '--turn':(side*(240+rand(31)*572))+'deg',
      animationDuration:1300+rand(23)*460+'ms',animationDelay:(i%2)*65+rand(43)*118+'ms',
    } as React.CSSProperties}/>
  })}</div>
}

export function Award({award,long,time,preview,intro,recognition,seen}:AwardProps){
  const sale=award.side==='sell'
  const root=useRef<HTMLElement>(null)
  const {ms,reduced}=time
  const stage=purchaseStage
  const share=useRef<HTMLDivElement>(null)
  const ready=ms>=stage.price+400
  const skin=useMemo(()=>featured(award,long),[award,long])
  const opening=recognition?ms<1400?'Узнаёте?':'Это ещё и ваша продажа года':
    sale?intro:award.range?'Самая дорогая покупка за это время…':stage.intro
  useEffect(()=>{if(ready)seen()},[ready,seen])
  useMotion(stage.reveal+1620,t=>{
    const el=root.current!
    const find=(s:string)=>el.querySelector<HTMLElement>(s)!
    const name=soften(ramp(t,stage.caption,370))
    const price=soften(ramp(t,stage.price,400))
    find('.rw-backdrop').style.opacity=String(ramp(t,0,680))
    find('h2 span').style.opacity=String(smooth(ramp(t,0,350))*(1-smooth(ramp(t,1970,225))))
    find('.rw-prize-name').style.transform='translateY('+(1-name)*9+'px)'
    find('h2 b').style.opacity=find('.rw-prize-name').style.opacity=String(name)
    el.querySelectorAll<HTMLElement>('.rw-amount,p,small').forEach(node=>node.style.opacity=String(price))
    share.current!.style.opacity=String(price)
    share.current!.inert=!ready
  })
  return <section ref={root} className="rw-award-show" data-moving={!reduced&&ms<3950} data-sale={sale} style={{color:sale?'var(--rw-ice)':'var(--rw-pearl)'}}>
    <div className="rw-backdrop" aria-hidden="true" style={{background:sale?'var(--rw-night)':stage.surface}}>
      <Beams sale={sale}/>
    </div>
    <h2>
      <span aria-hidden={ms>=stage.caption}>{opening}</span>
      <b aria-hidden={ms<stage.caption}>{award.title}</b>
    </h2>
    <div className="rw-showpiece" aria-hidden="true">
      <Prize key={skin.url} skin={skin} sale={sale} recognition={recognition}/>
      {!reduced&&ms>=stage.reveal&&ms<3950&&<Fans/>}
    </div>
    <strong className="rw-prize-name" aria-hidden={ms<stage.caption}>{skin.name}</strong>
    <strong className="rw-amount" aria-hidden={!ready}>{money(award.price)}</strong>
    <p aria-hidden={!ready}>{award.tied&&'Совместный рекорд · '}{award.dateLabel??date(award.day)+' 2026 года'}</p>
    {award.range&&<small aria-hidden={!ready}>{award.range}</small>}
    <div ref={share} data-interactive={ready||undefined}><Button kind="solid" onClick={preview}>Поделиться</Button></div>
  </section>
}

export function Dusk({children}:{children?:React.ReactNode}){
  const sky=useRef<HTMLDivElement>(null)
  useMotion(3350,ms=>{
    if(children){
      const mode=sky.current!.style
      mode.setProperty('--night',String(smooth(ramp(ms,1550,700))))
      mode.setProperty('--stars',String(smooth(ramp(ms,2000,1180))))
      return
    }
    const sunset=smooth(ramp(ms,120,1880)),night=smooth(ramp(ms,475,2060))
    const rise=soften(ramp(ms,1760,1470))
    const [dark,sun,stars,moon]=Array.from(sky.current!.children) as HTMLElement[]
    dark.style.opacity=String(night)
    stars.style.opacity=String(smooth(ramp(ms,1240,1850)))
    moon.style.opacity=String(smooth(ramp(ms,1770,990)))
    sun.style.opacity=String(1-smooth(ramp(ms,1320,680)))
    sun.style.transform='translate('+(-24*sunset)+'cqw,'+(58*sunset-12*Math.sin(Math.PI*sunset))+'cqh)'
    moon.style.transform='translate('+(rise-1)*7+'cqw,'+(1-rise)*40+'cqh)'
  })
  return (
    <div ref={sky} className={children?'rw-backdrop rw-dusk rw-village':'rw-backdrop rw-dusk'} aria-hidden="true">
      <div className="rw-midnight"/>
      {!children&&<i className="rw-sun" style={{top:'28%'}}/>}
      <div className="rw-stars">
        {Array.from({length:74},(_,i)=><i key={i} style={{left:(i*47%100)+'%',top:(i*i*13%74)+'%',opacity:.25+i%6*.12}}/>)}
      </div>
      {!children&&<i className="rw-moon"/>}
      <svg viewBox="0 0 900 200" preserveAspectRatio="none">
        <path fill="var(--rw-blue)" opacity=".46" d="M0 64 80 82 172 40 201 54 261 18 383 74 452 50 511 80 641 25 728 64 789 25 900 50V200H0Z"/>
        <path fill="var(--rw-night)" d="M0 70 144 108 221 93 334 126 525 70 592 104 680 96 750 57 900 90V200H0Z"/>
        {Array.from({length:48},(_,i)=><path key={i} transform={'translate('+i*20+' '+(113-i*i%39)+') scale('+(1+i%4*.25)+')'}
          fill="var(--rw-night)" d="M0 -22 12 0H6L17 16H9L21 32H-21L-9 16H-17L-6 0H-12Z"/>)}
      </svg>
      {children}
    </div>
  )
}

export function Shift({data}:{data:Pick<NonNullable<Edition['shift']>,'night'|'complete'>&{auto?:number;allPurchases?:boolean};time:Playback}){
  const result=useRef<HTMLDivElement>(null)
  useMotion(3350,ms=>{
    result.current!.style.opacity=String(soften(ramp(ms,2500,850)))
  })
  const share=data.complete&&data.auto!==undefined&&nightShare(data.night,data.auto)
  return <>
    <Dusk/>
    <div className="rw-copy rw-shift">
      <small>Ночная смена</small>
      <h2>{data.allPurchases?'Пока город спал…':'У нас был немного другой режим сна'}</h2>
      <p>{data.allPurchases?'Вот сколько покупок вы совершили ночью.':'Пока вы отдыхали, мы продолжали искать выгодные предложения.'}</p>
    </div>
    <div className="rw-shift-result" ref={result}>
      <small>00:00–06:00 UTC</small>
      <strong className="rw-hero"><Counter items value={data.night} start={2500} duration={1050}/> <span>{unit(data.night,'покупка','покупки','покупок')}</span></strong>
      <p>С полуночи до шести утра.</p>
      {share&&<p><b>{share}</b></p>}
    </div>
  </>
}

function dialogue(d:NonNullable<Negotiation['example']>,counter:boolean){
  const seller='Продавец',buyer='Наблюдатель Y.CS'
  const lines=[{who:seller,at:180,text:<>За <b>{money(d.ask!/100)}</b> отдам.</>}]
  if(d.offer!==undefined){
    lines.push({who:buyer,at:1220,text:<>А за <b>{money(d.offer/100)}</b>?</>})
    lines.push({who:seller,at:2530,text:counter?<>Давайте за <b>{money(d.paid/100)}</b>.</>:<>Договорились!</>})
    if(counter)lines.push({who:buyer,at:3670,text:<>По рукам!</>})
  }else lines.push({who:buyer,at:1220,text:<>Выкупили за <b>{money(d.paid/100)}</b>.</>})
  return lines
}

type Line=ReturnType<typeof dialogue>[number]
export type Memory={path?:import('./projection').JourneyData;family?:import('./outcomes').FamilyData;last?:{line:Line;paid:number;ask:number;key:string;name:string}}
export function Message({line,paid,dots=false}:{line:Line;paid:boolean;dots?:boolean}){
  return <li data-buyer={line.who!=='Продавец'} data-paid={paid}>
    <small>{line.who}</small>
    {dots&&<i className="rw-typing" role="status" aria-label="Печатает">{[0,1,2].map(j=><i key={j}/>)}</i>}
    <span aria-hidden={dots} className={!dots&&line.at===2530?'rw-response':undefined}>{line.text}</span>
  </li>
}

export function Bargain({time,data,memory}:{time:Playback;data:Negotiation;memory?:Memory}){
  const {ms,reduced}=time
  const {counter,confirm,aggregate,fadeAt,moveAt,countAt,textAt,end}=bargainTiming(data)
  const {example:d,count,others}=data
  const sum=data.known===count?data.sum:undefined
  const done=ms>=end
  const final=!d||aggregate&&ms>=countAt
  const paid=!!d&&ms>=confirm
  const lines=useMemo(()=>d?dialogue(d,counter):[],[d,counter])
  useLayoutEffect(()=>{if(memory)memory.last=undefined},[memory])
  // Only remember a painted, confirmed message from this viewing, before the aggregate.
  useEffect(()=>{
    if(!memory||!paid||final||!d?.render||!d.ask||document.hidden)return
    const item=root.current?.querySelector<HTMLElement>('li[data-paid=true]')
    if(!item||!item.getClientRects().length||!item.parentElement||Number(getComputedStyle(item.parentElement).opacity)<.5)return
    const line=lines.at(-1)!
    const id=requestAnimationFrame(()=>{
      if(!document.hidden&&item.isConnected&&item.checkVisibility({opacityProperty:true,visibilityProperty:true}))
        memory.last={line,paid:d.paid,ask:d.ask!,key:d.render!,name:d.name??skins[d.render!].name}
    })
    return ()=>cancelAnimationFrame(id)
  },[memory,d,paid,final,lines])
  const duration=d?1650:900
  const positive=sum!==undefined&&sum>0
  const root=useRef<HTMLElement>(null)
  useMotion(end,t=>{
    const find=(s:string)=>root.current!.querySelector<HTMLElement>(s)
    const move=aggregate?ramp(t,moveAt,countAt-moveAt):0
    const change=move*move*(3-2*move)
    const progress=ramp(t,countAt,duration)
    const list=find('ol'),item=find('figure'),more=find('.rw-more'),amount=find('.rw-difference')!
    if(list&&item){
      if(aggregate){
        find('.rw-talk>p')!.style.opacity=String(1-smooth(ramp(t,fadeAt,moveAt-fadeAt)))
        find('h2')!.style.opacity=String(smooth(ramp(Math.abs(t-countAt),0,320)))
      }
      list.style.opacity=String(1-change)
      list.style.transform='translateY('+-change*9+'%)'
      item.style.opacity=String(1-change*.38)
      item.style.transform='scale('+(1-change*.24)+')'
    }
    if(more)more.style.opacity=String(progress)
    const green=positive?1-.5*(d?change:1)*(1-progress):d?1-change:0
    amount.style.color='color-mix(in srgb,var(--rw-success) '+green*100+'%,var(--rw-ice))'
    const result=find('.rw-caption')!
    amount.style.transform=result.style.transform='translateY('+-change*8+'cqh)'
    result.style.opacity=String(!aggregate||t>=countAt?ramp(t,textAt,450):ramp(t,confirm+900,350)*(1-change))
    root.current!.querySelectorAll<HTMLElement>('.rw-typing i').forEach((node,i)=>{
      node.style.opacity=String(.55+.45*Math.sin(t/94-i*1.6))
    })
  })
  const title=sum===undefined?'Покупки через Bargain':positive?'Вот сколько удалось сторговать':'Разница в цене'
  return <section ref={root} className="rw-negotiation" data-finished={done} data-total={final}>
    <div className="rw-copy">
      <small>Y.CS Bargain</small>
      <h2>{final?title:'Мы тут немного поторговались'}</h2>
      {d&&<figure>
        <Render skin={d.skin??(d.name?{...skins[d.render!],name:d.name}:skins[d.render!])}/>
        <figcaption>{d.name??skins[d.render!].name}</figcaption>
      </figure>}
      {!d&&sum!==undefined&&<p>{count===1?'Исходная цена минус сумма выкупа.':'Сравнили исходные цены и суммы выкупа.'}</p>}
    </div>
    <div className="rw-talk">
      {d&&<ol aria-hidden={final} aria-live="polite" style={{'--rows':counter?4:d.offer===undefined?2:3} as React.CSSProperties}>
        {!final&&lines.map((line,i)=>{
            const dots=i===2&&ms>=line.at-660&&ms<line.at
            if(ms<line.at&&!dots)return null
            return <Message key={i} line={line} dots={dots} paid={paid&&i===lines.length-1}/>
          })}
        </ol>}
      {(aggregate||!d)&&others.length>0&&<div className="rw-more" aria-hidden={!final}>{others.map(id=><Render key={id} skin={skins[id]}/>)}</div>}
      {d&&<p style={{visibility:paid&&!final?'visible':'hidden'}}>Куплено за <b>{money(d.paid/100)}</b> <s>{money(d.ask!/100)}</s></p>}
      <div className="rw-difference" style={{visibility:paid||final?'visible':'hidden'}}>
        {sum===undefined?<strong className="rw-amount"><Counter items value={count} start={countAt} duration={duration}/> {unit(count,'покупка','покупки','покупок')}</strong>:
          <Counter value={(aggregate||!d?sum:d.delta)/100} from={(d?.delta??0)/100} start={countAt} duration={duration} fixed={final&&sum%100!==0}/>}
        {paid&&ms<confirm+1100&&!reduced&&<Success/>}
      </div>
      <p className="rw-caption">
        {!final&&aggregate?'И это только одна покупка.':sum===undefined?'Через Bargain':count===1?
          (positive?'Удалось сторговать':'За одну покупку через Bargain'):
          !positive&&d?'Общая разница по всем покупкам':'За '+number(count)+' '+unit(count,'покупку','покупки','покупок')+' через Bargain.'}
      </p>
    </div>
  </section>
}
