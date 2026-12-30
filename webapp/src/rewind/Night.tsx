import {memo,useRef} from 'react'
import {logo} from './Brand'
import type {NightFacts} from './common'
import {unit} from './daily'
import {number} from './model'
import {useMotion} from './motion'
import {Dusk} from './Purchases'
import {ramp,smooth} from './sequence'

function Cottage({x,y,size,office=false}:{x:number;y:number;size:number;office?:boolean}){
  return <g transform={'translate('+x+' '+y+') scale('+size+')'}>
    <path fill="var(--rw-night)" d="M-61 0V-84L0-141 61-84V0Z"/>
    <path fill="var(--rw-blue)" d="M61 0V-84L0-141 94-131 144-74V0Z"/>
    <path fill="var(--rw-night)" d="M61-84H144V0H61Z" opacity=".72"/>
    <path fill="var(--rw-night)" d="M73-114V-161H91V-110Z"/>
    <path fill="var(--rw-snow)" d="M-3-143 94-133 156-72 63-79Z"/>
    <path fill="none" stroke="var(--rw-ice)" strokeWidth="9" strokeLinejoin="round" strokeLinecap="round"
      d="M-71-77 0-144 69-78 M71-161H93 M0-144 94-134 152-77"/>
    <path stroke="var(--rw-snow)" strokeWidth="3" d="M-55-68H55" opacity=".48"/>
    {office&&<><path d="M-65-76 Q-52-69-46-74 H52L67-78" stroke="var(--rw-snow)" strokeWidth="5" fill="none"/>
      {[-51,51].map(x=><circle key={x} cx={x} cy="-65" r="2" fill="var(--rw-bulb)"/>)}</>}
    {office?<image href={logo} x="-24" y="-115" width="48" height="48"/>:
      <circle cx="0" cy="-92" r="11" fill="var(--rw-blue)"/>}
    {[-38,0,38,84,120].map((left,i)=><g key={i} transform={'translate('+left+' -39)'}>
      <rect x="-11" y="-17" width="22" height="34" rx="2" fill="var(--rw-blue)" opacity=".55"/>
      <rect x="-10" y="-16" width="20" height="32" rx="2" fill="var(--rw-bulb)" className={office&&i===1?'rw-last-light':'rw-lamp'}/>
      <path stroke="var(--rw-night)" strokeWidth="2" d="M0-16V16 M-10-4H10"/>
      <path stroke="var(--rw-snow)" strokeWidth="3" d="M-13 18H13"/>
    </g>)}
    {office&&<path fill="var(--rw-bulb)" opacity=".33" d="M-9-20 9-20 56 40H-54Z"/>}
  </g>
}

const Village=memo(function Village(){
  return <svg className="rw-roofs" viewBox="0 0 1100 305" preserveAspectRatio="xMidYMax slice">
    <path fill="var(--rw-snow)" d="M0 178Q212 106 483 181T1100 153V305H0Z"/>
    <g opacity=".58">
      <path fill="var(--rw-night)" d="M315 176V138L344 106 374 136H404V176ZM512 165V121L553 83 599 121H634V165ZM849 161V128L876 98 905 127H942V161Z"/>
      <path fill="none" stroke="var(--rw-snow)" strokeWidth="5" d="M311 138 344 106 374 136H404 M508 122 553 83 599 121H634 M845 128 876 98 905 127H942"/>
    </g>
    <Cottage x={197} y={195} size={.62}/>
    <Cottage x={442} y={214} size={.78}/>
    <Cottage x={937} y={188} size={.73}/>
    <path fill="var(--rw-platinum)" d="M0 223Q233 169 445 227T1100 183V305H0Z"/>
    <Cottage x={709} y={239} size={1.32} office/>
    {[40,100,298,338,555,601,912,1060].map((left,j)=>
      <g key={j} transform={'translate('+left+' '+(212+j%4*11)+') scale('+(j%3===0?1.22:.7)+')'}>
        <path fill="var(--rw-night)" d="M-5 0V-32H5V0Z"/>
        {[0,1,2,3].map(i=><g key={i} transform={'translate(0 '+(-12-i*29)+') scale('+(1-i*.15)+')'}>
          <path fill="var(--rw-night)" d="M0-70 42-2Q0 10-42-2Z"/>
          <path fill="var(--rw-ice)" d="M0-70 27-27 8-36 13-26 -6-31 -26-28Z"/>
        </g>)}
      </g>)}
    <g className="rw-eaves">
      <path d="M618 137Q708 187 800 137Q861 177 914 145" stroke="var(--rw-night)" strokeWidth="2" fill="none"/>
      {Array.from({length:23},(_,i)=>{
        const t=i<14?i/13:(i-14)/8
        return <circle key={i} cx={i<14?618+182*t:800+114*t}
          cy={i<14?138+100*t*(1-t):138+8*t+72*t*(1-t)} r="2.8" fill={i%3?'var(--rw-gold)':'var(--rw-copper)'}/>
      })}
    </g>
    <path fill="var(--rw-ice)" d="M0 263Q152 214 415 247T1100 232V305H0Z"/>
  </svg>
})

function Dial(){
  return <div className="rw-midnight-dial">
    <div className="rw-face">
      {Array.from({length:12},(_,i)=><i key={i} style={{transform:'rotate('+30*i+'deg)'}}/>)}
      <b/><b/>
    </div>
  </div>
}

export function Night({data,share,transfer}:{data:NightFacts;share?:string;transfer:boolean}){
  const scene=useRef<HTMLDivElement>(null)
  const lamps=useRef<SVGRectElement[]>([])
  const auto=data.basis==='AUTO'
  useMotion(5700,ms=>{
    const root=scene.current!
    const roofs=root.querySelector<SVGSVGElement>('.rw-roofs')!.style
    const dial=root.querySelector<HTMLElement>('.rw-midnight-dial')!.style
    const copy=root.querySelector<HTMLElement>('.rw-night-copy')!.style
    const turn=smooth(ramp(ms,560,1550))
    const moon=smooth(ramp(ms,2190,600))
    dial.setProperty('--assemble',String(transfer?1:smooth(ramp(ms,0,440))))
    dial.setProperty('--rise',String(smooth(ramp(ms,2160,950))))
    dial.setProperty('--hour',(268+92*turn)+'deg')
    dial.setProperty('--minute',(70+1010*turn)+'deg')
    dial.setProperty('--face',String(smooth(ramp(ms,400,370))*(1-moon)))
    dial.setProperty('--moon',String(moon))
    roofs.setProperty('--village',String(smooth(ramp(ms,1800,950))))
    copy.setProperty('--intro',String(smooth(ramp(ms,3920,540))))
    copy.setProperty('--reveal',String(smooth(ramp(ms,4620,720))))
    copy.setProperty('--caption',String(smooth(ramp(ms,5100,600))))
    if(!lamps.current.length)lamps.current=Array.from(root.querySelectorAll<SVGRectElement>('.rw-lamp'))
    if(ms>=2740)lamps.current.forEach((el,i)=>{
      if(el.style.opacity==='0')return
      const dim=smooth(ramp(ms,2740+(i*7%lamps.current.length)*61,175))
      if(dim)el.style.opacity=String(1-dim)
    })
  })
  return <div className="rw-nightfall" ref={scene}>
    <Dusk><Dial/><Village/></Dusk>
    <div className="rw-copy rw-night-copy">
      <small>00:00–06:00 UTC · 2026</small>
      <h2>{auto?'А ночную смену мы взяли на себя':'Пока город спал…'}</h2>
      <div><strong>{number(data.night)} <span>{unit(data.night,'скин','скина','скинов')}</span></strong>
        <p>{auto?'Y.CS купил автоматически с полуночи до шести утра':'купили пользователи Y.CS'}</p></div>
      {share&&<p>{share}</p>}
    </div>
  </div>
}
