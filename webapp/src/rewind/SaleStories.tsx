import {useRef} from 'react'
import type {Playback} from './Player'
import {Render} from './Parts'
import {dayWord,unit} from './daily'
import {skins} from './fixtures'
import {number,type Skin} from './model'
import {useMotion} from './motion'
import {ramp,smooth,soften} from './sequence'
import {season,type Pace,type presentHolding} from './saleTime'
import './sales.css'

type Held=NonNullable<ReturnType<typeof presentHolding>>
function duration(seconds:number,median:boolean){
  if(seconds<1)return 'меньше секунды'
  const parts:[number,string,string,string][]=[[86400,'день','дня','дней'],[3600,'час','часа','часов'],[60,'минута','минуты','минут'],[1,'секунда','секунды','секунд']]
  const step=seconds>=86400?3600:seconds>=3600?60:1
  let rest=(median?Math.ceil(seconds/step):Math.floor(seconds/step))*step
  return parts.flatMap(([k,...words])=>{
    const n=Math.floor(rest/k)
    rest%=k
    return n?[number(n)+' '+unit(n,...words)]:[]
  }).join(' ')
}

type SpeedProps={pace:Partial<Pace>;time:Playback;usual:boolean}&(
  {projected:Skin|null;long?:never}|{long:boolean;projected?:never}
)
export function Speed({pace,time,usual,long,projected}:SpeedProps){
  const root=useRef<HTMLElement>(null)
  const hand=useRef<SVGGElement>(null)
  const face=useRef<SVGSVGElement>(null)
  const follow=usual&&time.previous==='L08c'
  const amount=usual?pace.median!:pace.fastest!
  const text=duration(amount,usual)
  const first=pace.included===1
  const title=usual?follow?'А сколько обычно?':'Как быстро продавались ваши скины?':amount<60?'Только выставили — уже продано!':'Покупатель нашёлся за…'
  const note=usual?'Половина ваших скинов продалась за это время или быстрее.':
    first?'От первого выставления до продажи':amount<60?'':amount<3600?'Кажется, кто-то ждал именно этот скин':
      amount<86400?'Даже суток не прошло!':pace.tied?'Одна из самых быстрых продаж года':'Ваша самая быстрая продажа этого года'
  const skin=long===undefined?projected:long?{...skins.asi,name:'StatTrak™ AWP ∣ Asiimov (После полевых испытаний)'}:skins.asi
  const ready=time.ms>=(usual?1540:1300)
  const last=useRef({angle:0,usual,source:0})
  useMotion(2060,t=>{
    const dial=face.current!,el=root.current!,prev=last.current
    if(prev.usual!==usual){prev.source=(prev.angle+180)%360-180;prev.usual=usual}
    const change=usual?smooth(ramp(t,0,610)):0
    const fill=usual?smooth(ramp(t,500,1030)):soften(ramp(t,0,1300))
    const angle=usual?(follow?prev.source:0)*(1-change)-130*change+130*fill:prev.source*(1-fill)+360*3*fill
    prev.angle=angle
    hand.current!.setAttribute('transform','rotate('+angle+' 150 150)')
    dial.style.transform='scale('+(usual&&!follow?.82+.06*change:1-.12*change)+')'
    dial.querySelector('.rw-edge')!.setAttribute('stroke-dasharray',(1-change*.278)+' 1')
    dial.querySelector('.rw-half')!.setAttribute('stroke-dasharray',(usual?fill*.361:0)+' 1')
    dial.querySelectorAll<SVGElement>('.rw-ticks-end').forEach(n=>n.style.opacity=String(1-change))
    dial.querySelector<SVGGElement>('.rw-ticks-rest')!.style.opacity=String(change)
    const stamp=el.querySelector<HTMLElement>('.rw-digital')!
    if(!usual){
      const value=Math.floor(amount*fill)
      const timer=[Math.floor(value/3600),Math.floor(value/60)%60,value%60].map(n=>String(n).padStart(2,'0')).join(':')
      if(stamp.textContent!==timer)stamp.textContent=timer
    }
    const show=soften(ramp(t,usual?1530:1300,440))
    stamp.style.opacity=String(usual?0:1-smooth(ramp(t,1180,120)))
    el.querySelector<HTMLElement>('.rw-duration')!.style.opacity=String(show)
    el.querySelector<HTMLElement>('.rw-duration')!.style.transform='translateY('+(1-show)*12+'px)'
  })
  return <section ref={root} className="rw-speed" data-usual={usual}>
    <div className="rw-copy">
      <small>{usual?'Скорость продаж':first?'Ваша продажа':'От первого выставления'}</small>
      <h2>{title}</h2>
      {!usual&&skin&&<figure><Render skin={skin}/><figcaption>{skin.name}</figcaption></figure>}
    </div>
    <div className="rw-watch">
      <svg viewBox="0 0 300 300" ref={face} aria-hidden="true">
        <g className="rw-ticks-end" fill="none" stroke="currentColor" strokeWidth="3">
          <path d="M150 22V10m-10 0h20M54 65l-7-7m-5 5 10-10"/>
        </g>
        <circle className="rw-edge" cx="150" cy="150" r="126" pathLength="1" fill="none" stroke="var(--rw-wire)" strokeWidth="6" transform="rotate(140 150 150)"/>
        <circle className="rw-half" cx="150" cy="150" r="126" pathLength="1" fill="none" stroke="var(--rw-success)" strokeWidth="6" transform="rotate(140 150 150)"/>
        {Array.from({length:60},(_,i)=><path key={i} className={i>21&&i<39?'rw-ticks-end':undefined}
          transform={'rotate('+i*6+' 150 150)'} d={'M150 35v'+(i%5?5:13)} stroke={i%5?'var(--rw-wire)':'currentColor'} strokeWidth="2"/>)}
        <g ref={hand} fill="var(--rw-success)">
          <path d="M149 40h2l3 130h-8Z"/><circle cx="150" cy="150" r="8"/>
        </g>
        <g className="rw-ticks-rest" textAnchor="middle" fill="currentColor" fontSize="14">
          <text x="150" y="74">50%</text><text x="49" y="253">0%</text><text x="248" y="253">100%</text>
        </g>
      </svg>
      {!usual&&<b className="rw-status" data-sold={ready}>{ready?'Продано':'Выставлено'}</b>}
      <span className="rw-digital" aria-hidden="true"/>
      <div className="rw-duration" aria-hidden={!ready}><strong>{text}</strong><p>{note}</p></div>
    </div>
  </section>
}

const monthDay=new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'long',timeZone:'UTC'})
const fullDay=new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'})
export function InventoryTime({data,seenBuy,seenSale}:{data:Held;seenBuy:boolean;seenSale:boolean}){
  const el=useRef<HTMLElement>(null)
  const {start,end,days,render}=data
  const formatter=new Date(start).getUTCFullYear()===new Date(end).getUTCFullYear()?monthDay:fullDay
  const note=seenBuy&&data.matchesBuy?'С таким и расставаться не хочется':seenSale&&data.matchesSale?'А мы ведь уже встречались!':undefined
  const turns=Math.min(10,Math.ceil((end-start)/86400000))
  const pages=Array.from({length:turns+1},(_,i)=>formatter.format(start+(end-start)*i/turns))
  useMotion(5050,t=>{
    const root=el.current!
    const progress=smooth(ramp(t,640,3160))
    const node=root.querySelector<HTMLElement>('.rw-flip')!
    const flip=turns*progress
    const current=Math.floor(flip)
    const fold=smooth(flip-current)
    for(let i=0;i<2;i++){
      const face=node.children[i] as HTMLElement
      const page=pages[Math.min(current+i,turns)]
      if(face.textContent!==page)face.textContent=page
      face.style.transform=i?'none':'rotateY('+(-118*fold)+'deg)'
      face.style.opacity=String(i?fold:1-fold**3)
      face.style.textShadow=i?'none':(-9*Math.sin(fold*Math.PI))+'px 1px 5px var(--rw-shadow)'
    }
    const wind=Math.sin(progress*Math.PI)
    root.querySelector<HTMLElement>('.rw-render')!.style.transform='translate('+(1-progress)*2.5+'cqw,'+(-wind*1.6)+'cqh) rotate('+(-7+wind*4)+'deg)'
    root.querySelector<HTMLElement>('.rw-sale-label')!.textContent=progress===1?'Продали':'В инвентаре'
    root.querySelector<HTMLElement>('.rw-tenure')!.style.opacity=String(soften(ramp(t,3850,610)))
    root.querySelector<HTMLElement>('.rw-recognize')!.style.opacity=String(smooth(ramp(t,4390,500)))
  })
  useMotion(14500,t=>{
    const root=el.current!
    // After the dates settle, ease the wind down to 30% without breaking its path.
    const coast=Math.max(0,t-3800)
    const travel=t-coast+.3*coast+.7*1400*(1-Math.exp(-coast/1400))
    const elapsed=(travel-420)/4520
    // A leaf can change species only while outside the right edge.
    const weights=[0,0,0,0]
    const layers=root.querySelectorAll<HTMLElement>('.rw-light-season')
    const leaves=root.querySelectorAll<SVGSVGElement>('.rw-wind svg')
    leaves.forEach((leaf,j)=>{
      const depth=(j*7%13)/13
      const speed=2.65+depth*.9
      const position=1+j*.618%1+elapsed*speed
      const flight=position%1
      const birth=elapsed-flight/speed
      const species=season(start+(end-start)*smooth(ramp(birth,.07,.53)))
      const shape=leaf.children[species] as SVGElement
      if(leaf.dataset.kind!==String(species)){
        for(const child of Array.from(leaf.children))child.setAttribute('visibility',child===shape?'visible':'hidden')
        leaf.dataset.kind=String(species)
      }
      weights[species]+=Math.sin(Math.PI*flight)**2
      const y=(2+4*depth)*Math.sin(flight*Math.PI*2+j)+flight*9
      leaf.style.transform='translate('+(110-124*flight)+'cqw,'+y+'cqh) rotate('+(j*53+flight*310)+'deg) scale('+(.56+depth*.68)+')'
    })
    let sum=0
    layers.forEach((layer,i)=>{
      sum+=weights[i]
      layer.style.opacity=String(sum?weights[i]/sum:0)
    })
  })
  return <section ref={el} className="rw-ownership">
    <div className="rw-backdrop" aria-hidden="true">{['winter','spring','summer','autumn'].map((name,i)=>
      <div key={name} className="rw-light-season" data-season={name} data-order={i}/>)}
      <div className="rw-wind">{Array.from({length:11},(_,j)=>
        <svg aria-hidden="true" key={j} viewBox="-14 -14 28 28" style={{top:9+j*37%70+'%',left:0}}>
          {[0,1,2,3].map(i=><g key={i}>
          {i===2?<>{[0,72,144,216,288].map(a=><ellipse key={a} transform={'rotate('+a+')'} cy="-6" rx="3.4" ry="6"/>)}
            <circle r="3" fill="var(--rw-gold)"/></>:i===3?<path d="M0 -13 3 -6 6 -8 5 0 10 -5 10 -2 14 -2 11 2 12 4 4 7 5 10 0 9 -5 10 -4 7 -12 4 -11 2 -14 -2 -10 -2 -10 -5 -5 0 -6 -8 -3 -6Z M0 8v5" stroke="currentColor"/>:
            <><path d="M-9 9Q-12 -8 10 -10Q10 11 -9 9Z"/><path d="M-11 11 6 -6" stroke="var(--rw-night)" fill="none"/>
            {!i&&<path d="M-9 8Q-10 -8 10 -10Q-2 -5 -9 8" fill="var(--rw-ice)"/>}</>}
          </g>)}
        </svg>)}</div></div>
    <div className="rw-copy">
      <small>Дольше всех в инвентаре</small>
      <h2>{data.title}</h2>
      <strong className="rw-tenure">{number(days)} <span>{dayWord(days)}</span></strong>
      {data.tied&&<p>Есть и другие предметы с таким же сроком</p>}
      <p className="rw-recognize">{note}</p>
    </div>
    <figure><Render skin={data.skin??{...skins[render],name:data.name??skins[render].name}}/><figcaption>{data.name??skins[render].name}</figcaption>
      <div className="rw-dates" aria-label={formatter.format(start)+' — купили, '+formatter.format(end)+' — продали'}>
        <span>Купили<b>{formatter.format(start)}</b></span>
        <span><span className="rw-sale-label"/><b aria-hidden="true" className="rw-flip"><span/><span/></b></span>
      </div>
    </figure>
  </section>
}
