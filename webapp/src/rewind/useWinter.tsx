import {useReduced} from './motion'
import {useEffect,useMemo,useState} from 'react'
import icons from '../../../shared/site/icons.svg?no-inline'
import {Nutcracker} from './Ornaments'

const winterKey='ycs-winter-2026'
export function useWinter(enabled:boolean,initial:string|null){
  const [winter,set]=useState(()=>{
    if(initial)return initial==='on'
    try{return localStorage.getItem(winterKey)!=='off'}catch{return true}
  })
  const reduced=useReduced()
  const [linger,keep]=useState(false)
  const [reaction,signal]=useState(0)
  const active=enabled&&winter
  const mounted=enabled&&(active||linger&&!reduced)
  useEffect(()=>{
    if(!linger)return
    if(active||reduced||!enabled){keep(false);return}
    const layer=document.querySelector<HTMLElement>('.rw-snow')
    const ms=parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--site-season-duration'))
    const done=()=>keep(false)
    const timer=window.setTimeout(done,ms+90)
    layer?.addEventListener('transitionend',done)
    return ()=>{clearTimeout(timer);layer?.removeEventListener('transitionend',done)}
  },[active,reduced,linger,enabled])
  return useMemo(()=>{
    function toggle(){
      keep(winter&&!reduced)
      signal(n=>n+1)
      try{localStorage.setItem(winterKey,winter?'off':'on')}catch{/* Keep this page usable. */}
      set(!winter)
    }
    const soldier=mounted?<Nutcracker active={active} reaction={reaction}/>:null
    return {active,mounted,soldier,brand:enabled?<div className="rw-holiday">{soldier}</div>:null,
      theme:enabled?<button type="button" className="site-control site-control--glyph site-control--icon rw-winter"
        onClick={toggle} aria-label="Зимнее оформление" title="Зимнее оформление" aria-pressed={winter}>
        <svg aria-hidden="true"><use href={icons+'#snowflake'}/></svg>
      </button>:null}
  },[enabled,active,mounted,reaction,winter,reduced])
}
