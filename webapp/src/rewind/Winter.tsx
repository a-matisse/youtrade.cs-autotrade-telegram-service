import {createPortal} from 'react-dom'
import {memo,useEffect,useState} from 'react'
import icons from '../../../shared/site/icons.svg?no-inline'
import type {useWinter} from './useWinter'
import {Bough} from './Ornaments'
import './winter.css'

export const Lights=memo(function Lights(){
  return <div className="rw-lights" aria-hidden="true">{Array.from({length:11},(_,i)=>
    <i key={i} style={{left:i*10+'%',top:Math.sqrt(1-((i-5)/5)**2)*14-1+'px',rotate:(i*23%35-17)+'deg'}}/>)}</div>
})

function Trim({active}:{active:boolean}){
  return <div className="rw-trim" aria-hidden="true" data-leaving={!active}>
    <Bough/><div className="rw-festoon"><Lights/><Bough/><Lights/><Lights/></div><Bough/>
  </div>
}

export function Stripe({personal,berry,open,winter}:{winter:ReturnType<typeof useWinter>;personal:boolean;berry:boolean;open:()=>void}){
  return <section className="rw rw-entry site-control-surface--dark" data-berry={berry}>
    {winter.mounted&&<Trim active={winter.active}/>}
    <button className="site-control site-control--glyph site-control--large" onClick={open}>
      <svg className="rw-twig" aria-hidden="true" viewBox="0 0 70 42">
        <path d="M6 22 27 9v26ZM27 22 48 9v26Z" fill="currentColor"/>

      </svg>
      <span>{personal?'Ваши итоги':'Итоги'} <strong>2026</strong> {personal?'года':'года в Y.CS'} готовы</span>
      <b>Смотреть <svg aria-hidden="true"><use href={icons+'#arrow-right'}/></svg></b>
    </button>
    <div className="rw-compact-soldier">{winter.soldier}</div>
  </section>
}

function density(){
  return Math.max(24,Math.min(120,Math.round(innerWidth*innerHeight/14000)))
}
export const Snow=memo(function Snow({leaving}:{leaving:boolean}){
  const [hidden,set]=useState(document.hidden)
  const [count,resize]=useState(density)
  useEffect(()=>{
    const update=()=>set(document.hidden)
    const fit=()=>resize(density())
    document.addEventListener('visibilitychange',update)
    window.addEventListener('resize',fit)
    return ()=>{
      document.removeEventListener('visibilitychange',update)
      window.removeEventListener('resize',fit)
    }
  },[])
  // The page entrance transforms #root. Fixed snow belongs to the viewport.
  return createPortal(<div aria-hidden="true" className="rw rw-snow" data-leaving={leaving} data-paused={hidden}>
    {[0,1].map(side=><div key={side}>
      <svg viewBox="0 0 60 840" preserveAspectRatio="none">
        <path d="M12 0 Q78 210 12 420 Q78 630 12 840" fill="none" stroke="currentColor" vectorEffect="non-scaling-stroke" strokeWidth=".85"/>
        {Array.from({length:34},(_,j)=>{
          const t=(j%17+.5)/17
          return <g key={j} transform={'translate('+(12+132*t*(1-t))+' '+(420*t+(j<17?0:420))+') rotate('+(j*17%47-23)+')'}>
            <path d="M0 0v4" stroke="currentColor" strokeWidth="2"/>
            <ellipse cy="6" rx="7" ry="9" fill="var(--rw-amber)" opacity=".08"/>
            <ellipse cy="6" rx="1.45" ry="3" fill="var(--rw-bulb)" opacity={j%3?.93:.65}/>
            <ellipse cy="6" rx=".65" ry="1.8" fill="var(--rw-ice)"/>
          </g>
        })}
      </svg>
    </div>)}
    {Array.from({length:count},(_,i)=>{
      const duration=14+i*7%11
      return <i key={i} style={{left:(i*.618034%1)*96+2+'%',animationDuration:duration+'s',
        animationDelay:-(i*.414214%1)*duration+'s','--sway':(i%2?-1:1)*(12+i*11%28)+'px'} as React.CSSProperties}>
        {i%13===5&&<svg><use href={icons+'#snowflake'}/></svg>}
      </i>
    })}
  </div>,document.body)
})
