import {useMotion} from './motion'
import {ramp,smooth} from './sequence'
import {useEffect,useRef,useState,useLayoutEffect,type ReactNode} from 'react'
import {useNotifications} from '../components/ui/notifications'
import type {Actions} from './Season'
import {Medal} from './Ornaments'
import {useReduced} from './motion'
import './gift.css'
import {type GiftMode} from './model'
import {Button} from './Parts'

const demoCode='DEMO-YCS-2026'
export function GiftCode({waiting,activate,value=demoCode}:{value?:string;waiting:boolean;activate:()=>void}){
  const code=useRef<HTMLElement>(null)
  const [copied,set]=useState('Скопировать')
  async function copy(){
    try{
      await navigator.clipboard.writeText(value)
      set('Скопировано')
    }catch{
      if(code.current)window.getSelection()?.selectAllChildren(code.current)
      set('Выделено')
    }
  }
  return <div className="rw-code" data-interactive>
    <strong ref={code}>{value}</strong>
    <Button onClick={copy}>{copied}</Button>
    <Button kind="accent" disabled={waiting} onClick={activate}>{waiting?'Активация…':'Активировать подарок'}</Button>
  </div>
}

export function GiftScene({open,waiting,request,retry,animated,percent='100',children,title='Ваш подарок'}:{
  open:boolean;waiting:boolean;request?:()=>void;retry?:boolean;animated:boolean;percent?:string;children:ReactNode;title?:string
}){
  const reduced=useReduced()
  const invite=!!request&&!open
  const [skipped,skip]=useState(false)
  useLayoutEffect(()=>{
    if(!open)skip(false)
    else if(reduced)skip(true)
  },[open,reduced])
  const play=animated&&open&&!reduced&&!skipped
  const box=useRef<HTMLButtonElement>(null)
  const result=useRef<HTMLDivElement>(null)
  useLayoutEffect(()=>{
    if(open&&document.activeElement===box.current)result.current?.focus({preventScroll:true})
  },[open])
  return <section className="rw-gift" data-open={open} data-animated={play} data-wait={waiting&&invite}>
    <header>
      {invite&&<p>Спасибо, что были с нами в этом году.</p>}
      <h2>{invite?'А это — вам':open?'С Новым годом!':title}</h2>
    </header>
    <button ref={box} type="button" className="site-control site-control--glyph site-control--large rw-wrap"
      aria-disabled={!invite||waiting} aria-label={open?'Подарок открыт':'Открыть подарок'} tabIndex={invite?0:-1}
      onClick={()=>{if(invite&&!waiting)request()}}>
      <span className="rw-box" aria-hidden="true">
        <i><Medal/></i>
        {open&&<b>+{percent}%</b>}
        <span key="lid"/>
        {play&&Array.from({length:10},(_,i)=><em key={i} style={{'--burst':(i*34-160)+'deg'} as React.CSSProperties}/>)}
      </span>
    </button>
    <div className="rw-gift-text" ref={result} tabIndex={-1} aria-live="polite">
      {invite?<p>{waiting?'Открываем подарок…':retry?'Нет ответа. Нажмите ещё раз':'Нажмите на подарок'}</p>:children}
    </div>
  </section>
}

export function Issued({waiting,activate,value}:{waiting:boolean;activate:()=>void;value?:string}){
  return <>
    <p><span className="rw-trade-day">+100% </span>К следующему пополнению баланса Y.CS</p>
    <p>Бонус сложится с остальными.</p>
    <GiftCode {...{waiting,activate,value}}/>
    <small>Активируйте по 10 января включительно, МСК</small>
  </>
}

export function ActiveBonus({estimate,parts}:{estimate?:{totalPct:string;credit:string};parts?:string}){
  return <>
    <strong className="rw-saved">Подарок активирован</strong>
    {estimate&&Number(estimate.totalPct)>100&&<>
      {parts?<details data-interactive><summary>Ваш бонус сейчас +{estimate.totalPct}%</summary>{parts}</details>:
        <p>Ваш бонус сейчас +{estimate.totalPct}%</p>}
      <small>При пополнении на $100 сейчас зачислилось бы ${Number(estimate.credit)}. Ставку определим при зачислении.</small>
    </>}
  </>
}

export function Gift({mode,status,changeGift,mayActivate}:Actions&{mode:GiftMode}){
  const [retry,setRetry]=useState(false)
  const [waiting,wait]=useState(false)
  const {error}=useNotifications()
  const timer=useRef<number>()
  useEffect(()=>()=>clearTimeout(timer.current),[])
  const open=['issued','active','used'].includes(status)
  const [first,celebrate]=useState(false)
  const expired=status==='expired'
  function request(){
    if(timer.current!==undefined||!mayActivate())return
    wait(true)
    timer.current=window.setTimeout(()=>{
      timer.current=undefined
      wait(false)
      if(!mayActivate())return
      if(status==='error'&&!retry){
        setRetry(true)
        error('Нажмите на подарок ещё раз.', 'Подарок пока не открыт')
        return
      }
      celebrate(status!=='issued')
      changeGift(status==='issued'?'active':'issued')
    },mode==='slow'?4200:650)
  }
  return <GiftScene open={open} waiting={waiting} retry={retry} request={expired?undefined:request} animated={first&&status==='issued'} title="Срок активации истёк">
          {expired&&<p>Получить и активировать код можно было по 10 января 2027 включительно, МСК</p>}
          {status==='issued'&&<Issued waiting={waiting} activate={request}/>}
          {status==='active'&&<ActiveBonus estimate={{totalPct:'130',credit:'230'}} parts="10% за оборот, 20% по другому коду и 100% за подарок"/>}
          {status==='used'&&<strong>Бонус использован</strong>}
  </GiftScene>
}

const rollAt=5550,rollDuration=1400
const titleAt=rollAt+rollDuration+1000,titleDuration=1350
export const epilogueEnd=titleAt+titleDuration

export function Epilogue(){
  const ref=useRef<HTMLDivElement>(null)
  const reduced=useReduced()
  const lamps=useRef<HTMLElement[]>([])
  useLayoutEffect(()=>{
    const lights=Array.from(ref.current!.closest('.rw-stage')!.querySelectorAll<HTMLElement>('.rw-lights i'))
    lamps.current=lights
    return ()=>lights.forEach(light=>light.style.removeProperty('opacity'))
  },[])
  useMotion(epilogueEnd,ms=>{
    const root=ref.current!
    const phase=(start:number,len=480)=>smooth(ramp(ms,start,len))
    lamps.current.forEach((lamp,i)=>{
      const last=i===5
      const off=phase(last?1690:270+i*93,360)
      lamp.style.opacity=String((1-off)*(last?1-.25*Math.sin(phase(1360,370)*Math.PI):1)+(last?phase(titleAt,titleDuration):0))
    })
    const [thanks,q,line,date,title]=Array.from(root.children) as HTMLElement[]
    thanks.style.opacity=String(phase(130)*(1-phase(1580)))
    q.style.opacity=String(phase(2350))
    line.style.opacity=String(phase(3870,590))
    const reveal=phase(titleAt,titleDuration)
    date.style.opacity=String(phase(4480)*(1-reveal))
    date.style.setProperty('--roll',-100*phase(rollAt,rollDuration)+'%')
    date.style.transform='translateY('+-reveal*100+'%)'
    title.style.transform='translateY('+(1-reveal)*105+'%)'
    title.style.visibility=ms<titleAt?'hidden':'visible'
    title.tabIndex=ms<epilogueEnd?-1:0
  })
  return <div ref={ref} className="rw-teaser">
    <p>Таким был наш 2026-й.</p>
    <p>А дальше?</p>
    <h2>Новый взгляд на торговлю.</h2>
    <div aria-hidden="true">202<i><b>6</b><b>7</b></i></div>
    <button type="button" className="site-control site-control--art site-control--large site-control-surface--dark" onClick={e=>{
      const word=e.currentTarget.firstElementChild!
      if(reduced||word.getAnimations().length)return
      word.animate([
        {transform:'none',easing:'ease-in-out'},
        {offset:.14,transform:'scale(1.01,.977)',easing:'cubic-bezier(.18,.65,.5,1)'},
        {offset:.51,transform:'translateY(-9%) scale(.996,1.01)',easing:'cubic-bezier(.52,0,.8,.42)'},
        {offset:.83,transform:'scale(1.012,.974)',easing:'cubic-bezier(.2,.8,.38,1)'},
        {transform:'none'}
      ],{duration:890})
    }}><span>QCv2</span></button>
  </div>
}
