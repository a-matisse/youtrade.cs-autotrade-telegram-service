import type {Amounts,Candidate} from './common'
import {dayWord,unit} from './daily'
import {SteamMark} from './Opening'
import icons from '../../../shared/site/icons.svg?no-inline'
import {useMotion} from './motion'
import {useRef,useState} from 'react'
import type {Edition} from './access'
import {ramp,smooth} from './sequence'
import {Render} from './Parts'
import {candidateSkin,skins,volumes} from './fixtures'
import {number,type Side} from './model'

function Total({side,value,seed,delay}:{side:Side;value:NonNullable<Amounts[Side]>;seed:number;delay:number}){
  const {units:count,usd}=value
  const priced=usd!==undefined
  // Some public sides disclose only volume. Animate that count on the same
  // wheels without suggesting a zero dollar value or inventing an amount.
  const total=usd??count
  const digits=String(total)
  const width=.61*digits.length+.18*Math.floor((digits.length-1)/3)+(priced ? .8 : 1.35)
  const duration=2700+(digits.length-1)*45
  const line=useRef<HTMLDivElement>(null)
  const units=useRef<HTMLSpanElement>(null)
  const wheels=useRef<(HTMLElement|null)[]>([])
  const label=(n:number)=>number(n)+' '+unit(n,'предмет','предмета','предметов')
  const verb=side==='buy'?'Купили':'Продали'
  useMotion(delay+duration,ms=>{
    const t=ms-delay
    const progress=1-(1-ramp(t,0,2700))**3
    const n=seed+Math.floor((count-seed)*progress)
    if(units.current)units.current.textContent=label(n)
    if(!line.current)return
    line.current.style.opacity=String(smooth(ramp(t,seed?-210:-240,seed?200:340)))
    // Limit the number of turns on the faster wheels. Each lands on the exact rounded digit.
    wheels.current.forEach((el,i)=>{
      if(!el)return
      const scale=10**(digits.length-i-1)
      const initial=priced?0:Math.floor(seed/scale)
      const target=Math.floor(total/scale)
      const distance=target-initial
      const steps=distance<20?distance:10+distance%10
      const phase=initial%10+steps*(1-(1-ramp(t,80,2620+i*45))**2)
      const digit=Math.floor(phase)%10
      const turn=smooth(ramp(phase%1,.25,.75))
      const front=el.children[0] as HTMLElement
      const next=el.children[1] as HTMLElement
      if(front.textContent!==String(digit)||!next.textContent){
        front.textContent=String(digit)
        next.textContent=String((digit+1)%10)
      }
      front.style.transform='rotateX('+(-90*turn)+'deg)'
      next.style.transform='rotateX('+(90*(1-turn))+'deg)'
      el.style.opacity=target>0&&!initial&&phase<1?String(turn):'1'
      const sweep=seed?Math.sin(Math.PI*ramp(t,i*56,315)):0
      const pulse=scale===1000000?Math.sin(Math.PI*turn):0
      if(seed||scale===1000000)el.style.textShadow='0 0 '+(.32*Math.max(sweep,pulse))+'em currentColor'
    })
  })
  return <div ref={line} data-side={side} className="rw-total" role="group"
    style={{'--rw-wheel-size':54/width+'cqw','--rw-wheel-mobile':86/width+'cqw'} as React.CSSProperties}
    aria-label={verb+' '+label(count)+(priced?' на $'+number(total):'')}>
    <span aria-hidden="true">{verb}{priced&&<> <span ref={units}>{label(count)}</span> на</>}</span>
    <strong aria-hidden="true" className="rw-amount" data-value={total} data-kind={priced?'usd':'units'}>{priced&&'$'}{
      Array.from(digits,(d,i)=><span key={i} ref={el=>{wheels.current[i]=el}} data-gap={i>0&&(digits.length-i)%3===0}>
        <b>{d}</b><b/>
      </span>)
    }{!priced&&<small>шт.</small>}</strong>
  </div>
}

export function Volume({data,previous,reduced}:{data:Edition;previous?:string;reduced:boolean}){
  const {sides,prices,winner,comparable,verified}=data.community
  const lead=verified&&winner&&sides.includes('buy')?winner:undefined
  const own=data.personal&&data.standard&&comparable?sides.find(side=>data.trading[side].complete&&data.trading[side].total>0):undefined
  const amounts:Amounts={}
  const art:Record<Side,string[]>={buy:[...new Set([lead?.id??'line','asi','kill','graphite'])].slice(0,3),sell:['blood','talon','red']}
  for(const side of sides){
    const [units,amount]=volumes.public[side]
    amounts[side]={units,usd:prices[side]?Math.round(amount):undefined}
  }
  return <Scale {...{amounts,lead,art,comparable,own,previous,reduced}} mine={own?data.trading[own].total:0}/>
}

export function Scale({amounts,lead,art,comparable,own,previous,reduced,mine=0}:{
  amounts:Amounts;lead?:{id:string;count:number};art:Record<Side,(string|Candidate)[]>;comparable:boolean
  own?:Side;previous?:string;reduced:boolean;mine?:number
}){
  const sides:Side[]=(['buy','sell'] as const).filter(side=>amounts[side])
  const intro=!!lead&&previous==='G01'&&!reduced
  const seed=intro&&comparable?lead.count:0
  const root=useRef<HTMLDivElement>(null)
  const delay=intro?1750:260
  useMotion(delay+3200,ms=>{
    const el=root.current
    if(!el)return
    const t=ms-delay
    // Let the winning skin clear the title on its way to the left column.
    el.style.setProperty('--lead',String(smooth(ramp(ms,560,215))*(1-smooth(ramp(t,-630,420)))))
    el.style.setProperty('--title',String(smooth(ramp(t,-260,340))))
    el.style.setProperty('--personal',String(smooth(ramp(t,2630,440))))
  })
  return <div ref={root} className="rw-volume" data-intro={intro}>
    <h2>{intro&&<span aria-hidden="true">И это только один скин</span>}<span>Вот сколько мы сделали вместе</span></h2>
    {sides.map((side,i)=><Total key={side} side={side} value={amounts[side]!} seed={side==='buy'?seed:0} delay={delay+i*190}/>)}
    {own&&<p>{own==='buy'?'И '+number(mine)+' из этих покупок':'А '+number(mine)+' из этих продаж'} — {unit(mine,'ваша','ваши','ваши')}</p>}
    {sides.map(side=>{
      const buy=side==='buy'
      const items=art[side]
      return <aside key={side} aria-hidden="true" data-side={side}>{items.map((id,i)=>
        <figure key={typeof id==='string'?id:id.id} data-winner={intro&&buy&&i===0}>
          <Render skin={typeof id==='string'?skins[id]:candidateSkin(id)}/>
        </figure>)}</aside>
    })}
  </div>
}

type Support={accounts:number;avatarUrls?:string[];paid?:number;recoveries?:number;trade?:boolean}
function accounts(n:number){
  if(n===1)return 'одним аккаунтом'
  return (n===2?'двумя':n===8?'восемью':number(n))+unit(n,' аккаунтом',' аккаунтами',' аккаунтами')
}

// Local portrait studies for the synthetic reel only.
function Avatar({index:i}:{index:number}){
  const tone=['sale','berry','buy','brass','autumn','blue','emerald','wine'][i]
  const animal=i%3
  return <svg viewBox="0 0 100 100" aria-hidden="true">
    <rect width="100" height="100" fill={'var(--rw-'+tone+')'}/>
    <circle cx={i%2?30:69} cy="36" r="30" fill="var(--rw-gold)" opacity=".72"/>
    <path d="M0 75 20 43 50 80 79 42 100 66V100H0" fill="var(--rw-night)" opacity=".5"/>
    <g transform={'rotate('+(i*13%30-15)+' 50 60)'} fill={i%2?'var(--rw-ice)':'var(--rw-night)'}>
      {animal===0?<path d="M16 96 21 21 42 37H58L80 21 84 96Z"/>:animal===1?<><circle cx="25" cy="36" r="14"/><circle cx="75" cy="36" r="14"/><ellipse cx="50" cy="74" rx="37" ry="45"/></>:<path d="M18 100Q4 2 50 32Q103 8 82 100Z"/>}
      <g fill={i%2?'var(--rw-night)':'var(--rw-ice)'}>
        <circle cx="36" cy="57" r={animal===2?10:4}/><circle cx="64" cy="57" r={animal===2?10:4}/>
        <path d="M43 65H57L50 74Z" fill="var(--rw-copper)"/>
      </g>
    </g>
  </svg>
}

function AccountIcons({count,urls}:{count:number;urls?:string[]}){
  const shown=Math.min(count,48)
  return <>
    {Array.from({length:shown},(_,i)=><span key={i} className="rw-account-icon" aria-hidden="true">
      <svg className="site-avatar-placeholder"><use href={icons+'#profile'}/></svg>
      {urls?.[i]&&<img src={urls[i]} alt="" referrerPolicy="no-referrer" draggable={false}
        onError={event=>{event.currentTarget.hidden=true}}/>}
      <b>{i+1}</b>
    </span>)}
    {count>shown&&<b className="rw-account-rest" aria-hidden="true">+{number(count-shown)}</b>}
  </>
}

export function Service({short,portraits,service}:{short:boolean;portraits:boolean|'private';service:Support}){
  const {accounts:n,paid,recoveries,trade}=service
  const personal=portraits==='private'
  const rail=useRef<HTMLDivElement>(null)
  const scroll=useRef({ms:0,x:0})
  const drag=useRef<{x:number;left:number}>()
  const moved=useRef(false)
  const [chosen,choose]=useState<number>()
  const days=[paid,28,19,16,14,8,4,2]
  useMotion(12000,t=>{
    const node=rail.current
    if(!node||n===1||t>=14500)return
    // The player pauses its clock on hover. Continue from the user's scroll position.
    const state=scroll.current
    const max=node.scrollWidth-node.clientWidth
    if(Math.abs(node.scrollLeft-state.x)>1)state.x=node.scrollLeft
    state.x=Math.min(max,state.x+22*(Math.min(t,12000)-state.ms)/1000)
    state.ms=Math.min(t,12000)
    node.scrollLeft=state.x
  })
  return <section className="rw-support">
    <SteamMark/>
    <h2>{short?'А что происходило в Steam?':'Пока вы торговали…'}</h2>
    {trade?<p>В сделках {unit(n,'участвовал','участвовали','участвовали')} <b>{number(n)} {unit(n,'аккаунт','аккаунта','аккаунтов')} Steam</b></p>:
      <p>{personal?<>Поддержка сессии для <b>{number(n)} {unit(n,'аккаунта','аккаунтов','аккаунтов')} Steam</b></>:<>{short?'Мы':'мы'} присматривали за <b>{accounts(n)} Steam</b></>}</p>}
    {paid&&<><strong>{number(paid)} <span>{dayWord(paid)}{paid>1?' подряд':''}</span></strong>
      <p>{personal?'Самый долгий период подписки на поддержку сессии':'Столько '+(n>1?'у одного из них ':'')+'действовала поддержка сессии'}</p></>}
    {portraits&&<div className="rw-avatars" data-interactive ref={rail}
      role="group" aria-label="Аккаунты Steam" tabIndex={personal&&n>4?0:undefined}
      onKeyDown={e=>{
        if(!personal||e.currentTarget.scrollWidth<=e.currentTarget.clientWidth||!['ArrowLeft','ArrowRight'].includes(e.key))return
        e.preventDefault()
        e.currentTarget.scrollLeft+=(e.key==='ArrowLeft'?-1:1)*e.currentTarget.clientWidth*.8
      }}
      onWheel={e=>{
        if(e.ctrlKey||e.shiftKey||e.deltaX)return
        const step=e.deltaMode===1?16:e.deltaMode===2?e.currentTarget.clientWidth:1
        e.currentTarget.scrollLeft+=e.deltaY*step
      }}
      onPointerDown={e=>{
        moved.current=false
        if(e.pointerType==='mouse')drag.current={x:e.clientX,left:e.currentTarget.scrollLeft}
      }} onPointerMove={e=>{
        if(!drag.current||!e.buttons)return
        const dx=e.clientX-drag.current.x
        if(Math.abs(dx)>4)moved.current=true
        if(moved.current){
          e.currentTarget.setPointerCapture(e.pointerId)
          e.currentTarget.scrollLeft=drag.current.left-dx
        }
      }} onPointerUp={()=>{drag.current=undefined}} onPointerCancel={()=>{drag.current=undefined}}>
      {personal?<AccountIcons count={n} urls={service.avatarUrls}/>:Array.from({length:n},(_,i)=>n===1?<span key={i}><Avatar index={i}/></span>:
        <button className="site-control site-control--quiet" type="button" key={i} aria-pressed={chosen===i}
          aria-label={'Аккаунт '+(i+1)} onClick={e=>{if(!e.detail||!moved.current)choose(chosen===i?undefined:i)}}><Avatar index={i}/></button>)}
    </div>}
    {!personal&&<p aria-live="polite">{chosen!==undefined?'Аккаунт '+(chosen+1)+' · '+days[chosen]+' '+dayWord(days[chosen]!)+' с поддержкой сессии':
      recoveries?'За год Y.CS восстановил соединение '+number(recoveries)+' '+unit(recoveries,'раз','раза','раз'):null}</p>}
  </section>
}
