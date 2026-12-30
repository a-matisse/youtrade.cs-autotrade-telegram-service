import {smooth,ramp} from './sequence'
import {useLayoutEffect} from 'react'
import {useMotion,useTimeline} from './motion'
import {useRef,useState} from 'react'
import type {Edition} from './access'
import type {Scenario} from './model'
import {date,dayWord,unit,type Filter,type Summary,type Day} from './daily'
import {skins,year} from './fixtures'
import {Button,Portrait,Switch} from './Parts'
import type {Playback} from './Player'
import {DayGrid} from './Charts'
import {calendarProgress,useCalendarFill} from './useCalendarFill'

export const coverDuration=2300
const base='Давайте вспомним, каким он был для вас в Y.CS.'
function welcome(scenario:Scenario,data:Edition){
  const first=data.trading.first
  if(!data.calendar||!first?.fromStart||scenario.registration==='unknown')return base
  if(scenario.dataset==='new'&&first.day===74&&first.side==='buy'){
    return 'Первый год вместе. 14 марта вы пришли в Y.CS. А через два дня купили первый скин.'
  }
  if(scenario.registration==='year')return 'С нами с 2024 года.'
  if(scenario.registration==='known')return 'С нами с 12 апреля 2024 года. Уже третий декабрь вместе! Давайте вспомним, каким был этот год.'
  return base
}

function Dial({day,last}:{day:number;last:number}){
  const reel=useRef<HTMLDivElement>(null)
  const steps=Math.min(last-day,24)
  const rows=Array.from({length:steps+1},(_,i)=>{
    const k=steps-i
    return date(day+k+Math.round((last-day-steps)*(k/(steps||1))**2))
  })
  const clock=useTimeline()
  useLayoutEffect(()=>{
    const node=reel.current!,dial=node.parentElement!
    const landing=dial.closest('figure')!.querySelector<HTMLElement>('.rw-date')!
    const marker=landing.firstElementChild as HTMLElement
    // The last date lives in its final line throughout. Measure only untransformed anchors.
    let dx=0,dy=0,scale=1,rowHeight=0
    function draw(ms:number){
      const position=steps*(1-(1-ramp(ms,0,1910))**2.55)
      const t=smooth(ramp(ms,1910,390))
      const d=steps-position
      const distance=1-t
      marker.style.transform='translate('+dx*distance+'px,'+((dy+Math.min(d,1)*rowHeight)*distance-18*Math.sin(t*Math.PI))+'px) scale('+(1+(scale-1)*distance)+')'
      marker.style.opacity=String(smooth(ramp(1-d,0,.67)))
      node.style.transform='translateY('+-position*100+'%)'
      dial.style.opacity=String(1-smooth(ramp(ms,1770,310)))
      for(let i=0;i<node.children.length;i++){
        const weight=Math.max(0,1-Math.abs(position-i))
        ;(node.children[i] as HTMLElement).style.opacity=String(weight*weight*.81+.19)
      }
    }
    function measure(){
      marker.style.transform='none'
      const a=dial.getBoundingClientRect(),b=marker.getBoundingClientRect()
      dx=a.left+(a.width-b.width)/2-b.left
      dy=a.top+(a.height-b.height)/2-b.top
      rowHeight=node.offsetHeight
      scale=parseFloat(getComputedStyle(dial).fontSize)/parseFloat(getComputedStyle(marker).fontSize)
      draw(clock.ms)
    }
    const resize=new ResizeObserver(measure)
    let current=true
    void document.fonts.ready.then(()=>{if(current)measure()})
    resize.observe(dial)
    resize.observe(landing)
    measure()
    const cancel=clock.subscribe(draw,coverDuration)
    return ()=>{current=false;resize.disconnect();cancel()}
  },[clock,steps])
  return <div className="rw-dial" aria-hidden="true">
    <div ref={reel}>{rows.slice(0,-1).map((label,i)=><span key={i}>{label}</span>)}</div>
  </div>
}

export function SteamMark(){
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true">
      <circle cx="50" cy="50" r="50" fill="var(--rw-blue)"/>
      <path fill="currentColor" d="M0 45 26 56 Q31 53 36 54 L49 36 A20 20 0 1 1 69 56 L49 71 A15 15 0 0 1 20 69 L2 61Z"/>
      <circle cx="69" cy="36" r="15" fill="var(--rw-blue)"/>
      <circle cx="69" cy="36" r="12" fill="currentColor"/>
      <circle cx="35" cy="69" r="12" fill="var(--rw-blue)"/>
      <path d="M22 63 35 69" stroke="currentColor" strokeWidth="17" strokeLinecap="round"/>
    </svg>
  )
}

function Steam({count}:{count:number}){
  const ring=useRef<HTMLDivElement>(null)
  useMotion(coverDuration,ms=>{
    const turn=100*Math.max(0,1-ms/coverDuration)**3
    ring.current!.querySelectorAll('span').forEach((node,i)=>{
      const angle=i*360/count-90-turn
      node.style.transform='rotate('+angle+'deg) translateX(277.78%)'
      node.querySelector('b')!.style.rotate=-angle+'deg'
    })
  })
  return <div ref={ring} className="rw-steam" role="img" aria-label={'Steam · '+count+' аккаунтов'}>
    <SteamMark/>
    {Array.from({length:count},(_,i)=>{
      return <span key={i}><b>{String(i+1).padStart(2,'0')}</b></span>
    })}
  </div>
}

export function NeutralCover({editionYear,next}:{editionYear:number;next:()=>void}){
  return <>
    <div className="rw-copy">
      <small>Итоги торговли</small>
      <h2>Ваш {editionYear}<br/><em>на перемотке</em></h2>
      <p>{base}</p>
      <Button kind="accent" onClick={next}>Смотреть итоги</Button>
    </div>
    <div className="rw-neutral" aria-hidden="true">{editionYear}</div>
  </>
}

export function FirstTrade({skin,day,last,rolling,label,fromStart}:{
  skin:import('./model').Skin;day:number;last:number;rolling:boolean;label:string;fromStart:boolean
}){
  return <div className="rw-opening" data-rolling={rolling} aria-hidden={rolling}>
    <Portrait skin={skin} mark="26" overlay={rolling?<Dial day={day} last={last}/>:null}
      caption={<span><b className="rw-date" data-first={day}><b>{date(day)}</b></b> · {label} {fromStart?'года':'за этот период'}</span>}/>
  </div>
}

export function Opening({data,scenario,time}:{data:Edition;scenario:Scenario;time:Playback}){
  const first=data.calendar?data.trading.first:undefined
  const steam=!data.sides.length&&data.serviced
  const progress=time.reduced?1:Math.min(time.ms/coverDuration,1)
  const rolling=!!(first||steam)&&progress<1
  if(!first&&!steam)return <NeutralCover editionYear={Number(year)} next={time.next}/>
  const skin=first?.side==='sell'?skins[!data.buy&&data.sales.first?data.sales.first:'red']:skins.kill
  const name=scenario.long?'StatTrak™ '+skin.name+' · 传说 (Немного поношенное)':skin.name
  const label=first?.side==='sell'?'Первая продажа':'Первая покупка'
  return <>
    <div className="rw-copy">
      <small>{steam?'Steam':'Итоги торговли'}</small>
      <h2>Ваш {year}<br/><em>{steam?'вместе с Y.CS':'на перемотке'}</em></h2>
      <p>{steam?<>{data.service!.accounts===1?'В этом году Y.CS поддерживал сессию одного вашего аккаунта Steam':<>В этом году на обслуживании в Y.CS были <b>{data.service!.accounts} ваших аккаунтов Steam</b></>}</>:welcome(scenario,data)}</p>
      <Button kind={rolling?'quiet':'accent'} onClick={time.next} label={rolling?'Пропустить':'Смотреть итоги'}>
        <span className="rw-start-label" aria-hidden="true"><span>Пропустить</span><span>Смотреть итоги</span></span>
      </Button>
    </div>
    {steam?<Steam count={data.service!.accounts}/>:first?
      <FirstTrade day={first.day} last={data.trading.days.length-1} label={label} rolling={rolling} fromStart={first.fromStart}
        skin={{...skin,name,url:scenario.broken?'data:image/png;base64,AA==':skin.url}}/>:null}
  </>
}

function amount(n:number,side:Filter){
  const noun=side==='buy'?unit(n,'покупка','покупки','покупок'):
    side==='sell'?unit(n,'продажа','продажи','продаж'):unit(n,'сделка','сделки','сделок')
  return n+' '+noun
}
function describe(d:Day,i:number,stats:Summary,both:boolean){
  const {side,peaks,values}=stats
  const n=values[i]
  if(n===null)return date(i)
  if(side==='all'&&(d.buy===null||d.sell===null))return date(i)+' · '+amount(n,side)
  const parts=both&&side==='all'&&n?' · '+amount(d.buy!, 'buy')+' + '+amount(d.sell!, 'sell'):''
  return date(i)+' · '+amount(n,side)+parts+(peaks.includes(i)?' · Рекорд':'')
}
function streak(s:Summary,automatic:boolean){
  if(!s.longest)return null
  const {from,to}=s.runs[0]
  const period='с '+date(from)+' по '+date(to)
  return <p className="rw-run">{s.runs.length>1?'Одна из равных серий — '+period+'.':
    'А '+period+' вы и вовсе не останавливались.'}
    {' '}<b>{s.longest} {dayWord(s.longest)} подряд!</b>{automatic&&' Вы отдыхали. А мы — нет.'}</p>
}

export function TradeCalendar({data,ms,automatic}:{data:Pick<Edition,'trading'|'sides'>;ms:number;automatic:boolean}){
  const [filter,select]=useState<Filter>(data.sides.length===1?data.sides[0]:'all')
  const [interacted,finish]=useState(false)
  const [focus,point]=useState<number>()
  const {trading}=data
  const stats=trading[filter]
  const seed=trading.first?.day
  const progress=interacted?1:calendarProgress(ms,340,1720)
  const end=Math.floor(progress*trading.days.length)
  const during=progress<1
  const count=during?stats.values.filter((v,i)=>v&&(i<end||i===seed)).length:stats.count
  const grid=useRef<HTMLDivElement>(null)
  const heading=useRef<HTMLHeadingElement>(null)
  useCalendarFill(grid,stats.values,during,340,1720,(n)=>{
    heading.current!.querySelector('span')!.textContent=String(n)
    heading.current!.querySelector('b')!.textContent=dayWord(n)
  },seed)
  const active=focus??(during?seed:undefined)??stats.peaks[0]??stats.values.findIndex(Boolean)
  const tone=filter==='all'?'торгов':filter==='buy'?'покупок':'продаж'
  const both=data.sides.length===2
  const info=(i:number)=>describe(trading.days[i],i,stats,both)
  const ranges=stats.thresholds.map((v,i)=>{
    const min=(stats.thresholds[i-1]??0)+1
    return v===min?String(v):min+'–'+v
  })
  const selectedPeak=stats.peaks.includes(active)&&!during
  const caption=info(active).replace(' · Рекорд','')
  function inspect(i:number){point(i)}
  return <>
    <div className="rw-copy">
      <small>Ваш календарь</small>
      <h2 ref={heading}><span className="rw-hero">{count}</span> <b>{dayWord(count)}</b> {tone}</h2>
      <div className="rw-findings" data-pending={during} aria-hidden={during}>
        {streak(stats,automatic&&stats.complete&&filter==='all')}
      </div>
    </div>
    <div ref={grid} className="rw-calendar rw-trades" data-interactive data-filter={filter}>
      {both&&<Switch<Filter> label="Сделки в календаре" value={filter} options={[['all','Все сделки'],['buy','Покупки'],['sell','Продажи']]}
        choose={key=>{finish(true);point(undefined);select(key)}}/>}
      <small>Каждая клетка — один день по UTC. Чем ярче цвет, тем больше сделок.</small>
      <DayGrid presence={stats.values.includes(null)} values={stats.values} day={active} setDay={inspect} label={info} peaks={stats.peaks} runs={stats.runs}
        thresholds={stats.thresholds} end={end} seed={during?seed:undefined}/>
      <div className="rw-legend">
        {['0',...ranges].map((v,i)=><span key={v}><i data-level={i}/>{v}</span>)}
        {stats.longest>0&&<span><i data-level="0" data-streak="true"/>Серия</span>}
        {stats.peaks.length>0&&<span><i data-level="0" data-peak="true"/>Рекорд</span>}
        <span><i data-level="out"/>Вне периода</span>
      </div>
      <strong aria-live="polite"><span key={during?"start":"complete"}>{selectedPeak&&<b>{stats.peaks.length>1?'Равные рекорды · '+stats.peaks.length:'Рекорд'} </b>}{caption}</span></strong>
    </div>
  </>
}
